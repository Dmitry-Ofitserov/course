import time
from datetime import datetime, timedelta, timezone
from typing import Any

import asyncpg
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from fastapi_users.jwt import decode_jwt

from ..database import DB_USER, DB_PASSWORD, DB_HOST, DB_NAME, init_jsonb_codec
from ..auth.manager import SECRET
from .. import notify
from .lessons import LESSON_AUTO_CLOSE_HOURS, on_lesson_state

router = APIRouter(tags=["presence"])

AUDIENCE = ["fastapi-users:auth"]
STALE_SECONDS = 45


class Client:
    def __init__(self, websocket: WebSocket, user_id: int, login: str, role: str):
        self.websocket = websocket
        self.user_id = user_id
        self.login = login
        self.role = role
        self.route = "/"
        self.focused = True
        self.touched = time.monotonic()

    async def send(self, payload: dict) -> None:
        try:
            await self.websocket.send_json(payload)
        except Exception:
            pass


_clients: dict[int, list[Client]] = {}
_follow: dict[int, int] = {}


async def _open_conn() -> asyncpg.Connection:
    conn = await asyncpg.connect(user=DB_USER, password=DB_PASSWORD, database=DB_NAME, host=DB_HOST)
    await init_jsonb_codec(conn)
    return conn


def _fresh(client: Client) -> bool:
    return time.monotonic() - client.touched < STALE_SECONDS


def _state_of(user_id: int) -> dict:
    clients = [c for c in _clients.get(user_id, []) if _fresh(c)]
    if not clients:
        return {"online": False, "focused": False, "route": None}
    clients.sort(key=lambda c: (c.focused, c.touched))
    newest = clients[-1]
    return {
        "online": True,
        "focused": any(c.focused for c in clients),
        "route": newest.route,
    }


async def _active_students(conn: asyncpg.Connection) -> set[int]:
    rows = await conn.fetch(
        "SELECT student_id, started_at FROM lessons WHERE started_at IS NOT NULL AND ended_at IS NULL"
    )
    cutoff = datetime.now(timezone.utc) - timedelta(hours=LESSON_AUTO_CLOSE_HOURS)
    return {row["student_id"] for row in rows if row["started_at"] > cutoff}


async def _roster(conn: asyncpg.Connection, active: set[int]) -> list[dict]:
    rows = await conn.fetch(
        "SELECT id, login, is_anonymous FROM users WHERE role <> 'teacher' AND is_active ORDER BY position NULLS LAST, login"
    )
    return [
        {
            "id": row["id"],
            "login": row["login"],
            "anonymous": row["is_anonymous"],
            **_state_of(row["id"]),
            "lessonActive": row["id"] in active,
            "followed": _follow.get(row["id"]) is not None,
        }
        for row in rows
    ]


def _public_roster(roster: list[dict]) -> list[dict]:
    return [
        {"id": entry["id"], "online": entry["online"], "focused": entry["focused"], "route": None}
        for entry in roster
        if not entry["anonymous"]
    ]


async def _teacher_entry(conn: asyncpg.Connection) -> dict | None:
    rows = await conn.fetch(
        "SELECT id, login FROM users WHERE role = 'teacher' AND is_active ORDER BY id"
    )
    if not rows:
        return None
    chosen = next((row for row in rows if _state_of(row["id"])["online"]), rows[0])
    return {"id": chosen["id"], "login": chosen["login"], **_state_of(chosen["id"])}


async def _broadcast(conn: asyncpg.Connection) -> None:
    if not _clients:
        return
    active = await _active_students(conn)
    roster = await _roster(conn, active)
    public = _public_roster(roster)
    teacher = await _teacher_entry(conn)
    for user_id, clients in list(_clients.items()):
        for client in list(clients):
            if client.role == "teacher":
                await client.send({
                    "type": "presence",
                    "students": roster,
                    "followWith": _follow.get(client.user_id),
                })
            else:
                await client.send({
                    "type": "presence",
                    "teacher": teacher,
                    "students": public,
                    "lessonActive": user_id in active,
                    "followWith": _follow.get(client.user_id),
                })


def _partner(user_id: int) -> int | None:
    return _follow.get(user_id)


async def _push_route(user_id: int, route: str) -> None:
    for client in _clients.get(user_id, []):
        await client.send({"type": "follow_go", "route": route})


async def _on_invalidate(user_id: int, payload: dict) -> None:
    targets = list(_clients.get(user_id, []))
    for owner, clients in _clients.items():
        if owner == user_id:
            continue
        targets.extend(client for client in clients if client.role == "teacher")
    for client in targets:
        await client.send(payload)


notify.on_invalidate(_on_invalidate)


@router.websocket("/ws/presence")
async def presence_socket(websocket: WebSocket):
    token = websocket.cookies.get("course_auth")
    if not token:
        await websocket.close(code=4001)
        return
    try:
        payload = decode_jwt(token, SECRET, AUDIENCE)
        user_id = int(payload["sub"])
    except Exception:
        await websocket.close(code=4001)
        return

    conn = await _open_conn()
    try:
        row = await conn.fetchrow("SELECT id, login, role FROM users WHERE id = $1", user_id)
        if row is None:
            await websocket.close(code=4001)
            return

        await websocket.accept()
        client = Client(websocket, row["id"], row["login"], row["role"])
        _clients.setdefault(user_id, []).append(client)
        await _broadcast(conn)

        while True:
            message = await websocket.receive_json()
            kind = message.get("type")
            client.touched = time.monotonic()

            if kind == "route":
                route = message.get("route")
                if isinstance(route, str) and len(route) <= 512:
                    client.route = route
                    if isinstance(message.get("focused"), bool):
                        client.focused = message["focused"]
                    partner = _partner(user_id)
                    if partner is not None and not message.get("induced"):
                        await _push_route(partner, route)
                    await _broadcast(conn)

            elif kind == "focus":
                if isinstance(message.get("focused"), bool):
                    client.focused = message["focused"]
                    await _broadcast(conn)

            elif kind == "follow_start" and client.role == "teacher":
                target = message.get("userId")
                if isinstance(target, int) and target != user_id:
                    for side in (user_id, target):
                        other = _follow.pop(side, None)
                        if other is not None:
                            _follow.pop(other, None)
                    _follow[user_id] = target
                    _follow[target] = user_id
                    await _push_route(target, client.route)
                    await _broadcast(conn)

            elif kind == "follow_stop":
                partner = _follow.pop(user_id, None)
                if partner is not None:
                    _follow.pop(partner, None)
                await _broadcast(conn)

            elif kind == "refresh":
                await _broadcast(conn)

            elif kind == "ping":
                await client.send({"type": "pong"})

    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        remaining = [c for c in _clients.get(user_id, []) if c is not client]
        if remaining:
            _clients[user_id] = remaining
        else:
            _clients.pop(user_id, None)
            partner = _follow.pop(user_id, None)
            if partner is not None:
                _follow.pop(partner, None)
        try:
            await _broadcast(conn)
        except Exception:
            pass
        await conn.close()


async def _on_lesson_state(lesson_id: int, active: bool) -> None:
    conn = await _open_conn()
    try:
        await _broadcast(conn)
    except Exception:
        pass
    finally:
        await conn.close()


on_lesson_state(_on_lesson_state)
