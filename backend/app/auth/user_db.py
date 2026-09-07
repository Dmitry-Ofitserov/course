from typing import Optional

from fastapi import Depends
from fastapi_users_db_sqlalchemy import SQLAlchemyUserDatabase
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .db import get_async_session
from .models import User


class UserDatabase(SQLAlchemyUserDatabase):
    async def get_by_email(self, email: str) -> Optional[User]:
        # fastapi-users authenticates via get_by_email(form.username); route it to the login column.
        statement = select(self.user_table).where(
            func.lower(self.user_table.login) == func.lower(email)
        )
        return await self._get_user(statement)


async def get_user_db(session: AsyncSession = Depends(get_async_session)):
    yield UserDatabase(session, User)
