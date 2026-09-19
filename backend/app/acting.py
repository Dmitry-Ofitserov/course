import asyncpg
from fastapi import HTTPException

from .auth.models import User


async def acting_user(conn: asyncpg.Connection, user: User, student_id: int | None) -> tuple[int, str]:
    if user.role != "teacher" or student_id is None or student_id == user.id:
        return user.id, user.login
    row = await conn.fetchrow("SELECT id, login, role FROM users WHERE id = $1", student_id)
    if row is None or row["role"] == "teacher":
        raise HTTPException(status_code=404, detail="Ученик не найден")
    return row["id"], row["login"]
