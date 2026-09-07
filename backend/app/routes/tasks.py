from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from ..schemas import ProblemListResponse, TaskListResponse, TopicListResponse, VariationListResponse, HiddenUpdate
from .. database import get_db
from ..auth.backend import current_teacher
from ..auth.models import User
import asyncpg


router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.post("/nodes/{node_id}/hidden")
async def set_node_hidden(
    node_id: int,
    payload: HiddenUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute(
        "UPDATE task_tree SET is_hidden = $1 WHERE id = $2",
        payload.is_hidden, node_id,
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Узел не найден")
    return {"status": "ok", "is_hidden": payload.is_hidden}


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
    await conn.execute(
        "INSERT INTO problem_variations (task_tree_id, position, content, is_hidden) VALUES ($1, 1, $2, true)",
        new_problem_id,
        {"text": "", "answer": [], "solutions": {"analytical": [], "spreadsheet": [], "code": []}},
    )
    return {"problem_id": new_problem_id}

class VariationCreate(BaseModel):
    title: Optional[str] = None


@router.post("/{task_id}/variations")
async def create_variation(
    task_id: int,
    payload: VariationCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    task_node = await conn.fetchrow(
        "SELECT id FROM task_tree WHERE position = $1 AND parent_id IS NULL", task_id
    )
    if task_node is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")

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
        await conn.execute(
            "INSERT INTO problem_variations (task_tree_id, position, content, is_hidden) VALUES ($1, 1, $2, true)",
            node_id, blank,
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

    await conn.execute("DELETE FROM user_progress WHERE task_tree_id = ANY($1::int[])", all_ids)
    await conn.execute("DELETE FROM topics_has_task_tree WHERE task_tree_id = ANY($1::int[])", all_ids)
    if problem_ids:
        await conn.execute("DELETE FROM task_tree WHERE id = ANY($1::int[])", problem_ids)
    await conn.execute("DELETE FROM task_tree WHERE id = $1", variation_id)

    return {"status": "ok"}


@router.get("/", response_model=TaskListResponse)
async def get_tasks(
    conn: asyncpg.Connection = Depends(get_db)
):
    tasks = await conn.fetch(
        '''SELECT tasks.id as task_id, tasks.name as task_name, variations.variation_order, variations.name as variation_name, topics.level, topic_order, topics.name as topic_name 
        FROM tasks 
        LEFT JOIN variations ON tasks.id = variations.task_id
        LEFT JOIN topics ON variations.task_id = topics.task_id AND variations.variation_order = topics.variation_order
        ORDER BY id'''
    )
    if not tasks:
        raise HTTPException(status_code=404, detail="Задания не найдены")
    tasks = [dict(task) for task in tasks]
    return {"tasks": tasks}

@router.get("{task_id}/variations/{variation_order}", response_model=VariationListResponse)
async def get_task_variations(
    task_id: int,
    conn: asyncpg.Connection = Depends(get_db)
):
    variations = await conn.fetchval(
        "SELECT * FROM variations WHERE task_id = $1",
        task_id
    )
    if not variations:
        raise HTTPException(status_code=404, detail="Варианты не найдены")
    return {"variations": variations}

@router.get("/{task_id}/topics", response_model=TopicListResponse)
async def get_task_topics(
    task_id: int,
    conn: asyncpg.Connection = Depends(get_db)
):
    topics = await conn.fetchval(
        "SELECT * FROM topics WHERE task_id = $1",
        task_id
    )
    if not topics:
        raise HTTPException(status_code=404, detail="Темы не найдены")
    return {"topics": topics}


@router.get("/{task_id}/variations/{variation_order}/levels/{level}/topics")
async def get_categorized_topics(
    task_id: int,
    variation_order: int,
    level: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    all_topics = await conn.fetch(
        "SELECT id, title FROM topics ORDER BY id"
    )

    tree_nodes = await conn.fetch("SELECT id, parent_id, position, title FROM task_tree ORDER BY id")
    tree_nodes_dict = {node["id"]: node for node in tree_nodes}

    topics_has_task_rows = await conn.fetch(
        "SELECT topic_id, task_tree_id FROM topics_has_task_tree"
    )

    topic_problems_map = {}
    for row in topics_has_task_rows:
        if row["topic_id"] not in topic_problems_map:
            topic_problems_map[row["topic_id"]] = set()
        topic_problems_map[row["topic_id"]].add(row["task_tree_id"])

    task_node = await conn.fetchrow(
        "SELECT id FROM task_tree WHERE position = $1 AND parent_id IS NULL",
        task_id,
    )
    if not task_node:
        return {"orphaned": [], "current_level": [], "same_variation": [], "same_task": [], "other": []}

    variation_node = await conn.fetchrow(
        "SELECT id FROM task_tree WHERE position = $1 AND parent_id = $2",
        variation_order, task_node["id"]
    )
    if not variation_node:
        return {"orphaned": [], "current_level": [], "same_variation": [], "same_task": [], "other": []}

    level_node = await conn.fetchrow(
        "SELECT id FROM task_tree WHERE title = $1 AND parent_id = $2",
        f"lvl{level}", variation_node["id"]
    )

    current_level_problem_ids = set()
    same_variation_problem_ids = set()
    same_task_problem_ids = set()

    if level_node:
        current_level_children = await conn.fetch(
            "SELECT id FROM task_tree WHERE parent_id = $1",
            level_node["id"]
        )
        current_level_problem_ids = {row["id"] for row in current_level_children}

    variation_children = await conn.fetch(
        "SELECT id FROM task_tree WHERE parent_id = $1",
        variation_node["id"]
    )
    same_variation_problem_ids = {row["id"] for row in variation_children} - current_level_problem_ids

    task_variations = await conn.fetch(
        "SELECT id FROM task_tree WHERE parent_id = $1 AND id != $2",
        task_node["id"], variation_node["id"]
    )
    for var in task_variations:
        var_children = await conn.fetch(
            "SELECT id FROM task_tree WHERE parent_id = $1",
            var["id"]
        )
        same_task_problem_ids.update({row["id"] for row in var_children})

    categories = {
        "orphaned": [],
        "current_level": [],
        "same_variation": [],
        "same_task": [],
        "other": [],
    }

    for topic in all_topics:
        topic_problems = topic_problems_map.get(topic["id"], set())

        if not topic_problems:
            categories["orphaned"].append({"id": topic["id"], "title": topic["title"]})
        elif topic_problems & current_level_problem_ids:
            categories["current_level"].append({"id": topic["id"], "title": topic["title"]})
        elif topic_problems & same_variation_problem_ids:
            categories["same_variation"].append({"id": topic["id"], "title": topic["title"]})
        elif topic_problems & same_task_problem_ids:
            categories["same_task"].append({"id": topic["id"], "title": topic["title"]})
        else:
            categories["other"].append({"id": topic["id"], "title": topic["title"]})

    return categories
    
@router.get("/{task_id}/variations/{variation_order}/levels/{level}", response_model=ProblemListResponse)
async def get_task_level_problems(
    task_id: int,
    variation_order: int,
    level: int,
    conn: asyncpg.Connection = Depends(get_db)
):
    problems = await conn.fetchval(
        '''SELECT * FROM problems 
        WHERE task_id = $1 AND variation_order = $2 AND level = $3
        ORDER BY problem_order''',
        task_id, variation_order, level
    )
    if not problems:
        raise HTTPException(status_code=404, detail="Задачи не найдены")
    return {"problems": problems}




