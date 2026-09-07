from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
import asyncpg
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User

router = APIRouter(prefix="/api/lessons", tags=["lessons"])


class LessonCreate(BaseModel):
    student_id: int
    title: str


class LessonUpdate(BaseModel):
    title: Optional[str] = None
    grade: Optional[str] = None


class LessonTaskCreate(BaseModel):
    task: int
    variation: int
    level: int
    problem: int


class LessonTestCreate(BaseModel):
    test_id: int


def _resolve_target(user: User, student_id: Optional[int]) -> int:
    if user.role == "teacher" and student_id is not None:
        return student_id
    return user.id


@router.get("")
@router.get("/")
async def list_lessons(
    student_id: Optional[int] = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target = _resolve_target(user, student_id)
    lessons = await conn.fetch(
        "SELECT id, student_id, title, grade, position FROM lessons WHERE student_id = $1 ORDER BY position, id",
        target,
    )
    lesson_ids = [l["id"] for l in lessons]

    tasks_by_lesson: dict[int, list] = {}
    tests_by_lesson: dict[int, list] = {}
    if lesson_ids:
        task_rows = await conn.fetch(
            "SELECT id, lesson_id, task, variation, level, problem, position FROM lesson_tasks WHERE lesson_id = ANY($1::int[]) ORDER BY position, id",
            lesson_ids,
        )
        for r in task_rows:
            tasks_by_lesson.setdefault(r["lesson_id"], []).append(dict(r))

        test_rows = await conn.fetch(
            """
            SELECT lt.id, lt.lesson_id, lt.test_id, lt.position, t.title
            FROM lesson_tests lt JOIN tests t ON lt.test_id = t.id
            WHERE lt.lesson_id = ANY($1::int[]) ORDER BY lt.position, lt.id
            """,
            lesson_ids,
        )
        for r in test_rows:
            tests_by_lesson.setdefault(r["lesson_id"], []).append(dict(r))

    result = []
    for l in lessons:
        result.append({
            **dict(l),
            "tasks": tasks_by_lesson.get(l["id"], []),
            "tests": tests_by_lesson.get(l["id"], []),
        })
    return {"lessons": result}


async def _owned_lesson(conn, lesson_id: int) -> int:
    row = await conn.fetchrow("SELECT id FROM lessons WHERE id = $1", lesson_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Урок не найден")
    return row["id"]


@router.post("")
@router.post("/")
async def create_lesson(
    payload: LessonCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM lessons WHERE student_id = $1", payload.student_id
    )
    new_id = await conn.fetchval(
        "INSERT INTO lessons (student_id, title, position) VALUES ($1, $2, $3) RETURNING id",
        payload.student_id, payload.title, max_pos + 1,
    )
    return {"id": new_id, "position": max_pos + 1}


@router.put("/{lesson_id}")
async def update_lesson(
    lesson_id: int,
    payload: LessonUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await _owned_lesson(conn, lesson_id)
    fields = []
    values = []
    idx = 1
    for col, val in (("title", payload.title), ("grade", payload.grade)):
        if val is not None:
            fields.append(f"{col} = ${idx}")
            values.append(val)
            idx += 1
    if not fields:
        return {"status": "ok"}
    values.append(lesson_id)
    await conn.execute(f"UPDATE lessons SET {', '.join(fields)} WHERE id = ${idx}", *values)
    return {"status": "ok"}


@router.delete("/{lesson_id}")
async def delete_lesson(
    lesson_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute("DELETE FROM lessons WHERE id = $1", lesson_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Урок не найден")
    return {"status": "ok"}


@router.post("/{lesson_id}/tasks")
async def add_lesson_task(
    lesson_id: int,
    payload: LessonTaskCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await _owned_lesson(conn, lesson_id)
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM lesson_tasks WHERE lesson_id = $1", lesson_id
    )
    new_id = await conn.fetchval(
        "INSERT INTO lesson_tasks (lesson_id, task, variation, level, problem, position) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        lesson_id, payload.task, payload.variation, payload.level, payload.problem, max_pos + 1,
    )
    return {"id": new_id}


@router.delete("/tasks/{task_id}")
async def delete_lesson_task(
    task_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute("DELETE FROM lesson_tasks WHERE id = $1", task_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Задание не найдено")
    return {"status": "ok"}


@router.post("/{lesson_id}/tests")
async def add_lesson_test(
    lesson_id: int,
    payload: LessonTestCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await _owned_lesson(conn, lesson_id)
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM lesson_tests WHERE lesson_id = $1", lesson_id
    )
    new_id = await conn.fetchval(
        "INSERT INTO lesson_tests (lesson_id, test_id, position) VALUES ($1, $2, $3) RETURNING id",
        lesson_id, payload.test_id, max_pos + 1,
    )
    return {"id": new_id}


@router.delete("/tests/{rel_id}")
async def delete_lesson_test(
    rel_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute("DELETE FROM lesson_tests WHERE id = $1", rel_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Связь не найдена")
    return {"status": "ok"}
