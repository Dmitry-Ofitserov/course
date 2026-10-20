from datetime import datetime, timedelta, timezone

import asyncpg
from fastapi import APIRouter, Depends

from ..auth.backend import current_teacher
from ..auth.models import User
from ..database import get_db

router = APIRouter(prefix="/api/stats", tags=["stats"])

MOSCOW = timezone(timedelta(hours=3))
WEEK = timedelta(days=7)
GRID_DAYS = 28
SESSION_LIMIT = 60
MEASURES = ("visits", "seconds", "answers", "teacherAnswers", "solved", "lessons", "homework", "boardSeconds")


def _empty() -> dict:
    return {measure: 0 for measure in MEASURES}


def _add(target: dict, source: dict) -> None:
    for measure in MEASURES:
        target[measure] += source.get(measure, 0)


@router.get("")
async def usage_summary(
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    since = datetime.now(timezone.utc) - WEEK
    students = await conn.fetch(
        "SELECT id, login FROM users WHERE role = 'student' ORDER BY position NULLS LAST, login"
    )
    rows = {student["id"]: {"week": _empty(), "total": _empty()} for student in students}

    def put(user_id, period: str, measure: str, value) -> None:
        if user_id in rows:
            rows[user_id][period][measure] += int(value or 0)

    last_seen: dict[int, datetime] = {}
    for row in await conn.fetch(
        """
        SELECT user_id, count(*) AS visits, sum(active_seconds) AS seconds, sum(board_seconds) AS board,
               count(*) FILTER (WHERE started_at >= $1) AS visits_week,
               sum(active_seconds) FILTER (WHERE started_at >= $1) AS seconds_week,
               sum(board_seconds) FILTER (WHERE started_at >= $1) AS board_week,
               max(last_seen_at) AS last_seen
        FROM usage_sessions WHERE guest_number IS NULL AND user_id IS NOT NULL GROUP BY user_id
        """,
        since,
    ):
        put(row["user_id"], "total", "visits", row["visits"])
        put(row["user_id"], "total", "seconds", row["seconds"])
        put(row["user_id"], "total", "boardSeconds", row["board"])
        put(row["user_id"], "week", "visits", row["visits_week"])
        put(row["user_id"], "week", "seconds", row["seconds_week"])
        put(row["user_id"], "week", "boardSeconds", row["board_week"])
        last_seen[row["user_id"]] = row["last_seen"]

    for row in await conn.fetch(
        """
        SELECT user_id,
               count(*) FILTER (WHERE NOT by_teacher) AS answers,
               count(*) FILTER (WHERE by_teacher) AS teacher_answers,
               count(*) FILTER (WHERE NOT by_teacher AND submitted_at >= $1) AS answers_week,
               count(*) FILTER (WHERE by_teacher AND submitted_at >= $1) AS teacher_answers_week
        FROM submission_log GROUP BY user_id
        """,
        since,
    ):
        put(row["user_id"], "total", "answers", row["answers"])
        put(row["user_id"], "total", "teacherAnswers", row["teacher_answers"])
        put(row["user_id"], "week", "answers", row["answers_week"])
        put(row["user_id"], "week", "teacherAnswers", row["teacher_answers_week"])

    for row in await conn.fetch(
        """
        SELECT user_id, count(*) AS solved, count(*) FILTER (WHERE at >= $1) AS solved_week,
               count(*) FILTER (WHERE bucket = 'homework') AS homework,
               count(*) FILTER (WHERE bucket = 'homework' AND at >= $1) AS homework_week
        FROM (
            SELECT DISTINCT ON (user_id, problem_id) user_id, problem_id, submitted_at AS at, bucket
            FROM submission_log WHERE is_correct = 1 ORDER BY user_id, problem_id, submitted_at
        ) first_solves GROUP BY user_id
        """,
        since,
    ):
        put(row["user_id"], "total", "solved", row["solved"])
        put(row["user_id"], "week", "solved", row["solved_week"])
        put(row["user_id"], "total", "homework", row["homework"])
        put(row["user_id"], "week", "homework", row["homework_week"])

    for row in await conn.fetch(
        """
        SELECT student_id, count(*) AS lessons, count(*) FILTER (WHERE started_at >= $1) AS lessons_week
        FROM lessons WHERE started_at IS NOT NULL GROUP BY student_id
        """,
        since,
    ):
        put(row["student_id"], "total", "lessons", row["lessons"])
        put(row["student_id"], "week", "lessons", row["lessons_week"])

    total = {"week": _empty(), "total": _empty()}
    student_rows = []
    for student in students:
        entry = rows[student["id"]]
        _add(total["week"], entry["week"])
        _add(total["total"], entry["total"])
        student_rows.append({"id": student["id"], "login": student["login"], "lastSeen": last_seen.get(student["id"]), **entry})

    guest = await conn.fetchrow(
        """
        SELECT count(*) AS visits, count(*) FILTER (WHERE started_at >= $1) AS visits_week,
               count(*) FILTER (WHERE answers > 0) AS answered,
               count(*) FILTER (WHERE answers > 0 AND started_at >= $1) AS answered_week,
               COALESCE(sum(active_seconds), 0) AS seconds,
               COALESCE(sum(active_seconds) FILTER (WHERE started_at >= $1), 0) AS seconds_week,
               COALESCE(sum(board_seconds), 0) AS board, COALESCE(sum(board_seconds) FILTER (WHERE started_at >= $1), 0) AS board_week,
               COALESCE(sum(answers), 0) AS answers, COALESCE(sum(answers) FILTER (WHERE started_at >= $1), 0) AS answers_week,
               COALESCE(sum(solved), 0) AS solved, COALESCE(sum(solved) FILTER (WHERE started_at >= $1), 0) AS solved_week
        FROM usage_sessions WHERE guest_number IS NOT NULL
        """,
        since,
    )
    guests = {
        "week": {**_empty(), "visits": guest["visits_week"], "seconds": guest["seconds_week"], "answers": guest["answers_week"],
                 "solved": guest["solved_week"], "boardSeconds": guest["board_week"], "answered": guest["answered_week"]},
        "total": {**_empty(), "visits": guest["visits"], "seconds": guest["seconds"], "answers": guest["answers"],
                  "solved": guest["solved"], "boardSeconds": guest["board"], "answered": guest["answered"]},
    }
    return {"students": student_rows, "total": total, "guests": guests}


@router.get("/activity")
async def usage_activity(
    user_id: int | None = None,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if user_id is None:
        where, args = "s.guest_number IS NOT NULL", []
    else:
        where, args = "s.guest_number IS NULL AND s.user_id = $1", [user_id]
    sessions = await conn.fetch(
        f"""
        SELECT s.id, s.guest_number, s.started_at, s.last_seen_at, s.active_seconds, s.board_seconds, s.answers, s.solved
        FROM usage_sessions s WHERE {where} ORDER BY s.started_at DESC LIMIT {SESSION_LIMIT}
        """,
        *args,
    )
    since = datetime.now(timezone.utc) - timedelta(days=GRID_DAYS)
    hours = await conn.fetch(
        f"""
        SELECT h.hour, h.active_seconds FROM usage_hours h JOIN usage_sessions s ON s.id = h.session_id
        WHERE {where} AND h.hour >= ${len(args) + 1}
        """,
        *args, since,
    )
    grid = [[0] * 24 for _ in range(7)]
    for row in hours:
        local = row["hour"].astimezone(MOSCOW)
        grid[local.weekday()][local.hour] += row["active_seconds"]
    return {
        "sessions": [
            {
                "guestNumber": row["guest_number"],
                "startedAt": row["started_at"],
                "lastSeenAt": row["last_seen_at"],
                "activeSeconds": row["active_seconds"],
                "boardSeconds": row["board_seconds"],
                "answers": row["answers"],
                "solved": row["solved"],
            }
            for row in sessions
        ],
        "grid": grid,
        "gridDays": GRID_DAYS,
    }
