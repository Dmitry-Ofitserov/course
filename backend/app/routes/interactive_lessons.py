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
from .. import notify

router = APIRouter(prefix="/api/interactive-lessons", tags=["interactive-lessons"])

RATINGS = {"1", "2", "3", "4", "5", "5+"}
STATE_LIMIT = 20000
COMMENT_LIMIT = 1000


class ProgressIn(BaseModel):
    state: dict = Field(default_factory=dict)
    finished: bool = False
    rating: Optional[str] = None
    comment: Optional[str] = None


class LessonPatch(BaseModel):
    is_hidden: Optional[bool] = None
    before_id: Optional[int] = None
    position: Optional[int] = None


class HomeworkIn(BaseModel):
    student_id: int
    lesson_id: int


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
    newly = payload.finished and not await conn.fetchval(
        "SELECT finished_at IS NOT NULL FROM interactive_lesson_progress WHERE user_id = $1 AND lesson_id = $2", user.id, lesson_id
    )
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
    if newly:
        await notify.invalidate(user.id, "homework")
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


@router.patch("/{lesson_id}")
async def patch_lesson(
    lesson_id: int,
    payload: LessonPatch,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    """Кнопки учителя в полосе задач: скрыть/показать и сдвинуть (перед какой задачей стоит, порядок среди уроков)."""
    row = await conn.fetchrow("SELECT variation_id FROM interactive_lessons WHERE id = $1", lesson_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Урок не найден")
    sent = payload.model_fields_set
    if "before_id" in sent and payload.before_id is not None and not await conn.fetchval(
        "SELECT EXISTS (SELECT 1 FROM task_tree WHERE id = $1 AND parent_id = $2)", payload.before_id, row["variation_id"]
    ):
        raise HTTPException(status_code=400, detail="Задача перед уроком должна быть из той же вариации")
    if "is_hidden" in sent and payload.is_hidden is not None:
        await conn.execute("UPDATE interactive_lessons SET is_hidden = $1 WHERE id = $2", payload.is_hidden, lesson_id)
    if "before_id" in sent:
        await conn.execute("UPDATE interactive_lessons SET before_id = $1 WHERE id = $2", payload.before_id, lesson_id)
    if "position" in sent and payload.position is not None:
        await conn.execute("UPDATE interactive_lessons SET position = $1 WHERE id = $2", payload.position, lesson_id)
    return {"status": "ok"}


HOMEWORK_ROWS = """
    SELECT h.id, h.lesson_id, h.interactive_lesson_id, h.carry_stop,
           l.key, l.title, l.level, v.position AS variation, r.position AS task,
           l.is_hidden, v.is_hidden OR r.is_hidden AS parent_hidden, p.finished_at
    FROM lesson_interactive_tasks h
    JOIN interactive_lessons l ON l.id = h.interactive_lesson_id
    JOIN task_tree v ON v.id = l.variation_id
    JOIN task_tree r ON r.id = v.parent_id
    LEFT JOIN interactive_lesson_progress p ON p.lesson_id = l.id AND p.user_id = $2
    WHERE h.lesson_id = ANY($1::int[])
    ORDER BY h.position, h.id
"""


async def homework_lessons(conn, target: int) -> list[dict]:
    """Уроки в домашнем задании текущего урока ученика: заданные к нему, перенесённые с прошлых (пока не пройдены)
    и заданные к следующему (next). Пройден — значит ученик дошёл до конца урока."""
    from .lessons import current_lesson

    lessons = await conn.fetch("SELECT id, lesson_date FROM lessons WHERE student_id = $1 ORDER BY position, id", target)
    if not lessons:
        return []
    order = [row["id"] for row in lessons]
    current_id = await current_lesson(conn, target)
    index = order.index(current_id)
    next_id = order[-1] if index < len(order) - 1 and lessons[-1]["lesson_date"] is None else None
    scope = order[: index + 1] + ([next_id] if next_id is not None else [])
    rows = [row for row in await conn.fetch(HOMEWORK_ROWS, scope, target) if _visible(row)]

    def item(r, carried=False, upcoming=False):
        done = r["finished_at"] is not None
        return {
            "id": r["id"], "lessonId": r["interactive_lesson_id"], "key": r["key"], "title": r["title"],
            "task": r["task"], "variation": r["variation"], "level": r["level"],
            "solved": done, "closed": done, "carried": carried, "next": upcoming,
        }

    result: list = []
    still_due: list = []
    for lesson_id in order[: index + 1]:
        assigned = [r for r in rows if r["lesson_id"] == lesson_id]
        own = {r["interactive_lesson_id"] for r in assigned}
        carried = [r for r in still_due if r["carry_stop"] != lesson_id and r["interactive_lesson_id"] not in own]
        if lesson_id == current_id:
            result = [item(r) for r in assigned] + [item(r, carried=True) for r in carried]
        still_due = [r for r in assigned + carried if r["finished_at"] is None]
    return result + [item(r, upcoming=True) for r in rows if r["lesson_id"] == next_id]


async def journal_lessons(conn, target: int, lessons: list) -> dict[int, list]:
    """Уроки-дз в журнале: у каждого урока заданные к нему и перенесённые. Пройден в этом уроке -
    если закончен до начала следующего урока; иначе переносится дальше."""
    order = [row["id"] for row in lessons]
    if not order:
        return {}
    rows = [row for row in await conn.fetch(HOMEWORK_ROWS, order, target) if _visible(row)]
    result: dict = {}
    still_due: list = []
    for index, lesson in enumerate(lessons):
        lesson_id = lesson["id"]
        until = lessons[index + 1]["started_at"] if index + 1 < len(lessons) else None
        assigned = [r for r in rows if r["lesson_id"] == lesson_id]
        own = {r["interactive_lesson_id"] for r in assigned}
        carried = [r for r in still_due if r["carry_stop"] != lesson_id and r["interactive_lesson_id"] not in own]
        items, still_due = [], []
        for r, is_carried in [(r, False) for r in assigned] + [(r, True) for r in carried]:
            done = r["finished_at"] is not None and (until is None or r["finished_at"] < until)
            items.append({
                "id": r["id"], "lessonId": r["interactive_lesson_id"], "key": r["key"], "title": r["title"],
                "task": r["task"], "variation": r["variation"], "level": r["level"],
                "solved": done, "carried": is_carried,
            })
            if not done:
                still_due.append(r)
        result[lesson_id] = items
    return result


@router.post("/homework")
async def add_homework(
    payload: HomeworkIn,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    from .lessons import _homework_lesson

    if not await conn.fetchval("SELECT true FROM users WHERE id = $1 AND role = 'student'", payload.student_id):
        raise HTTPException(status_code=404, detail="Ученик не найден")
    if not await conn.fetchval("SELECT true FROM interactive_lessons WHERE id = $1", payload.lesson_id):
        raise HTTPException(status_code=404, detail="Урок не найден")
    lesson_id = await _homework_lesson(conn, payload.student_id)
    if lesson_id is None:
        raise HTTPException(status_code=404, detail="У ученика нет уроков")
    position = await conn.fetchval("SELECT COALESCE(MAX(position), 0) + 1 FROM lesson_interactive_tasks WHERE lesson_id = $1", lesson_id)
    new_id = await conn.fetchval(
        """
        INSERT INTO lesson_interactive_tasks (lesson_id, interactive_lesson_id, position) VALUES ($1, $2, $3)
        ON CONFLICT (lesson_id, interactive_lesson_id) DO UPDATE SET position = lesson_interactive_tasks.position
        RETURNING id
        """,
        lesson_id, payload.lesson_id, position,
    )
    await notify.invalidate(payload.student_id, "homework")
    return {"id": new_id, "lessonId": lesson_id}


@router.delete("/homework/{homework_id}")
async def remove_homework(
    homework_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    student_id = await conn.fetchval(
        "SELECT l.student_id FROM lesson_interactive_tasks h JOIN lessons l ON l.id = h.lesson_id WHERE h.id = $1", homework_id
    )
    if student_id is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")
    await conn.execute("DELETE FROM lesson_interactive_tasks WHERE id = $1", homework_id)
    await notify.invalidate(student_id, "homework")
    return {"status": "ok"}
