from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
import asyncpg
import json
from pathlib import Path
from pydantic import BaseModel
from typing import Any, Dict, List

from ..database import get_db
from .. import staging
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User

TOOLTIPS_DIR = Path(__file__).parent.parent.parent / "uploads" / "tooltips"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
SUBJECT_TYPES = {"group", "task", "variation", "topic"}
BLOCK_FORMATS = {"markdown", "html"}

router = APIRouter(prefix="/api/tooltips", tags=["tooltips"])


class TooltipBlock(BaseModel):
    title: str = ""
    body: str = ""
    format: str = "markdown"


class TooltipSave(BaseModel):
    subject_type: str
    subject_key: str
    blocks: List[TooltipBlock]


class TooltipHidden(BaseModel):
    subject_type: str
    subject_key: str
    is_hidden: bool


class TooltipDelete(BaseModel):
    subject_type: str
    subject_key: str


def _assert_subject(subject_type: str, subject_key: str):
    if subject_type not in SUBJECT_TYPES:
        raise HTTPException(status_code=400, detail="Недопустимый тип подсказки")
    if not subject_key or len(subject_key) > 200:
        raise HTTPException(status_code=400, detail="Недопустимый идентификатор подсказки")


def _blocks_of(content: Any) -> List[Dict[str, str]]:
    if isinstance(content, str):
        content = json.loads(content)
    blocks = (content or {}).get("blocks") or []
    return [
        {
            "title": str(block.get("title", "")),
            "body": str(block.get("body", "")),
            "format": block.get("format") if block.get("format") in BLOCK_FORMATS else "markdown",
        }
        for block in blocks
        if isinstance(block, dict)
    ]


@router.get("")
async def list_tooltips(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
    view: str = Depends(staging.content_view),
):
    return {"tooltips": await tooltip_records(conn, view, include_hidden=user.role == "teacher")}


async def tooltip_records(conn, view: str, include_hidden: bool) -> list:
    rows = await conn.fetch(
        "SELECT id, subject_type, subject_key, content, is_hidden FROM info_tooltips ORDER BY subject_type, id"
    )
    rows = await staging.resolve(conn, "tooltip", rows, view)
    if not include_hidden:
        rows = [row for row in rows if not row["is_hidden"]]
    return [
        {
            "subject_type": row["subject_type"],
            "subject_key": row["subject_key"],
            "blocks": _blocks_of(row["content"]),
            "is_hidden": row["is_hidden"],
            "hasDraft": bool(row.get("hasDraft")),
        }
        for row in rows
    ]


@router.put("")
async def save_tooltip(
    payload: TooltipSave,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    _assert_subject(payload.subject_type, payload.subject_key)
    blocks = [
        {
            "title": block.title,
            "body": block.body,
            "format": block.format if block.format in BLOCK_FORMATS else "markdown",
        }
        for block in payload.blocks
    ]

    if not blocks:
        removed_id = await conn.fetchval(
            "DELETE FROM info_tooltips WHERE subject_type = $1 AND subject_key = $2 RETURNING id",
            payload.subject_type, payload.subject_key,
        )
        if removed_id is not None:
            await staging.discard_entity(conn, "tooltip", removed_id)
        return {
            "subject_type": payload.subject_type,
            "subject_key": payload.subject_key,
            "blocks": [],
            "is_hidden": False,
            "deleted": True,
        }

    existing = await conn.fetchrow(
        "SELECT id, is_hidden FROM info_tooltips WHERE subject_type = $1 AND subject_key = $2",
        payload.subject_type, payload.subject_key,
    )
    if existing is None:
        tooltip_id = await conn.fetchval(
            """
            INSERT INTO info_tooltips (subject_type, subject_key, content, is_hidden, updated_at)
            VALUES ($1, $2, $3, true, now()) RETURNING id
            """,
            payload.subject_type, payload.subject_key, {"blocks": []},
        )
        patch = {"content": {"blocks": blocks}, "hidden": False}
        is_hidden = True
    else:
        tooltip_id = existing["id"]
        patch = {"content": {"blocks": blocks}}
        is_hidden = existing["is_hidden"]

    await staging.stage(conn, "tooltip", tooltip_id, patch, author_id=teacher.id)
    return {
        "subject_type": payload.subject_type,
        "subject_key": payload.subject_key,
        "blocks": blocks,
        "is_hidden": is_hidden,
        "hasDraft": True,
        "deleted": False,
    }


@router.post("/hidden")
async def set_tooltip_hidden(
    payload: TooltipHidden,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    _assert_subject(payload.subject_type, payload.subject_key)
    tooltip_id = await conn.fetchval(
        "SELECT id FROM info_tooltips WHERE subject_type = $1 AND subject_key = $2",
        payload.subject_type, payload.subject_key,
    )
    if tooltip_id is None:
        raise HTTPException(status_code=404, detail="Подсказка не найдена")

    if payload.is_hidden:
        await conn.execute(
            "UPDATE info_tooltips SET is_hidden = true, updated_at = now() WHERE id = $1", tooltip_id
        )
        await staging.drop_keys(conn, "tooltip", tooltip_id, ["hidden"])
        await staging.bump_version(conn)
        return {"status": "ok", "staged": False}

    await staging.stage(conn, "tooltip", tooltip_id, {"hidden": False}, author_id=teacher.id)
    return {"status": "ok", "staged": True}


@router.post("/delete")
async def delete_tooltip(
    payload: TooltipDelete,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    _assert_subject(payload.subject_type, payload.subject_key)
    removed_id = await conn.fetchval(
        "DELETE FROM info_tooltips WHERE subject_type = $1 AND subject_key = $2 RETURNING id",
        payload.subject_type, payload.subject_key,
    )
    if removed_id is not None:
        await staging.forget_entities(conn, "tooltip", [removed_id])
    return {"status": "ok"}


@router.post("/image")
async def upload_tooltip_image(
    file: UploadFile = File(...),
    teacher: User = Depends(current_teacher),
):
    extension = Path(file.filename or "").suffix.lower()
    if extension not in IMAGE_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")
    TOOLTIPS_DIR.mkdir(parents=True, exist_ok=True)
    safe = Path(file.filename or "file").name
    filename = safe
    counter = 1
    while (TOOLTIPS_DIR / filename).exists():
        filename = f"{Path(safe).stem}_{counter}{Path(safe).suffix}"
        counter += 1
    (TOOLTIPS_DIR / filename).write_bytes(await file.read())
    return {"filename": filename}
