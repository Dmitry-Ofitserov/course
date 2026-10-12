from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from ..schemas import HiddenUpdate
from .. database import get_db
from ..auth.backend import current_teacher
from ..auth.models import User
from .lessons import _tree_index
from .problems import _delete_attempts
from .. import staging
from ..condition_files import VARIATION_LETTERS
import asyncpg


router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.post("/nodes/{node_id}/hidden")
async def set_node_hidden(
    node_id: int,
    payload: HiddenUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM task_tree WHERE id = $1", node_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Узел не найден")

    if payload.is_hidden:
        await conn.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", node_id)
        await staging.drop_keys(conn, "tree_node", node_id, ["hidden"])
        await staging.bump_version(conn)
        return {"status": "ok", "is_hidden": True, "staged": False}

    await staging.stage(
        conn, "tree_node", node_id, {"hidden": False}, author_id=teacher.id,
    )
    return {"status": "ok", "is_hidden": False, "staged": True}


class VariationTitle(BaseModel):
    title: str


@router.put("/variations/{variation_id}/title")
async def rename_variation(
    variation_id: int,
    payload: VariationTitle,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    is_variation = await conn.fetchval(
        """
        SELECT 1 FROM task_tree v JOIN task_tree t ON t.id = v.parent_id
        WHERE v.id = $1 AND t.parent_id IS NULL
        """,
        variation_id,
    )
    if is_variation is None:
        raise HTTPException(status_code=404, detail="Вариация не найдена")
    title = " ".join(payload.title.split())
    if not title:
        raise HTTPException(status_code=400, detail="Название не может быть пустым")
    if len(title) > 100:
        raise HTTPException(status_code=400, detail="Название длиннее 100 символов")
    staged = await staging.stage_field(conn, "tree_node", variation_id, "title", title, author_id=teacher.id)
    return {"status": "ok", "title": title, "staged": staged}


@router.post("/nodes/{node_id}/insert-problem")
async def insert_problem(
    node_id: int,
    before: bool = False,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    row = await conn.fetchrow(
        "SELECT parent_id, position, title FROM task_tree WHERE id = $1", node_id
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Задача не найдена")
    parent_id = row["parent_id"]
    pos = row["position"]
    title = row["title"] or ""

    new_title = ""
    if before:
        insert_pos = pos
        if title.startswith("lvl") or title == "control":
            new_title = title
            await conn.execute("UPDATE task_tree SET title = '' WHERE id = $1", node_id)
    else:
        insert_pos = pos + 1

    await conn.execute(
        "UPDATE task_tree SET position = position + 1 WHERE parent_id = $1 AND position >= $2",
        parent_id, insert_pos,
    )
    await conn.execute(
        "SELECT setval(pg_get_serial_sequence('task_tree','id'), (SELECT COALESCE(MAX(id),1) FROM task_tree))"
    )
    new_problem_id = await conn.fetchval(
        "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES ($1, $2, $3, true) RETURNING id",
        parent_id, new_title, insert_pos,
    )
    await conn.execute(
        "SELECT setval(pg_get_serial_sequence('problem_variations','id'), (SELECT COALESCE(MAX(id),1) FROM problem_variations))"
    )
    new_attempt_id = await conn.fetchval(
        "INSERT INTO problem_variations (task_tree_id, position, content, is_hidden) VALUES ($1, 1, $2, true) RETURNING id",
        new_problem_id,
        {"text": "", "answer": [], "solutions": {"analytical": [], "spreadsheet": [], "code": []}},
    )
    group = f"new-problem:{new_problem_id}"
    await staging.stage(
        conn, "tree_node", new_problem_id, {"hidden": False}, op="create",
        author_id=teacher.id, group_key=group, label="Новая задача",
    )
    await staging.stage(
        conn, "problem_attempt", new_attempt_id, {"hidden": False}, op="create",
        author_id=teacher.id, group_key=group,
    )
    return {"problem_id": new_problem_id}


def _problem_segments(nodes) -> list:
    level, is_control = 1, False
    segments = []
    for node in nodes:
        title = node["title"] or ""
        if title.startswith("lvl"):
            level, is_control = int(title[3]), False
        elif title == "control":
            is_control = True
        segments.append((level, is_control))
    return segments


def _marker_titles(before: list, segments: list) -> list:
    if {level for level, _ in before} - {level for level, _ in segments}:
        raise HTTPException(status_code=400, detail="Нельзя оставить уровень без задач")
    titles = []
    previous = None
    for level, is_control in segments:
        if previous is None or level != previous[0]:
            if is_control:
                raise HTTPException(status_code=400, detail="Уровень должен начинаться с обычной задачи, а не с контрольной")
            titles.append(f"lvl{level}")
        elif is_control and not previous[1]:
            titles.append("control")
        else:
            titles.append("")
        previous = (level, is_control)
    return titles


async def _variation_problems(conn, node_id: int):
    row = await conn.fetchrow(
        """SELECT p.parent_id, v.position AS variation, t.position AS task
           FROM task_tree p
           JOIN task_tree v ON v.id = p.parent_id
           JOIN task_tree t ON t.id = v.parent_id
           WHERE p.id = $1 AND t.parent_id IS NULL""",
        node_id,
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Задача не найдена")
    nodes = list(await conn.fetch(
        "SELECT id, title, position FROM task_tree WHERE parent_id = $1 ORDER BY position, id",
        row["parent_id"],
    ))
    nodes = await staging.draft_tree(conn, nodes)
    index = next(i for i, node in enumerate(nodes) if node["id"] == node_id)
    return row["task"], row["variation"], nodes, index, row["parent_id"]


async def _write_problem_order(conn, nodes, titles):
    for position, (node, title) in enumerate(zip(nodes, titles), start=1):
        if node["position"] != position or (node["title"] or "") != title:
            await conn.execute(
                "UPDATE task_tree SET position = $1, title = $2 WHERE id = $3",
                position, title, node["id"],
            )


async def _stage_problem_order(conn, parent_id, nodes, titles, author_id):
    changed = [
        (node["id"], {"position": position, "title": title})
        for position, (node, title) in enumerate(zip(nodes, titles), start=1)
        if node["position"] != position or (node["title"] or "") != title
    ]
    if not changed:
        return
    await staging.stage_order(
        conn, "tree_node", f"order:{parent_id}", changed,
        author_id=author_id, label="Порядок задач",
    )


async def _remap_lesson_tasks(conn, task: int, variation: int, before_by_coords: dict):
    coords, _ = await _tree_index(conn)
    rows = await conn.fetch(
        "SELECT id, level, problem FROM lesson_tasks WHERE task = $1 AND variation = $2",
        task, variation,
    )
    for row in rows:
        key = (task, variation, row["level"], row["problem"])
        problem_id = before_by_coords.get(key)
        if problem_id is None:
            continue
        target = coords.get(problem_id)
        if target is None:
            await conn.execute("DELETE FROM lesson_tasks WHERE id = $1", row["id"])
        elif target != key:
            await conn.execute(
                "UPDATE lesson_tasks SET level = $1, problem = $2 WHERE id = $3",
                target[2], target[3], row["id"],
            )


@router.post("/nodes/{node_id}/move")
async def move_problem(
    node_id: int,
    direction: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if direction not in ("up", "down"):
        raise HTTPException(status_code=400, detail="Неизвестное направление")
    async with conn.transaction():
        task, variation, nodes, index, parent_id = await _variation_problems(conn, node_id)
        before = _problem_segments(nodes)
        segments = list(before)
        groups = []
        for level, _ in before:
            for group in ((level, False), (level, True)):
                if group not in groups:
                    groups.append(group)
        step = -1 if direction == "up" else 1
        target = index + step
        if 0 <= target < len(nodes) and segments[target] == segments[index]:
            nodes[index], nodes[target] = nodes[target], nodes[index]
            index = target
        else:
            group = groups.index(segments[index]) + step
            if not 0 <= group < len(groups):
                raise HTTPException(status_code=400, detail="Задачу некуда сдвигать")
            segments[index] = groups[group]
        await _stage_problem_order(conn, parent_id, nodes, _marker_titles(before, segments), teacher.id)

    level = segments[index][0]
    number = sum(1 for segment in segments[:index + 1] if segment[0] == level)
    return {"level": level, "problem": number}


@router.delete("/nodes/{node_id}")
async def delete_problem(
    node_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    async with conn.transaction():
        _task, _variation, nodes, index, parent_id = await _variation_problems(conn, node_id)
        pending_create = await conn.fetchval(
            "SELECT 1 FROM content_revisions WHERE entity_kind = 'tree_node' AND entity_id = $1 AND state = 'draft' AND op = 'create'",
            node_id,
        )
        before = _problem_segments(nodes)
        titles = _marker_titles(before, before[:index] + before[index + 1:])

        if pending_create:
            _, before_by_coords = await _tree_index(conn)
            task, variation, _nodes, _index, _parent = await _variation_problems(conn, node_id)
            await _perform_delete_problem(conn, node_id)
            await _write_problem_order(conn, nodes[:index] + nodes[index + 1:], titles)
            await _remap_lesson_tasks(conn, task, variation, before_by_coords)
            await staging.bump_version(conn)
            return {"status": "ok", "staged": False}

        await staging.stage(
            conn, "tree_node", node_id, {}, op="delete",
            author_id=teacher.id, group_key=f"order:{parent_id}", label="Задача удалена",
        )
        await _stage_problem_order(
            conn, parent_id, nodes[:index] + nodes[index + 1:], titles, teacher.id
        )
        await staging.bump_version(conn)
    return {"status": "ok", "staged": True}


async def _perform_delete_problem(conn, node_id: int) -> bool:
    exists = await conn.fetchval("SELECT 1 FROM task_tree WHERE id = $1", node_id)
    if exists is None:
        return False
    attempt_ids = [
        r["id"] for r in await conn.fetch(
            "SELECT id FROM problem_variations WHERE task_tree_id = $1", node_id
        )
    ]
    await _delete_attempts(conn, attempt_ids)
    await conn.execute("DELETE FROM user_progress WHERE task_tree_id = $1", node_id)
    await conn.execute("DELETE FROM topics_has_task_tree WHERE task_tree_id = $1", node_id)
    await conn.execute("DELETE FROM task_tree WHERE id = $1", node_id)
    await staging.forget_entities(conn, "tree_node", [node_id])
    return True


class VariationCreate(BaseModel):
    title: Optional[str] = None
    task_title: Optional[str] = None


@router.post("/{task_id}/variations")
async def create_variation(
    task_id: int,
    payload: VariationCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if not 1 <= task_id <= 27:
        raise HTTPException(status_code=404, detail="Задание не найдено")
    task_node = await conn.fetchrow(
        "SELECT id FROM task_tree WHERE position = $1 AND parent_id IS NULL", task_id
    )
    if task_node is None:
        await conn.execute(
            "SELECT setval(pg_get_serial_sequence('task_tree','id'), (SELECT COALESCE(MAX(id),1) FROM task_tree))"
        )
        task_node = await conn.fetchrow(
            "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES (NULL, $1, $2, false) RETURNING id",
            (payload.task_title or "").strip() or f"Задание {task_id}", task_id,
        )

    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM task_tree WHERE parent_id = $1", task_node["id"]
    )
    await conn.execute(
        "SELECT setval(pg_get_serial_sequence('task_tree','id'), (SELECT COALESCE(MAX(id),1) FROM task_tree))"
    )
    title = (payload.title or "").strip() or "Новая вариация"
    variation_id = await conn.fetchval(
        "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES ($1, $2, $3, true) RETURNING id",
        task_node["id"], title, max_pos + 1,
    )

    group = f"new-variation:{variation_id}"
    await staging.stage(
        conn, "tree_node", variation_id, {"hidden": False}, op="create",
        author_id=teacher.id, group_key=group, label=f"Новая вариация «{title}»",
    )

    blank = {"text": "", "answer": [], "solutions": {"analytical": [], "spreadsheet": [], "code": []}}
    for level in (1, 2, 3):
        await conn.execute(
            "SELECT setval(pg_get_serial_sequence('task_tree','id'), (SELECT COALESCE(MAX(id),1) FROM task_tree))"
        )
        node_id = await conn.fetchval(
            "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES ($1, $2, $3, true) RETURNING id",
            variation_id, f"lvl{level}", level,
        )
        await conn.execute(
            "SELECT setval(pg_get_serial_sequence('problem_variations','id'), (SELECT COALESCE(MAX(id),1) FROM problem_variations))"
        )
        attempt_id = await conn.fetchval(
            "INSERT INTO problem_variations (task_tree_id, position, content, is_hidden) VALUES ($1, 1, $2, true) RETURNING id",
            node_id, blank,
        )
        await staging.stage(
            conn, "tree_node", node_id, {"hidden": False}, op="create",
            author_id=teacher.id, group_key=group,
        )
        await staging.stage(
            conn, "problem_attempt", attempt_id, {"hidden": False}, op="create",
            author_id=teacher.id, group_key=group,
        )

    return {"id": variation_id, "position": max_pos + 1}


@router.delete("/variations/{variation_id}")
async def delete_variation(
    variation_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    node = await conn.fetchrow(
        "SELECT id FROM task_tree WHERE id = $1 AND parent_id IS NOT NULL", variation_id
    )
    if node is None:
        raise HTTPException(status_code=404, detail="Вариант не найден")

    pending_create = await conn.fetchval(
        "SELECT 1 FROM content_revisions WHERE entity_kind = 'tree_node' AND entity_id = $1 AND state = 'draft' AND op = 'create'",
        variation_id,
    )
    if pending_create:
        await _perform_delete_variation(conn, variation_id)
        await staging.bump_version(conn)
        return {"status": "ok", "staged": False}

    await staging.stage(
        conn, "tree_node", variation_id, {}, op="delete",
        author_id=teacher.id, label="Вариация удалена",
    )
    await staging.bump_version(conn)
    return {"status": "ok", "staged": True}


async def _perform_delete_variation(conn, variation_id: int) -> bool:
    exists = await conn.fetchval("SELECT 1 FROM task_tree WHERE id = $1", variation_id)
    if exists is None:
        return False
    problem_ids = [
        r["id"] for r in await conn.fetch(
            "SELECT id FROM task_tree WHERE parent_id = $1", variation_id
        )
    ]
    all_ids = problem_ids + [variation_id]

    if problem_ids:
        attempt_ids = [
            r["id"] for r in await conn.fetch(
                "SELECT id FROM problem_variations WHERE task_tree_id = ANY($1::int[])", problem_ids
            )
        ]
        if attempt_ids:
            await conn.execute(
                "DELETE FROM user_solutions WHERE attempt_id = ANY($1::int[])", attempt_ids
            )
        await conn.execute(
            "DELETE FROM problem_variations WHERE task_tree_id = ANY($1::int[])", problem_ids
        )
        await staging.forget_entities(conn, "problem_attempt", attempt_ids)

    await conn.execute("DELETE FROM user_progress WHERE task_tree_id = ANY($1::int[])", all_ids)
    await conn.execute("DELETE FROM topics_has_task_tree WHERE task_tree_id = ANY($1::int[])", all_ids)
    if problem_ids:
        await conn.execute("DELETE FROM task_tree WHERE id = ANY($1::int[])", problem_ids)
        await staging.forget_entities(conn, "tree_node", problem_ids)
    await conn.execute("DELETE FROM task_tree WHERE id = $1", variation_id)
    await staging.forget_entities(conn, "tree_node", [variation_id])
    tooltip_id = await conn.fetchval(
        "DELETE FROM info_tooltips WHERE subject_type = 'variation' AND subject_key = $1 RETURNING id",
        str(variation_id),
    )
    if tooltip_id is not None:
        await staging.forget_entities(conn, "tooltip", [tooltip_id])

    return True


class TopicCreate(BaseModel):
    title: str


TOPIC_TITLE_LIMIT = 200
HIDDEN_VARIATION_MARK = "скр"


async def _topic_places(conn) -> tuple[dict, dict]:
    nodes = await conn.fetch("SELECT id, parent_id, position, title, is_hidden FROM task_tree ORDER BY position, id")
    tasks = {node["id"]: node for node in nodes if node["parent_id"] is None}
    variations = [node for node in nodes if node["parent_id"] in tasks]
    children: dict[int, list] = {}
    for node in nodes:
        children.setdefault(node["parent_id"], []).append(node)

    place_of = {}
    seen: dict[int, int] = {}
    for variation in variations:
        task = tasks[variation["parent_id"]]
        if variation["is_hidden"]:
            letter = HIDDEN_VARIATION_MARK
        else:
            index = seen.get(task["id"], 0)
            seen[task["id"]] = index + 1
            letter = VARIATION_LETTERS[index] if index < len(VARIATION_LETTERS) else str(index + 1)
        label = f"{task['position']}.{letter}"
        order = (task["position"], variation["position"], variation["id"])
        level = 1
        control = False
        for problem in children.get(variation["id"], []):
            title = problem["title"] or ""
            if title.startswith("lvl") and title[3:].isdigit():
                level = int(title[3:])
                control = False
            elif title == "control":
                control = True
            hidden = bool(problem["is_hidden"] or variation["is_hidden"] or task["is_hidden"])
            place_of[problem["id"]] = (task["position"], variation["position"], level, label, order, control, hidden)
    return place_of, tasks


@router.post("/topics")
async def create_topic(
    payload: TopicCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Введите название темы")
    if len(title) > TOPIC_TITLE_LIMIT:
        raise HTTPException(status_code=400, detail=f"Название темы длиннее {TOPIC_TITLE_LIMIT} символов")
    existing = await conn.fetchrow("SELECT id, title FROM topics WHERE lower(title) = lower($1) ORDER BY id LIMIT 1", title)
    if existing is not None:
        return {"id": existing["id"], "title": existing["title"], "existing": True}
    await conn.execute(
        "SELECT setval(pg_get_serial_sequence('topics','id'), (SELECT COALESCE(MAX(id),1) FROM topics))"
    )
    row = await conn.fetchrow("INSERT INTO topics (title) VALUES ($1) RETURNING id, title", title)
    return {"id": row["id"], "title": row["title"], "existing": False}


@router.patch("/topics/{topic_id}")
async def rename_topic(
    topic_id: int,
    payload: TopicCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Введите название темы")
    if len(title) > TOPIC_TITLE_LIMIT:
        raise HTTPException(status_code=400, detail=f"Название темы длиннее {TOPIC_TITLE_LIMIT} символов")
    clash = await conn.fetchval(
        "SELECT 1 FROM topics WHERE lower(title) = lower($1) AND id <> $2", title, topic_id
    )
    if clash:
        raise HTTPException(status_code=409, detail="Тема с таким названием уже есть")
    row = await conn.fetchrow("UPDATE topics SET title = $2 WHERE id = $1 RETURNING id, title", topic_id, title)
    if row is None:
        raise HTTPException(status_code=404, detail="Тема не найдена")
    return {"id": row["id"], "title": row["title"]}


@router.get("/{task_id}/variations/{variation_order}/levels/{level}/topics")
async def get_categorized_topics(
    task_id: int,
    variation_order: int,
    level: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    all_topics = await conn.fetch("SELECT id, title FROM topics ORDER BY id")
    links = await conn.fetch("SELECT topic_id, task_tree_id FROM topics_has_task_tree")
    place_of, _tasks = await _topic_places(conn)

    problems_of: dict[int, set] = {}
    for row in links:
        problems_of.setdefault(row["topic_id"], set()).add(row["task_tree_id"])

    categories = {"orphaned": [], "current_level": [], "same_variation": [], "same_task": [], "other": []}
    for topic in all_topics:
        places = [place_of[p] for p in problems_of.get(topic["id"], set()) if p in place_of]
        labels = sorted({(place[4], place[3]) for place in places})
        visible = [place for place in places if not place[6]]
        controls = sum(1 for place in visible if place[5])
        entry = {
            "id": topic["id"],
            "title": topic["title"],
            "places": [label for _order, label in labels],
            "problems": len(visible) - controls,
            "controls": controls,
        }
        same_task = [place for place in places if place[0] == task_id]
        same_variation = [place for place in same_task if place[1] == variation_order]
        if not places:
            key = "orphaned"
        elif any(place[2] == level for place in same_variation):
            key = "current_level"
        elif same_variation:
            key = "same_variation"
        elif same_task:
            key = "same_task"
        else:
            key = "other"
        categories[key].append(entry)
    return categories
    
async def _delete_tree_node(conn, node_id: int) -> bool:
    row = await conn.fetchrow(
        """
        SELECT n.id, n.parent_id, p.parent_id AS grandparent
        FROM task_tree n LEFT JOIN task_tree p ON p.id = n.parent_id
        WHERE n.id = $1
        """,
        node_id,
    )
    if row is None:
        return False
    if row["parent_id"] is not None and row["grandparent"] is None:
        return await _perform_delete_variation(conn, node_id)
    return await _perform_delete_problem(conn, node_id)


staging.register_deleter("tree_node", _delete_tree_node)
