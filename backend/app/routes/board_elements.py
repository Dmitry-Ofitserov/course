import json

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..database import get_db
from ..auth.backend import current_teacher
from ..auth.models import User

router = APIRouter(prefix="/api/board-elements", tags=["board-elements"])

MAX_ELEMENTS = 200
MAX_BYTES = 2 * 1024 * 1024


class Element(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=80)
    objects: list[dict] = Field(min_length=1, max_length=500)


class ElementsUpdate(BaseModel):
    elements: list[Element] = Field(max_length=MAX_ELEMENTS)


async def _stored(conn: asyncpg.Connection) -> list:
    value = await conn.fetchval("SELECT value FROM course_settings WHERE key = 'board_elements'")
    return value if isinstance(value, list) else []


@router.get("")
async def read_board_elements(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    return {"elements": await _stored(conn)}


@router.put("")
async def save_board_elements(
    payload: ElementsUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    elements = [element.model_dump() for element in payload.elements]
    if len({element["id"] for element in elements}) != len(elements):
        raise HTTPException(status_code=400, detail="У элементов совпадают идентификаторы")
    if len(json.dumps(elements, ensure_ascii=False).encode()) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Сохранённые элементы занимают слишком много места")
    await conn.execute(
        """
        INSERT INTO course_settings (key, value) VALUES ('board_elements', $1)
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        """,
        elements,
    )
    return {"elements": elements}
