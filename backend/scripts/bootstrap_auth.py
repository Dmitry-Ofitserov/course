import asyncio
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

import asyncpg

from app import database, db_upgrades, security
from app.auth.db import async_session_maker, engine
from app.auth.manager import UserManager
from app.auth.models import User
from app.schemas import UserCreate
from app.auth.user_db import UserDatabase
from fastapi_users import exceptions

TEACHER_LOGIN = os.getenv("TEACHER_LOGIN", "teacher")
DEFAULT_TEACHER_PASSWORD = "teacher123"
TEACHER_PASSWORD = os.getenv("TEACHER_PASSWORD", DEFAULT_TEACHER_PASSWORD)


async def upgrade_schema(dry_run: bool) -> None:
    conn = await asyncpg.connect(
        user=database.DB_USER, password=database.DB_PASSWORD, host=database.DB_HOST, database=database.DB_NAME,
    )
    try:
        applied = await db_upgrades.prepare(conn, dry_run=dry_run)
    except db_upgrades.UpgradeError as error:
        raise SystemExit(f"Обновление базы остановлено: {error}")
    finally:
        await conn.close()
    if dry_run:
        print(f"Проверка обновлений базы пройдена, будет применено: {len(applied)}. Ничего не изменено.")
    else:
        print(f"База в порядке, применено обновлений: {len(applied)}.")


async def create_teacher():
    conn = await asyncpg.connect(
        user=database.DB_USER, password=database.DB_PASSWORD, host=database.DB_HOST, database=database.DB_NAME,
    )
    try:
        has_teacher = await conn.fetchval("SELECT true FROM users WHERE role = 'teacher' LIMIT 1")
    finally:
        await conn.close()
    if has_teacher:
        print("Teacher account exists — skipping.")
        return
    if security.COOKIE_SECURE and TEACHER_PASSWORD == DEFAULT_TEACHER_PASSWORD:
        raise SystemExit("Задайте TEACHER_PASSWORD в .env: пароль по умолчанию на сервере запрещён")
    async with async_session_maker() as session:
        user_db = UserDatabase(session, User)
        manager = UserManager(user_db)
        user_create = UserCreate(
            login=TEACHER_LOGIN,
            password=TEACHER_PASSWORD,
            role="teacher",
            is_active=True,
            is_verified=True,
            is_superuser=False,
        )
        try:
            user = await manager.create(user_create, safe=False)
            print(f"Teacher created: id={user.id} login={user.login!r}")
        except exceptions.UserAlreadyExists:
            print(f"Teacher login {TEACHER_LOGIN!r} already exists — skipping.")


async def main():
    dry_run = "--dry-run" in sys.argv
    await upgrade_schema(dry_run)
    if not dry_run:
        await create_teacher()
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
