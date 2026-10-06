import asyncpg
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User

router = APIRouter(prefix="/api/answer-cooldown", tags=["answer-cooldown"])

DEFAULT_SECONDS = 60
MAX_SECONDS = 3600


class CooldownUpdate(BaseModel):
    seconds: int = Field(ge=0, le=MAX_SECONDS)


async def answer_cooldown(conn: asyncpg.Connection) -> int:
    value = await conn.fetchval("SELECT value FROM course_settings WHERE key = 'answer_cooldown'")
    if isinstance(value, dict) and isinstance(value.get("seconds"), int):
        return max(0, min(MAX_SECONDS, value["seconds"]))
    return DEFAULT_SECONDS


@router.get("")
async def read_answer_cooldown(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    return {"seconds": await answer_cooldown(conn)}


@router.put("")
async def save_answer_cooldown(
    payload: CooldownUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await conn.execute(
        """
        INSERT INTO course_settings (key, value) VALUES ('answer_cooldown', $1)
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        """,
        {"seconds": payload.seconds},
    )
    print(f"[answer-cooldown] {teacher.login}: {payload.seconds} с")
    return {"seconds": payload.seconds}
