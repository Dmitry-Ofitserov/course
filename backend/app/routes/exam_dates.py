from datetime import date
from typing import List

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..study_calendar import exam_dates

router = APIRouter(prefix="/api/exam-dates", tags=["exam-dates"])

MAX_DATES = 20
MAX_TITLE = 60


class ExamDate(BaseModel):
    date: date
    title: str = ""


class ExamDatesUpdate(BaseModel):
    dates: List[ExamDate]


@router.get("")
async def read_exam_dates(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    return {"dates": await exam_dates(conn)}


@router.put("")
async def save_exam_dates(
    payload: ExamDatesUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if len(payload.dates) > MAX_DATES:
        raise HTTPException(status_code=400, detail=f"Не больше {MAX_DATES} дат")
    days = [entry.date for entry in payload.dates]
    if len(set(days)) != len(days):
        raise HTTPException(status_code=400, detail="Даты повторяются")
    for entry in payload.dates:
        if len(entry.title.strip()) > MAX_TITLE:
            raise HTTPException(status_code=400, detail="Название слишком длинное")
    value = sorted(
        ({"date": entry.date.isoformat(), "title": entry.title.strip()} for entry in payload.dates),
        key=lambda entry: entry["date"],
    )
    await conn.execute(
        """
        INSERT INTO course_settings (key, value) VALUES ('exam_dates', $1)
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        """,
        value,
    )
    print(f"[exam-dates] {teacher.login}: {', '.join(entry['date'] for entry in value) or 'нет дат'}")
    return {"dates": value}
