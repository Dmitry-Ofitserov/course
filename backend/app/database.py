import asyncio
import asyncpg
import json
from contextlib import asynccontextmanager
from typing import AsyncGenerator
import os
from dotenv import load_dotenv

load_dotenv()
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_NAME = os.getenv("DB_NAME", "course")
DB_POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "10"))

_pool: asyncpg.Pool | None = None
_pool_loop: asyncio.AbstractEventLoop | None = None
_pool_lock: asyncio.Lock | None = None


async def init_jsonb_codec(conn: asyncpg.Connection):
    await conn.set_type_codec(
        'jsonb',
        encoder=json.dumps,
        decoder=json.loads,
        schema='pg_catalog'
    )


async def get_pool() -> asyncpg.Pool:
    """Один пул на цикл событий: соединение с паролем SCRAM стоит ~45 мс, запрос по готовому — доли миллисекунды."""
    global _pool, _pool_loop, _pool_lock
    loop = asyncio.get_running_loop()
    if _pool is not None and _pool_loop is loop:
        return _pool
    if _pool_lock is None or _pool_loop is not loop:
        _pool, _pool_loop, _pool_lock = None, loop, asyncio.Lock()
    async with _pool_lock:
        if _pool is None:
            _pool = await asyncpg.create_pool(
                user=DB_USER,
                password=DB_PASSWORD,
                database=DB_NAME,
                host=DB_HOST,
                min_size=1,
                max_size=DB_POOL_SIZE,
                init=init_jsonb_codec,
            )
    return _pool


async def close_pool() -> None:
    global _pool, _pool_loop, _pool_lock
    pool, _pool, _pool_loop, _pool_lock = _pool, None, None, None
    if pool is not None:
        await pool.close()


@asynccontextmanager
async def connection() -> AsyncGenerator[asyncpg.Connection, None]:
    pool = await get_pool()
    async with pool.acquire() as conn:
        yield conn


async def get_db() -> AsyncGenerator[asyncpg.Connection, None]:
    async with connection() as conn:
        yield conn
