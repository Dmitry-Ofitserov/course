from typing import Dict

from fastapi import APIRouter, Depends, HTTPException
import asyncpg
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..scoring import conversion_problem
from .. import staging

router = APIRouter(prefix="/api/score-conversion", tags=["score-conversion"])

GROUP_KEY = "score-conversion"


class ConversionUpdate(BaseModel):
    values: Dict[int, int]


async def _table(conn, view: str) -> dict:
    rows = await conn.fetch("SELECT id, secondary FROM score_conversion ORDER BY id")
    rows = await staging.resolve(conn, "conversion", rows, view)
    return {
        "values": [row["secondary"] for row in sorted(rows, key=lambda row: row["id"])],
        "drafts": [row["id"] for row in rows if row.get("hasDraft")],
    }


@router.get("")
async def get_conversion(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
    view: str = Depends(staging.content_view),
):
    return await _table(conn, view)


@router.put("")
async def stage_conversion(
    payload: ConversionUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    live = {row["id"]: row["secondary"] for row in await conn.fetch("SELECT id, secondary FROM score_conversion")}
    for primary in payload.values:
        if primary not in live:
            raise HTTPException(status_code=400, detail=f"Нет строки для {primary} первичных баллов")
    drafted = (await _table(conn, "draft"))["values"]
    result = [payload.values.get(primary, drafted[primary]) for primary in sorted(live)]
    problem = conversion_problem(result)
    if problem:
        raise HTTPException(status_code=400, detail=problem)

    async with conn.transaction():
        for primary, secondary in sorted(payload.values.items()):
            if secondary == live[primary]:
                await staging.discard_entity(conn, "conversion", primary)
            else:
                await staging.stage(
                    conn, "conversion", primary, {"secondary": secondary},
                    author_id=teacher.id, group_key=GROUP_KEY,
                )
    return await _table(conn, "draft")
