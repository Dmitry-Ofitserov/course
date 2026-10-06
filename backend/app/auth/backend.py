from fastapi import Depends, HTTPException, status
from fastapi_users import FastAPIUsers
from fastapi_users.authentication import (
    AuthenticationBackend,
    CookieTransport,
    JWTStrategy,
)

from ..security import COOKIE_SECURE
from .manager import SECRET, get_user_manager
from .models import User

COOKIE_MAX_AGE = 60 * 60 * 24 * 7

cookie_transport = CookieTransport(
    cookie_name="course_auth",
    cookie_max_age=COOKIE_MAX_AGE,
    cookie_secure=COOKIE_SECURE,
    cookie_samesite="lax",
)


def get_jwt_strategy() -> JWTStrategy:
    return JWTStrategy(secret=SECRET, lifetime_seconds=COOKIE_MAX_AGE)


auth_backend = AuthenticationBackend(
    name="cookie",
    transport=cookie_transport,
    get_strategy=get_jwt_strategy,
)

fastapi_users = FastAPIUsers[User, int](get_user_manager, [auth_backend])

current_active_user = fastapi_users.current_user(active=True)


async def current_teacher(user: User = Depends(current_active_user)) -> User:
    if user.role != "teacher":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Требуется доступ преподавателя",
        )
    return user
