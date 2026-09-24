from fastapi import APIRouter, Depends, HTTPException
import asyncpg
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from .. import staging

router = APIRouter(prefix="/api/task-groups", tags=["task-groups"])

GROUP_TYPES = ("analytical", "spreadsheet", "code")
COLUMN_STEP = 210
COLUMN_SLOTS = 5
SECOND_ROW_Y = 425


class GroupCreate(BaseModel):
    title: str
    type: str


class GroupUpdate(BaseModel):
    title: str | None = None
    x: int | None = None
    y: int | None = None


class CardMove(BaseModel):
    group_id: int
    position: int


class CardTitle(BaseModel):
    title: str


async def _renumber(conn, group_id: int) -> None:
    rows = await conn.fetch(
        "SELECT task_id FROM task_cards WHERE group_id = $1 ORDER BY position, task_id", group_id
    )
    for index, row in enumerate(rows, start=1):
        await conn.execute(
            "UPDATE task_cards SET position = $1 WHERE task_id = $2", index, row["task_id"]
        )


@router.get("")
async def list_task_groups(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
    view: str = Depends(staging.content_view),
):
    groups = await conn.fetch(
        "SELECT id, slug, title, type, icon, x, y, position FROM task_groups ORDER BY position, id"
    )
    cards = await conn.fetch(
        "SELECT id, task_id, group_id, title, position FROM task_cards ORDER BY position, task_id"
    )
    cards = await staging.resolve(conn, "task_card", cards, view)
    by_group: dict[int, list] = {}
    for card in cards:
        by_group.setdefault(card["group_id"], []).append({
            "id": card["task_id"],
            "title": card["title"],
            "hasDraft": bool(card.get("hasDraft")),
        })
    return {
        "groups": [
            {
                "id": group["id"],
                "slug": group["slug"],
                "title": group["title"],
                "type": group["type"],
                "icon": group["icon"],
                "x": group["x"],
                "y": group["y"],
                "tasks": by_group.get(group["id"], []),
            }
            for group in groups
        ]
    }


@router.post("")
async def create_task_group(
    payload: GroupCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if payload.type not in GROUP_TYPES:
        raise HTTPException(status_code=400, detail="Недопустимый тип группы")
    title = payload.title.strip() or "Новая группа"
    max_position = await conn.fetchval("SELECT COALESCE(MAX(position), 0) FROM task_groups")
    taken = {(row["x"], row["y"]) for row in await conn.fetch("SELECT x, y FROM task_groups")}
    x, y = next(
        ((x, y) for y in (SECOND_ROW_Y, 0) for x in range(0, COLUMN_SLOTS * COLUMN_STEP, COLUMN_STEP) if (x, y) not in taken),
        (0, 0),
    )
    group_id = await conn.fetchval(
        """
        INSERT INTO task_groups (slug, title, type, x, y, position)
        VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5)
        RETURNING id
        """,
        title, payload.type, x, y, max_position + 1,
    )
    await conn.execute("UPDATE task_groups SET slug = $1 WHERE id = $2", f"group-{group_id}", group_id)
    return {"id": group_id, "slug": f"group-{group_id}", "title": title, "type": payload.type, "x": x, "y": y}


@router.put("/{group_id}")
async def update_task_group(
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
    for name, value in (("x", payload.x), ("y", payload.y)):
        if value is not None:
            values.append(value)
            fields.append(f"{name} = ${len(values)}")
    if not fields:
        return {"status": "ok"}
    values.append(group_id)
    result = await conn.execute(
        f"UPDATE task_groups SET {', '.join(fields)} WHERE id = ${len(values)}", *values
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Группа не найдена")
    return {"status": "ok"}


@router.delete("/{group_id}")
async def delete_task_group(
    group_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    group = await conn.fetchrow("SELECT slug FROM task_groups WHERE id = $1", group_id)
    if group is None:
        raise HTTPException(status_code=404, detail="Группа не найдена")
    left = await conn.fetchval("SELECT count(*) FROM task_cards WHERE group_id = $1", group_id)
    if left:
        raise HTTPException(status_code=400, detail="Сначала перенесите задания в другие группы")
    await conn.execute(
        "DELETE FROM info_tooltips WHERE subject_type = 'group' AND subject_key = $1", group["slug"]
    )
    await conn.execute("DELETE FROM task_groups WHERE id = $1", group_id)
    return {"status": "ok"}


@router.post("/tasks/{task_id}/move")
async def move_task_card(
    task_id: str,
    payload: CardMove,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    card = await conn.fetchrow("SELECT group_id FROM task_cards WHERE task_id = $1", task_id)
    if card is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")
    target = await conn.fetchval("SELECT id FROM task_groups WHERE id = $1", payload.group_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Группа не найдена")

    position = max(1, payload.position)
    await conn.execute(
        "UPDATE task_cards SET position = position + 1 WHERE group_id = $1 AND position >= $2 AND task_id <> $3",
        payload.group_id, position, task_id,
    )
    await conn.execute(
        "UPDATE task_cards SET group_id = $1, position = $2 WHERE task_id = $3",
        payload.group_id, position, task_id,
    )
    if card["group_id"] != payload.group_id:
        await _renumber(conn, card["group_id"])
    await _renumber(conn, payload.group_id)
    return {"status": "ok"}


@router.put("/tasks/{task_id}/title")
async def rename_task_card(
    task_id: str,
    payload: CardTitle,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Название не может быть пустым")
    card_id = await conn.fetchval("SELECT id FROM task_cards WHERE task_id = $1", task_id)
    if card_id is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")
    await staging.stage(conn, "task_card", card_id, {"title": title}, author_id=teacher.id)
    return {"status": "ok", "staged": True}
