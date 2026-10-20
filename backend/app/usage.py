import time
from datetime import datetime, timedelta, timezone

from .database import connection

NEW_VISIT_AFTER = timedelta(minutes=30)
CREDIT_CAP_SECONDS = 60
TRACKED_ROLES = {"student", "guest"}


async def current_session(conn, user_id: int, now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    row = await conn.fetchrow(
        "SELECT id, last_seen_at, guest_number FROM usage_sessions WHERE user_id = $1 ORDER BY started_at DESC, id DESC LIMIT 1",
        user_id,
    )
    if row is not None and (row["guest_number"] is not None or now - row["last_seen_at"] < NEW_VISIT_AFTER):
        return row["id"]
    return await conn.fetchval(
        "INSERT INTO usage_sessions (user_id, started_at, last_seen_at) VALUES ($1, $2, $2) RETURNING id",
        user_id, now,
    )


async def add_time(conn, user_id: int, seconds: int, on_board: bool) -> None:
    now = datetime.now(timezone.utc)
    session_id = await current_session(conn, user_id, now)
    await conn.execute(
        """
        UPDATE usage_sessions
        SET last_seen_at = $2, active_seconds = active_seconds + $3, board_seconds = board_seconds + $4
        WHERE id = $1
        """,
        session_id, now, seconds, seconds if on_board else 0,
    )
    if seconds > 0:
        await conn.execute(
            """
            INSERT INTO usage_hours (session_id, hour, active_seconds) VALUES ($1, date_trunc('hour', $2::timestamptz), $3)
            ON CONFLICT (session_id, hour) DO UPDATE SET active_seconds = usage_hours.active_seconds + $3
            """,
            session_id, now, seconds,
        )


async def count_answer(conn, user_id: int, solved: bool) -> None:
    session_id = await current_session(conn, user_id)
    await conn.execute(
        "UPDATE usage_sessions SET last_seen_at = now(), answers = answers + 1, solved = solved + $2 WHERE id = $1",
        session_id, 1 if solved else 0,
    )


class Meter:
    """Считает время одной вкладки: только пока она в фокусе и с ней что-то делали последние 10 минут."""

    def __init__(self, user_id: int, role: str, impersonated: bool):
        self.user_id = user_id
        self.tracked = role in TRACKED_ROLES and not impersonated
        self.active_since: float | None = None

    async def tick(self, active: bool, on_board: bool) -> None:
        if not self.tracked:
            return
        now = time.monotonic()
        if not active:
            self.active_since = None
            return
        seconds = 0 if self.active_since is None else int(min(now - self.active_since, CREDIT_CAP_SECONDS))
        self.active_since = now
        async with connection() as conn:
            await add_time(conn, self.user_id, seconds, on_board)
