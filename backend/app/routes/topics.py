from typing import List, Optional

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from .. import staging, topics
from ..auth.backend import current_teacher
from ..auth.models import User
from ..database import get_db

router = APIRouter(prefix="/api/topics", tags=["topics"])

TITLE_LIMIT = 200


class TitlePayload(BaseModel):
    title: str


class TopicUpdate(BaseModel):
    title: Optional[str] = None
    is_basic: Optional[bool] = None


class TagUpdate(BaseModel):
    title: Optional[str] = None
    topic_id: Optional[int] = None


class ProblemMarks(BaseModel):
    topic_ids: List[int] = []
    tag_ids: List[int] = []


def _clean_title(title: str, what: str) -> str:
    title = title.strip()
    if not title:
        raise HTTPException(status_code=400, detail=f"Введите название {what}")
    if len(title) > TITLE_LIMIT:
        raise HTTPException(status_code=400, detail=f"Название длиннее {TITLE_LIMIT} символов")
    return title


async def _require_variation(conn, variation_id: int) -> None:
    is_variation = await conn.fetchval(
        """
        SELECT 1 FROM task_tree v JOIN task_tree t ON t.id = v.parent_id
        WHERE v.id = $1 AND t.parent_id IS NULL
        """,
        variation_id,
    )
    if not is_variation:
        raise HTTPException(status_code=404, detail="Вариация не найдена")


async def _topic(conn, topic_id: int):
    row = await conn.fetchrow("SELECT id, title, variation_id, position, is_basic FROM topics WHERE id = $1", topic_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Тема не найдена")
    return row


async def _tag(conn, tag_id: int):
    row = await conn.fetchrow(
        """
        SELECT g.id, g.title, g.topic_id, g.position, t.variation_id
        FROM tags g JOIN topics t ON t.id = g.topic_id WHERE g.id = $1
        """,
        tag_id,
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Условие не найдено")
    return row


async def _assert_free_topic_title(conn, variation_id: int, title: str, exclude: int | None = None) -> None:
    clash = await conn.fetchval(
        "SELECT 1 FROM topics WHERE variation_id = $1 AND lower(title) = lower($2) AND id IS DISTINCT FROM $3",
        variation_id, title, exclude,
    )
    if clash:
        raise HTTPException(status_code=409, detail="Тема с таким названием уже есть в этой вариации")


async def _assert_free_tag_title(conn, variation_id: int, title: str, exclude: int | None = None) -> None:
    clash = await conn.fetchval(
        """
        SELECT 1 FROM tags g JOIN topics t ON t.id = g.topic_id
        WHERE t.variation_id = $1 AND lower(g.title) = lower($2) AND g.id IS DISTINCT FROM $3
        """,
        variation_id, title, exclude,
    )
    if clash:
        raise HTTPException(status_code=409, detail="Условие с таким названием уже есть в этой вариации")


async def _variation_problem_levels(conn, variation_id: int) -> list[dict]:
    nodes = await staging.draft_tree(conn, await conn.fetch(
        "SELECT id, title, position, is_hidden FROM task_tree WHERE parent_id = $1 ORDER BY position, id",
        variation_id,
    ))
    level, control = 1, False
    numbers: dict[int, int] = {}
    result = []
    for node in nodes:
        title = node["title"] or ""
        if title.startswith("lvl") and title[3:].isdigit():
            level, control = int(title[3:]), False
        elif title == "control":
            control = True
        numbers[level] = numbers.get(level, 0) + 1
        result.append({
            "id": node["id"],
            "level": level,
            "number": numbers[level],
            "control": control,
            "hidden": bool(node["is_hidden"]),
        })
    return result


async def _renumber(conn, table: str, column: str, owner: int) -> None:
    await conn.execute(
        f"""
        UPDATE {table} SET position = ordered.n
        FROM (SELECT id, row_number() OVER (ORDER BY position, id) AS n FROM {table} WHERE {column} = $1) ordered
        WHERE ordered.id = {table}.id
        """,
        owner,
    )


async def _move(conn, table: str, column: str, row_id: int, owner: int, direction: str) -> None:
    if direction not in ("up", "down"):
        raise HTTPException(status_code=400, detail="Неизвестное направление")
    await _renumber(conn, table, column, owner)
    ids = [row["id"] for row in await conn.fetch(
        f"SELECT id FROM {table} WHERE {column} = $1 ORDER BY position, id", owner,
    )]
    index = ids.index(row_id)
    target = index + (-1 if direction == "up" else 1)
    if not 0 <= target < len(ids):
        raise HTTPException(status_code=400, detail="Сдвигать некуда")
    await conn.execute(f"UPDATE {table} SET position = $1 WHERE id = $2", target + 1, row_id)
    await conn.execute(f"UPDATE {table} SET position = $1 WHERE id = $2", index + 1, ids[target])


@router.get("/variations/{variation_id}")
async def variation_topics(
    variation_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await _require_variation(conn, variation_id)
    data = await topics.load(conn)
    result = []
    for topic in data["by_variation"].get(variation_id, []):
        result.append({
            "id": topic["id"],
            "title": topic["title"] or "",
            "basic": topic["is_basic"],
            "problems": sorted(set(data["topic_problems"].get(topic["id"], []))),
            "tags": [
                {
                    "id": tag["id"],
                    "title": tag["title"],
                    "problems": sorted(set(data["tag_problems"].get(tag["id"], []))),
                }
                for tag in data["tags_of"].get(topic["id"], [])
            ],
        })
    return {"topics": result, "problems": await _variation_problem_levels(conn, variation_id)}


@router.post("/variations/{variation_id}")
async def create_topic(
    variation_id: int,
    payload: TitlePayload,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await _require_variation(conn, variation_id)
    title = _clean_title(payload.title, "темы")
    async with conn.transaction():
        await _assert_free_topic_title(conn, variation_id, title)
        await conn.execute(
            "SELECT setval(pg_get_serial_sequence('topics','id'), (SELECT COALESCE(MAX(id), 1) FROM topics))"
        )
        row = await conn.fetchrow(
            """
            INSERT INTO topics (title, variation_id, position)
            VALUES ($1, $2, (SELECT COALESCE(MAX(position), 0) + 1 FROM topics WHERE variation_id = $2))
            RETURNING id, title
            """,
            title, variation_id,
        )
        await staging.bump_version(conn)
    return {"id": row["id"], "title": row["title"]}


@router.patch("/{topic_id}")
async def update_topic(
    topic_id: int,
    payload: TopicUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    topic = await _topic(conn, topic_id)
    title = topic["title"] or ""
    if payload.title is not None:
        title = _clean_title(payload.title, "темы")
        await _assert_free_topic_title(conn, topic["variation_id"], title, topic_id)
    basic = topic["is_basic"] if payload.is_basic is None else payload.is_basic
    await conn.execute("UPDATE topics SET title = $1, is_basic = $2 WHERE id = $3", title, basic, topic_id)
    await staging.bump_version(conn)
    return {"id": topic_id, "title": title, "basic": basic}


@router.delete("/{topic_id}")
async def delete_topic(
    topic_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await _topic(conn, topic_id)
    async with conn.transaction():
        await topics.delete_topics(conn, [topic_id])
        await staging.bump_version(conn)
    return {"status": "ok"}


@router.post("/{topic_id}/move")
async def move_topic(
    topic_id: int,
    direction: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    topic = await _topic(conn, topic_id)
    async with conn.transaction():
        await _move(conn, "topics", "variation_id", topic_id, topic["variation_id"], direction)
        await staging.bump_version(conn)
    return {"status": "ok"}


@router.post("/{topic_id}/tags")
async def create_tag(
    topic_id: int,
    payload: TitlePayload,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    topic = await _topic(conn, topic_id)
    title = _clean_title(payload.title, "условия")
    async with conn.transaction():
        await _assert_free_tag_title(conn, topic["variation_id"], title)
        row = await conn.fetchrow(
            """
            INSERT INTO tags (topic_id, title, position)
            VALUES ($1, $2, (SELECT COALESCE(MAX(position), 0) + 1 FROM tags WHERE topic_id = $1))
            RETURNING id, title
            """,
            topic_id, title,
        )
        await staging.bump_version(conn)
    return {"id": row["id"], "title": row["title"]}


@router.patch("/tags/{tag_id}")
async def update_tag(
    tag_id: int,
    payload: TagUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    tag = await _tag(conn, tag_id)
    async with conn.transaction():
        title = tag["title"]
        if payload.title is not None:
            title = _clean_title(payload.title, "условия")
            await _assert_free_tag_title(conn, tag["variation_id"], title, tag_id)
            await conn.execute("UPDATE tags SET title = $1 WHERE id = $2", title, tag_id)
        topic_id = tag["topic_id"]
        if payload.topic_id is not None and payload.topic_id != tag["topic_id"]:
            target = await _topic(conn, payload.topic_id)
            if target["variation_id"] != tag["variation_id"]:
                raise HTTPException(status_code=400, detail="Условие можно перенести только в тему той же вариации")
            topic_id = target["id"]
            await conn.execute(
                """
                UPDATE tags SET topic_id = $1,
                    position = (SELECT COALESCE(MAX(position), 0) + 1 FROM tags WHERE topic_id = $1)
                WHERE id = $2
                """,
                topic_id, tag_id,
            )
            await conn.execute(
                """
                INSERT INTO topics_has_task_tree (topic_id, task_tree_id)
                SELECT $1, task_tree_id FROM tags_has_task_tree WHERE tag_id = $2
                ON CONFLICT DO NOTHING
                """,
                topic_id, tag_id,
            )
        await staging.bump_version(conn)
    return {"id": tag_id, "title": title, "topic_id": topic_id}


@router.delete("/tags/{tag_id}")
async def delete_tag(
    tag_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await _tag(conn, tag_id)
    async with conn.transaction():
        await topics.delete_tags(conn, [tag_id])
        await staging.bump_version(conn)
    return {"status": "ok"}


@router.post("/tags/{tag_id}/move")
async def move_tag(
    tag_id: int,
    direction: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    tag = await _tag(conn, tag_id)
    async with conn.transaction():
        await _move(conn, "tags", "topic_id", tag_id, tag["topic_id"], direction)
        await staging.bump_version(conn)
    return {"status": "ok"}


@router.put("/problems/{problem_id}")
async def set_problem_marks(
    problem_id: int,
    payload: ProblemMarks,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    variation_id = await conn.fetchval(
        """
        SELECT p.parent_id FROM task_tree p
        JOIN task_tree v ON v.id = p.parent_id
        JOIN task_tree t ON t.id = v.parent_id
        WHERE p.id = $1 AND t.parent_id IS NULL
        """,
        problem_id,
    )
    if variation_id is None:
        raise HTTPException(status_code=404, detail="Задача не найдена")
    tag_ids = sorted(set(payload.tag_ids))
    tag_rows = await conn.fetch(
        "SELECT g.id, g.topic_id, t.variation_id FROM tags g JOIN topics t ON t.id = g.topic_id WHERE g.id = ANY($1::int[])",
        tag_ids,
    )
    topic_ids = set(payload.topic_ids) | {row["topic_id"] for row in tag_rows}
    topic_rows = await conn.fetch("SELECT id, variation_id FROM topics WHERE id = ANY($1::int[])", list(topic_ids))
    if (
        len(tag_rows) != len(tag_ids)
        or len(topic_rows) != len(topic_ids)
        or any(row["variation_id"] != variation_id for row in [*tag_rows, *topic_rows])
    ):
        raise HTTPException(status_code=400, detail="Темы и условия должны быть из вариации этой задачи")
    async with conn.transaction():
        await conn.execute("DELETE FROM tags_has_task_tree WHERE task_tree_id = $1", problem_id)
        await conn.execute("DELETE FROM topics_has_task_tree WHERE task_tree_id = $1", problem_id)
        await conn.executemany(
            "INSERT INTO topics_has_task_tree (topic_id, task_tree_id) VALUES ($1, $2)",
            [(topic_id, problem_id) for topic_id in sorted(topic_ids)],
        )
        await conn.executemany(
            "INSERT INTO tags_has_task_tree (tag_id, task_tree_id) VALUES ($1, $2)",
            [(tag_id, problem_id) for tag_id in tag_ids],
        )
        await staging.bump_version(conn)
    return await topics.problem_marks(conn, problem_id)
