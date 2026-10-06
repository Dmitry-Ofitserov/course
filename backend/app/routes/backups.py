import secrets
from typing import List, Optional

import asyncpg
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_teacher
from ..auth.models import User
from .. import backups, scoring

router = APIRouter(prefix="/api/backups", tags=["backups"])


class CreateRequest(BaseModel):
    keys: Optional[List[str]] = None
    title: Optional[str] = None


class RestoreRequest(BaseModel):
    keys: List[str]


def _fail(error: backups.BackupError, status: int = 400):
    raise HTTPException(status_code=status, detail=str(error))


@router.get("")
async def list_backups(teacher: User = Depends(current_teacher)):
    return {
        "backups": backups.list_backups(),
        "dailyHour": backups.DAILY_HOUR,
        "keep": backups.KEEP,
    }


@router.get("/catalog")
async def get_catalog(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    return {"sections": await backups.catalog(conn)}


@router.get("/diffs")
async def get_diffs(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    ids = [meta["id"] for meta in backups.list_backups()]
    result = await backups.diff(conn, ids)
    return {backup_id: value["total"] for backup_id, value in result.items()}


@router.get("/{backup_id}/diff")
async def get_diff(
    backup_id: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    try:
        result = await backups.diff(conn, [backup_id])
    except backups.BackupError as error:
        _fail(error, 404)
    return result[backup_id]


@router.post("")
async def create_backup(
    payload: CreateRequest,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    title = (payload.title or "").strip()[:200] or None
    async with backups.LOCK:
        try:
            meta = await backups.create(conn, payload.keys, kind="manual", title=title, author=teacher.login)
        except backups.BackupError as error:
            _fail(error)
    print(f"[backup] {teacher.login} создал копию {meta['id']}")
    return meta


@router.post("/{backup_id}/restore")
async def restore_backup(
    backup_id: str,
    payload: RestoreRequest,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    async with backups.LOCK:
        try:
            result = await backups.restore(conn, backup_id, payload.keys, teacher.login)
        except backups.BackupError as error:
            _fail(error)
    await scoring.load_conversion(conn)
    return result


@router.get("/{backup_id}/download")
async def download_backup(backup_id: str, teacher: User = Depends(current_teacher)):
    try:
        backups.read_meta(backup_id)
        path = backups.archive_path(backup_id)
    except backups.BackupError as error:
        _fail(error, 404)
    return FileResponse(path, media_type="application/gzip", filename=f"backup-{backup_id}.tar.gz")


@router.post("/upload")
async def upload_backup(
    file: UploadFile = File(...),
    teacher: User = Depends(current_teacher),
):
    backups.BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    temp = backups.BACKUPS_DIR / f"upload-{secrets.token_hex(8)}.part"
    size = 0
    try:
        with open(temp, "wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > backups.MAX_UPLOAD_BYTES:
                    raise backups.BackupError("Файл слишком большой")
                out.write(chunk)
        async with backups.LOCK:
            meta = await backups.import_archive(temp, teacher.login)
    except backups.BackupError as error:
        _fail(error)
    finally:
        temp.unlink(missing_ok=True)
    print(f"[backup] {teacher.login} загрузил копию {meta['id']}")
    return meta


@router.delete("/{backup_id}")
async def delete_backup(backup_id: str, teacher: User = Depends(current_teacher)):
    async with backups.LOCK:
        try:
            backups.read_meta(backup_id)
            backups.remove(backup_id)
        except backups.BackupError as error:
            _fail(error, 404)
    print(f"[backup] {teacher.login} удалил копию {backup_id}")
    return {"status": "ok"}
