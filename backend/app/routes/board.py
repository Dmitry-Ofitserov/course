import asyncio
import math
import re
from datetime import datetime, timezone
from types import SimpleNamespace
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, WebSocket, WebSocketDisconnect
import asyncpg
from fastapi_users.jwt import decode_jwt

from ..database import connection, get_db
from ..auth.manager import SECRET
import json
import time

from ..security import PUBLIC_URL, origin_allowed
from ..auth.backend import current_active_user
from ..auth.models import User
from .lessons import teacher_joined_board, teacher_left_board, lesson_is_active, on_lesson_state
from .. import guests, notify
from ..levels import require_level_open
from .problems import _resolve_attempt_id, _visible_problem_ids

MAX_ROOM_CLIENTS = 20
MAX_BOARD_OBJECTS = 5000
MAX_OBJECT_BYTES = 256 * 1024
BOARD_MESSAGES_PER_SECOND = 200
BOARD_IMAGE_PREFIX = f"{PUBLIC_URL}/backend/uploads/board/"


def _viewport(msg: dict) -> dict | None:
    rect = {}
    for key in ("x", "y", "w", "h"):
        value = msg.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            return None
        rect[key] = value
    return rect if rect["w"] > 0 and rect["h"] > 0 else None


def _acceptable(obj) -> bool:
    if not isinstance(obj, dict) or len(json.dumps(obj, ensure_ascii=False)) > MAX_OBJECT_BYTES:
        return False
    if obj.get("type") == "image":
        src = obj.get("src")
        return isinstance(src, str) and src.startswith(BOARD_IMAGE_PREFIX) and ".." not in src
    return True


def _move_before(objects: list, ids: list, before) -> list:
    """Порядок объектов — порядок слоёв; перенос сохраняет относительный порядок переносимых."""
    moved = set(ids)
    picked = [o for o in objects if o.get("id") in moved]
    rest = [o for o in objects if o.get("id") not in moved]
    at = next((i for i, o in enumerate(rest) if o.get("id") == before), len(rest))
    return rest[:at] + picked + rest[at:]


def _keep_secret(new: dict, old: dict) -> dict:
    """Секретный режим виджета переключает только учитель."""
    kept = {k: v for k, v in new.items() if k != "secret"}
    if "secret" in old:
        kept["secret"] = old["secret"]
    return kept


router = APIRouter(tags=["board"])

BOARD_DIR = Path(__file__).parent.parent.parent / "uploads" / "board"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
AUDIENCE = ["fastapi-users:auth"]
CURSOR_COLORS = ["#ef4444", "#2563eb", "#16a34a", "#f59e0b", "#a855f7", "#ec4899", "#14b8a6", "#f97316"]
CODE_PERSIST_DELAY_SECONDS = 2
CODE_MAX_UNITS = 200_000


def _apply_changes(text: str, changes) -> str:
    if not isinstance(changes, list):
        raise ValueError
    units = text.encode("utf-16-le", "surrogatepass")
    out = []
    pos = 0
    for part in changes:
        if isinstance(part, int) and not isinstance(part, bool) and part >= 0:
            out.append(units[pos:pos + part * 2])
            pos += part * 2
        elif (
            isinstance(part, list) and part
            and isinstance(part[0], int) and not isinstance(part[0], bool) and part[0] >= 0
            and all(isinstance(line, str) for line in part[1:])
        ):
            pos += part[0] * 2
            out.append("\n".join(part[1:]).encode("utf-16-le", "surrogatepass"))
        else:
            raise ValueError
        if pos > len(units):
            raise ValueError
    if pos != len(units):
        raise ValueError
    return b"".join(out).decode("utf-16-le", "surrogatepass")


class CodeDoc:
    def __init__(self, text: str, target: tuple[int, int, int] | None = None, student_writable: bool = True):
        self.text = text
        self.updates: list = []
        self.target = target
        self.student_writable = student_writable
        self.dirty = False

    @property
    def version(self) -> int:
        return len(self.updates)


class Room:
    def __init__(self):
        self.objects: list = []
        self.loaded = False
        self.clients: dict[WebSocket, dict] = {}
        self.lock = asyncio.Lock()
        self.next_color = 0
        self.docs: dict[str, CodeDoc] = {}
        self.code_dirty = False
        self.persist_task: asyncio.Task | None = None
        self.lesson_active = False
        self.view_lock: dict | None = None
        self.view_lock_owner: str | None = None

    def peers(self, exclude: WebSocket | None = None):
        return [
            {"clientId": info["clientId"], "name": info["name"], "color": info["color"]}
            for ws, info in self.clients.items() if ws is not exclude
        ]

    def widget(self, widget_id: str) -> dict | None:
        return next(
            (o for o in self.objects if o.get("id") == widget_id and o.get("type") == "widget"),
            None,
        )

    def doc(self, widget_id: str) -> CodeDoc | None:
        if widget_id not in self.docs:
            obj = self.widget(widget_id)
            if obj is None or obj.get("kind") != "python":
                return None
            code = obj.get("code")
            self.docs[widget_id] = CodeDoc(code if isinstance(code, str) else "")
        return self.docs[widget_id]

    async def broadcast(self, message: dict, exclude: WebSocket | None = None):
        dead = []
        for ws in list(self.clients.keys()):
            if ws is exclude:
                continue
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.clients.pop(ws, None)


async def _broadcast_lesson_state(lesson_id: int, active: bool) -> None:
    room = rooms.get(lesson_id)
    if room is not None:
        room.lesson_active = active
        await room.broadcast({"type": "lesson_state", "active": active})


rooms: dict[int, Room] = {}
_next_client_id = 0
GUEST_IMAGE_LIMIT = 3 * 1024 * 1024

guests.on_wipe(lambda lesson_id: rooms.pop(lesson_id, None))


def _get_room(lesson_id: int) -> Room:
    if lesson_id not in rooms:
        rooms[lesson_id] = Room()
    return rooms[lesson_id]


async def _persist(lesson_id: int, objects: list):
    async with connection() as conn:
        await conn.execute(
            "UPDATE lessons SET board = $1 WHERE id = $2", {"objects": objects}, lesson_id
        )


PROBLEM_DOC = re.compile(r"(?P<widget>[^#]+)#(?P<problem>\d{1,9}):(?P<attempt>\d{1,4})")


async def _problem_doc(room: Room, student_id: int, doc_id: str) -> CodeDoc | None:
    # Код ученика в виджете задачи: документ `<виджет>#<задача>:<попытка>`, сохраняется в его решение.
    if doc_id in room.docs:
        return room.docs[doc_id]
    match = PROBLEM_DOC.fullmatch(doc_id)
    if match is None:
        return None
    widget = room.widget(match["widget"])
    if widget is None or widget.get("kind") != "problem":
        return None
    problem_id, position = int(match["problem"]), int(match["attempt"])
    async with connection() as conn:
        attempt_id = await _resolve_attempt_id(conn, problem_id, position)
        if attempt_id is None:
            return None
        code = await conn.fetchval(
            "SELECT code FROM user_solutions WHERE user_id = $1 AND attempt_id = $2", student_id, attempt_id,
        )
        writable = bool(await _visible_problem_ids(conn, [problem_id]))
        if writable:
            try:
                await require_level_open(conn, SimpleNamespace(role="student"), student_id, problem_id)
            except HTTPException:
                writable = False
    if doc_id in room.docs:
        return room.docs[doc_id]
    doc = CodeDoc(code or "", (student_id, problem_id, attempt_id), writable)
    room.docs[doc_id] = doc
    return doc


async def _doc(room: Room, student_id: int, doc_id: str) -> CodeDoc | None:
    return await _problem_doc(room, student_id, doc_id) if "#" in doc_id else room.doc(doc_id)


async def _save_problem_docs(room: Room, prefix: str | None = None):
    saved = []
    for doc_id, doc in list(room.docs.items()):
        if doc.target is None or not doc.dirty or (prefix is not None and not doc_id.startswith(prefix)):
            continue
        doc.dirty = False
        student_id, problem_id, attempt_id = doc.target
        async with connection() as conn:
            await conn.execute("""
                INSERT INTO user_solutions (user_id, attempt_id, code, code_updated_at)
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (user_id, attempt_id)
                DO UPDATE SET code = $3, code_updated_at = $4
            """, student_id, attempt_id, doc.text, datetime.now(timezone.utc))
        saved.append((student_id, problem_id))
    for student_id, problem_id in saved:
        await notify.invalidate(student_id, "solution", problemId=problem_id)


async def _flush_code(lesson_id: int, room: Room):
    if not room.code_dirty:
        return
    room.code_dirty = False
    async with room.lock:
        await _persist(lesson_id, room.objects)
    await _save_problem_docs(room)


async def _persist_code_later(lesson_id: int, room: Room):
    await asyncio.sleep(CODE_PERSIST_DELAY_SECONDS)
    await _flush_code(lesson_id, room)


def _schedule_code_persist(lesson_id: int, room: Room):
    room.code_dirty = True
    if room.persist_task is None or room.persist_task.done():
        room.persist_task = asyncio.create_task(_persist_code_later(lesson_id, room))


@router.post("/api/board/{lesson_id}/image")
async def upload_board_image(
    lesson_id: int,
    file: UploadFile = File(...),
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    lesson = await conn.fetchrow("SELECT student_id FROM lessons WHERE id = $1", lesson_id)
    if lesson is None:
        raise HTTPException(status_code=404, detail="Урок не найден")
    if user.role != "teacher" and lesson["student_id"] != user.id:
        raise HTTPException(status_code=403, detail="Доступ запрещён")

    extension = Path(file.filename or "").suffix.lower()
    if extension not in IMAGE_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")
    BOARD_DIR.mkdir(parents=True, exist_ok=True)
    safe = Path(file.filename or "file").name
    filename = safe
    counter = 1
    while (BOARD_DIR / filename).exists():
        filename = f"{Path(safe).stem}_{counter}{Path(safe).suffix}"
        counter += 1
    data = await file.read()
    if guests.is_guest(user) and len(data) > GUEST_IMAGE_LIMIT:
        raise HTTPException(status_code=413, detail="В пробном аккаунте картинка должна быть меньше 3 МБ")
    (BOARD_DIR / filename).write_bytes(data)
    return {"filename": filename}


@router.websocket("/ws/board/{lesson_id}")
async def board_ws(websocket: WebSocket, lesson_id: int):
    global _next_client_id

    if not origin_allowed(websocket.headers.get("origin")):
        await websocket.close(code=4403)
        return
    token = websocket.cookies.get("course_auth")
    user_id = None
    if token:
        try:
            data = decode_jwt(token, SECRET, AUDIENCE)
            user_id = int(data["sub"])
        except Exception:
            user_id = None
    if user_id is None:
        await websocket.close(code=4401)
        return

    async with connection() as conn:
        user_row = await conn.fetchrow("SELECT login, role FROM users WHERE id = $1 AND is_active", user_id)
        lesson = await conn.fetchrow("SELECT student_id, board FROM lessons WHERE id = $1", lesson_id)
        lesson_active = await lesson_is_active(conn, lesson_id)

    if user_row is None or lesson is None:
        await websocket.close(code=4404)
        return
    if user_row["role"] != "teacher" and lesson["student_id"] != user_id:
        await websocket.close(code=4403)
        return

    room = _get_room(lesson_id)
    room.lesson_active = lesson_active
    if len(room.clients) >= MAX_ROOM_CLIENTS:
        await websocket.close(code=4008)
        return
    await websocket.accept()

    if not room.loaded:
        board = lesson["board"] if isinstance(lesson["board"], dict) else {}
        room.objects = board.get("objects", []) if isinstance(board, dict) else []
        room.loaded = True

    _next_client_id += 1
    client_id = str(_next_client_id)
    color = CURSOR_COLORS[room.next_color % len(CURSOR_COLORS)]
    room.next_color += 1
    info = {"clientId": client_id, "name": user_row["login"], "color": color}
    room.clients[websocket] = info

    await websocket.send_json({
        "type": "state",
        "clientId": client_id,
        "color": color,
        "objects": room.objects,
        "peers": room.peers(exclude=websocket),
        "lessonActive": lesson_active,
        "viewLock": room.view_lock,
    })
    await room.broadcast({"type": "peer_join", **info}, exclude=websocket)

    is_teacher = user_row["role"] == "teacher"
    if is_teacher:
        teacher_joined_board(lesson_id)

    try:
        window_start, window_count = time.monotonic(), 0
        while True:
            msg = await websocket.receive_json()
            now = time.monotonic()
            if now - window_start >= 1:
                window_start, window_count = now, 0
            window_count += 1
            if window_count > BOARD_MESSAGES_PER_SECOND:
                await websocket.close(code=4008)
                break
            if not isinstance(msg, dict):
                continue
            t = msg.get("type")

            if t == "cursor":
                await room.broadcast(
                    {"type": "cursor", "clientId": client_id, "name": info["name"], "color": color,
                     "x": msg.get("x"), "y": msg.get("y")},
                    exclude=websocket,
                )
                continue

            if t == "viewport":
                rect = _viewport(msg)
                if rect is not None and not is_teacher:
                    await room.broadcast(
                        {"type": "viewport", "clientId": client_id, "color": color, **rect},
                        exclude=websocket,
                    )
                continue

            if t in ("view_bring", "view_lock"):
                # Учитель переносит ученика к своему виду или держит его там, пока не отпустит.
                if not is_teacher:
                    continue
                rect = _viewport(msg)
                if t == "view_bring":
                    if rect is not None:
                        await room.broadcast({"type": "view_bring", **rect}, exclude=websocket)
                    continue
                if msg.get("active") is True and rect is not None:
                    room.view_lock, room.view_lock_owner = rect, client_id
                    await room.broadcast({"type": "view_lock", "active": True, **rect}, exclude=websocket)
                elif msg.get("active") is False:
                    room.view_lock = room.view_lock_owner = None
                    await room.broadcast({"type": "view_lock", "active": False}, exclude=websocket)
                continue

            if t == "add" and isinstance(msg.get("object"), dict):
                if len(room.objects) >= MAX_BOARD_OBJECTS or not _acceptable(msg["object"]):
                    continue
                async with room.lock:
                    room.objects.append(msg["object"])
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "add", "object": msg["object"]}, exclude=websocket)

            elif t == "update" and isinstance(msg.get("object"), dict):
                obj = msg["object"]
                if not _acceptable(obj):
                    continue
                async with room.lock:
                    for i, o in enumerate(room.objects):
                        if o.get("id") == obj.get("id"):
                            if not is_teacher:
                                obj = _keep_secret(obj, o)
                            room.objects[i] = obj
                            break
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "update", "object": obj}, exclude=websocket)

            elif t == "move_layer" and isinstance(msg.get("ids"), list) and len(msg["ids"]) <= MAX_BOARD_OBJECTS:
                ids = [i for i in msg["ids"] if isinstance(i, str)]
                before = msg.get("before") if isinstance(msg.get("before"), str) else None
                async with room.lock:
                    room.objects = _move_before(room.objects, ids, before)
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "move_layer", "ids": ids, "before": before}, exclude=websocket)

            elif t == "patch" and msg.get("id") is not None and isinstance(msg.get("fields"), dict):
                fields = {k: v for k, v in msg["fields"].items() if k not in ("id", "type", "code")}
                if not is_teacher:
                    fields.pop("secret", None)
                target = next((o for o in room.objects if o.get("id") == msg["id"]), None)
                if target is None or not _acceptable({**target, **fields}):
                    continue
                async with room.lock:
                    for o in room.objects:
                        if o.get("id") == msg["id"]:
                            o.update(fields)
                            break
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "patch", "id": msg["id"], "fields": fields}, exclude=websocket)

            elif t == "code_join" and isinstance(msg.get("id"), str):
                doc = await _doc(room, lesson["student_id"], msg["id"])
                if doc is not None:
                    await websocket.send_json(
                        {"type": "code_doc", "id": msg["id"], "version": doc.version, "doc": doc.text}
                    )

            elif t == "code_pull" and isinstance(msg.get("id"), str) and isinstance(msg.get("version"), int):
                doc = await _doc(room, lesson["student_id"], msg["id"])
                if doc is not None and 0 <= msg["version"] <= doc.version:
                    await websocket.send_json({
                        "type": "code_updates", "id": msg["id"], "version": msg["version"],
                        "updates": doc.updates[msg["version"]:],
                    })

            elif t == "code_push" and isinstance(msg.get("id"), str) and isinstance(msg.get("updates"), list):
                widget_id = msg["id"]
                doc = await _doc(room, lesson["student_id"], widget_id)
                version = msg.get("version")
                if doc is None or not isinstance(version, int):
                    continue
                if not is_teacher and (not room.lesson_active or not doc.student_writable):
                    await websocket.send_json(
                        {"type": "code_doc", "id": widget_id, "version": doc.version, "doc": doc.text}
                    )
                    continue
                if version != doc.version:
                    if 0 <= version < doc.version:
                        await websocket.send_json({
                            "type": "code_updates", "id": widget_id, "version": version,
                            "updates": doc.updates[version:],
                        })
                    continue
                text = doc.text
                updates = []
                try:
                    for update in msg["updates"]:
                        text = _apply_changes(text, update["changes"])
                        updates.append({"clientID": str(update["clientID"]), "changes": update["changes"]})
                except (ValueError, KeyError, TypeError):
                    continue
                if not updates or len(text.encode("utf-16-le", "surrogatepass")) > CODE_MAX_UNITS * 2:
                    continue
                start = doc.version
                doc.text = text
                doc.updates.extend(updates)
                doc.dirty = True
                obj = room.widget(widget_id) if doc.target is None else None
                if obj is not None:
                    obj["code"] = text
                _schedule_code_persist(lesson_id, room)
                await room.broadcast({"type": "code_updates", "id": widget_id, "version": start, "updates": updates})

            elif t == "widget_event" and isinstance(msg.get("id"), str) and isinstance(msg.get("event"), dict):
                await room.broadcast(
                    {"type": "widget_event", "id": msg["id"], "event": msg["event"],
                     "name": info["name"], "clientId": client_id},
                    exclude=websocket,
                )

            elif t == "delete" and msg.get("id") is not None:
                if isinstance(msg["id"], str):
                    await _save_problem_docs(room, f"{msg['id']}#")
                    for doc_id in [d for d in room.docs if d.startswith(f"{msg['id']}#")]:
                        room.docs.pop(doc_id, None)
                async with room.lock:
                    room.objects = [o for o in room.objects if o.get("id") != msg["id"]]
                    room.docs.pop(msg["id"], None)
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "delete", "id": msg["id"]}, exclude=websocket)

            elif t == "clear":
                await _save_problem_docs(room)
                async with room.lock:
                    room.objects = []
                    room.docs.clear()
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "clear"}, exclude=websocket)

    except WebSocketDisconnect:
        pass
    finally:
        if is_teacher:
            teacher_left_board(lesson_id)
        room.clients.pop(websocket, None)
        await room.broadcast({"type": "peer_leave", "clientId": client_id})
        if room.view_lock_owner == client_id:
            room.view_lock = room.view_lock_owner = None
            await room.broadcast({"type": "view_lock", "active": False})
        if not room.clients:
            await _flush_code(lesson_id, room)
            if not room.clients:
                rooms.pop(lesson_id, None)


on_lesson_state(_broadcast_lesson_state)
