from typing import Dict

from fastapi import APIRouter, Depends, HTTPException
import asyncpg
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from .. import staging

router = APIRouter(prefix="/api/answer-counts", tags=["answer-counts"])

MAX_ROWS = 50


class CountsUpdate(BaseModel):
    counts: Dict[int, int]


async def _counts(conn, view: str) -> dict:
    rows = await conn.fetch("SELECT id, answers FROM task_answer_counts ORDER BY id")
    rows = await staging.resolve(conn, "answer_count", rows, view)
    return {
        "counts": {row["id"]: row["answers"] for row in rows},
        "drafts": [row["id"] for row in rows if row.get("hasDraft")],
    }


@router.get("")
async def get_answer_counts(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
    view: str = Depends(staging.content_view),
):
    return await _counts(conn, view)


@router.put("")
async def stage_answer_counts(
    payload: CountsUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    live = {row["id"]: row["answers"] for row in await conn.fetch("SELECT id, answers FROM task_answer_counts")}
    for number, answers in payload.counts.items():
        if number not in live:
            raise HTTPException(status_code=400, detail=f"Нет задания №{number}")
        if answers != 1 and (answers % 2 or not 2 <= answers <= MAX_ROWS * 2):
            raise HTTPException(status_code=400, detail=f"Задание {number}: одно поле или таблица от 1 до {MAX_ROWS} строк")

    for number, answers in sorted(payload.counts.items()):
        if answers == live[number]:
            await staging.discard_entity(conn, "answer_count", number)
        else:
            await staging.stage(conn, "answer_count", number, {"answers": answers}, author_id=teacher.id)
    return await _counts(conn, "draft")
