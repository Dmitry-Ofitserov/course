from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
import asyncpg
from pydantic import BaseModel
from pathlib import Path

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..schemas import HiddenUpdate

THEORY_DIR = Path(__file__).parent.parent.parent / "uploads" / "theory"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}

router = APIRouter(prefix="/api/theory", tags=["theory"])


class SlideContent(BaseModel):
    text: str


class SlideCreate(BaseModel):
    task_id: int


@router.get("/slides")
async def list_slides(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    rows = await conn.fetch(
        "SELECT id, task_id, position, content, is_hidden FROM theory_slides ORDER BY task_id, position, id"
    )
    slides = [dict(row) for row in rows]
    if user.role != "teacher":
        slides = [s for s in slides if not s["is_hidden"]]
    return {"slides": slides}


@router.post("/slides")
async def create_slide(
    payload: SlideCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM theory_slides WHERE task_id = $1",
        payload.task_id,
    )
    content = {"text": ""}
    new_id = await conn.fetchval(
        "INSERT INTO theory_slides (task_id, position, content, is_hidden) VALUES ($1, $2, $3, true) RETURNING id",
        payload.task_id, max_pos + 1, content,
    )
    return {"id": new_id, "task_id": payload.task_id, "position": max_pos + 1, "content": content, "is_hidden": True}


@router.put("/slides/{slide_id}")
async def update_slide(
    slide_id: int,
    payload: SlideContent,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute(
        "UPDATE theory_slides SET content = $1 WHERE id = $2",
        {"text": payload.text}, slide_id,
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Слайд не найден")
    return {"status": "ok"}


@router.delete("/slides/{slide_id}")
async def delete_slide(
    slide_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute("DELETE FROM theory_slides WHERE id = $1", slide_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Слайд не найден")
    return {"status": "ok"}


@router.post("/slides/{slide_id}/hidden")
async def set_slide_hidden(
    slide_id: int,
    payload: HiddenUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute(
        "UPDATE theory_slides SET is_hidden = $1 WHERE id = $2",
        payload.is_hidden, slide_id,
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Слайд не найден")
    return {"status": "ok", "is_hidden": payload.is_hidden}


@router.post("/slides/{slide_id}/move")
async def move_slide(
    slide_id: int,
    direction: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if direction not in ("up", "down"):
        raise HTTPException(status_code=400, detail="Недопустимое направление")
    slide = await conn.fetchrow(
        "SELECT id, task_id, position FROM theory_slides WHERE id = $1", slide_id
    )
    if slide is None:
        raise HTTPException(status_code=404, detail="Слайд не найден")

    if direction == "up":
        neighbor = await conn.fetchrow(
            "SELECT id, position FROM theory_slides WHERE task_id = $1 AND position < $2 ORDER BY position DESC LIMIT 1",
            slide["task_id"], slide["position"],
        )
    else:
        neighbor = await conn.fetchrow(
            "SELECT id, position FROM theory_slides WHERE task_id = $1 AND position > $2 ORDER BY position ASC LIMIT 1",
            slide["task_id"], slide["position"],
        )
    if neighbor is None:
        return {"status": "ok"}

    await conn.execute(
        "UPDATE theory_slides SET position = $1 WHERE id = $2", neighbor["position"], slide["id"]
    )
    await conn.execute(
        "UPDATE theory_slides SET position = $1 WHERE id = $2", slide["position"], neighbor["id"]
    )
    return {"status": "ok"}


@router.post("/slides/{slide_id}/image")
async def upload_slide_image(
    slide_id: int,
    file: UploadFile = File(...),
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    extension = Path(file.filename or "").suffix.lower()
    if extension not in IMAGE_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")
    THEORY_DIR.mkdir(parents=True, exist_ok=True)
    safe = Path(file.filename or "file").name
    filename = safe
    counter = 1
    while (THEORY_DIR / filename).exists():
        filename = f"{Path(safe).stem}_{counter}{Path(safe).suffix}"
        counter += 1
    (THEORY_DIR / filename).write_bytes(await file.read())
    return {"filename": filename}
