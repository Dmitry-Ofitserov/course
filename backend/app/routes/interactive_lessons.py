"""Интерактивные уроки: где урок стоит в полосе задач, какие условия он отмечает и что в нём сделал ученик.

Сам урок — код во фронтенде (frontend/src/lessons), здесь его ключ. Расстановка не черновик: правка сразу видна.
"""
import json
from typing import Optional

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..database import get_db

router = APIRouter(prefix="/api/interactive-lessons", tags=["interactive-lessons"])

RATINGS = {"1", "2", "3", "4", "5", "5+"}
STATE_LIMIT = 20000
COMMENT_LIMIT = 1000


class ProgressIn(BaseModel):
    state: dict = Field(default_factory=dict)
    finished: bool = False
    rating: Optional[str] = None
    comment: Optional[str] = None


class LessonIn(BaseModel):
    key: str
    title: str
    variation_id: int
    level: int
    before_id: Optional[int] = None
    position: int = 0
    tag_ids: list[int] = Field(default_factory=list)
    is_hidden: bool = False


LESSONS_OF_TASK = """
    SELECT l.id, l.key, l.title, l.variation_id, l.level, l.before_id, l.position, l.is_hidden,
           v.is_hidden OR r.is_hidden AS parent_hidden
    FROM interactive_lessons l
    JOIN task_tree v ON v.id = l.variation_id
    JOIN task_tree r ON r.id = v.parent_id
    WHERE r.parent_id IS NULL AND r.position = $1
    ORDER BY l.level, l.position, l.id
"""


def _visible(row) -> bool:
    return not row["is_hidden"] and not row["parent_hidden"]


@router.get("")
@router.get("/")
async def list_lessons(
    task: int,
    student_id: Optional[int] = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    teacher = user.role == "teacher"
    rows = [row for row in await conn.fetch(LESSONS_OF_TASK, task) if teacher or _visible(row)]
    ids = [row["id"] for row in rows]
    tags: dict[int, list] = {i: [] for i in ids}
    for tag in await conn.fetch(
        "SELECT lt.lesson_id, t.id, t.title FROM interactive_lesson_tags lt JOIN tags t ON t.id = lt.tag_id "
        "WHERE lt.lesson_id = ANY($1::int[]) ORDER BY t.position, t.id",
        ids,
    ):
        tags[tag["lesson_id"]].append({"id": tag["id"], "title": tag["title"]})
    target = student_id if teacher and student_id is not None else user.id
    progress = {
        row["lesson_id"]: row
        for row in await conn.fetch(
            "SELECT lesson_id, state, finished_at, rating, comment FROM interactive_lesson_progress "
            "WHERE user_id = $1 AND lesson_id = ANY($2::int[])",
            target, ids,
        )
    }
    return {"lessons": [
        {
            "id": row["id"],
            "key": row["key"],
            "title": row["title"],
            "variationId": row["variation_id"],
            "level": row["level"],
            "beforeId": row["before_id"],
            "position": row["position"],
            "hidden": not _visible(row),
            "tags": tags[row["id"]],
            "progress": _progress(progress.get(row["id"])),
        }
        for row in rows
    ]}


def _progress(row) -> dict | None:
    if row is None:
        return None
    state = row["state"]
    if isinstance(state, str):
        state = json.loads(state)
    return {
        "state": state,
        "finished": row["finished_at"] is not None,
        "rating": row["rating"],
        "comment": row["comment"],
    }


@router.put("/{lesson_id}/progress")
async def save_progress(
    lesson_id: int,
    payload: ProgressIn,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    if user.role == "teacher":
        raise HTTPException(status_code=403, detail="Учитель проходит уроки без сохранения")
    row = await conn.fetchrow(
        "SELECT l.is_hidden, v.is_hidden OR r.is_hidden AS parent_hidden FROM interactive_lessons l "
        "JOIN task_tree v ON v.id = l.variation_id JOIN task_tree r ON r.id = v.parent_id WHERE l.id = $1",
        lesson_id,
    )
    if row is None or not _visible(row):
        raise HTTPException(status_code=404, detail="Урок не найден")
    state = json.dumps(payload.state, ensure_ascii=False)
    if len(state) > STATE_LIMIT:
        raise HTTPException(status_code=400, detail="Слишком большое состояние урока")
    if payload.rating is not None and payload.rating not in RATINGS:
        raise HTTPException(status_code=400, detail="Оценка от 1 до 5+")
    comment = (payload.comment or "").strip()[:COMMENT_LIMIT] or None
    await conn.execute(
        """
        INSERT INTO interactive_lesson_progress (user_id, lesson_id, state, finished_at, rating, comment, updated_at)
        VALUES ($1, $2, $3::jsonb, CASE WHEN $4 THEN now() END, $5, $6, now())
        ON CONFLICT (user_id, lesson_id) DO UPDATE SET
            state = EXCLUDED.state,
            finished_at = COALESCE(interactive_lesson_progress.finished_at, EXCLUDED.finished_at),
            rating = EXCLUDED.rating,
            comment = EXCLUDED.comment,
            updated_at = now()
        """,
        user.id, lesson_id, state, payload.finished, payload.rating, comment,
    )
    return {"status": "ok"}


@router.put("")
@router.put("/")
async def upsert_lesson(
    payload: LessonIn,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    key, title = payload.key.strip(), payload.title.strip()
    if not key or not title:
        raise HTTPException(status_code=400, detail="Нужны ключ и название урока")
    if not 1 <= payload.level <= 3:
        raise HTTPException(status_code=400, detail="Уровень от 1 до 3")
    variation = await conn.fetchrow(
        "SELECT v.id FROM task_tree v JOIN task_tree r ON r.id = v.parent_id WHERE v.id = $1 AND r.parent_id IS NULL",
        payload.variation_id,
    )
    if variation is None:
        raise HTTPException(status_code=400, detail="Нет такой вариации")
    if payload.before_id is not None and not await conn.fetchval(
        "SELECT EXISTS (SELECT 1 FROM task_tree WHERE id = $1 AND parent_id = $2)", payload.before_id, payload.variation_id
    ):
        raise HTTPException(status_code=400, detail="Задача перед уроком должна быть из той же вариации")
    if payload.tag_ids:
        known = {
            row["id"]
            for row in await conn.fetch(
                "SELECT t.id FROM tags t JOIN topics p ON p.id = t.topic_id WHERE p.variation_id = $1 AND t.id = ANY($2::int[])",
                payload.variation_id, payload.tag_ids,
            )
        }
        if known != set(payload.tag_ids):
            raise HTTPException(status_code=400, detail="Условия должны быть из этой вариации")
    async with conn.transaction():
        lesson_id = await conn.fetchval(
            """
            INSERT INTO interactive_lessons (key, title, variation_id, level, before_id, position, is_hidden)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (key) DO UPDATE SET title = EXCLUDED.title, variation_id = EXCLUDED.variation_id, level = EXCLUDED.level,
                before_id = EXCLUDED.before_id, position = EXCLUDED.position, is_hidden = EXCLUDED.is_hidden
            RETURNING id
            """,
            key, title, payload.variation_id, payload.level, payload.before_id, payload.position, payload.is_hidden,
        )
        await conn.execute("DELETE FROM interactive_lesson_tags WHERE lesson_id = $1", lesson_id)
        for tag_id in dict.fromkeys(payload.tag_ids):
            await conn.execute("INSERT INTO interactive_lesson_tags (lesson_id, tag_id) VALUES ($1, $2)", lesson_id, tag_id)
    return {"id": lesson_id}


@router.delete("/{lesson_id}")
async def delete_lesson(
    lesson_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if await conn.execute("DELETE FROM interactive_lessons WHERE id = $1", lesson_id) == "DELETE 0":
        raise HTTPException(status_code=404, detail="Урок не найден")
    return {"status": "ok"}


@router.get("/feedback")
async def lesson_feedback(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    rows = await conn.fetch(
        """
        SELECT l.key, l.title, u.id AS user_id, u.login, p.rating, p.comment, p.finished_at, p.updated_at
        FROM interactive_lesson_progress p
        JOIN interactive_lessons l ON l.id = p.lesson_id
        JOIN users u ON u.id = p.user_id
        WHERE (p.rating IS NOT NULL OR p.comment IS NOT NULL) AND u.role = 'student'
        ORDER BY p.updated_at DESC
        """
    )
    return {"feedback": [
        {
            "key": row["key"], "title": row["title"], "studentId": row["user_id"], "login": row["login"],
            "rating": row["rating"], "comment": row["comment"],
            "finishedAt": row["finished_at"], "updatedAt": row["updated_at"],
        }
        for row in rows
    ]}
