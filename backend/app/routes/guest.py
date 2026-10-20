import re
import time
import urllib.parse
import uuid
from pathlib import Path

import asyncpg
from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field

from .. import guests, staging
from ..auth.backend import current_active_user, current_teacher, get_jwt_strategy
from ..auth.manager import UserManager, get_user_manager
from ..auth.models import User
from ..database import get_db
from ..security import COOKIE_SECURE
from .impersonation import AUTH_COOKIE, IMPERSONATOR_COOKIE, _set_cookie

router = APIRouter(prefix="/api/guest", tags=["guest"])

SOLUTIONS_DIR = Path(__file__).parent.parent.parent / "uploads" / "guest-solutions"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
SPREADSHEET_EXTENSIONS = {".xlsx", ".xls", ".csv", ".ods"}
MAX_FILE_BYTES = 20 * 1024 * 1024
MAX_CODE_LENGTH = 50_000
MAX_PAGE_LENGTH = 2_000_000
UNUSED_IMAGE_GRACE_SECONDS = 24 * 3600
SOLUTION_IMAGE = re.compile(r"/uploads/guest-solutions/([^\"'?#)\s<>]+)")


class SolutionPage(BaseModel):
    html: str = Field(max_length=MAX_PAGE_LENGTH)
    board: dict | None = None


class GuestSolutions(BaseModel):
    code: list[str] = Field(max_length=guests.MAX_CODE_SOLUTIONS)
    analytical: list[SolutionPage] = Field(max_length=guests.MAX_PAGES)
    spreadsheet: list[str] = Field(default=[], max_length=guests.MAX_SPREADSHEETS)


def _require_guest(user: User) -> None:
    if not guests.is_guest(user):
        raise HTTPException(status_code=403, detail="Только для пробного аккаунта")


@router.post("/start")
async def start_guest(
    request: Request,
    response: Response,
    conn: asyncpg.Connection = Depends(get_db),
    user_manager: UserManager = Depends(get_user_manager),
):
    client_ip = request.client.host if request.client else "unknown"
    if guests.GUEST_THROTTLE.blocked(client_ip):
        raise HTTPException(status_code=429, detail="Слишком много пробных входов. Попробуйте через час.")
    if await guests.live_count(conn) >= guests.MAX_LIVE_GUESTS:
        raise HTTPException(status_code=503, detail="Сейчас сайт пробует слишком много гостей. Попробуйте через несколько минут.")
    async with conn.transaction():
        user_id, number = await guests.create(conn)
    guests.GUEST_THROTTLE.fail(client_ip)
    user = await user_manager.get(user_id)
    _set_cookie(response, AUTH_COOKIE, await get_jwt_strategy().write_token(user))
    response.delete_cookie(IMPERSONATOR_COOKIE, path="/", secure=COOKIE_SECURE, httponly=True, samesite="lax")
    print(f"[guest] started #{number}", flush=True)
    return {"status": "ok", "number": number}


@router.post("/restart")
async def restart_guest(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    _require_guest(user)
    async with conn.transaction():
        await guests.restart(conn, user.id)
    return {"status": "ok"}


@router.post("/leave")
async def leave_guest(
    response: Response,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    _require_guest(user)
    async with conn.transaction():
        await guests.delete(conn, user.id)
    response.delete_cookie(AUTH_COOKIE, path="/", secure=COOKIE_SECURE, httponly=True, samesite="lax")
    return {"status": "ok"}


def _remove_unused_images(stored: dict) -> None:
    if not SOLUTIONS_DIR.is_dir():
        return
    used = set(SOLUTION_IMAGE.findall(str(stored))) | set(stored["spreadsheet"])
    used |= {urllib.parse.unquote(name) for name in used}
    settled = time.time() - UNUSED_IMAGE_GRACE_SECONDS
    for path in SOLUTIONS_DIR.iterdir():
        if path.is_file() and path.name not in used and path.stat().st_mtime < settled:
            path.unlink(missing_ok=True)


@router.get("/solutions")
async def read_guest_solutions(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    return await guests.editable_solutions(conn)


@router.put("/solutions")
async def save_guest_solutions(
    payload: GuestSolutions,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if any(len(code) > MAX_CODE_LENGTH for code in payload.code):
        raise HTTPException(status_code=400, detail="Слишком длинный код")
    code = [item for item in payload.code if item.strip()]
    pages = [
        {"html": page.html, **({"board": page.board} if page.board else {})}
        for page in payload.analytical
    ]
    sheets = list(dict.fromkeys(payload.spreadsheet))
    if any(Path(name).name != name or not (SOLUTIONS_DIR / name).is_file() for name in sheets):
        raise HTTPException(status_code=400, detail="Файл таблицы не найден — загрузите его заново")
    if not code and not pages and not sheets:
        raise HTTPException(status_code=400, detail="Нужно хотя бы одно решение: код, страница или таблица")
    stored = await guests.save_solutions(conn, code, pages, sheets)
    await staging.bump_version(conn)
    _remove_unused_images(stored)
    print(f"[guest] {teacher.login}: решения пробного аккаунта — код {len(code)}, страниц {len(pages)}, таблиц {len(sheets)}", flush=True)
    return stored


@router.post("/solutions/image")
async def upload_guest_solution_image(
    file: UploadFile = File(...),
    teacher: User = Depends(current_teacher),
):
    extension = Path(file.filename or "").suffix.lower()
    if extension not in IMAGE_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")
    data = await file.read()
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="Файл слишком большой")
    SOLUTIONS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{extension}"
    (SOLUTIONS_DIR / filename).write_bytes(data)
    return {"filename": filename}


@router.post("/solutions/spreadsheet")
async def upload_guest_solution_spreadsheet(
    file: UploadFile = File(...),
    teacher: User = Depends(current_teacher),
):
    safe = Path(file.filename or "").name
    extension = Path(safe).suffix.lower()
    if extension not in SPREADSHEET_EXTENSIONS or safe.startswith("."):
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")
    data = await file.read()
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="Файл слишком большой")
    SOLUTIONS_DIR.mkdir(parents=True, exist_ok=True)
    filename, counter = safe, 1
    while (SOLUTIONS_DIR / filename).exists():
        filename = f"{Path(safe).stem}_{counter}{Path(safe).suffix}"
        counter += 1
    (SOLUTIONS_DIR / filename).write_bytes(data)
    return {"filename": filename}
