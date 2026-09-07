import asyncio
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, WebSocket, WebSocketDisconnect
import asyncpg
from fastapi_users.jwt import decode_jwt

from ..database import get_db, DB_USER, DB_PASSWORD, DB_HOST, DB_NAME, init_jsonb_codec
from ..auth.manager import SECRET
from ..auth.backend import current_active_user
from ..auth.models import User

router = APIRouter(tags=["board"])

BOARD_DIR = Path(__file__).parent.parent.parent / "uploads" / "board"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
AUDIENCE = ["fastapi-users:auth"]
CURSOR_COLORS = ["#ef4444", "#2563eb", "#16a34a", "#f59e0b", "#a855f7", "#ec4899", "#14b8a6", "#f97316"]


async def _open_conn() -> asyncpg.Connection:
    conn = await asyncpg.connect(user=DB_USER, password=DB_PASSWORD, database=DB_NAME, host=DB_HOST)
    await init_jsonb_codec(conn)
    return conn


class Room:
    def __init__(self):
        self.objects: list = []
        self.loaded = False
        self.clients: dict[WebSocket, dict] = {}
        self.lock = asyncio.Lock()
        self.next_color = 0

    def peers(self, exclude: WebSocket | None = None):
        return [
            {"clientId": info["clientId"], "name": info["name"], "color": info["color"]}
            for ws, info in self.clients.items() if ws is not exclude
        ]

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


rooms: dict[int, Room] = {}
_next_client_id = 0


def _get_room(lesson_id: int) -> Room:
    if lesson_id not in rooms:
        rooms[lesson_id] = Room()
    return rooms[lesson_id]


async def _persist(lesson_id: int, objects: list):
    conn = await _open_conn()
    try:
        await conn.execute(
            "UPDATE lessons SET board = $1 WHERE id = $2", {"objects": objects}, lesson_id
        )
    finally:
        await conn.close()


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
    (BOARD_DIR / filename).write_bytes(await file.read())
    return {"filename": filename}


@router.websocket("/ws/board/{lesson_id}")
async def board_ws(websocket: WebSocket, lesson_id: int):
    global _next_client_id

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

    conn = await _open_conn()
    try:
        user_row = await conn.fetchrow("SELECT login, role FROM users WHERE id = $1", user_id)
        lesson = await conn.fetchrow("SELECT student_id, board FROM lessons WHERE id = $1", lesson_id)
    finally:
        await conn.close()

    if user_row is None or lesson is None:
        await websocket.close(code=4404)
        return
    if user_row["role"] != "teacher" and lesson["student_id"] != user_id:
        await websocket.close(code=4403)
        return

    await websocket.accept()

    room = _get_room(lesson_id)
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
    })
    await room.broadcast({"type": "peer_join", **info}, exclude=websocket)

    try:
        while True:
            msg = await websocket.receive_json()
            t = msg.get("type")

            if t == "cursor":
                await room.broadcast(
                    {"type": "cursor", "clientId": client_id, "name": info["name"], "color": color,
                     "x": msg.get("x"), "y": msg.get("y")},
                    exclude=websocket,
                )
                continue

            if t == "add" and isinstance(msg.get("object"), dict):
                async with room.lock:
                    room.objects.append(msg["object"])
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "add", "object": msg["object"]}, exclude=websocket)

            elif t == "update" and isinstance(msg.get("object"), dict):
                obj = msg["object"]
                async with room.lock:
                    for i, o in enumerate(room.objects):
                        if o.get("id") == obj.get("id"):
                            room.objects[i] = obj
                            break
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "update", "object": obj}, exclude=websocket)

            elif t == "delete" and msg.get("id") is not None:
                async with room.lock:
                    room.objects = [o for o in room.objects if o.get("id") != msg["id"]]
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "delete", "id": msg["id"]}, exclude=websocket)

            elif t == "clear":
                async with room.lock:
                    room.objects = []
                    await _persist(lesson_id, room.objects)
                await room.broadcast({"type": "clear"}, exclude=websocket)

    except WebSocketDisconnect:
        pass
    finally:
        room.clients.pop(websocket, None)
        await room.broadcast({"type": "peer_leave", "clientId": client_id})
        if not room.clients:
            rooms.pop(lesson_id, None)
