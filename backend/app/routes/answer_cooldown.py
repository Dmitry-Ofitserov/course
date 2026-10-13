import asyncpg
from fastapi import APIRouter, Depends
from typing import Optional

from pydantic import BaseModel, Field

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User

router = APIRouter(prefix="/api/answer-cooldown", tags=["answer-cooldown"])

DEFAULT_SECONDS = 60
MAX_SECONDS = 3600


class CooldownUpdate(BaseModel):
    seconds: int = Field(ge=0, le=MAX_SECONDS)
    lesson_seconds: Optional[int] = Field(default=None, ge=0, le=MAX_SECONDS, alias="lessonSeconds")


def _seconds(value) -> int | None:
    return max(0, min(MAX_SECONDS, value)) if isinstance(value, int) and not isinstance(value, bool) else None


async def cooldown_settings(conn: asyncpg.Connection) -> dict:
    value = await conn.fetchval("SELECT value FROM course_settings WHERE key = 'answer_cooldown'")
    stored = value if isinstance(value, dict) else {}
    seconds = _seconds(stored.get("seconds"))
    seconds = DEFAULT_SECONDS if seconds is None else seconds
    lesson = _seconds(stored.get("lessonSeconds"))
    return {"seconds": seconds, "lessonSeconds": seconds if lesson is None else lesson}


async def answer_cooldown(conn: asyncpg.Connection, in_lesson: bool = False) -> int:
    settings = await cooldown_settings(conn)
    return settings["lessonSeconds"] if in_lesson else settings["seconds"]


@router.get("")
async def read_answer_cooldown(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    return await cooldown_settings(conn)


@router.put("")
async def save_answer_cooldown(
    payload: CooldownUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    current = await cooldown_settings(conn)
    settings = {
        "seconds": payload.seconds,
        "lessonSeconds": current["lessonSeconds"] if payload.lesson_seconds is None else payload.lesson_seconds,
    }
    await conn.execute(
        """
        INSERT INTO course_settings (key, value) VALUES ('answer_cooldown', $1)
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        """,
        settings,
    )
    print(f"[answer-cooldown] {teacher.login}: {settings['seconds']} с, на уроке {settings['lessonSeconds']} с")
    return settings
