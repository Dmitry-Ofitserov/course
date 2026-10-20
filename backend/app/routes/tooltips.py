from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
import asyncpg
import json
from pathlib import Path
from pydantic import BaseModel
import re
import time
import urllib.parse
from typing import Any, Dict, List, Optional

from ..database import get_db
from .. import guests, staging, topics
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User

TOOLTIPS_DIR = Path(__file__).parent.parent.parent / "uploads" / "tooltips"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
SUBJECT_TYPES = {"group", "task", "variation", "topic", "tag"}
BLOCK_FORMATS = {"markdown", "html", "board"}
LOCKABLE_SUBJECTS = {"topic", "tag"}
UNUSED_IMAGE_GRACE_SECONDS = 24 * 3600
TOOLTIP_IMAGE = re.compile(r"/uploads/tooltips/([^\"'?#)\s<>]+)")

router = APIRouter(prefix="/api/tooltips", tags=["tooltips"])


class TooltipBlock(BaseModel):
    title: str = ""
    body: str = ""
    format: str = "markdown"
    locked: bool = False
    board: Optional[Dict[str, Any]] = None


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


def _blocks_of(content: Any, full: bool = True, unlocked: bool = True, guest: bool = False) -> List[Dict[str, Any]]:
    if isinstance(content, str):
        content = json.loads(content)
    blocks = []
    for block in (content or {}).get("blocks") or []:
        if not isinstance(block, dict):
            continue
        locked = bool(block.get("locked"))
        if locked and not full and (guest or not unlocked):
            sealed = {"title": "", "body": "", "format": "html", "locked": True, "sealed": True}
            if guest:
                sealed["guest"] = True
            blocks.append(sealed)
            continue
        item = {
            "title": str(block.get("title", "")),
            "body": str(block.get("body", "")),
            "format": block.get("format") if block.get("format") in BLOCK_FORMATS else "markdown",
            "locked": locked,
        }
        if full and isinstance(block.get("board"), dict):
            item["board"] = block["board"]
        blocks.append(item)
    return blocks


@router.get("")
async def list_tooltips(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
    view: str = Depends(staging.content_view),
):
    if user.role == "teacher":
        return {"tooltips": await tooltip_records(conn, view, include_hidden=True)}
    return {"tooltips": await tooltip_records(conn, view, include_hidden=False, student_id=user.id)}


async def tooltip_records(conn, view: str, include_hidden: bool, student_id: int | None = None) -> list:
    rows = await conn.fetch(
        "SELECT id, subject_type, subject_key, content, is_hidden FROM info_tooltips ORDER BY subject_type, id"
    )
    rows = await staging.resolve(conn, "tooltip", rows, view)
    if not include_hidden:
        rows = [row for row in rows if not row["is_hidden"]]
    unlocked = set() if include_hidden or student_id is None else await topics.unlocked_subjects(conn, student_id)
    guest = not include_hidden and student_id is not None and await guests.is_guest_id(conn, student_id)
    return [
        {
            "subject_type": row["subject_type"],
            "subject_key": row["subject_key"],
            "blocks": _blocks_of(
                row["content"],
                full=include_hidden,
                unlocked=(row["subject_type"], row["subject_key"]) in unlocked,
                guest=guest,
            ),
            "is_hidden": row["is_hidden"],
            "hasDraft": bool(row.get("hasDraft")),
        }
        for row in rows
    ]


def _image_names(value: Any) -> set:
    found = set()
    if isinstance(value, str):
        found.update(TOOLTIP_IMAGE.findall(value))
    elif isinstance(value, dict):
        for item in value.values():
            found |= _image_names(item)
    elif isinstance(value, list):
        for item in value:
            found |= _image_names(item)
    return found


async def _remove_unused_images(conn) -> None:
    if not TOOLTIPS_DIR.is_dir():
        return
    used = set()
    for row in await conn.fetch("SELECT content::text AS content FROM info_tooltips"):
        used |= _image_names(row["content"])
    for row in await conn.fetch("SELECT payload::text AS payload FROM content_revisions WHERE entity_kind = 'tooltip'"):
        used |= _image_names(row["payload"] or "")
    used = {urllib.parse.unquote(name) for name in used} | used
    settled = time.time() - UNUSED_IMAGE_GRACE_SECONDS
    for path in TOOLTIPS_DIR.iterdir():
        if path.is_file() and path.name not in used and path.stat().st_mtime < settled:
            path.unlink(missing_ok=True)


@router.put("")
async def save_tooltip(
    payload: TooltipSave,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    _assert_subject(payload.subject_type, payload.subject_key)
    lockable = payload.subject_type in LOCKABLE_SUBJECTS
    blocks = []
    for block in payload.blocks:
        item = {
            "title": block.title,
            "body": block.body,
            "format": block.format if block.format in BLOCK_FORMATS else "markdown",
            "locked": block.locked and lockable,
        }
        if item["format"] == "board" and block.board is not None:
            item["board"] = block.board
        blocks.append(item)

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
    await _remove_unused_images(conn)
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
        await _remove_unused_images(conn)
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
