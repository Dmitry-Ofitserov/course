import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Request, Response

from ..database import get_db
from ..auth.backend import COOKIE_MAX_AGE, current_active_user, current_teacher, get_jwt_strategy
from ..auth.manager import UserManager, get_user_manager
from ..auth.models import User
from ..security import COOKIE_SECURE

router = APIRouter(prefix="/api/impersonate", tags=["impersonate"])

AUTH_COOKIE = "course_auth"
IMPERSONATOR_COOKIE = "course_impersonator"


def _set_cookie(response: Response, name: str, value: str) -> None:
    response.set_cookie(
        name,
        value,
        max_age=COOKIE_MAX_AGE,
        path="/",
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
    )


@router.get("/status")
async def impersonation_status(
    request: Request,
    response: Response,
    user: User = Depends(current_active_user),
    user_manager: UserManager = Depends(get_user_manager),
):
    token = request.cookies.get(IMPERSONATOR_COOKIE)
    if not token:
        return {"active": False, "actorLogin": None, "targetLogin": user.login}
    actor = await get_jwt_strategy().read_token(token, user_manager)
    if actor is None or actor.role != "teacher":
        response.delete_cookie(IMPERSONATOR_COOKIE, path="/", secure=COOKIE_SECURE, httponly=True, samesite="lax")
        return {"active": False, "actorLogin": None, "targetLogin": user.login}
    return {"active": True, "actorLogin": actor.login, "targetLogin": user.login}


@router.post("/{student_id}")
async def start_impersonation(
    student_id: int,
    request: Request,
    response: Response,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
    user_manager: UserManager = Depends(get_user_manager),
):
    row = await conn.fetchrow(
        "SELECT id, login, role, is_active FROM users WHERE id = $1", student_id
    )
    if row is None or not row["is_active"]:
        raise HTTPException(status_code=404, detail="Ученик не найден")
    if row["role"] == "teacher":
        raise HTTPException(status_code=400, detail="Нельзя войти под другим преподавателем")

    if not request.cookies.get(AUTH_COOKIE):
        raise HTTPException(status_code=401, detail="Сессия не найдена")

    student = await user_manager.get(student_id)
    token = await get_jwt_strategy().write_token(student)
    actor_token = await get_jwt_strategy().write_token(teacher)

    _set_cookie(response, IMPERSONATOR_COOKIE, actor_token)
    _set_cookie(response, AUTH_COOKIE, token)
    print(f"[impersonate] {teacher.login} -> {row['login']}", flush=True)
    return {"status": "ok", "targetLogin": row["login"]}


@router.post("/stop/return")
async def stop_impersonation(
    request: Request,
    response: Response,
    user_manager: UserManager = Depends(get_user_manager),
):
    token = request.cookies.get(IMPERSONATOR_COOKIE)
    if not token:
        raise HTTPException(status_code=400, detail="Режим просмотра не активен")
    actor = await get_jwt_strategy().read_token(token, user_manager)
    if actor is None or actor.role != "teacher":
        response.delete_cookie(IMPERSONATOR_COOKIE, path="/", secure=COOKIE_SECURE, httponly=True, samesite="lax")
        raise HTTPException(status_code=401, detail="Сессия преподавателя истекла")

    _set_cookie(response, AUTH_COOKIE, token)
    response.delete_cookie(IMPERSONATOR_COOKIE, path="/", secure=COOKIE_SECURE, httponly=True, samesite="lax")
    print(f"[impersonate] return -> {actor.login}", flush=True)
    return {"status": "ok", "actorLogin": actor.login}
