from contextvars import ContextVar
from typing import Any, Iterable

import asyncpg
from fastapi import Depends, HTTPException, Request

from .auth.backend import current_active_user
from .auth.models import User

LIVE_TARGETS: dict[str, tuple[str, dict[str, str]]] = {
    "tree_node": ("task_tree", {"title": "title", "hidden": "is_hidden", "position": "position"}),
    "problem_attempt": ("problem_variations", {"content": "content", "hidden": "is_hidden", "position": "position"}),
    "slide": ("theory_slides", {"content": "content", "hidden": "is_hidden"}),
    "slide_link": ("theory_slide_tasks", {"position": "position"}),
    "test": ("tests", {"title": "title", "hidden": "is_hidden", "position": "position"}),
    "test_task": ("test_tasks", {"content": "content"}),
    "tooltip": ("info_tooltips", {"content": "content", "hidden": "is_hidden"}),
    "task_card": ("task_cards", {"title": "title"}),
    "answer_count": ("task_answer_counts", {"answers": "answers"}),
    "conversion": ("score_conversion", {"secondary": "secondary"}),
}

KIND_ORDER = ["tree_node", "problem_attempt", "slide", "slide_link", "test", "test_task", "tooltip", "task_card", "answer_count", "conversion"]

_DELETERS: dict[str, Any] = {}
_STAGED_IN_REQUEST: ContextVar[list | None] = ContextVar("staged_in_request", default=None)


def track_request() -> list:
    staged: list = []
    _STAGED_IN_REQUEST.set(staged)
    return staged


def register_deleter(kind: str, handler) -> None:
    _DELETERS[kind] = handler

CURRENT_VERSION = 1
PENDING_COUNT = 0


def content_view(request: Request, user: User = Depends(current_active_user)) -> str:
    if user.role != "teacher":
        return "public"
    if request.headers.get("x-content-view") == "draft":
        return "draft"
    return "live"


async def refresh_pending_count(conn: asyncpg.Connection) -> int:
    global PENDING_COUNT
    value = await conn.fetchval(
        "SELECT count(DISTINCT COALESCE(group_key, 'r' || id)) FROM content_revisions WHERE state = 'draft'"
    )
    PENDING_COUNT = int(value or 0)
    return PENDING_COUNT


async def current_version(conn: asyncpg.Connection) -> int:
    global CURRENT_VERSION
    value = await conn.fetchval("SELECT version FROM content_version WHERE lock")
    CURRENT_VERSION = int(value or 1)
    return CURRENT_VERSION


async def bump_version(conn: asyncpg.Connection) -> int:
    global CURRENT_VERSION
    value = await conn.fetchval(
        "UPDATE content_version SET version = version + 1 WHERE lock RETURNING version"
    )
    CURRENT_VERSION = int(value or 1)
    return CURRENT_VERSION


async def open_changeset(conn: asyncpg.Connection, author_id: int | None = None) -> int:
    existing = await conn.fetchval(
        "SELECT id FROM content_changesets WHERE status = 'open' ORDER BY id LIMIT 1"
    )
    if existing is not None:
        return existing
    return await conn.fetchval(
        "INSERT INTO content_changesets (status, author_id) VALUES ('open', $1) RETURNING id",
        author_id,
    )


async def live_payload(conn: asyncpg.Connection, kind: str, entity_id: int) -> dict | None:
    table, columns = LIVE_TARGETS[kind]
    selected = ", ".join(sorted(set(columns.values())))
    row = await conn.fetchrow(f"SELECT {selected} FROM {table} WHERE id = $1", entity_id)
    if row is None:
        return None
    return {key: row[column] for key, column in columns.items()}


async def stage(
    conn: asyncpg.Connection,
    kind: str,
    entity_id: int,
    payload: dict,
    *,
    author_id: int | None = None,
    op: str = "edit",
    label: str | None = None,
    group_key: str | None = None,
) -> int | None:
    if kind not in LIVE_TARGETS:
        raise HTTPException(status_code=400, detail="Неизвестный тип содержимого")

    if op == "edit":
        live = await live_payload(conn, kind, entity_id)
        existing = await conn.fetchval(
            "SELECT op FROM content_revisions WHERE entity_kind = $1 AND entity_id = $2 AND state = 'draft'",
            kind, entity_id,
        )
        if (
            existing is None
            and live is not None
            and all(live.get(key) == value for key, value in payload.items())
        ):
            return None

    changeset_id = await open_changeset(conn, author_id)
    revision_id = await conn.fetchval(
        """
        INSERT INTO content_revisions (entity_kind, entity_id, op, payload, state, changeset_id, author_id, label, group_key)
        VALUES ($1, $2, $3, $4, 'draft', $5, $6, $7, $8)
        ON CONFLICT (entity_kind, entity_id) WHERE state = 'draft'
        DO UPDATE SET payload = content_revisions.payload || EXCLUDED.payload,
                      op = CASE
                               WHEN EXCLUDED.op = 'delete' THEN 'delete'
                               WHEN content_revisions.op = 'create' THEN 'create'
                               ELSE EXCLUDED.op
                           END,
                      label = COALESCE(content_revisions.label, EXCLUDED.label),
                      group_key = COALESCE(EXCLUDED.group_key, content_revisions.group_key),
                      changeset_id = EXCLUDED.changeset_id,
                      updated_at = now()
        RETURNING id
        """,
        kind, entity_id, op, payload, changeset_id, author_id, label, group_key,
    )
    await refresh_pending_count(conn)
    staged = _STAGED_IN_REQUEST.get()
    if staged is not None:
        staged.append(kind)
    return revision_id


async def stage_field(
    conn: asyncpg.Connection,
    kind: str,
    entity_id: int,
    key: str,
    value: Any,
    *,
    author_id: int | None = None,
) -> bool:
    live = await live_payload(conn, kind, entity_id)
    revision = (await pending(conn, kind, [entity_id])).get(entity_id)
    staged = (revision or {}).get("payload") or {}
    if value == staged.get(key, (live or {}).get(key)):
        return False
    if (
        live is not None
        and value == live.get(key)
        and revision is not None
        and revision["state"] == "draft"
        and revision["op"] == "edit"
    ):
        await drop_keys(conn, kind, entity_id, [key])
        return True
    await stage(conn, kind, entity_id, {key: value}, author_id=author_id)
    return True


async def set_pending_subkey(
    conn: asyncpg.Connection, kind: str, entity_id: int, key: str, subkey: str, value: Any
) -> None:
    """Правка, которая идёт мимо черновиков, переписывается и в них — иначе публикация вернула бы старое."""
    rows = await conn.fetch(
        """
        SELECT id, payload FROM content_revisions
        WHERE entity_kind = $1 AND entity_id = $2 AND state IN ('draft', 'scheduled')
        """,
        kind, entity_id,
    )
    for row in rows:
        payload = row["payload"] or {}
        nested = payload.get(key)
        if not isinstance(nested, dict):
            continue
        await conn.execute(
            "UPDATE content_revisions SET payload = $2 WHERE id = $1",
            row["id"], {**payload, key: {**nested, subkey: value}},
        )


async def drop_keys(conn: asyncpg.Connection, kind: str, entity_id: int, keys: list[str]) -> None:
    row = await conn.fetchrow(
        "SELECT id, op, payload FROM content_revisions WHERE entity_kind = $1 AND entity_id = $2 AND state = 'draft'",
        kind, entity_id,
    )
    if row is None or row["op"] != "edit":
        return
    payload = {k: v for k, v in (row["payload"] or {}).items() if k not in keys}
    if payload:
        await conn.execute(
            "UPDATE content_revisions SET payload = $2, updated_at = now() WHERE id = $1",
            row["id"], payload,
        )
    else:
        await conn.execute("DELETE FROM content_revisions WHERE id = $1", row["id"])
    await refresh_pending_count(conn)


async def discard_entity(conn: asyncpg.Connection, kind: str, entity_id: int) -> None:
    await conn.execute(
        "DELETE FROM content_revisions WHERE entity_kind = $1 AND entity_id = $2 AND state = 'draft'",
        kind, entity_id,
    )
    await refresh_pending_count(conn)


async def forget_entities(conn: asyncpg.Connection, kind: str, ids: Iterable[int]) -> None:
    id_list = [int(i) for i in ids]
    if not id_list:
        return
    await conn.execute(
        "DELETE FROM content_revisions WHERE entity_kind = $1 AND entity_id = ANY($2::int[])",
        kind, id_list,
    )
    await refresh_pending_count(conn)


async def pending(conn: asyncpg.Connection, kind: str, ids: Iterable[int]) -> dict[int, dict]:
    id_list = [int(i) for i in ids]
    if not id_list:
        return {}
    rows = await conn.fetch(
        """
        SELECT id, entity_id, op, payload, state FROM content_revisions
        WHERE entity_kind = $1 AND entity_id = ANY($2::int[])
          AND state IN ('draft', 'scheduled')
        ORDER BY CASE WHEN state = 'draft' THEN 0 ELSE 1 END
        """,
        kind, id_list,
    )
    result: dict[int, dict] = {}
    for row in rows:
        result.setdefault(row["entity_id"], dict(row))
    return result


async def pending_ops(conn: asyncpg.Connection, kind: str) -> dict[int, dict]:
    rows = await conn.fetch(
        """
        SELECT entity_id, op, payload FROM content_revisions
        WHERE entity_kind = $1 AND state IN ('draft', 'scheduled')
        """,
        kind,
    )
    return {row["entity_id"]: {"op": row["op"], "payload": row["payload"] or {}} for row in rows}


async def overlay(
    conn: asyncpg.Connection,
    kind: str,
    rows: Iterable[Any],
    view: str,
    *,
    id_field: str = "id",
) -> list[dict]:
    result = [dict(row) for row in rows]
    if view != "draft" or not result:
        return result

    _, columns = LIVE_TARGETS[kind]
    drafts = await pending(conn, kind, [row[id_field] for row in result])
    merged = []
    for row in result:
        draft = drafts.get(row[id_field])
        row["hasDraft"] = draft is not None
        if draft is None:
            merged.append(row)
            continue
        if draft["op"] == "delete":
            continue
        payload = draft["payload"] or {}
        for key, column in columns.items():
            if key in payload and column in row:
                row[column] = payload[key]
        merged.append(row)
    if kind == "tree_node" and "parent_id" in result[0]:
        removed = {row[id_field] for row in result if (drafts.get(row[id_field]) or {}).get("op") == "delete"}
        while removed:
            orphans = {row[id_field] for row in merged if row["parent_id"] in removed}
            merged = [row for row in merged if row[id_field] not in orphans]
            removed = orphans
    return merged


async def mark_drafts(
    conn: asyncpg.Connection,
    kind: str,
    rows: Iterable[Any],
    view: str,
    *,
    id_field: str = "id",
) -> list[dict]:
    result = [dict(row) for row in rows]
    if view != "live" or not result:
        return result
    flagged = await pending_ops(conn, kind)
    for row in result:
        draft = flagged.get(row[id_field])
        row["hasDraft"] = draft is not None
        row["pendingDelete"] = draft is not None and draft["op"] == "delete"
        row["pendingCreate"] = draft is not None and draft["op"] == "create"
        row["pendingReveal"] = draft is not None and draft["payload"].get("hidden") is False
    return result


async def _apply_revision(conn: asyncpg.Connection, revision: dict) -> bool:
    kind = revision["entity_kind"]
    entity_id = revision["entity_id"]
    table, columns = LIVE_TARGETS[kind]
    payload = revision["payload"] or {}

    if revision["op"] == "delete":
        handler = _DELETERS.get(kind)
        if handler is None:
            return False
        return bool(await handler(conn, entity_id))

    assignments = []
    values: list[Any] = []
    for key, column in columns.items():
        if key not in payload:
            continue
        values.append(payload[key])
        assignments.append(f"{column} = ${len(values)}")
    if not assignments:
        return False

    values.append(entity_id)
    status = await conn.execute(
        f"UPDATE {table} SET {', '.join(assignments)} WHERE id = ${len(values)}",
        *values,
    )
    if status.split()[-1] == "0":
        return False

    if kind == "task_card" and "title" in payload:
        card_id = await conn.fetchval("SELECT task_id FROM task_cards WHERE id = $1", entity_id)
        try:
            position = int(str(card_id).split("-")[0])
        except (TypeError, ValueError):
            position = None
        if position is not None:
            await conn.execute(
                "UPDATE task_tree SET title = $1 WHERE parent_id IS NULL AND position = $2",
                payload["title"], position,
            )
    return True


async def publish(
    conn: asyncpg.Connection,
    revision_ids: list[int],
    *,
    author_id: int | None = None,
    title: str | None = None,
    states: tuple[str, ...] = ("draft",),
) -> dict:
    if not revision_ids:
        raise HTTPException(status_code=400, detail="Не выбрано ни одного изменения")

    revisions = await conn.fetch(
        """
        SELECT id, entity_kind, entity_id, op, payload FROM content_revisions
        WHERE state = ANY($2::text[]) AND (
            id = ANY($1::int[])
            OR group_key IN (
                SELECT group_key FROM content_revisions
                WHERE id = ANY($1::int[]) AND group_key IS NOT NULL
            )
        )
        """,
        revision_ids, list(states),
    )
    if not revisions:
        raise HTTPException(status_code=404, detail="Изменения не найдены")

    ordered = sorted(
        (dict(row) for row in revisions),
        key=lambda row: KIND_ORDER.index(row["entity_kind"]) if row["entity_kind"] in KIND_ORDER else 99,
    )

    changeset_id = await conn.fetchval(
        """
        INSERT INTO content_changesets (status, title, author_id, published_at)
        VALUES ('published', $1, $2, now()) RETURNING id
        """,
        title, author_id,
    )

    applied = 0
    for revision in ordered:
        ok = await _apply_revision(conn, revision)
        if not ok:
            await conn.execute("DELETE FROM content_revisions WHERE id = $1", revision["id"])
            continue
        await conn.execute(
            """
            UPDATE content_revisions SET state = 'superseded', live_until = now()
            WHERE entity_kind = $1 AND entity_id = $2 AND state = 'live'
            """,
            revision["entity_kind"], revision["entity_id"],
        )
        await conn.execute(
            """
            UPDATE content_revisions
            SET state = 'live', live_from = now(), changeset_id = $2
            WHERE id = $1
            """,
            revision["id"], changeset_id,
        )
        applied += 1

    version = await bump_version(conn)
    await refresh_pending_count(conn)
    return {"changesetId": changeset_id, "applied": applied, "version": version}


async def live_revision_id(conn: asyncpg.Connection, kind: str, entity_id: int) -> int | None:
    return await conn.fetchval(
        "SELECT id FROM content_revisions WHERE entity_kind = $1 AND entity_id = $2 AND state = 'live'",
        kind, entity_id,
    )


async def draft_payloads(conn: asyncpg.Connection, kind: str) -> list[dict]:
    rows = await conn.fetch(
        "SELECT payload FROM content_revisions WHERE entity_kind = $1 AND state = 'draft'",
        kind,
    )
    return [row["payload"] or {} for row in rows]


async def resolve(
    conn: asyncpg.Connection,
    kind: str,
    rows: Iterable[Any],
    view: str,
    *,
    id_field: str = "id",
    sort_by: tuple[str, ...] | None = None,
) -> list[dict]:
    if view == "draft":
        result = await overlay(conn, kind, rows, view, id_field=id_field)
        if sort_by:
            result.sort(key=lambda row: tuple(row[field] for field in sort_by))
        return result
    return await mark_drafts(conn, kind, rows, view, id_field=id_field)


async def draft_tree(conn: asyncpg.Connection, rows: Iterable[Any]) -> list[dict]:
    resolved = await overlay(conn, "tree_node", rows, "draft")
    resolved.sort(key=lambda row: (row["position"], row["id"]))
    return resolved


async def stage_order(
    conn: asyncpg.Connection,
    kind: str,
    fallback_group: str,
    rows: list[tuple[int, dict]],
    *,
    author_id: int | None = None,
    label: str | None = None,
) -> str:
    ids = [entity_id for entity_id, _ in rows]
    existing = await conn.fetchval(
        """
        SELECT group_key FROM content_revisions
        WHERE entity_kind = $1 AND entity_id = ANY($2::int[])
          AND state = 'draft' AND group_key IS NOT NULL
        ORDER BY id LIMIT 1
        """,
        kind, ids,
    )
    group = existing or fallback_group
    for entity_id, patch in rows:
        await stage(
            conn, kind, entity_id, patch,
            author_id=author_id, group_key=group, label=label,
        )
    return group
