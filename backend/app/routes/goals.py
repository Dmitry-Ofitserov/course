from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
import asyncpg
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..scoring import _convert_score
from ..lesson_points import student_goal, weeks_until
from ..study_calendar import monday_of, moscow_today, student_exam_date, week_number

router = APIRouter(prefix="/api/goals", tags=["goals"])

MAX_PRIMARY = 29


class GoalSet(BaseModel):
    student_id: int
    target_primary: float
    deadline: date


@router.get("")
@router.get("/")
async def read_goal(
    student_id: Optional[int] = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target = student_id if user.role == "teacher" and student_id is not None else user.id
    return {"goal": await goal_payload(conn, target)}


async def goal_payload(conn, target: int) -> dict | None:
    goal = await student_goal(conn, target)
    if goal is None:
        return None
    deadline = monday_of(goal["deadline"])
    return {
        "targetPrimary": goal["target_primary"],
        "targetSecondary": _convert_score(goal["target_primary"]),
        "deadline": deadline,
        "deadlineEnd": deadline + timedelta(days=6),
        "weekNumber": week_number(deadline, await student_exam_date(conn, target)),
        "weeksLeft": max(0, weeks_until(deadline, monday_of(moscow_today()))),
    }


@router.put("")
@router.put("/")
async def set_goal(
    payload: GoalSet,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    role = await conn.fetchval("SELECT role FROM users WHERE id = $1", payload.student_id)
    if role != "student":
        raise HTTPException(status_code=404, detail="Ученик не найден")
    if not 0 < payload.target_primary <= MAX_PRIMARY:
        raise HTTPException(status_code=400, detail=f"Цель должна быть от 0 до {MAX_PRIMARY} п.")
    this_week = monday_of(moscow_today())
    if monday_of(payload.deadline) < this_week:
        raise HTTPException(status_code=400, detail="Срок цели уже прошёл")
    await conn.execute(
        """
        INSERT INTO student_goals (student_id, target_primary, deadline, start_week)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (student_id) DO UPDATE SET target_primary = EXCLUDED.target_primary, deadline = EXCLUDED.deadline
        """,
        payload.student_id, payload.target_primary, monday_of(payload.deadline), this_week,
    )
    return {"status": "ok"}


@router.delete("")
@router.delete("/")
async def delete_goal(
    student_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await conn.execute("DELETE FROM student_goals WHERE student_id = $1", student_id)
    return {"status": "ok"}
