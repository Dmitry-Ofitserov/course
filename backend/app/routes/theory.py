from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
import asyncpg
from pydantic import BaseModel
from pathlib import Path
import re

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..schemas import HiddenUpdate
from .. import staging
from ..solutions import public_page

THEORY_DIR = Path(__file__).parent.parent.parent / "uploads" / "theory"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
COLOR_PATTERN = re.compile(r"^#[0-9a-fA-F]{6}$")
DEFAULT_GROUP_COLOR = "#6b7280"

router = APIRouter(prefix="/api/theory", tags=["theory"])


BASIC_TASK = 0
MAX_TASK = 27


class SlideContent(BaseModel):
    text: str
    board: dict | None = None


class SlideCreate(BaseModel):
    task_id: int
    neighbor_id: int | None = None
    side: str = "right"


class SlideGroupAssign(BaseModel):
    group_id: int | None = None


class SlideTasks(BaseModel):
    task_ids: list[int]


class GroupCreate(BaseModel):
    title: str | None = None
    color: str | None = None


class GroupUpdate(BaseModel):
    title: str | None = None
    color: str | None = None


def _check_color(color: str) -> str:
    if not COLOR_PATTERN.match(color):
        raise HTTPException(status_code=400, detail="Недопустимый цвет")
    return color.lower()


def _check_task(task_id: int) -> int:
    if not BASIC_TASK <= task_id <= MAX_TASK:
        raise HTTPException(status_code=400, detail="Недопустимое задание")
    return task_id


async def _groups(conn: asyncpg.Connection) -> list[dict]:
    rows = await conn.fetch(
        "SELECT id, title, color, position FROM slide_groups ORDER BY position, id"
    )
    return [dict(row) for row in rows]


async def _task_links(conn: asyncpg.Connection, task_id: int) -> list[dict]:
    rows = await staging.overlay(
        conn, "slide_link",
        await conn.fetch(
            "SELECT id, slide_id, position FROM theory_slide_tasks WHERE task_id = $1", task_id
        ),
        "draft",
    )
    rows.sort(key=lambda row: (row["position"], row["id"]))
    return rows


async def _append_link(conn: asyncpg.Connection, slide_id: int, task_id: int) -> None:
    position = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) + 1 FROM theory_slide_tasks WHERE task_id = $1", task_id
    )
    await conn.execute(
        "INSERT INTO theory_slide_tasks (slide_id, task_id, position) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        slide_id, task_id, position,
    )


@router.get("/slides")
async def list_slides(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
    view: str = Depends(staging.content_view),
):
    slides = await staging.resolve(
        conn, "slide",
        await conn.fetch("SELECT id, group_id, content, is_hidden FROM theory_slides"),
        view,
    )
    if user.role != "teacher":
        slides = [
            {**s, "content": public_page(s["content"])}
            for s in slides if not s["is_hidden"]
        ]
    links = await conn.fetch("SELECT id, slide_id, task_id, position FROM theory_slide_tasks")
    if view == "draft":
        links = await staging.overlay(conn, "slide_link", links, view)
    by_slide: dict[int, list] = {}
    for link in links:
        by_slide.setdefault(link["slide_id"], []).append(link)

    placed = []
    for slide in slides:
        own = sorted(by_slide.get(slide["id"], []), key=lambda link: link["task_id"])
        tasks = [link["task_id"] for link in own]
        if not own:
            own = [{"id": None, "task_id": BASIC_TASK, "position": 10**6 + slide["id"]}]
            tasks = [BASIC_TASK]
        for link in own:
            placed.append({
                **slide,
                "task_id": link["task_id"],
                "position": link["position"],
                "link_id": link["id"],
                "tasks": tasks,
            })
    placed.sort(key=lambda slide: (slide["task_id"], slide["position"], slide["id"]))
    return {"slides": placed, "groups": await _groups(conn)}


@router.post("/slides")
async def create_slide(
    payload: SlideCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if payload.side not in ("left", "right"):
        raise HTTPException(status_code=400, detail="Недопустимая сторона")
    task_id = _check_task(payload.task_id)

    links = await conn.fetch(
        "SELECT id, slide_id FROM theory_slide_tasks WHERE task_id = $1 ORDER BY position, id", task_id
    )
    slide_ids = [row["slide_id"] for row in links]
    if payload.neighbor_id is None:
        target = len(links)
    elif payload.neighbor_id in slide_ids:
        index = slide_ids.index(payload.neighbor_id)
        target = index if payload.side == "left" else index + 1
    else:
        raise HTTPException(status_code=404, detail="Слайд не найден")

    content = {"text": ""}
    new_id = await conn.fetchval(
        "INSERT INTO theory_slides (content, is_hidden) VALUES ($1, true) RETURNING id", content,
    )
    link_id = await conn.fetchval(
        "INSERT INTO theory_slide_tasks (slide_id, task_id, position) VALUES ($1, $2, $3) RETURNING id",
        new_id, task_id, target + 1,
    )
    link_ids = [row["id"] for row in links]
    for position, current in enumerate(link_ids[:target] + [link_id] + link_ids[target:], start=1):
        await conn.execute(
            "UPDATE theory_slide_tasks SET position = $1 WHERE id = $2 AND position <> $1", position, current
        )
    await staging.stage(
        conn, "slide", new_id, {"hidden": False}, op="create",
        author_id=teacher.id, label="Новый слайд",
    )
    return {
        "id": new_id, "task_id": task_id, "group_id": None, "position": target + 1,
        "link_id": link_id, "tasks": [task_id], "content": content, "is_hidden": True,
    }


@router.put("/slides/{slide_id}")
async def update_slide(
    slide_id: int,
    payload: SlideContent,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM theory_slides WHERE id = $1", slide_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Слайд не найден")
    content = {"text": payload.text, **({"board": payload.board} if payload.board is not None else {})}
    await staging.stage_field(conn, "slide", slide_id, "content", content, author_id=teacher.id)
    return {"status": "ok"}


@router.delete("/slides/{slide_id}")
async def delete_slide(
    slide_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM theory_slides WHERE id = $1", slide_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Слайд не найден")

    pending_create = await conn.fetchval(
        "SELECT 1 FROM content_revisions WHERE entity_kind = 'slide' AND entity_id = $1 AND state = 'draft' AND op = 'create'",
        slide_id,
    )
    if pending_create:
        await _perform_delete_slide(conn, slide_id)
        await staging.bump_version(conn)
        return {"status": "ok", "staged": False}

    await staging.stage(
        conn, "slide", slide_id, {}, op="delete", author_id=teacher.id, label="Слайд удалён",
    )
    await staging.bump_version(conn)
    return {"status": "ok", "staged": True}


async def _perform_delete_slide(conn, slide_id: int) -> bool:
    link_ids = [
        row["id"] for row in await conn.fetch("SELECT id FROM theory_slide_tasks WHERE slide_id = $1", slide_id)
    ]
    result = await conn.execute("DELETE FROM theory_slides WHERE id = $1", slide_id)
    await staging.forget_entities(conn, "slide", [slide_id])
    await staging.forget_entities(conn, "slide_link", link_ids)
    return not result.endswith(" 0")


@router.post("/slides/{slide_id}/hidden")
async def set_slide_hidden(
    slide_id: int,
    payload: HiddenUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM theory_slides WHERE id = $1", slide_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Слайд не найден")

    if payload.is_hidden:
        await conn.execute("UPDATE theory_slides SET is_hidden = true WHERE id = $1", slide_id)
        await staging.drop_keys(conn, "slide", slide_id, ["hidden"])
        await staging.bump_version(conn)
        return {"status": "ok", "is_hidden": True, "staged": False}

    await staging.stage(conn, "slide", slide_id, {"hidden": False}, author_id=teacher.id)
    return {"status": "ok", "is_hidden": False, "staged": True}


@router.post("/slides/{slide_id}/move")
async def move_slide(
    slide_id: int,
    direction: str,
    task_id: int | None = None,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if direction not in ("up", "down"):
        raise HTTPException(status_code=400, detail="Недопустимое направление")
    if task_id is None:
        tasks = [row["task_id"] for row in await conn.fetch("SELECT task_id FROM theory_slide_tasks WHERE slide_id = $1", slide_id)]
        if len(tasks) != 1:
            raise HTTPException(status_code=400, detail="Укажите задание")
        task_id = tasks[0]
    rows = await _task_links(conn, _check_task(task_id))
    index = next((i for i, row in enumerate(rows) if row["slide_id"] == slide_id), None)
    if index is None:
        raise HTTPException(status_code=404, detail="Слайд не найден")
    target = index - 1 if direction == "up" else index + 1
    if not 0 <= target < len(rows):
        return {"status": "ok"}
    rows[index], rows[target] = rows[target], rows[index]

    changed = [
        (row["id"], {"position": position})
        for position, row in enumerate(rows, start=1)
        if row["position"] != position
    ]
    if changed:
        await staging.stage_order(
            conn, "slide_link", f"order-slides:{task_id}", changed,
            author_id=teacher.id, label="Порядок слайдов",
        )
    return {"status": "ok", "staged": True}


@router.put("/slides/{slide_id}/tasks")
async def set_slide_tasks(
    slide_id: int,
    payload: SlideTasks,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM theory_slides WHERE id = $1", slide_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Слайд не найден")
    wanted = {_check_task(task_id) for task_id in payload.task_ids}
    if len(wanted) > 1:
        wanted.discard(BASIC_TASK)
    if not wanted:
        wanted = {BASIC_TASK}

    current = await conn.fetch("SELECT id, task_id FROM theory_slide_tasks WHERE slide_id = $1", slide_id)
    dropped = [row["id"] for row in current if row["task_id"] not in wanted]
    if dropped:
        await conn.execute("DELETE FROM theory_slide_tasks WHERE id = ANY($1::int[])", dropped)
        await staging.forget_entities(conn, "slide_link", dropped)
    for task_id in sorted(wanted - {row["task_id"] for row in current}):
        await _append_link(conn, slide_id, task_id)
    await staging.bump_version(conn)
    return {"status": "ok", "tasks": sorted(wanted)}


@router.post("/slides/{slide_id}/group")
async def set_slide_group(
    slide_id: int,
    payload: SlideGroupAssign,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM theory_slides WHERE id = $1", slide_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Слайд не найден")
    if payload.group_id is not None:
        group = await conn.fetchval("SELECT 1 FROM slide_groups WHERE id = $1", payload.group_id)
        if group is None:
            raise HTTPException(status_code=404, detail="Группа не найдена")
    await conn.execute(
        "UPDATE theory_slides SET group_id = $1 WHERE id = $2", payload.group_id, slide_id
    )
    await staging.bump_version(conn)
    return {"status": "ok", "group_id": payload.group_id}


@router.get("/groups")
async def list_slide_groups(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    return {"groups": await _groups(conn)}


@router.post("/groups")
async def create_slide_group(
    payload: GroupCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    title = (payload.title or "").strip() or "Новая группа"
    color = _check_color(payload.color) if payload.color else DEFAULT_GROUP_COLOR
    max_position = await conn.fetchval("SELECT COALESCE(MAX(position), 0) FROM slide_groups")
    group_id = await conn.fetchval(
        "INSERT INTO slide_groups (title, color, position) VALUES ($1, $2, $3) RETURNING id",
        title, color, max_position + 1,
    )
    await staging.bump_version(conn)
    return {"id": group_id, "title": title, "color": color, "position": max_position + 1}


@router.put("/groups/{group_id}")
async def update_slide_group(
    group_id: int,
    payload: GroupUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    fields, values = [], []
    if payload.title is not None:
        title = payload.title.strip()
        if not title:
            raise HTTPException(status_code=400, detail="Название не может быть пустым")
        values.append(title)
        fields.append(f"title = ${len(values)}")
    if payload.color is not None:
        values.append(_check_color(payload.color))
        fields.append(f"color = ${len(values)}")
    if not fields:
        return {"status": "ok"}
    values.append(group_id)
    result = await conn.execute(
        f"UPDATE slide_groups SET {', '.join(fields)} WHERE id = ${len(values)}", *values
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Группа не найдена")
    await staging.bump_version(conn)
    return {"status": "ok"}


@router.post("/groups/{group_id}/move")
async def move_slide_group(
    group_id: int,
    direction: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if direction not in ("up", "down"):
        raise HTTPException(status_code=400, detail="Недопустимое направление")
    groups = await _groups(conn)
    index = next((i for i, group in enumerate(groups) if group["id"] == group_id), None)
    if index is None:
        raise HTTPException(status_code=404, detail="Группа не найдена")
    target = index - 1 if direction == "up" else index + 1
    if not 0 <= target < len(groups):
        return {"status": "ok"}
    groups[index], groups[target] = groups[target], groups[index]
    for position, group in enumerate(groups, start=1):
        if group["position"] != position:
            await conn.execute(
                "UPDATE slide_groups SET position = $1 WHERE id = $2", position, group["id"]
            )
    await staging.bump_version(conn)
    return {"status": "ok"}


@router.delete("/groups/{group_id}")
async def delete_slide_group(
    group_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute("DELETE FROM slide_groups WHERE id = $1", group_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Группа не найдена")
    await staging.bump_version(conn)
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


staging.register_deleter("slide", _perform_delete_slide)
