import re
import secrets
import string

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Request, Response

from ..acting import acting_user
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..database import get_db
from ..security import IP_FAILURE_LIMIT, Throttle
from .goals import goal_payload
from .lessons import lessons_payload
from .score_conversion import _table as conversion_table
from .task_groups import list_task_groups
from .tests import mock_results
from .tooltips import tooltip_records
from .. import guests
from .users import _compute_user_progress, leaderboard_entries

TOKEN_ALPHABET = string.ascii_letters + string.digits
TOKEN_LENGTH = 8
TOKEN_PATTERN = re.compile(rf"^[A-Za-z0-9]{{{TOKEN_LENGTH}}}$")
PARENT_THROTTLE = Throttle(IP_FAILURE_LIMIT)
PRIVATE_HEADERS = {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
}

links = APIRouter(prefix="/api/parent-link", tags=["parent"])
router = APIRouter(prefix="/api/parent", tags=["parent"])


def new_token() -> str:
    return "".join(secrets.choice(TOKEN_ALPHABET) for _ in range(TOKEN_LENGTH))


async def _store_new_token(conn, student_id: int) -> str:
    while True:
        token = new_token()
        try:
            await conn.execute("UPDATE users SET parent_token = $1 WHERE id = $2", token, student_id)
            return token
        except asyncpg.UniqueViolationError:
            continue


async def _student(conn, user: User, student_id: int | None) -> int:
    if guests.is_guest(user):
        raise HTTPException(status_code=403, detail="В пробном аккаунте ссылки для родителей нет")
    target, _ = await acting_user(conn, user, student_id)
    if user.role == "teacher" and target == user.id:
        raise HTTPException(status_code=400, detail="Выберите ученика")
    return target


@links.get("")
async def read_parent_link(
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target = await _student(conn, user, student_id)
    token = await conn.fetchval("SELECT parent_token FROM users WHERE id = $1", target)
    if token is None:
        token = await _store_new_token(conn, target)
    return {"token": token, "studentId": target}


@links.post("/reset")
async def reset_parent_link(
    student_id: int | None = None,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    target = await _student(conn, teacher, student_id)
    token = await _store_new_token(conn, target)
    print(f"[parent] {teacher.login} выдал новую ссылку для родителей ученику {target}")
    return {"token": token, "studentId": target}


@router.get("/{token}")
async def parent_view(
    token: str,
    request: Request,
    response: Response,
    conn: asyncpg.Connection = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    if PARENT_THROTTLE.blocked(client_ip):
        raise HTTPException(status_code=429, detail="Слишком много неверных ссылок. Попробуйте через 15 минут.", headers=PRIVATE_HEADERS)
    student = None
    if TOKEN_PATTERN.match(token):
        student = await conn.fetchrow(
            "SELECT id, login FROM users WHERE parent_token = $1 AND role = 'student' AND is_active", token
        )
    if student is None:
        PARENT_THROTTLE.fail(client_ip)
        raise HTTPException(status_code=404, detail="Ссылка не найдена", headers=PRIVATE_HEADERS)

    response.headers.update(PRIVATE_HEADERS)
    progress = await _compute_user_progress(conn, student["id"], False, "public")
    lessons = await lessons_payload(conn, student["id"])
    return {
        "id": student["id"],
        "login": student["login"],
        "userProgress": progress["userProgress"],
        "lessons": lessons["lessons"],
        "mockResults": await mock_results(conn, student["id"]),
        "leaderboard": await leaderboard_entries(conn, student["id"], False),
        "taskGroups": (await list_task_groups(None, conn, "public"))["groups"],
        "conversion": (await conversion_table(conn, "public"))["values"],
        "tooltips": await tooltip_records(conn, "public", include_hidden=False, student_id=student["id"]),
        "goal": await goal_payload(conn, student["id"]),
    }
