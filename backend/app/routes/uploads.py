from urllib.parse import quote

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
import mimetypes
from pathlib import Path

from ..auth.backend import current_active_user
from ..auth.models import User
from ..database import get_db
from ..solutions import file_name, is_hidden
from .. import guests
from .problems import attempt_revealed


router = APIRouter(prefix="/uploads", tags=["uploads"])

UPLOADS_DIR = Path(__file__).parent.parent.parent / "uploads"
SOLUTION_TYPES = ("analytical", "spreadsheet")


def _safe(*parts: str) -> None:
    if any(bad in part for part in parts for bad in ("..", "/", "\\")):
        raise HTTPException(status_code=400, detail="Недопустимое имя файла")


def _existing(path: Path) -> Path:
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Файл не найден")
    return path


def _forbidden() -> HTTPException:
    return HTTPException(status_code=404, detail="Файл не найден")


def _needles(filename: str) -> tuple[str, str]:
    return filename, quote(filename)


def _content(value) -> dict:
    return value if isinstance(value, dict) else {}


def _lists(content: dict, folder: str, kind: str, filename: str) -> bool:
    solutions = content.get("solutions")
    items = solutions.get(kind) if isinstance(solutions, dict) else None
    if not isinstance(items, list):
        return False
    for item in items:
        if is_hidden(item):
            continue
        if file_name(item) == filename:
            return True
        page = item.get("html") if isinstance(item, dict) else None
        if isinstance(page, str) and any(f"{folder}/{kind}/{n}" in page for n in _needles(filename)):
            return True
    return False


def _embeds(content: dict, folder: str, kind: str, filename: str) -> bool:
    text = content.get("text")
    return isinstance(text, str) and any(f"{folder}/{kind}/{n}" in text for n in _needles(filename))


async def _problem_file_visible(conn: asyncpg.Connection, user_id: int, kind: str, filename: str, guest: bool = False) -> bool:
    rows = await conn.fetch(
        """
        SELECT pv.content,
               (SELECT count(*) FROM problem_variations o
                 WHERE o.task_tree_id = pv.task_tree_id AND NOT o.is_hidden AND o.position <= pv.position) AS visible_position,
               COALESCE(up.progress, 1) AS progress, COALESCE(up.reopened, '{}') AS reopened
        FROM problem_variations pv
        JOIN task_tree n ON n.id = pv.task_tree_id
        LEFT JOIN user_progress up ON up.task_tree_id = pv.task_tree_id AND up.user_id = $1
        WHERE NOT pv.is_hidden AND NOT n.is_hidden
          AND (strpos(pv.content::text, $2) > 0 OR strpos(pv.content::text, $3) > 0)
        """,
        user_id, *_needles(filename),
    )
    for row in rows:
        content = _content(row["content"])
        if _embeds(content, "correct-solutions", kind, filename):
            return True
        if not guest and _lists(content, "correct-solutions", kind, filename) and attempt_revealed(row["progress"], row["visible_position"], row["reopened"]):
            return True
    return False


async def _test_file_visible(conn: asyncpg.Connection, user_id: int, kind: str, filename: str, guest: bool = False) -> bool:
    rows = await conn.fetch(
        """
        SELECT tt.content,
               EXISTS (SELECT 1 FROM test_submissions s WHERE s.user_id = $1 AND s.test_id = tt.test_id) AS submitted
        FROM test_tasks tt
        JOIN tests t ON t.id = tt.test_id
        WHERE NOT t.is_hidden
          AND (strpos(tt.content::text, $2) > 0 OR strpos(tt.content::text, $3) > 0)
        """,
        user_id, *_needles(filename),
    )
    for row in rows:
        content = _content(row["content"])
        if _embeds(content, "test-solutions", kind, filename):
            return True
        if not guest and row["submitted"] and _lists(content, "test-solutions", kind, filename):
            return True
    return False


@router.get("/user-solutions/{login}/{filename}")
async def get_user_solution_file(login: str, filename: str, user: User = Depends(current_active_user)):
    _safe(login, filename)
    if user.role != "teacher" and user.login != login:
        raise _forbidden()
    return FileResponse(_existing(UPLOADS_DIR / "user-solutions" / login / filename))


@router.get("/problems/{filename}")
async def get_problem_image(filename: str, user: User = Depends(current_active_user)):
    _safe(filename)
    return FileResponse(_existing(UPLOADS_DIR / "problems" / filename))

CONDITION_MEDIA_TYPES = {
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".xls": "application/vnd.ms-excel",
    ".ods": "application/vnd.oasis.opendocument.spreadsheet",
    ".csv": "text/csv",
    ".txt": "text/plain",
    ".pdf": "application/pdf",
}


@router.get("/problem-files/{filename}")
async def get_problem_condition_file(filename: str, name: str | None = None, user: User = Depends(current_active_user)):
    _safe(filename)
    file_path = _existing(UPLOADS_DIR / "problem-files" / filename)
    media_type = CONDITION_MEDIA_TYPES.get(Path(filename).suffix.lower(), "application/octet-stream")
    download_name = Path(name).name if name else filename
    return FileResponse(file_path, filename=download_name, media_type=media_type)


@router.get("/test-files/{filename}")
async def get_test_condition_file(filename: str, name: str | None = None, user: User = Depends(current_active_user)):
    _safe(filename)
    file_path = _existing(UPLOADS_DIR / "test-files" / filename)
    extension = Path(filename).suffix.lower()
    media_type = CONDITION_MEDIA_TYPES.get(extension) or mimetypes.guess_type(filename)[0] or "application/octet-stream"
    if name is None:
        return FileResponse(file_path, media_type=media_type)
    return FileResponse(file_path, filename=Path(name).name or filename, media_type=media_type)


@router.get("/board/{filename}")
async def get_board_image(
    filename: str,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    _safe(filename)
    if user.role != "teacher":
        needles = [f"/uploads/board/{n}" for n in _needles(filename)]
        shown = await conn.fetchval(
            "SELECT true FROM lessons WHERE student_id = $1 "
            "AND (strpos(board::text, $2) > 0 OR strpos(board::text, $3) > 0) LIMIT 1",
            user.id, *needles,
        )
        if not shown:
            raise _forbidden()
    return FileResponse(_existing(UPLOADS_DIR / "board" / filename))


@router.get("/theory/{filename}")
async def get_theory_image(filename: str, user: User = Depends(current_active_user)):
    _safe(filename)
    return FileResponse(_existing(UPLOADS_DIR / "theory" / filename))


@router.get("/tooltips/{filename}")
async def get_tooltip_image(filename: str, user: User = Depends(current_active_user)):
    _safe(filename)
    return FileResponse(_existing(UPLOADS_DIR / "tooltips" / filename))


@router.get("/guest-solutions/{filename}")
async def get_guest_solution_image(filename: str, user: User = Depends(current_active_user)):
    _safe(filename)
    return FileResponse(_existing(UPLOADS_DIR / "guest-solutions" / filename))


@router.get("/test-solutions/{solution_type}/{filename}")
async def get_test_solution_file(
    solution_type: str,
    filename: str,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    _safe(filename)
    if solution_type not in SOLUTION_TYPES:
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")
    if user.role != "teacher" and not await _test_file_visible(conn, user.id, solution_type, filename, guests.is_guest(user)):
        raise _forbidden()
    return FileResponse(_existing(UPLOADS_DIR / "test-solutions" / solution_type / filename))


@router.get("/correct-solutions/{solution_type}/{filename}")
async def get_correct_solution_file(
    solution_type: str,
    filename: str,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    _safe(filename)
    if solution_type not in SOLUTION_TYPES:
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")
    if user.role != "teacher" and not await _problem_file_visible(conn, user.id, solution_type, filename, guests.is_guest(user)):
        raise _forbidden()
    file_path = _existing(UPLOADS_DIR / "correct-solutions" / solution_type / filename)

    media_type = "application/octet-stream"
    if filename.endswith(('.jpg', '.jpeg', '.png', '.gif', '.webp')):
        media_type = "image/jpeg" if filename.endswith('.jpg') else "image/png"
    elif filename.endswith(('.xlsx', '.xls')):
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

    return FileResponse(file_path, filename=filename, media_type=media_type)
