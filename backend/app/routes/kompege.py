import asyncio
import re
from typing import List

from fastapi import APIRouter, Depends, HTTPException
import asyncpg
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_teacher
from ..auth.models import User
from .. import kompege, staging
from .tests import NUM_TASKS, TEST_FILES_DIR, _default_task_content

router = APIRouter(prefix="/api/tests/import/kompege", tags=["kompege"])

SOURCE_PREFIX = "kompege:"


class NewPanel(BaseModel):
    title: str
    zone: str = "yearly"


class ImportPayload(BaseModel):
    kim: int
    title: str
    numbers: List[int | None]
    api_base: str
    panel_id: int | None = None
    new_panel: NewPanel | None = None


def _raise(error: kompege.KompegeError):
    raise HTTPException(status_code=error.status, detail=str(error)) from error


async def _imported(conn) -> dict[int, dict]:
    rows = await conn.fetch(
        "SELECT id, title, source FROM tests WHERE source LIKE $1 ORDER BY id", SOURCE_PREFIX + "%"
    )
    result = {}
    for row in rows:
        suffix = row["source"][len(SOURCE_PREFIX):]
        if suffix.isdigit():
            result.setdefault(int(suffix), {"id": row["id"], "title": row["title"]})
    return result


@router.get("/archive")
async def get_archive(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    try:
        variants = await kompege.archive()
    except kompege.KompegeError as error:
        _raise(error)
    imported = await _imported(conn)
    return {"variants": [{**v, "imported": imported.get(v["kim"])} for v in variants]}


@router.get("/variant")
async def preview_variant(
    source: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    kim = kompege.parse_kim(source)
    if kim is None:
        raise HTTPException(status_code=400, detail="Не удалось распознать номер варианта — вставьте ссылку вида kompege.ru/variant?kim=…")
    try:
        data = await kompege.variant(kim)
    except kompege.KompegeError as error:
        _raise(error)
    entry = await kompege.archive_entry(kim)
    tasks = kompege.current_tasks(data["tasks"])
    numbers = kompege.suggest_numbers(tasks)
    return {
        "kim": kim,
        "title": (entry or {}).get("title") or str(data.get("description") or kim),
        "description": data.get("description") or "",
        "group": (entry or {}).get("group") or data.get("group") or "",
        "year": (entry or {}).get("year") or "",
        "imported": (await _imported(conn)).get(kim),
        "tasks": [
            {
                "index": index,
                "kompegeNumber": task.get("number"),
                "number": numbers[index],
                "snippet": re.sub(r"\\[()\[\]]", "", kompege.plain_text(str(task.get("text") or "")))[:200],
                "answer": kompege.answer_values(task.get("key")),
                "files": [item["name"] for item in kompege.file_items(task)],
                "images": str(task.get("text") or "").count("<img"),
            }
            for index, task in enumerate(tasks)
        ],
    }


@router.post("")
async def import_variant(
    payload: ImportPayload,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Введите название варианта")
    api_base = payload.api_base.strip().rstrip("/")
    if not re.fullmatch(r"https?://[^\s\"'<>]+", api_base):
        raise HTTPException(status_code=400, detail="Недопустимый адрес сервера")
    if payload.panel_id is None and (payload.new_panel is None or not payload.new_panel.title.strip()):
        raise HTTPException(status_code=400, detail="Выберите панель")
    if payload.panel_id is not None:
        exists = await conn.fetchval("SELECT 1 FROM test_panels WHERE id = $1", payload.panel_id)
        if exists is None:
            raise HTTPException(status_code=404, detail="Панель не найдена")

    existing = (await _imported(conn)).get(payload.kim)
    if existing is not None:
        raise HTTPException(status_code=409, detail=f"Этот вариант уже добавлен: «{existing['title']}»")

    try:
        data = await kompege.variant(payload.kim)
    except kompege.KompegeError as error:
        _raise(error)
    tasks = kompege.current_tasks(data["tasks"])
    if len(payload.numbers) != len(tasks):
        raise HTTPException(status_code=409, detail="Вариант на kompege.ru изменился — откройте его заново")
    chosen: dict[int, dict] = {}
    for number, task in zip(payload.numbers, tasks):
        if number is None:
            continue
        if not 1 <= number <= NUM_TASKS:
            raise HTTPException(status_code=400, detail=f"Недопустимый номер задания: {number}")
        if number in chosen:
            raise HTTPException(status_code=400, detail=f"Номер {number} выбран дважды")
        chosen[number] = task
    if not chosen:
        raise HTTPException(status_code=400, detail="Не выбрано ни одного задания")

    limit = asyncio.Semaphore(kompege.DOWNLOAD_CONCURRENCY)
    built = await asyncio.gather(*(
        kompege.build_content(task, number, api_base, TEST_FILES_DIR, limit)
        for number, task in chosen.items()
    ))
    contents = {number: content for number, (content, _) in zip(chosen, built)}
    warnings = [warning for _, task_warnings in built for warning in task_warnings]

    async with conn.transaction():
        if (await _imported(conn)).get(payload.kim) is not None:
            raise HTTPException(status_code=409, detail="Этот вариант уже добавлен")
        panel_id = payload.panel_id
        if panel_id is None:
            zone = payload.new_panel.zone if payload.new_panel.zone in ("yearly", "custom") else "yearly"
            min_pos = await conn.fetchval("SELECT COALESCE(MIN(position), 1) FROM test_panels")
            panel_id = await conn.fetchval(
                "INSERT INTO test_panels (title, position, zone) VALUES ($1, $2, $3) RETURNING id",
                payload.new_panel.title.strip(), min_pos - 1, zone,
            )
        max_pos = await conn.fetchval(
            "SELECT COALESCE(MAX(position), 0) FROM tests WHERE panel_id = $1", panel_id
        )
        test_id = await conn.fetchval(
            "INSERT INTO tests (panel_id, title, position, is_hidden, source) VALUES ($1, $2, $3, true, $4) RETURNING id",
            panel_id, title, max_pos + 1, f"{SOURCE_PREFIX}{payload.kim}",
        )
        for number in range(1, NUM_TASKS + 1):
            await conn.execute(
                "INSERT INTO test_tasks (test_id, task_number, content) VALUES ($1, $2, $3)",
                test_id, number, contents.get(number) or _default_task_content(),
            )
        await staging.stage(
            conn, "test", test_id, {"hidden": False}, op="create",
            author_id=teacher.id, label=f"Вариант с kompege.ru «{title}»",
        )

    print(f"[kompege] {teacher.login} импортировал вариант {payload.kim} как тест {test_id}", flush=True)
    return {"id": test_id, "title": title, "panelId": panel_id, "warnings": warnings}
