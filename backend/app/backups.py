import asyncio
import io
import json
import os
import re
import secrets
import shutil
import tarfile
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

import asyncpg

from fastapi import HTTPException

from . import notify, staging
from .security import child_dir

BACKUPS_DIR = Path(__file__).parent.parent / "backups"
UPLOADS_DIR = Path(__file__).parent.parent / "uploads"

FORMAT = 1
MOSCOW = timezone(timedelta(hours=3))
DAILY_HOUR = 4
KEEP = {"daily": 14, "pre_restore": 10}
KINDS = ("daily", "manual", "pre_restore", "uploaded")
ID_PATTERN = re.compile(r"^\d{8}-\d{6}-[a-z_]+-[0-9a-f]{6}$")
KEY_PATTERN = re.compile(r"^(home|topics|slide_groups|test_panels|settings|task:\d+(-\d+)?|theory:\d+|test:\d+|student:\d+)$")
MAX_UPLOAD_BYTES = 1024 * 1024 * 1024

SECTIONS = [
    ("tasks", "Задания"),
    ("home", "Главная"),
    ("theory", "Теория"),
    ("tests", "Тесты"),
    ("students", "Ученики"),
    ("settings", "Настройки"),
]
SECTION_OF = {
    "task": "tasks", "home": "home", "topics": "tasks", "slide_groups": "theory", "theory": "theory",
    "test_panels": "tests", "test": "tests", "student": "students", "settings": "settings",
}
RESTORE_RANK = {
    "topics": 0, "home": 1, "task": 2, "slide_groups": 3, "theory": 4,
    "test_panels": 5, "test": 6, "settings": 7, "student": 8,
}

CONTENT_UPLOADS = ["problem-files", "correct-solutions", "problems", "theory", "tooltips", "test-files", "guest-solutions"]
STUDENT_UPLOADS = ["test-solutions", "board"]
EXCLUDED_COLUMNS = {"users": {"last_location"}}
NO_UPDATE_COLUMNS = {"users": {"password"}}
DRAFT_KINDS = {
    "task_tree": "tree_node",
    "problem_variations": "problem_attempt",
    "theory_slides": "slide",
    "theory_slide_tasks": "slide_link",
    "tests": "test",
    "test_tasks": "test_task",
    "info_tooltips": "tooltip",
    "task_answer_counts": "answer_count",
    "score_conversion": "conversion",
}
KNOWN_TABLES = {
    "task_tree", "problem_variations", "topics_has_task_tree", "tags", "tags_has_task_tree", "task_cards", "info_tooltips",
    "task_groups", "topics", "slide_groups", "theory_slides", "theory_slide_tasks", "test_panels", "tests", "test_tasks",
    "users", "lessons", "lesson_tasks", "lesson_tests", "lesson_custom_problems", "student_goals", "user_progress",
    "user_solutions", "submission_log", "test_answers", "test_submissions", "test_user_solutions",
    "course_settings", "task_answer_counts", "score_conversion", "usage_sessions", "usage_hours",
    "interactive_lessons", "interactive_lesson_tags", "interactive_lesson_progress", "lesson_interactive_tasks",
}

LOCK = asyncio.Lock()


class BackupError(Exception):
    pass


@dataclass
class Entry:
    table: str
    where: str
    args: tuple = ()
    columns: list | None = None
    update_only: bool = False
    delete_first: bool = False
    keep: bool = False


SUBTREE = (
    "WITH RECURSIVE s AS (SELECT id FROM task_tree WHERE parent_id IS NULL AND position = $1 "
    "UNION ALL SELECT n.id FROM task_tree n JOIN s ON n.parent_id = s.id) SELECT id FROM s"
)
STUDENT_LESSONS = "SELECT id FROM lessons WHERE student_id = $1"
TASK_TOPICS = f"SELECT id FROM topics WHERE variation_id IN ({SUBTREE})"
TASK_TOPICS_2 = TASK_TOPICS.replace("$1", "$2")
LEGACY_KEYS = {"topics"}


def card_position(card: str) -> int:
    return int(card.split("-")[0])


def section_of(key: str) -> str:
    return SECTION_OF[key.split(":")[0]]


def entries_for(key: str) -> list[Entry]:
    kind, _, arg = key.partition(":")
    if kind == "task":
        position = card_position(arg)
        return [
            Entry("task_tree", f"id IN ({SUBTREE})", (position,)),
            Entry("problem_variations", f"task_tree_id IN ({SUBTREE})", (position,)),
            Entry("topics", f"variation_id IN ({SUBTREE})", (position,)),
            Entry("tags", f"topic_id IN ({TASK_TOPICS})", (position,)),
            Entry("topics_has_task_tree", f"task_tree_id IN ({SUBTREE})", (position,)),
            Entry("tags_has_task_tree", f"task_tree_id IN ({SUBTREE})", (position,)),
            Entry("interactive_lessons", f"variation_id IN ({SUBTREE})", (position,)),
            Entry("interactive_lesson_tags", f"lesson_id IN (SELECT id FROM interactive_lessons WHERE variation_id IN ({SUBTREE}))", (position,)),
            Entry("task_cards", "task_id = $1", (arg,), columns=["task_id", "title"], update_only=True),
            Entry(
                "info_tooltips",
                "(subject_type = 'task' AND subject_key = $1) OR (subject_type = 'variation' AND subject_key IN "
                "(SELECT v.id::text FROM task_tree v JOIN task_tree r ON r.id = v.parent_id "
                "WHERE r.parent_id IS NULL AND r.position = $2)) "
                f"OR (subject_type = 'topic' AND subject_key IN (SELECT id::text FROM ({TASK_TOPICS_2}) t)) "
                f"OR (subject_type = 'tag' AND subject_key IN (SELECT id::text FROM tags WHERE topic_id IN ({TASK_TOPICS_2})))",
                (arg, position),
                delete_first=True,
            ),
        ]
    if kind == "home":
        return [
            Entry("task_groups", "TRUE"),
            Entry("task_cards", "TRUE", columns=["task_id", "group_id", "position"], update_only=True),
            Entry("info_tooltips", "subject_type = 'group'", delete_first=True),
        ]
    if kind == "topics":
        return [Entry("topics", "FALSE"), Entry("info_tooltips", "FALSE")]
    if kind == "slide_groups":
        return [Entry("slide_groups", "TRUE")]
    if kind == "theory":
        task = int(arg)
        return [
            Entry("theory_slides", "id IN (SELECT slide_id FROM theory_slide_tasks WHERE task_id = $1)", (task,), keep=True),
            Entry("theory_slide_tasks", "task_id = $1", (task,)),
        ]
    if kind == "test_panels":
        return [Entry("test_panels", "TRUE")]
    if kind == "test":
        test_id = int(arg)
        return [
            Entry("tests", "id = $1", (test_id,)),
            Entry("test_tasks", "test_id = $1", (test_id,)),
        ]
    if kind == "student":
        student_id = int(arg)
        by_user = (student_id,)
        return [
            Entry("users", "id = $1 AND role = 'student'", by_user, keep=True),
            Entry("lessons", "student_id = $1", by_user),
            Entry("lesson_tasks", f"lesson_id IN ({STUDENT_LESSONS})", by_user),
            Entry("lesson_tests", f"lesson_id IN ({STUDENT_LESSONS})", by_user),
            Entry("lesson_custom_problems", f"lesson_id IN ({STUDENT_LESSONS})", by_user),
            Entry("lesson_interactive_tasks", f"lesson_id IN ({STUDENT_LESSONS})", by_user),
            Entry("student_goals", "student_id = $1", by_user),
            Entry("user_progress", "user_id = $1", by_user),
            Entry("user_solutions", "user_id = $1", by_user),
            Entry("submission_log", "user_id = $1", by_user),
            Entry("test_answers", "user_id = $1", by_user),
            Entry("test_submissions", "user_id = $1", by_user),
            Entry("test_user_solutions", "user_id = $1", by_user),
            Entry("interactive_lesson_progress", "user_id = $1", by_user),
            Entry("usage_sessions", "user_id = $1 AND guest_number IS NULL", by_user),
            Entry("usage_hours", "session_id IN (SELECT id FROM usage_sessions WHERE user_id = $1 AND guest_number IS NULL)", by_user),
        ]
    if kind == "settings":
        return [
            Entry("course_settings", "TRUE"),
            Entry("task_answer_counts", "TRUE", keep=True),
            Entry("score_conversion", "TRUE", keep=True),
        ]
    raise BackupError(f"Неизвестная часть копии: {key}")


@dataclass
class Schema:
    columns: dict
    pk: dict
    fks: list


_SCHEMA: Schema | None = None


async def schema(conn: asyncpg.Connection) -> Schema:
    global _SCHEMA
    if _SCHEMA is not None:
        return _SCHEMA
    columns: dict = {}
    for row in await conn.fetch(
        """
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' ORDER BY table_name, ordinal_position
        """
    ):
        columns.setdefault(row["table_name"], []).append(row["column_name"])
    pk: dict = {}
    fks: list = []
    for row in await conn.fetch(
        """
        SELECT c.contype::text AS contype, c.conrelid::regclass::text AS tbl, c.confrelid::regclass::text AS ref,
               c.confdeltype::text AS confdeltype,
               ARRAY(SELECT a.attname FROM unnest(c.conkey) WITH ORDINALITY k(n, i)
                     JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.n ORDER BY k.i) AS cols,
               ARRAY(SELECT a.attname FROM unnest(c.confkey) WITH ORDINALITY k(n, i)
                     JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.n ORDER BY k.i) AS ref_cols
        FROM pg_constraint c JOIN pg_namespace ns ON ns.oid = c.connamespace
        WHERE ns.nspname = 'public' AND c.contype IN ('p', 'f')
        """
    ):
        if row["contype"] == "p":
            pk[row["tbl"]] = list(row["cols"])
        elif len(row["cols"]) == 1:
            fks.append({
                "table": row["tbl"], "column": row["cols"][0], "ref": row["ref"],
                "ref_column": row["ref_cols"][0], "on_delete": row["confdeltype"],
            })
    _SCHEMA = Schema(columns=columns, pk=pk, fks=fks)
    return _SCHEMA


def _pk_key(sch: Schema, table: str, row: dict) -> str:
    return json.dumps([row.get(column) for column in sch.pk[table]], ensure_ascii=False)


async def _fetch_rows(conn: asyncpg.Connection, entry: Entry) -> list[dict]:
    rows = await conn.fetch(
        f"SELECT row_to_json(_row)::text AS data FROM {entry.table} _row WHERE {entry.where}",
        *entry.args,
    )
    excluded = EXCLUDED_COLUMNS.get(entry.table, set())
    result = []
    for row in rows:
        data = json.loads(row["data"])
        if entry.columns:
            data = {column: data[column] for column in entry.columns if column in data}
        else:
            for column in excluded:
                data.pop(column, None)
        result.append(data)
    return result


async def snapshot(conn: asyncpg.Connection, keys) -> dict:
    return {
        key: {entry.table: await _fetch_rows(conn, entry) for entry in entries_for(key)}
        for key in keys
    }


async def catalog(conn: asyncpg.Connection) -> list[dict]:
    items: dict = {section: [] for section, _ in SECTIONS}
    cards = sorted(
        await conn.fetch("SELECT task_id, title FROM task_cards"),
        key=lambda row: card_position(row["task_id"]),
    )
    for card in cards:
        items["tasks"].append({"key": f"task:{card['task_id']}", "title": f"{card['task_id']}. {card['title']}"})
    items["home"].append({"key": "home", "title": "Группы и расположение карточек"})
    items["theory"].append({"key": "slide_groups", "title": "Группы слайдов"})
    card_by_position = {card_position(card["task_id"]): card for card in cards}
    slide_tasks = {row["task_id"] for row in await conn.fetch("SELECT DISTINCT task_id FROM theory_slide_tasks")}
    for position in sorted(set(card_by_position) | slide_tasks):
        card = card_by_position.get(position)
        if position == 0:
            title = "Базовая теория"
        else:
            title = f"{card['task_id']}. {card['title']}" if card else f"Задание {position}"
        items["theory"].append({"key": f"theory:{position}", "title": title})
    items["tests"].append({"key": "test_panels", "title": "Разделы вариантов"})
    for row in await conn.fetch(
        """
        SELECT t.id, t.title, p.title AS panel FROM tests t JOIN test_panels p ON p.id = t.panel_id
        ORDER BY p.position, p.id, t.position, t.id
        """
    ):
        items["tests"].append({"key": f"test:{row['id']}", "title": f"{row['panel']} — {row['title']}"})
    for row in await conn.fetch(
        "SELECT id, login FROM users WHERE role = 'student' ORDER BY position NULLS LAST, login"
    ):
        items["students"].append({"key": f"student:{row['id']}", "title": row["login"]})
    items["settings"].append({"key": "settings", "title": "Дата экзамена и прочие настройки"})
    return [
        {"key": section, "title": title, "items": items[section]}
        for section, title in SECTIONS
    ]


def _meta_path(backup_id: str) -> Path:
    if not ID_PATTERN.match(backup_id):
        raise BackupError("Копия не найдена")
    return BACKUPS_DIR / f"{backup_id}.json"


def archive_path(backup_id: str) -> Path:
    if not ID_PATTERN.match(backup_id):
        raise BackupError("Копия не найдена")
    return BACKUPS_DIR / f"{backup_id}.tar.gz"


def _new_id(kind: str) -> str:
    stamp = datetime.now(MOSCOW).strftime("%Y%m%d-%H%M%S")
    return f"{stamp}-{kind}-{secrets.token_hex(3)}"


def list_backups() -> list[dict]:
    if not BACKUPS_DIR.is_dir():
        return []
    result = []
    for path in BACKUPS_DIR.glob("*.json"):
        if not ID_PATTERN.match(path.stem) or not (BACKUPS_DIR / f"{path.stem}.tar.gz").is_file():
            continue
        try:
            result.append(json.loads(path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            continue
    result.sort(key=lambda meta: meta.get("createdAt", ""), reverse=True)
    return result


def read_meta(backup_id: str) -> dict:
    path = _meta_path(backup_id)
    if not path.is_file() or not archive_path(backup_id).is_file():
        raise BackupError("Копия не найдена")
    return json.loads(path.read_text(encoding="utf-8"))


_DATA_CACHE: dict = {}


def _read_data(backup_id: str) -> dict:
    path = archive_path(backup_id)
    stamp = path.stat().st_mtime
    cached = _DATA_CACHE.get(backup_id)
    if cached and cached[0] == stamp:
        return cached[1]
    with tarfile.open(path, "r:gz") as tar:
        member = tar.extractfile("data.json")
        if member is None:
            raise BackupError("В архиве нет данных")
        data = json.load(member)
    if len(_DATA_CACHE) >= 6:
        _DATA_CACHE.pop(next(iter(_DATA_CACHE)))
    _DATA_CACHE[backup_id] = (stamp, data)
    return data


async def load_data(backup_id: str) -> dict:
    return await asyncio.to_thread(_read_data, backup_id)


def _upload_files(dirs: list[str]) -> list[tuple[Path, str]]:
    files = []
    for rel in dirs:
        base = UPLOADS_DIR / rel
        if not base.is_dir():
            continue
        for path in sorted(base.rglob("*")):
            if path.is_file() and not path.is_symlink():
                files.append((path, "uploads/" + path.relative_to(UPLOADS_DIR).as_posix()))
    return files


def _write_archive(backup_id: str, manifest: dict, data: dict, files: list) -> int:
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    final = archive_path(backup_id)
    temp = final.with_suffix(".part")
    with tarfile.open(temp, "w:gz") as tar:
        for name, payload in (("manifest.json", manifest), ("data.json", data)):
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            info = tarfile.TarInfo(name)
            info.size = len(raw)
            info.mtime = int(datetime.now().timestamp())
            tar.addfile(info, io.BytesIO(raw))
        for path, arcname in files:
            tar.add(str(path), arcname=arcname, recursive=False)
    os.replace(temp, final)
    return final.stat().st_size


def _write_meta(meta: dict) -> None:
    path = _meta_path(meta["id"])
    temp = path.with_suffix(".part")
    temp.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    os.replace(temp, path)


def _prune(kind: str) -> None:
    keep = KEEP.get(kind)
    if keep is None:
        return
    for meta in [m for m in list_backups() if m.get("kind") == kind][keep:]:
        remove(meta["id"])


def remove(backup_id: str) -> None:
    for path in (archive_path(backup_id), _meta_path(backup_id)):
        try:
            path.unlink()
        except FileNotFoundError:
            pass
    _DATA_CACHE.pop(backup_id, None)


def _count_rows(data: dict) -> int:
    return sum(len(rows) for tables in data.values() for rows in tables.values())


async def create(
    conn: asyncpg.Connection, keys=None, kind: str = "manual", title: str | None = None, author: str | None = None
) -> dict:
    sections = await catalog(conn)
    titles = {item["key"]: (section["key"], item["title"]) for section in sections for item in section["items"]}
    if keys is None:
        keys = list(titles)
    unknown = [key for key in keys if key not in titles]
    if unknown:
        raise BackupError("Этих частей больше нет: " + ", ".join(unknown))
    chosen = [key for key in titles if key in set(keys)]
    if not chosen:
        raise BackupError("Не выбрано ни одной части")
    data = await snapshot(conn, chosen)
    chosen_set = set(chosen)
    full = [
        section["key"] for section in sections
        if all(item["key"] in chosen_set for item in section["items"])
    ]
    dirs: list[str] = []
    if any(section_of(key) != "students" for key in chosen):
        dirs += CONTENT_UPLOADS
    students = [
        data[key]["users"][0]["login"] for key in chosen
        if key.startswith("student:") and data[key].get("users")
    ]
    if students:
        dirs += STUDENT_UPLOADS + [f"user-solutions/{login}" for login in students]
    files = _upload_files(dirs)

    backup_id = _new_id(kind)
    created = datetime.now(timezone.utc).isoformat()
    items = [{"key": key, "section": titles[key][0], "title": titles[key][1]} for key in chosen]
    manifest = {
        "format": FORMAT,
        "createdAt": created,
        "kind": kind,
        "title": title,
        "author": author,
        "sections": full,
        "items": items,
    }
    size = await asyncio.to_thread(_write_archive, backup_id, manifest, {"items": data}, files)
    meta = {
        "id": backup_id,
        **manifest,
        "size": size,
        "rows": _count_rows(data),
        "files": len(files),
    }
    _write_meta(meta)
    _prune(kind)
    return meta


def _differs(sch: Schema, table: str, stored: dict, current: dict) -> bool:
    skip = NO_UPDATE_COLUMNS.get(table, set())
    return any(
        stored[column] != current[column]
        for column in stored.keys() & current.keys()
        if column not in skip
    )


def diff_item(sch: Schema, key: str, stored: dict, current: dict) -> dict:
    counts = {"added": 0, "removed": 0, "changed": 0}
    if key in LEGACY_KEYS:
        return counts
    for entry in entries_for(key):
        if entry.table not in sch.pk:
            continue
        stored_rows = {_pk_key(sch, entry.table, row): row for row in stored.get(entry.table, [])}
        current_rows = {_pk_key(sch, entry.table, row): row for row in current.get(entry.table, [])}
        for pk, row in stored_rows.items():
            if pk not in current_rows:
                if not entry.update_only:
                    counts["added"] += 1
            elif _differs(sch, entry.table, row, current_rows[pk]):
                counts["changed"] += 1
        if not entry.update_only and not entry.keep:
            counts["removed"] += sum(1 for pk in current_rows if pk not in stored_rows)
    return counts


def extra_keys(meta: dict, current_sections: list[dict]) -> list[dict]:
    stored = {item["key"] for item in meta["items"]}
    full = set(meta.get("sections", []))
    return [
        {"key": item["key"], "section": section["key"], "title": item["title"]}
        for section in current_sections
        if section["key"] in full and section["key"] != "students"
        for item in section["items"]
        if item["key"] not in stored
    ]


async def diff(conn: asyncpg.Connection, backup_ids: list[str]) -> dict:
    sch = await schema(conn)
    sections = await catalog(conn)
    plans = {}
    needed: set = set()
    for backup_id in backup_ids:
        meta = read_meta(backup_id)
        data = (await load_data(backup_id))["items"]
        extra = extra_keys(meta, sections)
        plans[backup_id] = (data, extra)
        needed |= set(data) | {item["key"] for item in extra}
    current = await snapshot(conn, sorted(needed))
    result = {}
    for backup_id, (data, extra) in plans.items():
        items = {key: diff_item(sch, key, tables, current[key]) for key, tables in data.items()}
        for item in extra:
            items[item["key"]] = diff_item(sch, item["key"], {}, current[item["key"]])
        total = {name: sum(counts[name] for counts in items.values()) for name in ("added", "removed", "changed")}
        result[backup_id] = {"items": items, "extra": extra, "total": total}
    return result


def _count(status: str) -> int:
    try:
        return int(status.split()[-1])
    except (ValueError, IndexError):
        return 0


async def _delete_rows(conn: asyncpg.Connection, sch: Schema, table: str, rows: list[dict], stats: dict) -> None:
    if not rows:
        return
    pk = sch.pk[table]
    for fk in sch.fks:
        if fk["ref"] != table or fk["on_delete"] not in ("a", "r"):
            continue
        values = [str(row[fk["ref_column"]]) for row in rows if row.get(fk["ref_column"]) is not None]
        if not values:
            continue
        child_pk = sch.pk.get(fk["table"])
        if not child_pk:
            continue
        dependents = [
            json.loads(row["data"]) for row in await conn.fetch(
                f"SELECT json_build_object({', '.join(f'{repr(c)}, {c}' for c in child_pk)})::text AS data "
                f"FROM {fk['table']} WHERE {fk['column']}::text = ANY($1::text[])",
                values,
            )
        ]
        if fk["table"] == table:
            own = {_pk_key(sch, table, row) for row in rows}
            dependents = [row for row in dependents if _pk_key(sch, table, row) not in own]
        await _delete_rows(conn, sch, fk["table"], dependents, stats)
    match = " AND ".join(f"_t.{column} = _r.{column}" for column in pk)
    status = await conn.execute(
        f"DELETE FROM {table} _t USING json_populate_recordset(null::{table}, $1::json) _r WHERE {match}",
        json.dumps([{column: row[column] for column in pk} for row in rows], ensure_ascii=False),
    )
    stats["deleted"] += _count(status)
    await _forget(conn, table, rows)


async def _forget(conn: asyncpg.Connection, table: str, rows: list[dict]) -> None:
    if table == "task_cards":
        ids = [
            row["id"] for row in await conn.fetch(
                "SELECT id FROM task_cards WHERE task_id = ANY($1::text[])",
                [row["task_id"] for row in rows if row.get("task_id") is not None],
            )
        ]
        await staging.forget_entities(conn, "task_card", ids)
        return
    kind = DRAFT_KINDS.get(table)
    if kind:
        await staging.forget_entities(conn, kind, [row["id"] for row in rows if row.get("id") is not None])


def _layers(sch: Schema, table: str, rows: list[dict]) -> list[list[dict]]:
    self_fk = next((fk for fk in sch.fks if fk["table"] == table and fk["ref"] == table), None)
    if self_fk is None:
        return [rows]
    pending = list(rows)
    layers = []
    while pending:
        ids = {row.get(self_fk["ref_column"]) for row in pending}
        layer = [row for row in pending if row.get(self_fk["column"]) not in ids]
        if not layer:
            layer = pending
        layers.append(layer)
        chosen = {id(row) for row in layer}
        pending = [row for row in pending if id(row) not in chosen]
    return layers


async def _write_rows(
    conn: asyncpg.Connection, sch: Schema, entry: Entry, stored: list[dict], current: list[dict], stats: dict
) -> None:
    table = entry.table
    pk = sch.pk[table]
    current_rows = {_pk_key(sch, table, row): row for row in current}
    rows = []
    for row in stored:
        existing = current_rows.get(_pk_key(sch, table, row))
        if existing is None:
            if not entry.update_only:
                rows.append(row)
        elif _differs(sch, table, row, existing):
            rows.append(row)
    if not rows:
        return
    live_columns = sch.columns.get(table, [])
    present = set().union(*(row.keys() for row in rows))
    columns = [column for column in live_columns if column in present]
    if any(column not in columns for column in pk):
        return
    updatable = [
        column for column in columns
        if column not in pk and column not in NO_UPDATE_COLUMNS.get(table, set())
    ]
    payload_rows = [{column: row.get(column) for column in columns} for row in rows]

    if entry.update_only:
        if not updatable:
            return
        assignments = ", ".join(f"{column} = _r.{column}" for column in updatable)
        match = " AND ".join(f"_t.{column} = _r.{column}" for column in pk)
        status = await conn.execute(
            f"UPDATE {table} _t SET {assignments} FROM json_populate_recordset(null::{table}, $1::json) _r WHERE {match}",
            json.dumps(payload_rows, ensure_ascii=False),
        )
        stats["written"] += _count(status)
        return

    fks = {fk["column"]: fk for fk in sch.fks if fk["table"] == table and fk["column"] in columns}
    exprs = []
    for column in columns:
        fk = fks.get(column)
        if fk and fk["on_delete"] == "n":
            exprs.append(
                f"CASE WHEN EXISTS (SELECT 1 FROM {fk['ref']} _x WHERE _x.{fk['ref_column']} = _r.{column}) "
                f"THEN _r.{column} END"
            )
        else:
            exprs.append(f"_r.{column}")
    checks = [
        f"(_r.{column} IS NULL OR EXISTS (SELECT 1 FROM {fk['ref']} _x WHERE _x.{fk['ref_column']} = _r.{column}))"
        for column, fk in fks.items()
        if fk["on_delete"] != "n"
    ]
    where = " AND ".join(checks) if checks else "TRUE"
    conflict = (
        "DO UPDATE SET " + ", ".join(f"{column} = EXCLUDED.{column}" for column in updatable)
        if updatable else "DO NOTHING"
    )
    for layer in _layers(sch, table, payload_rows):
        status = await conn.execute(
            f"INSERT INTO {table} ({', '.join(columns)}) "
            f"SELECT {', '.join(exprs)} FROM json_populate_recordset(null::{table}, $1::json) _r "
            f"WHERE {where} ON CONFLICT ({', '.join(pk)}) {conflict}",
            json.dumps(layer, ensure_ascii=False),
        )
        written = _count(status)
        stats["written"] += written
        if written < len(layer):
            stats["skipped"] += len(layer) - written
            stats["skippedTables"][table] = stats["skippedTables"].get(table, 0) + len(layer) - written


async def _links_from_old_copy(conn: asyncpg.Connection, key: str, stored: dict) -> dict:
    if not key.startswith("theory:") or "theory_slide_tasks" in stored:
        return stored
    task = int(key.split(":")[1])
    links = []
    for row in stored.get("theory_slides", []):
        if row.get("task_id") != task:
            continue
        link_id = await conn.fetchval(
            "SELECT id FROM theory_slide_tasks WHERE slide_id = $1 AND task_id = $2", row["id"], task
        ) or await conn.fetchval("SELECT nextval(pg_get_serial_sequence('theory_slide_tasks', 'id'))")
        links.append({"id": link_id, "slide_id": row["id"], "task_id": task, "position": row.get("position") or 0})
    return {**stored, "theory_slide_tasks": links}


async def _restore_item(conn: asyncpg.Connection, sch: Schema, key: str, stored: dict, stats: dict) -> None:
    stored = await _links_from_old_copy(conn, key, stored)
    entries = [entry for entry in entries_for(key) if entry.table in sch.pk]
    current = {entry.table: await _fetch_rows(conn, entry) for entry in entries}
    if key.startswith("task:") and "topics" not in stored:
        stored = {
            **stored,
            "topics": current["topics"],
            "tags": current["tags"],
            "tags_has_task_tree": current["tags_has_task_tree"],
            "info_tooltips": [*stored.get("info_tooltips", []), *(
                row for row in current["info_tooltips"] if row.get("subject_type") in ("topic", "tag")
            )],
        }
    for entry in entries:
        if entry.table != "task_cards" or "title" in (entry.columns or []):
            await _forget(conn, entry.table, current[entry.table] + stored.get(entry.table, []))

    async def delete_missing(entry: Entry) -> None:
        kept = {_pk_key(sch, entry.table, row) for row in stored.get(entry.table, [])}
        missing = [row for row in current[entry.table] if _pk_key(sch, entry.table, row) not in kept]
        await _delete_rows(conn, sch, entry.table, missing, stats)

    for entry in entries:
        if entry.delete_first:
            await delete_missing(entry)
    for entry in entries:
        await _write_rows(conn, sch, entry, stored.get(entry.table, []), current[entry.table], stats)
        stats["tables"].add(entry.table)
    for entry in reversed(entries):
        if not (entry.delete_first or entry.update_only or entry.keep):
            await delete_missing(entry)


async def _prepare_student(conn: asyncpg.Connection, key: str, stored: dict, warnings: list) -> tuple | None:
    student_id = int(key.split(":")[1])
    users = stored.get("users") or []
    if not users:
        warnings.append(f"{key}: в копии нет этого ученика")
        return None
    row = dict(users[0])
    current = await conn.fetchrow("SELECT login, role FROM users WHERE id = $1", student_id)
    if current is not None and current["role"] != "student":
        warnings.append(f"{row['login']}: номер занят преподавателем, пропущено")
        return None
    taken = await conn.fetchval(
        "SELECT 1 FROM users WHERE lower(login) = lower($1) AND id <> $2", row["login"], student_id
    )
    if taken:
        if current is None:
            warnings.append(f"{row['login']}: имя занято другим учеником, пропущено")
            return None
        warnings.append(f"{row['login']}: имя занято, оставлено текущее «{current['login']}»")
        row["login"] = current["login"]
    tables = {**stored, "users": [row]}
    return tables, users[0]["login"], current["login"] if current else None, row["login"]


def _safe_rel(rel: str) -> bool:
    parts = rel.split("/")
    return bool(rel) and not rel.startswith("/") and "\\" not in rel and all(part not in ("", ".", "..") for part in parts)


def _restore_files(backup_id: str, mapping: list[tuple[str, str]]) -> int:
    if not mapping:
        return 0
    root = UPLOADS_DIR.resolve()
    restored = 0
    with tarfile.open(archive_path(backup_id), "r:gz") as tar:
        for member in tar:
            if not member.isfile() or not member.name.startswith("uploads/"):
                continue
            rel = member.name[len("uploads/"):]
            target = None
            for source, dest in mapping:
                if rel.startswith(source):
                    target = dest + rel[len(source):]
                    break
            if target is None or not _safe_rel(target):
                continue
            path = (UPLOADS_DIR / target).resolve()
            if root not in path.parents or path.exists():
                continue
            source_file = tar.extractfile(member)
            if source_file is None:
                continue
            path.parent.mkdir(parents=True, exist_ok=True)
            with open(path, "wb") as out:
                shutil.copyfileobj(source_file, out)
            restored += 1
    return restored


def _move_solutions(old_login: str, new_login: str) -> None:
    base = UPLOADS_DIR / "user-solutions"
    try:
        old_dir, new_dir = child_dir(base, old_login), child_dir(base, new_login)
    except HTTPException:
        print(f"[backup] недопустимое имя папки: {old_login!r} -> {new_login!r}")
        return
    if old_dir.is_dir() and not new_dir.exists():
        try:
            shutil.move(str(old_dir), str(new_dir))
        except OSError as error:
            print(f"[backup] не удалось перенести файлы {old_login} -> {new_login}: {error}")


async def _bump_sequences(conn: asyncpg.Connection, sch: Schema, tables) -> None:
    for table in tables:
        if "id" not in sch.columns.get(table, []):
            continue
        sequence = await conn.fetchval("SELECT pg_get_serial_sequence($1, 'id')", table)
        if not sequence:
            continue
        await conn.execute(
            f"SELECT setval($1, GREATEST((SELECT COALESCE(max(id), 1) FROM {table}), (SELECT last_value FROM {sequence})))",
            sequence,
        )


def _moscow_label(value: str) -> str:
    try:
        return datetime.fromisoformat(value).astimezone(MOSCOW).strftime("%d.%m.%Y %H:%M")
    except ValueError:
        return value


async def restore(conn: asyncpg.Connection, backup_id: str, keys: list[str], author: str | None) -> dict:
    from .routes.lessons import _tree_index
    from .routes.tasks import _remap_lesson_tasks

    meta = read_meta(backup_id)
    data = (await load_data(backup_id))["items"]
    sch = await schema(conn)
    sections = await catalog(conn)
    current_keys = {item["key"] for section in sections for item in section["items"]}
    allowed = set(data) | {item["key"] for item in extra_keys(meta, sections)}
    keys = list(dict.fromkeys(keys))
    bad = [key for key in keys if key not in allowed or not KEY_PATTERN.match(key)]
    if bad:
        raise BackupError("Эти части нельзя восстановить из копии: " + ", ".join(bad))
    if not keys:
        raise BackupError("Не выбрано ни одной части")
    keys.sort(key=lambda key: RESTORE_RANK[key.split(":")[0]])

    safety_keys = [key for key in keys if key in current_keys]
    safety = None
    if safety_keys:
        safety = await create(
            conn, safety_keys, kind="pre_restore",
            title=f"Перед восстановлением копии от {_moscow_label(meta['createdAt'])}", author=author,
        )

    stats = {"written": 0, "deleted": 0, "skipped": 0, "skippedTables": {}, "tables": set()}
    warnings: list[str] = []
    students: list[tuple] = []
    content_keys = [key for key in keys if not key.startswith("student:")]
    student_keys = [key for key in keys if key.startswith("student:")]
    task_positions = {card_position(key.split(":")[1]) for key in content_keys if key.startswith("task:")}

    async with conn.transaction():
        _, before_by_coords = await _tree_index(conn)
        for key in content_keys:
            if key in LEGACY_KEYS:
                warnings.append("Темы теперь хранятся вместе с заданиями: отдельная часть «Темы» старой копии пропущена")
                continue
            await _restore_item(conn, sch, key, data.get(key, {}), stats)
        if task_positions:
            for row in await conn.fetch(
                "SELECT DISTINCT task, variation FROM lesson_tasks WHERE task = ANY($1::int[])",
                list(task_positions),
            ):
                await _remap_lesson_tasks(conn, row["task"], row["variation"], before_by_coords)
        for key in student_keys:
            prepared = await _prepare_student(conn, key, data.get(key, {}), warnings)
            if prepared is None:
                continue
            tables, archived_login, old_login, new_login = prepared
            await _restore_item(conn, sch, key, tables, stats)
            students.append((int(key.split(":")[1]), archived_login, old_login, new_login))
        await _bump_sequences(conn, sch, stats["tables"])

    for _, _, old_login, new_login in students:
        if old_login and old_login != new_login:
            _move_solutions(old_login, new_login)
    mapping: list[tuple[str, str]] = []
    if content_keys:
        mapping += [(f"{folder}/", f"{folder}/") for folder in CONTENT_UPLOADS]
    if students:
        mapping += [(f"{folder}/", f"{folder}/") for folder in STUDENT_UPLOADS]
        mapping += [
            (f"user-solutions/{archived}/", f"user-solutions/{login}/")
            for _, archived, _, login in students
        ]
    files = await asyncio.to_thread(_restore_files, backup_id, mapping)

    await staging.bump_version(conn)
    await staging.refresh_pending_count(conn)
    for student_id, *_ in students:
        for scope in ("progress", "homework", "test"):
            await notify.invalidate(student_id, scope)

    print(f"[backup] {author} восстановил из {backup_id}: {', '.join(keys)}")
    return {
        "written": stats["written"],
        "deleted": stats["deleted"],
        "skipped": stats["skipped"],
        "skippedTables": stats["skippedTables"],
        "files": files,
        "warnings": warnings,
        "safetyBackup": safety["id"] if safety else None,
    }


def _validate_archive(path: Path) -> tuple[dict, dict]:
    try:
        with tarfile.open(path, "r:gz") as tar:
            for member in tar.getmembers():
                name = member.name
                if not (member.isfile() or member.isdir()) or not _safe_rel(name):
                    raise BackupError(f"Недопустимый файл в архиве: {name}")
                top = name.split("/")[0]
                if top in ("manifest.json", "data.json"):
                    if name != top or not member.isfile():
                        raise BackupError(f"Недопустимый файл в архиве: {name}")
                elif top != "uploads":
                    raise BackupError(f"Недопустимый файл в архиве: {name}")
            manifest_file = tar.extractfile("manifest.json")
            data_file = tar.extractfile("data.json")
            if manifest_file is None or data_file is None:
                raise BackupError("В архиве нет manifest.json или data.json")
            manifest = json.load(manifest_file)
            data = json.load(data_file)
    except KeyError:
        raise BackupError("В архиве нет manifest.json или data.json")
    except (tarfile.TarError, OSError, EOFError, ValueError):
        raise BackupError("Файл не является резервной копией")
    if not isinstance(manifest, dict) or manifest.get("format") != FORMAT:
        raise BackupError("Неподдерживаемый формат копии")
    items = data.get("items") if isinstance(data, dict) else None
    if not isinstance(items, dict) or not items:
        raise BackupError("В копии нет данных")
    for key, tables in items.items():
        if not isinstance(key, str) or not KEY_PATTERN.match(key) or not isinstance(tables, dict):
            raise BackupError(f"Неизвестная часть копии: {key}")
        allowed = {entry.table for entry in entries_for(key)}
        for table, rows in tables.items():
            if table not in allowed or table not in KNOWN_TABLES or not isinstance(rows, list):
                raise BackupError(f"Неизвестная таблица {table} в части {key}")
            if not all(isinstance(row, dict) for row in rows):
                raise BackupError(f"Повреждённые строки в {table}")
    return manifest, data


async def import_archive(temp: Path, author: str | None) -> dict:
    manifest, data = await asyncio.to_thread(_validate_archive, temp)
    items_data = data["items"]
    titles = {
        item.get("key"): item for item in manifest.get("items", [])
        if isinstance(item, dict) and isinstance(item.get("key"), str)
    }
    items = [
        {
            "key": key,
            "section": section_of(key),
            "title": str(titles.get(key, {}).get("title") or key),
        }
        for key in items_data
    ]
    sections = [section for section in manifest.get("sections", []) if section in dict(SECTIONS)]
    backup_id = _new_id("uploaded")
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    final = archive_path(backup_id)
    os.replace(temp, final)
    title = manifest.get("title")
    meta = {
        "id": backup_id,
        "format": FORMAT,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "sourceCreatedAt": manifest.get("createdAt") if isinstance(manifest.get("createdAt"), str) else None,
        "kind": "uploaded",
        "title": title if isinstance(title, str) else None,
        "author": author,
        "sections": sections,
        "items": items,
        "size": final.stat().st_size,
        "rows": _count_rows(items_data),
        "files": None,
    }
    _write_meta(meta)
    return meta


def _has_daily_today() -> bool:
    today = datetime.now(MOSCOW).date()
    for meta in list_backups():
        if meta.get("kind") != "daily":
            continue
        try:
            created = datetime.fromisoformat(meta["createdAt"]).astimezone(MOSCOW).date()
        except (KeyError, ValueError):
            continue
        if created == today:
            return True
    return False


BACKUP_CHECK_SECONDS = 300


async def backup_loop() -> None:
    from .database import connection

    while True:
        try:
            await asyncio.sleep(BACKUP_CHECK_SECONDS)
            if datetime.now(MOSCOW).hour < DAILY_HOUR or _has_daily_today():
                continue
            async with LOCK:
                async with connection() as conn:
                    meta = await create(conn, kind="daily", title=None, author=None)
                    print(f"[backup] ежедневная копия {meta['id']} ({meta['size']} байт)")
        except asyncio.CancelledError:
            raise
        except Exception as error:
            print(f"[backup] ежедневная копия не создана: {error}")
