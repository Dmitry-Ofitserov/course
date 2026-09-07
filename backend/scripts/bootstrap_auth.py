import asyncio
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import text

from app.auth.db import async_session_maker, engine
from app.auth.manager import UserManager
from app.auth.models import User
from app.schemas import UserCreate
from app.auth.user_db import UserDatabase
from fastapi_users import exceptions

MIGRATIONS_DIR = BACKEND_DIR / "migrations"

TEACHER_LOGIN = os.getenv("TEACHER_LOGIN", "teacher")
TEACHER_PASSWORD = os.getenv("TEACHER_PASSWORD", "teacher123")


async def run_migrations():
    files = sorted(MIGRATIONS_DIR.glob("*.sql"))
    async with engine.begin() as conn:
        for f in files:
            sql = f.read_text(encoding="utf-8")
            for stmt in [s.strip() for s in sql.split(";") if s.strip()]:
                await conn.execute(text(stmt))
    print(f"Migrations applied ({len(files)} files).")


async def create_teacher():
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
            print(
                f"Teacher created: id={user.id} login={user.login!r} "
                f"password={TEACHER_PASSWORD!r}"
            )
        except exceptions.UserAlreadyExists:
            print(f"Teacher login {TEACHER_LOGIN!r} already exists — skipping.")


async def hash_demo_student():
    async with async_session_maker() as session:
        user_db = UserDatabase(session, User)
        manager = UserManager(user_db)
        user = await user_db.get_by_email("test")
        if user is None:
            print("Demo student 'test' not found — skipping.")
            return
        if user.hashed_password.startswith("$"):
            print("Demo student 'test' already has a hashed password — skipping.")
            return
        await user_db.update(
            user, {"hashed_password": manager.password_helper.hash("test")}
        )
        print("Demo student 'test' password hashed (login: test / password: test).")


async def main():
    await run_migrations()
    await create_teacher()
    await hash_demo_student()
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
