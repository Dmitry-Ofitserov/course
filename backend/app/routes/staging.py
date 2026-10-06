import asyncio
from datetime import datetime, timezone
from typing import List, Optional

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from .. import staging, scoring
from ..condition_files import VARIATION_LETTERS
from .lessons import _tree_index
from .tasks import _remap_lesson_tasks

router = APIRouter(prefix="/api/staging", tags=["staging"])

KIND_TITLES = {
    "tree_node": "Узел",
    "problem_attempt": "Попытка",
    "slide": "Слайд",
    "slide_link": "Порядок слайдов",
    "test": "Вариант",
    "test_task": "Задание варианта",
    "tooltip": "Подсказка",
    "answer_count": "Ответы",
    "conversion": "Перевод баллов",
}

OP_TITLES = {"edit": "изменено", "create": "создано", "delete": "удалено"}


class RevisionSelection(BaseModel):
    revision_ids: List[int]
    title: Optional[str] = None


class ScheduleRequest(BaseModel):
    revision_ids: List[int]
    at: datetime
    title: Optional[str] = None


def _letter(index: int) -> str:
    return VARIATION_LETTERS[index] if index < len(VARIATION_LETTERS) else str(index + 1)


async def _draft_coords(conn: asyncpg.Connection) -> dict:
    nodes = await staging.overlay(
        conn, "tree_node",
        await conn.fetch("SELECT id, parent_id, title, position, is_hidden FROM task_tree"),
        "draft",
    )
    children: dict = {}
    for node in nodes:
        children.setdefault(node["parent_id"], []).append(node)
    for group in children.values():
        group.sort(key=lambda n: (n["position"], n["id"]))

    coords: dict = {}
    letters: dict = {}
    variation_of: dict = {}
    titles = {node["id"]: node["title"] for node in nodes}

    for task in children.get(None, []):
        seen = 0
        for variation in children.get(task["id"], []):
            letter = None
            if not variation["is_hidden"]:
                letter = _letter(seen)
                seen += 1
            letters[variation["id"]] = (task["position"], letter)
            level, is_control = 1, False
            buckets: dict = {}
            for problem in children.get(variation["id"], []):
                title = problem["title"]
                if title:
                    if title.startswith("lvl"):
                        level, is_control = int(title[3]), False
                    elif title == "control":
                        is_control = True
                variation_of[problem["id"]] = variation["id"]
                if problem["is_hidden"]:
                    continue
                bucket = buckets.setdefault(level, {"problems": [], "controls": []})
                bucket["controls" if is_control else "problems"].append(problem["id"])
            for lvl, bucket in buckets.items():
                for number, pid in enumerate(bucket["problems"] + bucket["controls"], start=1):
                    coords[pid] = (task["position"], variation["position"], lvl, number)

    attempts = await staging.overlay(
        conn, "problem_attempt",
        await conn.fetch("SELECT id, task_tree_id, position, is_hidden FROM problem_variations"),
        "draft",
    )
    attempts.sort(key=lambda row: (row["task_tree_id"], row["position"], row["id"]))
    attempt_number: dict = {}
    problem_of: dict = {}
    dense: dict = {}
    for attempt in attempts:
        problem_of[attempt["id"]] = attempt["task_tree_id"]
        if attempt["is_hidden"]:
            continue
        dense[attempt["task_tree_id"]] = dense.get(attempt["task_tree_id"], 0) + 1
        attempt_number[attempt["id"]] = dense[attempt["task_tree_id"]]

    return {
        "coords": coords,
        "letters": letters,
        "variation_of": variation_of,
        "titles": titles,
        "attempt_number": attempt_number,
        "problem_of": problem_of,
    }


def _problem_name(index: dict, problem_id: int) -> tuple[str, str, dict] | None:
    coord = index["coords"].get(problem_id)
    variation_id = index["variation_of"].get(problem_id)
    if coord is None or variation_id is None:
        return None
    task, variation, level, number = coord
    _, letter = index["letters"].get(variation_id, (task, None))
    if letter is None:
        return None
    group = f"{task}.{letter}"
    title = index["titles"].get(variation_id)
    if title:
        group = f"{group} — {title}"
    target = {
        "kind": "problem",
        "task": task,
        "variation": variation,
        "level": level,
        "number": number,
    }
    return f"{task}.{letter}.{level}.{number}", group, target


async def _describe(conn: asyncpg.Connection, rows: List[dict]) -> List[dict]:
    by_kind: dict = {}
    for row in rows:
        by_kind.setdefault(row["entity_kind"], []).append(row["entity_id"])

    index = await _draft_coords(conn) if (by_kind.get("tree_node") or by_kind.get("problem_attempt")) else None

    node_depth = {}
    if by_kind.get("tree_node"):
        node_rows = await conn.fetch(
            """
            SELECT n.id, n.parent_id, n.position, p.parent_id AS grandparent,
                   p.position AS parent_position
            FROM task_tree n LEFT JOIN task_tree p ON p.id = n.parent_id
            WHERE n.id = ANY($1::int[])
            """,
            by_kind["tree_node"],
        )
        node_depth = {r["id"]: dict(r) for r in node_rows}

    slide_info = {}
    if by_kind.get("slide"):
        slide_rows = await conn.fetch(
            """
            SELECT DISTINCT ON (s.id) s.id, COALESCE(l.task_id, 0) AS task_id, COALESCE(l.position, 0) AS position
            FROM theory_slides s LEFT JOIN theory_slide_tasks l ON l.slide_id = s.id
            WHERE s.id = ANY($1::int[])
            ORDER BY s.id, l.task_id
            """,
            by_kind["slide"],
        )
        slide_info = {r["id"]: (r["task_id"], r["position"]) for r in slide_rows}

    link_info = {}
    if by_kind.get("slide_link"):
        link_rows = await conn.fetch(
            "SELECT id, task_id, position FROM theory_slide_tasks WHERE id = ANY($1::int[])",
            by_kind["slide_link"],
        )
        link_info = {r["id"]: (r["task_id"], r["position"]) for r in link_rows}

    test_titles = {}
    if by_kind.get("test"):
        test_rows = await conn.fetch(
            "SELECT id, title FROM tests WHERE id = ANY($1::int[])", by_kind["test"]
        )
        test_titles = {r["id"]: r["title"] for r in test_rows}

    test_task_info = {}
    if by_kind.get("test_task"):
        tt_rows = await conn.fetch(
            """
            SELECT tt.id, tt.task_number, COALESCE(tt.exam_number, tt.task_number) AS exam_number, tt.test_id, t.title
            FROM test_tasks tt JOIN tests t ON t.id = tt.test_id
            WHERE tt.id = ANY($1::int[])
            """,
            by_kind["test_task"],
        )
        test_task_info = {r["id"]: dict(r) for r in tt_rows}

    tooltip_info = {}
    if by_kind.get("tooltip"):
        tip_rows = await conn.fetch(
            "SELECT id, subject_type, subject_key FROM info_tooltips WHERE id = ANY($1::int[])",
            by_kind["tooltip"],
        )
        tooltip_info = {r["id"]: (r["subject_type"], r["subject_key"]) for r in tip_rows}

    card_info = {}
    if by_kind.get("task_card"):
        card_rows = await conn.fetch(
            "SELECT id, task_id, title FROM task_cards WHERE id = ANY($1::int[])",
            by_kind["task_card"],
        )
        card_info = {r["id"]: dict(r) for r in card_rows}

    described = []
    for row in rows:
        kind = row["entity_kind"]
        entity_id = row["entity_id"]
        label = f"{KIND_TITLES.get(kind, kind)} #{entity_id}"
        group = KIND_TITLES.get(kind, kind)
        sort = (900, entity_id, 0, 0, 0)
        target = None

        if kind == "problem_attempt" and index is not None:
            problem_id = index["problem_of"].get(entity_id)
            named = _problem_name(index, problem_id) if problem_id else None
            number = index["attempt_number"].get(entity_id)
            if named:
                base, group, target = named
                label = f"{base}.{number}" if number else f"{base}.x"
                target = {**target, "attempt": number or 1}
                sort = (target["task"], target["variation"], target["level"], target["number"], number or 0)

        elif kind == "tree_node" and entity_id in node_depth and index is not None:
            info = node_depth[entity_id]
            if info["parent_id"] is None:
                label = f"{info['position']} — {index['titles'].get(entity_id) or '—'}"
                group = "Задания"
                sort = (0, info["position"], 0, 0, 0)
                target = {"kind": "task", "task": info["position"]}
            elif info["grandparent"] is None:
                task, letter = index["letters"].get(entity_id, (info["parent_position"], None))
                title = index["titles"].get(entity_id) or ""
                label = f"{task}.{letter}" if letter else f"{task}.—"
                if title:
                    label = f"{label} — {title}"
                group = "Вариации"
                sort = (task or 0, info["position"], 0, 0, 0)
                target = {
                    "kind": "variation",
                    "task": task,
                    "variation": info["position"],
                    "level": 1,
                }
            else:
                named = _problem_name(index, entity_id)
                if named:
                    label, group, target = named
                    sort = (target["task"], target["variation"], target["level"], target["number"], 0)

        elif kind == "task_card" and entity_id in card_info:
            info = card_info[entity_id]
            label = f"{info['task_id']} — {(row.get('payload') or {}).get('title') or info['title']}"
            group = "Задания"
            sort = (0, entity_id, 0, 0, 0)
            target = {"kind": "card", "taskId": info["task_id"]}

        elif (kind == "slide" and entity_id in slide_info) or (kind == "slide_link" and entity_id in link_info):
            task_id, position = (slide_info if kind == "slide" else link_info)[entity_id]
            label = f"Базовая теория {position}" if task_id == 0 else f"Теория {task_id}.{position}"
            group = "Теория"
            sort = (500, task_id, position, 0, 0)
            target = {"kind": "theory", "task": task_id}

        elif kind == "test" and entity_id in test_titles:
            label = test_titles[entity_id] or f"#{entity_id}"
            group = "Варианты"
            sort = (600, entity_id, 0, 0, 0)
            target = {"kind": "test", "testId": entity_id}

        elif kind == "test_task" and entity_id in test_task_info:
            info = test_task_info[entity_id]
            label = f"№{info['exam_number']}"
            group = info["title"] or "Варианты"
            sort = (600, info["test_id"], info["task_number"], 0, 0)
            target = {"kind": "test", "testId": info["test_id"], "number": info["task_number"]}

        elif kind == "tooltip" and entity_id in tooltip_info:
            subject_type, subject_key = tooltip_info[entity_id]
            label = f"{subject_type}: {subject_key}"
            group = "Подсказки"
            sort = (700, entity_id, 0, 0, 0)
            target = {"kind": "tooltip", "subjectType": subject_type, "subjectKey": subject_key}

        elif kind == "conversion":
            secondary = (row.get("payload") or {}).get("secondary")
            label = f"{entity_id} п. → {secondary} в."
            group = "Перевод баллов"
            sort = (660, entity_id, 0, 0, 0)
            target = {"kind": "conversion"}

        elif kind == "answer_count":
            answers = (row.get("payload") or {}).get("answers")
            if answers == 1:
                shape = "одно поле"
            elif isinstance(answers, int):
                shape = f"таблица, {(answers + 1) // 2} стр."
            else:
                shape = "—"
            label = f"Задание {entity_id}: {shape}"
            group = "Ответы"
            sort = (650, entity_id, 0, 0, 0)
            target = {"kind": "answers"}

        described.append({
            "id": row["id"],
            "ids": [row["id"]],
            "groupKey": row.get("group_key"),
            "customLabel": row.get("label"),
            "kind": kind,
            "entityId": entity_id,
            "op": row["op"],
            "opTitle": OP_TITLES.get(row["op"], row["op"]),
            "label": label,
            "group": group,
            "target": target,
            "sort": list(sort),
            "createdAt": row["created_at"].isoformat() if row["created_at"] else None,
            "updatedAt": row["updated_at"].isoformat() if row["updated_at"] else None,
        })

    described.sort(key=lambda item: (item["group"], item["sort"]))
    return described


def _collapse(changes: List[dict]) -> List[dict]:
    collapsed: List[dict] = []
    by_group: dict = {}
    for change in changes:
        key = change.get("groupKey")
        if not key:
            collapsed.append(change)
            continue
        if key not in by_group:
            head = dict(change)
            by_group[key] = head
            collapsed.append(head)
        else:
            head = by_group[key]
            head["ids"] = head["ids"] + change["ids"]
            head["sort"] = min(head["sort"], change["sort"])
            if head.get("target") is None and change.get("target") is not None:
                head["target"] = change["target"]
    for head in by_group.values():
        count = len(head["ids"])
        if count > 1:
            head["label"] = f"{head['label']} +{count - 1}"
    collapsed.sort(key=lambda item: (item["group"], item["sort"]))
    return collapsed


@router.get("/pending")
async def list_pending(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    rows = await conn.fetch(
        """
        SELECT id, entity_kind, entity_id, op, created_at, updated_at, group_key, label, payload
        FROM content_revisions WHERE state = 'draft' ORDER BY updated_at DESC
        """
    )
    changes = _collapse(await _describe(conn, [dict(row) for row in rows]))

    groups: dict = {}
    for change in changes:
        groups.setdefault(change["group"], []).append(change)

    return {
        "count": len(changes),
        "version": await staging.current_version(conn),
        "groups": [
            {"title": title, "changes": items}
            for title, items in sorted(groups.items(), key=lambda pair: pair[1][0]["sort"])
        ],
    }


@router.get("/version")
async def get_version(
    conn: asyncpg.Connection = Depends(get_db),
    teacher: User = Depends(current_teacher),
):
    return {"version": await staging.current_version(conn)}


@router.post("/publish")
async def publish_changes(
    payload: RevisionSelection,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    from .problems import _referenced_files, _referenced_condition_files, _is_referenced_anywhere, _delete_solution_file

    attempt_rows = await conn.fetch(
        """
        SELECT r.entity_id, pv.content
        FROM content_revisions r JOIN problem_variations pv ON pv.id = r.entity_id
        WHERE r.id = ANY($1::int[]) AND r.state = 'draft' AND r.entity_kind = 'problem_attempt'
        """,
        payload.revision_ids,
    )
    before = {row["entity_id"]: row["content"] for row in attempt_rows}

    _, before_by_coords = await _tree_index(conn)
    coordinate_pairs = [
        (row["task"], row["variation"])
        for row in await conn.fetch("SELECT DISTINCT task, variation FROM lesson_tasks")
    ]

    async with conn.transaction():
        result = await staging.publish(
            conn, payload.revision_ids, author_id=teacher.id, title=payload.title
        )
        for task, variation in coordinate_pairs:
            await _remap_lesson_tasks(conn, task, variation, before_by_coords)
    await scoring.load_conversion(conn)

    for entity_id, old_content in before.items():
        new_content = await conn.fetchval(
            "SELECT content FROM problem_variations WHERE id = $1", entity_id
        )
        old_analytical, old_spreadsheet = _referenced_files(old_content or {})
        new_analytical, new_spreadsheet = _referenced_files(new_content or {})
        old_condition = _referenced_condition_files(old_content or {})
        new_condition = _referenced_condition_files(new_content or {})
        for solution_type, orphans in (
            ("analytical", old_analytical - new_analytical),
            ("spreadsheet", old_spreadsheet - new_spreadsheet),
            ("condition", old_condition - new_condition),
        ):
            for name in orphans:
                if not await _is_referenced_anywhere(conn, name, entity_id):
                    _delete_solution_file(solution_type, name)

    return result


@router.get("/scheduled")
async def list_scheduled(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    changesets = await conn.fetch(
        """
        SELECT id, title, scheduled_at FROM content_changesets
        WHERE status = 'scheduled' ORDER BY scheduled_at
        """
    )
    result = []
    for changeset in changesets:
        rows = await conn.fetch(
            """
            SELECT id, entity_kind, entity_id, op, created_at, updated_at, group_key, label, payload
            FROM content_revisions WHERE changeset_id = $1 AND state = 'scheduled'
            """,
            changeset["id"],
        )
        result.append({
            "id": changeset["id"],
            "title": changeset["title"],
            "at": changeset["scheduled_at"].isoformat() if changeset["scheduled_at"] else None,
            "changes": _collapse(await _describe(conn, [dict(row) for row in rows])),
        })
    return {"scheduled": result}


@router.post("/schedule")
async def schedule_changes(
    payload: ScheduleRequest,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if not payload.revision_ids:
        raise HTTPException(status_code=400, detail="Не выбрано ни одного изменения")
    moment = payload.at if payload.at.tzinfo else payload.at.replace(tzinfo=timezone.utc)
    if moment <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Время публикации должно быть в будущем")

    async with conn.transaction():
        changeset_id = await conn.fetchval(
            """
            INSERT INTO content_changesets (status, title, author_id, scheduled_at)
            VALUES ('scheduled', $1, $2, $3) RETURNING id
            """,
            payload.title, teacher.id, moment,
        )
        moved = await conn.fetch(
            """
            UPDATE content_revisions SET state = 'scheduled', changeset_id = $2
            WHERE state = 'draft' AND (
                id = ANY($1::int[])
                OR group_key IN (
                    SELECT group_key FROM content_revisions
                    WHERE id = ANY($1::int[]) AND group_key IS NOT NULL
                )
            )
            RETURNING id
            """,
            payload.revision_ids, changeset_id,
        )
        if not moved:
            raise HTTPException(status_code=404, detail="Изменения не найдены")
    await staging.refresh_pending_count(conn)
    return {"changesetId": changeset_id, "scheduled": len(moved), "at": moment.isoformat()}


@router.delete("/scheduled/{changeset_id}")
async def cancel_scheduled(
    changeset_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    async with conn.transaction():
        status = await conn.fetchval(
            "SELECT status FROM content_changesets WHERE id = $1", changeset_id
        )
        if status != "scheduled":
            raise HTTPException(status_code=404, detail="Запланированная публикация не найдена")
        open_id = await staging.open_changeset(conn, teacher.id)
        await conn.execute(
            "UPDATE content_revisions SET state = 'draft', changeset_id = $2 WHERE changeset_id = $1 AND state = 'scheduled'",
            changeset_id, open_id,
        )
        await conn.execute(
            "UPDATE content_changesets SET status = 'discarded' WHERE id = $1", changeset_id
        )
    await staging.refresh_pending_count(conn)
    return {"status": "ok"}


@router.get("/upcoming")
async def upcoming_publish(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    moment = await conn.fetchval(
        """
        SELECT scheduled_at FROM content_changesets
        WHERE status = 'scheduled' AND scheduled_at IS NOT NULL
        ORDER BY scheduled_at LIMIT 1
        """
    )
    return {"at": moment.isoformat() if moment else None}


@router.post("/discard")
async def discard_changes(
    payload: RevisionSelection,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if not payload.revision_ids:
        raise HTTPException(status_code=400, detail="Не выбрано ни одного изменения")
    await conn.execute(
        "DELETE FROM content_revisions WHERE id = ANY($1::int[]) AND state = 'draft'",
        payload.revision_ids,
    )
    await staging.refresh_pending_count(conn)
    return {"status": "ok", "version": await staging.current_version(conn)}


SCHEDULER_INTERVAL_SECONDS = 30


async def _publish_due(conn: asyncpg.Connection) -> None:
    due = await conn.fetch(
        """
        SELECT id FROM content_changesets
        WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= now()
        ORDER BY scheduled_at
        """
    )
    for changeset in due:
        revision_ids = [
            row["id"] for row in await conn.fetch(
                "SELECT id FROM content_revisions WHERE changeset_id = $1 AND state = 'scheduled'",
                changeset["id"],
            )
        ]
        _, before_by_coords = await _tree_index(conn)
        coordinate_pairs = [
            (row["task"], row["variation"])
            for row in await conn.fetch("SELECT DISTINCT task, variation FROM lesson_tasks")
        ]
        async with conn.transaction():
            if revision_ids:
                await staging.publish(
                    conn, revision_ids, title=None, states=("scheduled",)
                )
                for task, variation in coordinate_pairs:
                    await _remap_lesson_tasks(conn, task, variation, before_by_coords)
            await conn.execute(
                "UPDATE content_changesets SET status = 'published', published_at = now() WHERE id = $1",
                changeset["id"],
            )
        await scoring.load_conversion(conn)


async def scheduler_loop() -> None:
    from ..database import connection

    while True:
        try:
            await asyncio.sleep(SCHEDULER_INTERVAL_SECONDS)
            async with connection() as conn:
                await _publish_due(conn)
        except asyncio.CancelledError:
            raise
        except Exception:
            continue
