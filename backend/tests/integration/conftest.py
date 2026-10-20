import asyncio
import importlib.util
import os
from pathlib import Path

import asyncpg
import httpx
import pytest

if os.environ.get("COURSE_TEST_SANDBOX") != "1" or not os.environ.get("DB_NAME", "").endswith("_test"):
    pytest.exit(
        "Интеграционные тесты запускаются только в песочнице: ./test.sh "
        "(docker-compose.test.yml, отдельная БД *_test и tmpfs вместо uploads/backups)",
        returncode=2,
    )

from app import database, guests, kompege, scoring, security, staging
from app.auth.backend import get_jwt_strategy
from app.auth.db import engine
from app.main import app
from app.routes import lessons, presence

from .builders import Content

DB_NAME = os.environ["DB_NAME"]
TEMPLATE = f"{DB_NAME}_template"
BACKEND_DIR = Path(__file__).resolve().parents[2]
UPLOADS_DIR = BACKEND_DIR / "uploads"
BACKUPS_DIR = BACKEND_DIR / "backups"
PASSWORD = "секрет-123"


async def _admin() -> asyncpg.Connection:
    return await asyncpg.connect(
        user=database.DB_USER, password=database.DB_PASSWORD, host=database.DB_HOST, database="postgres",
    )


async def _prepare_template() -> str:
    admin = await _admin()
    try:
        for name in (DB_NAME, TEMPLATE):
            await admin.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        await admin.execute(f'CREATE DATABASE "{DB_NAME}"')
    finally:
        await admin.close()

    spec = importlib.util.spec_from_file_location("bootstrap_auth", BACKEND_DIR / "scripts" / "bootstrap_auth.py")
    bootstrap = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(bootstrap)
    await bootstrap.upgrade_schema(False)
    await engine.dispose()

    from fastapi_users.password import PasswordHelper
    password_hash = PasswordHelper().hash(PASSWORD)

    admin = await _admin()
    try:
        await admin.execute(f'CREATE DATABASE "{TEMPLATE}" TEMPLATE "{DB_NAME}"')
    finally:
        await admin.close()
    return password_hash


@pytest.fixture(scope="session")
def password_hash() -> str:
    for directory in (UPLOADS_DIR, BACKUPS_DIR):
        leftovers = [p for p in directory.iterdir()] if directory.exists() else []
        if leftovers:
            pytest.exit(f"{directory} не пуст — похоже, это не tmpfs песочницы", returncode=2)
    return asyncio.run(_prepare_template())


def _clear_dir(directory: Path) -> None:
    if not directory.exists():
        return
    for path in sorted(directory.rglob("*"), reverse=True):
        if path.is_dir():
            path.rmdir()
        else:
            path.unlink()


@pytest.fixture(autouse=True)
async def fresh_database(password_hash):
    admin = await _admin()
    try:
        await admin.execute(f'DROP DATABASE IF EXISTS "{DB_NAME}" WITH (FORCE)')
        await admin.execute(f'CREATE DATABASE "{DB_NAME}" TEMPLATE "{TEMPLATE}"')
    finally:
        await admin.close()
    await engine.dispose(close=False)

    conn = await asyncpg.connect(
        user=database.DB_USER, password=database.DB_PASSWORD, host=database.DB_HOST, database=DB_NAME,
    )
    try:
        await staging.current_version(conn)
        await staging.refresh_pending_count(conn)
    finally:
        await conn.close()

    presence._clients.clear()
    presence._follow.clear()
    lessons._board_teachers.clear()
    kompege._variant_cache.clear()
    kompege._archive_cache = (0.0, None)
    security.ACCOUNT_THROTTLE.failures.clear()
    security.IP_THROTTLE.failures.clear()
    guests.GUEST_THROTTLE.failures.clear()
    scoring.set_conversion(scoring.DEFAULT_CONVERSION)
    yield
    if database._pool_loop is asyncio.get_running_loop():
        await database.close_pool()
    else:
        database._pool = database._pool_loop = database._pool_lock = None
    for task in lessons._idle_timers.values():
        task.cancel()
    lessons._idle_timers.clear()
    _clear_dir(UPLOADS_DIR)
    _clear_dir(BACKUPS_DIR)


@pytest.fixture
async def db(fresh_database):
    conn = await asyncpg.connect(
        user=database.DB_USER, password=database.DB_PASSWORD, host=database.DB_HOST, database=DB_NAME,
    )
    await database.init_jsonb_codec(conn)
    yield conn
    await conn.close()


class Api:
    """Клиент от имени одного пользователя; `user` — строка из таблицы users или None для гостя."""

    def __init__(self, client: httpx.AsyncClient, user: dict | None):
        self.client = client
        self.user = user

    @property
    def id(self) -> int:
        return self.user["id"]

    @property
    def login(self) -> str:
        return self.user["login"]

    async def request(self, method: str, url: str, *, draft: bool = False, **kwargs) -> httpx.Response:
        headers = kwargs.pop("headers", {}) or {}
        if draft:
            headers["X-Content-View"] = "draft"
        return await self.client.request(method, url, headers=headers, **kwargs)

    async def get(self, url, **kw):
        return await self.request("GET", url, **kw)

    async def post(self, url, **kw):
        return await self.request("POST", url, **kw)

    async def put(self, url, **kw):
        return await self.request("PUT", url, **kw)

    async def patch(self, url, **kw):
        return await self.request("PATCH", url, **kw)

    async def delete(self, url, **kw):
        return await self.request("DELETE", url, **kw)

    async def ok(self, method: str, url: str, **kw):
        response = await self.request(method, url, **kw)
        assert response.status_code < 300, f"{method} {url} → {response.status_code}: {response.text}"
        return response.json() if response.content else None


class Users:
    def __init__(self, db: asyncpg.Connection, password_hash: str, clients: list):
        self.db = db
        self.password_hash = password_hash
        self.clients = clients
        self._count = 0

    async def create(self, role: str = "student", login: str | None = None, **fields) -> dict:
        self._count += 1
        login = login or f"{role}-{self._count}"
        row = await self.db.fetchrow(
            """
            INSERT INTO users (login, password, role, is_active, is_verified, position, is_anonymous)
            VALUES ($1, $2, $3, $4, true, (SELECT COALESCE(MAX(position), 0) + 1 FROM users), $5)
            RETURNING id, login, role
            """,
            login, self.password_hash, role, fields.get("is_active", True), fields.get("is_anonymous", False),
        )
        return dict(row)

    def client(self, user: dict | None = None, cookies: dict | None = None) -> Api:
        http = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
        if cookies:
            http.cookies.update(cookies)
        self.clients.append(http)
        return Api(http, user)

    async def login_as(self, user: dict) -> Api:
        token = await get_jwt_strategy().write_token(_TokenUser(user["id"]))
        return self.client(user, {"course_auth": token})

    async def teacher(self, login: str = "teacher") -> Api:
        return await self.login_as(await self.create("teacher", login))

    async def student(self, login: str | None = None, **fields) -> Api:
        return await self.login_as(await self.create("student", login, **fields))


class _TokenUser:
    def __init__(self, id: int):
        self.id = id


@pytest.fixture
async def users(db, password_hash):
    clients: list = []
    yield Users(db, password_hash, clients)
    for client in clients:
        await client.aclose()


@pytest.fixture
async def teacher(users) -> Api:
    return await users.teacher()


@pytest.fixture
async def student(users) -> Api:
    return await users.student("Петя")


@pytest.fixture
def anonymous(users) -> Api:
    return users.client()


@pytest.fixture
def content(db) -> Content:
    return Content(db)
