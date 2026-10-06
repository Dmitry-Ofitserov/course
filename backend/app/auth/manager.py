import os
from typing import Optional

from fastapi import Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from fastapi_users import BaseUserManager, IntegerIDMixin, exceptions, schemas

from ..security import ACCOUNT_THROTTLE, MIN_PASSWORD_LENGTH, TOO_MANY_ATTEMPTS, check_secret
from .models import User
from .user_db import get_user_db

SECRET = os.getenv("AUTH_SECRET", "CHANGE_ME_INSECURE_DEV_SECRET")
check_secret(SECRET)


class UserManager(IntegerIDMixin, BaseUserManager[User, int]):
    reset_password_token_secret = SECRET
    verification_token_secret = SECRET

    async def validate_password(self, password: str, user) -> None:
        if len(password) < MIN_PASSWORD_LENGTH:
            raise exceptions.InvalidPasswordException(
                reason=f"Пароль должен быть не короче {MIN_PASSWORD_LENGTH} символов"
            )

    async def authenticate(self, credentials: OAuth2PasswordRequestForm) -> Optional[User]:
        key = credentials.username.strip().lower()
        if ACCOUNT_THROTTLE.blocked(key):
            raise HTTPException(status_code=429, detail=TOO_MANY_ATTEMPTS)
        user = await super().authenticate(credentials)
        if user is None:
            ACCOUNT_THROTTLE.fail(key)
        else:
            ACCOUNT_THROTTLE.clear(key)
        return user

    async def create(
        self,
        user_create: schemas.UC,
        safe: bool = False,
        request: Optional[Request] = None,
    ) -> User:
        await self.validate_password(user_create.password, user_create)

        existing_user = await self.user_db.get_by_email(user_create.login)
        if existing_user is not None:
            raise exceptions.UserAlreadyExists()

        user_dict = (
            user_create.create_update_dict()
            if safe
            else user_create.create_update_dict_superuser()
        )
        password = user_dict.pop("password")
        user_dict["hashed_password"] = self.password_helper.hash(password)

        created_user = await self.user_db.create(user_dict)

        await self.on_after_register(created_user, request)

        return created_user


async def get_user_manager(user_db=Depends(get_user_db)):
    yield UserManager(user_db)
