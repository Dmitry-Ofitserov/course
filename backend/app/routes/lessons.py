import asyncio
import math
from datetime import date, datetime, timedelta, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
import asyncpg
from pydantic import BaseModel

from ..database import connection, get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..scoring import _convert_score
from .. import notify
from ..lesson_points import extra_gain, lesson_points, settle_points, solved_problems, student_goal
from ..study_calendar import MOSCOW, course_weeks, moscow_today, student_exam_date, week_number
from .tests import _compute_primary

router = APIRouter(prefix="/api/lessons", tags=["lessons"])

LESSON_AUTO_CLOSE_HOURS = 6
LESSON_IDLE_TIMEOUT_SECONDS = 300

_board_teachers: dict = {}
_idle_timers: dict = {}


def _cancel_idle_timer(lesson_id: int):
    task = _idle_timers.pop(lesson_id, None)
    if task is not None:
        task.cancel()


def _arm_idle_timer(lesson_id: int):
    _cancel_idle_timer(lesson_id)
    _idle_timers[lesson_id] = asyncio.create_task(_close_when_idle(lesson_id))


_lesson_state_listeners: list = []


def on_lesson_state(callback) -> None:
    _lesson_state_listeners.append(callback)


async def _notify_lesson_state(lesson_id: int, active: bool) -> None:
    for callback in list(_lesson_state_listeners):
        try:
            await callback(lesson_id, active)
        except Exception:
            pass


async def lesson_is_active(conn, lesson_id: int) -> bool:
    row = await conn.fetchrow("SELECT started_at, ended_at FROM lessons WHERE id = $1", lesson_id)
    if row is None or row["started_at"] is None or row["ended_at"] is not None:
        return False
    return datetime.now(timezone.utc) < row["started_at"] + timedelta(hours=LESSON_AUTO_CLOSE_HOURS)


async def _close_when_idle(lesson_id: int):
    try:
        await asyncio.sleep(LESSON_IDLE_TIMEOUT_SECONDS)
    except asyncio.CancelledError:
        return
    _idle_timers.pop(lesson_id, None)
    if _board_teachers.get(lesson_id):
        return
    async with connection() as conn:
        student_id = await conn.fetchval("SELECT student_id FROM lessons WHERE id = $1", lesson_id)
        if student_id is None:
            return
        await _freeze_buckets(conn, student_id)
        await conn.execute(
            "UPDATE lessons SET ended_at = now() WHERE id = $1 AND started_at IS NOT NULL AND ended_at IS NULL",
            lesson_id,
        )
        await ensure_next_lesson(conn, student_id)
    await _notify_lesson_state(lesson_id, False)


def teacher_joined_board(lesson_id: int):
    _board_teachers[lesson_id] = _board_teachers.get(lesson_id, 0) + 1
    _cancel_idle_timer(lesson_id)


def teacher_left_board(lesson_id: int):
    remaining = _board_teachers.get(lesson_id, 0) - 1
    if remaining > 0:
        _board_teachers[lesson_id] = remaining
        return
    _board_teachers.pop(lesson_id, None)
    _arm_idle_timer(lesson_id)


class LessonCreate(BaseModel):
    student_id: int


class LessonUpdate(BaseModel):
    grade: Optional[str] = None
    grade_lesson: Optional[str] = None
    description: Optional[str] = None
    lesson_date: Optional[date] = None
    week_offset: Optional[int] = None


class LessonTaskCreate(BaseModel):
    task: int
    variation: int
    level: int
    problem: int


class HomeworkProblem(BaseModel):
    student_id: int
    task: int
    variation: int
    level: int
    problem: int


class LessonTestCreate(BaseModel):
    test_id: int


class CustomProblemCreate(BaseModel):
    title: str
    x: float
    y: float
    w: float
    h: float


class CustomProblemUpdate(BaseModel):
    title: Optional[str] = None
    x: Optional[float] = None
    y: Optional[float] = None
    w: Optional[float] = None
    h: Optional[float] = None
    solved: Optional[bool] = None


class CustomProblemMove(BaseModel):
    to_column: Literal["homework", "lesson"]
    to_lesson_id: Optional[int] = None


class ActivityItem(BaseModel):
    attempt_ids: list[int] = []
    lesson_task_id: Optional[int] = None


class ActivityMove(ActivityItem):
    to_lesson_id: int
    to_column: Literal["homework", "extra", "lesson"]


def _resolve_target(user: User, student_id: Optional[int]) -> int:
    if user.role == "teacher" and student_id is not None:
        return student_id
    return user.id


async def _tree_index(conn):
    nodes = await conn.fetch(
        "SELECT id, parent_id, title, position, is_hidden FROM task_tree ORDER BY position, id"
    )
    children: dict = {}
    for node in nodes:
        children.setdefault(node["parent_id"], []).append(node)
    for group in children.values():
        group.sort(key=lambda n: (n["position"], n["id"]))

    coords = {}
    by_coords = {}
    for task in children.get(None, []):
        for variation in children.get(task["id"], []):
            if variation["is_hidden"]:
                continue
            level = 1
            is_control = False
            buckets: dict = {}
            for problem in children.get(variation["id"], []):
                title = problem["title"]
                if title:
                    if title.startswith("lvl"):
                        level = int(title[3])
                        is_control = False
                    elif title == "control":
                        is_control = True
                if problem["is_hidden"]:
                    continue
                bucket = buckets.setdefault(level, {"problems": [], "controls": []})
                bucket["controls" if is_control else "problems"].append(problem["id"])
            for lvl, bucket in buckets.items():
                for number, pid in enumerate(bucket["problems"] + bucket["controls"], start=1):
                    key = (task["position"], variation["position"], lvl, number)
                    coords[pid] = key
                    by_coords[key] = pid
    return coords, by_coords


async def _test_activity(conn, student_id: int, test_ids: list):
    if not test_ids:
        return {}

    totals = await conn.fetch(
        "SELECT test_id, count(*) AS total FROM test_tasks WHERE test_id = ANY($1::int[]) GROUP BY test_id",
        test_ids,
    )
    total_by_test = {row["test_id"]: row["total"] for row in totals}

    answered = await conn.fetch(
        """
        SELECT tt.test_id, max(ta.updated_at) AS last_answer
        FROM test_answers ta JOIN test_tasks tt ON tt.id = ta.test_task_id
        WHERE ta.user_id = $1 AND tt.test_id = ANY($2::int[])
        GROUP BY tt.test_id
        """,
        student_id, test_ids,
    )
    last_by_test = {row["test_id"]: row["last_answer"] for row in answered}

    send_rows = await conn.fetch(
        """
        SELECT tt.test_id, ta.updated_at
        FROM test_answers ta JOIN test_tasks tt ON tt.id = ta.test_task_id
        WHERE ta.user_id = $1 AND tt.test_id = ANY($2::int[]) AND ta.updated_at IS NOT NULL
        ORDER BY ta.updated_at
        """,
        student_id, test_ids,
    )
    sends_by_test: dict = {}
    for row in send_rows:
        sends_by_test.setdefault(row["test_id"], []).append(row["updated_at"])

    submissions = await conn.fetch(
        "SELECT test_id, submitted_at FROM test_submissions WHERE user_id = $1 AND test_id = ANY($2::int[])",
        student_id, test_ids,
    )
    finished_by_test = {row["test_id"]: row["submitted_at"] for row in submissions}

    info = {}
    for test_id in test_ids:
        primary, _max_primary, answered_count = await _compute_primary(conn, test_id, student_id)
        finished_at = finished_by_test.get(test_id)
        info[test_id] = {
            "finished": finished_at is not None,
            "finishedAt": finished_at,
            "lastAnswerAt": last_by_test.get(test_id),
            "answeredCount": answered_count,
            "totalCount": total_by_test.get(test_id, 0),
            "secondaryScore": round(_convert_score(primary)) if finished_at else None,
            "sends": sends_by_test.get(test_id, []),
        }
    return info


def _make_bucket_for(lessons):
    windows = [(lesson, *_lesson_window(lesson)) for lesson in lessons]

    def held(lesson, started, moment) -> bool:
        if started is not None and started <= moment:
            return True
        day = lesson["lesson_date"]
        return day is not None and day < moment.astimezone(MOSCOW).date()

    def bucket_for(moment):
        for lesson, started, ended in windows:
            if started is not None and started <= moment <= ended:
                return "lesson", lesson["id"]
        for lesson, started, _ended in windows:
            created = lesson["created_at"]
            if (created is None or created <= moment) and not held(lesson, started, moment):
                return "homework", lesson["id"]
        best = None
        for lesson, _started, ended in windows:
            if ended is not None and ended < moment and (best is None or ended > best[1]):
                best = (lesson["id"], ended)
        return ("homework", best[0]) if best else (None, None)

    return bucket_for


async def _freeze_buckets(conn, student_id: int):
    lessons = await conn.fetch(
        "SELECT id, started_at, ended_at, lesson_date, created_at FROM lessons WHERE student_id = $1 ORDER BY position, id",
        student_id,
    )
    pending = await conn.fetch(
        """
        SELECT attempt_id, max(submitted_at) AS last_send
        FROM submission_log WHERE user_id = $1 AND bucket IS NULL
        GROUP BY attempt_id
        """,
        student_id,
    )
    if not pending:
        return
    bucket_for = _make_bucket_for(list(lessons))
    in_lesson = []
    for row in pending:
        kind, lesson_id = bucket_for(row["last_send"])
        if lesson_id is None:
            continue
        await conn.execute(
            "UPDATE submission_log SET bucket = $1, bucket_lesson_id = $2 WHERE user_id = $3 AND attempt_id = $4 AND bucket IS NULL",
            kind, lesson_id, student_id, row["attempt_id"],
        )
        if kind == "lesson":
            in_lesson.append(row["attempt_id"])
    if in_lesson:
        await _drop_next_homework_solved_in_lesson(conn, student_id, in_lesson)


async def _drop_next_homework_solved_in_lesson(conn, student_id: int, attempt_ids: list):
    solved = await conn.fetch(
        """
        SELECT problem_id, min(submitted_at) AS at FROM submission_log
        WHERE user_id = $1 AND attempt_id = ANY($2::int[]) AND is_correct = 1 AND attempt_position > 0
        GROUP BY problem_id
        """,
        student_id, attempt_ids,
    )
    if not solved:
        return
    coords, _by_coords = await _tree_index(conn)
    dropped = 0
    for row in solved:
        key = coords.get(row["problem_id"])
        if key is None:
            continue
        result = await conn.execute(
            """
            DELETE FROM lesson_tasks
            WHERE lesson_id IN (SELECT id FROM lessons WHERE student_id = $1 AND lesson_date IS NULL)
              AND task = $2 AND variation = $3 AND level = $4 AND problem = $5 AND created_at <= $6
            """,
            student_id, *key, row["at"],
        )
        dropped += int(result.split()[-1])
    if dropped:
        await notify.invalidate(student_id, "homework")


def _lesson_window(lesson):
    started = lesson["started_at"]
    if started is None:
        return None, None
    ended = lesson["ended_at"] or started + timedelta(hours=LESSON_AUTO_CLOSE_HOURS)
    return started, ended


async def _lesson_activity(conn, student_id: int, lessons: list, tasks_by_lesson: dict):
    coords, by_coords = await _tree_index(conn)

    variation_rows = await conn.fetch(
        "SELECT id, task_tree_id, position FROM problem_variations WHERE NOT is_hidden ORDER BY task_tree_id, position"
    )
    attempt_meta = {}
    seen: dict = {}
    for row in variation_rows:
        seen[row["task_tree_id"]] = seen.get(row["task_tree_id"], 0) + 1
        attempt_meta[row["id"]] = (row["task_tree_id"], seen[row["task_tree_id"]])
    attempt_totals = dict(seen)

    progress_rows = await conn.fetch(
        "SELECT task_tree_id, progress, solved_attempt, last_attempts FROM user_progress WHERE user_id = $1",
        student_id,
    )
    progress = {row["task_tree_id"]: row for row in progress_rows}

    solution_rows = await conn.fetch(
        "SELECT attempt_id, submission_time FROM user_solutions WHERE user_id = $1 AND submission_time IS NOT NULL",
        student_id,
    )
    log_rows = await conn.fetch(
        "SELECT attempt_id, submitted_at, bucket, bucket_lesson_id FROM submission_log WHERE user_id = $1 ORDER BY submitted_at, id",
        student_id,
    )
    correct_attempts = {
        r["attempt_id"] for r in await conn.fetch(
            "SELECT DISTINCT attempt_id FROM submission_log WHERE user_id = $1 AND is_correct = 1 AND attempt_position > 0",
            student_id,
        )
    }

    sends: dict = {}
    frozen: dict = {}
    for row in log_rows:
        sends.setdefault(row["attempt_id"], []).append(row["submitted_at"])
        frozen[row["attempt_id"]] = (
            (row["bucket"], row["bucket_lesson_id"]) if row["bucket"] else None
        )
    for row in solution_rows:
        sends.setdefault(row["attempt_id"], [row["submission_time"]])

    bucket_for = _make_bucket_for(lessons)

    def state_of(problem_id, attempt_position, attempt_id):
        row = progress.get(problem_id)
        current = row["progress"] if row else 1
        solved = (row["solved_attempt"] or 0) if row else 0
        last_attempts = (row["last_attempts"] or 0) if row else 0
        if solved and attempt_position == solved:
            return "solved", 0, False
        if attempt_id in correct_attempts:
            return "solved", 0, bool(solved) and attempt_position != solved
        if attempt_position < current:
            return "failed", 0, False
        if last_attempts:
            return "exhausted", last_attempts, False
        return "failed", 0, False

    buckets: dict = {}
    for attempt_id, moments in sends.items():
        meta = attempt_meta.get(attempt_id)
        if meta is None:
            continue
        problem_id, attempt_position = meta
        key = coords.get(problem_id)
        if key is None:
            continue
        moments = sorted(moments)
        kind, lesson_id = frozen.get(attempt_id) or bucket_for(moments[-1])
        if lesson_id is None:
            continue
        state, repeats, extra = state_of(problem_id, attempt_position, attempt_id)
        buckets.setdefault((kind, lesson_id), []).append({
            "problemId": problem_id,
            "attemptId": attempt_id,
            "task": key[0],
            "variation": key[1],
            "level": key[2],
            "problem": key[3],
            "attempt": attempt_position,
            "attemptTotal": attempt_totals.get(problem_id, 0),
            "state": state,
            "repeats": repeats,
            "extra": extra,
            "submittedAt": moments[-1],
            "sends": moments,
        })

    for group in buckets.values():
        group.sort(key=lambda b: (b["task"], b["variation"], b["level"], b["problem"], b["attempt"]))

    def assigned_key(lesson_task):
        return (lesson_task["task"], lesson_task["variation"], lesson_task["level"], lesson_task["problem"])

    activity = {}
    done_by_lesson: dict = {}
    still_due: list = []
    for lesson in lessons:
        lesson_id = lesson["id"]
        assigned = tasks_by_lesson.get(lesson_id, [])
        assigned_keys = {assigned_key(t) for t in assigned}
        lesson_boxes = buckets.get(("lesson", lesson_id), [])

        carried = [
            lesson_task for lesson_task in still_due
            if lesson_task["carry_stop"] != lesson["id"] and assigned_key(lesson_task) not in assigned_keys
        ]

        by_problem: dict = {}
        for box in buckets.get(("homework", lesson_id), []):
            by_problem.setdefault((box["task"], box["variation"], box["level"], box["problem"]), []).append(box)
        stayed_in_lesson = list(lesson_boxes)
        solved_in_lesson: dict = {}
        for box in lesson_boxes:
            if box["state"] == "solved":
                key = (box["task"], box["variation"], box["level"], box["problem"])
                solved_in_lesson[key] = min(solved_in_lesson.get(key, box["submittedAt"]), box["submittedAt"])
        for group in by_problem.values():
            group.sort(key=lambda b: (b["attempt"] or 0))

        given = []
        for lesson_task in list(assigned) + carried:
            key = assigned_key(lesson_task)
            is_carried = lesson_task not in assigned
            since = lesson_task["created_at"]
            pending = by_problem.pop(key, [])
            boxes = [b for b in pending if since is None or b["submittedAt"] >= since]
            for box in pending:
                if box not in boxes:
                    by_problem.setdefault(key, []).append(box)
            if boxes:
                for box in boxes:
                    given.append({**box, "lessonTaskId": lesson_task["id"], "carried": is_carried})
            else:
                problem_id = by_coords.get(key)
                row = progress.get(problem_id) if problem_id else None
                solved_before = (row["solved_attempt"] or 0) if row else 0
                in_lesson_at = solved_in_lesson.get(key)
                if in_lesson_at is not None and (since is None or in_lesson_at >= since):
                    solved_before = 0
                given.append({
                    "problemId": problem_id,
                    "attemptId": None,
                    "task": key[0],
                    "variation": key[1],
                    "level": key[2],
                    "problem": key[3],
                    "attempt": (row["progress"] if row else 1) if solved_before else None,
                    "attemptTotal": attempt_totals.get(problem_id, 0),
                    "state": "unsolved",
                    "repeats": 0,
                    "extra": bool(solved_before),
                    "submittedAt": None,
                    "sends": [],
                    "lessonTaskId": lesson_task["id"],
                    "carried": is_carried,
                })

        done_by_lesson[lesson_id] = {
            (b["task"], b["variation"], b["level"], b["problem"])
            for b in given if b["state"] == "solved"
        } | set(solved_in_lesson)
        still_due = [t for t in list(assigned) + carried if assigned_key(t) not in done_by_lesson[lesson_id]]

        extra = []
        for boxes in by_problem.values():
            for box in boxes:
                extra.append({**box, "lessonTaskId": None, "carried": False})
        extra.sort(key=lambda b: (b["task"], b["variation"], b["level"], b["problem"], b["attempt"]))

        activity[lesson_id] = {
            "homework": given,
            "homeworkExtra": extra,
            "lesson": [
                {**box, "lessonTaskId": None, "carried": False}
                for box in stayed_in_lesson
            ],
        }
    return activity


@router.get("")
@router.get("/")
async def list_lessons(
    student_id: Optional[int] = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    return await lessons_payload(conn, _resolve_target(user, student_id))


async def lessons_payload(conn, target: int) -> dict:
    lessons = await conn.fetch(
        """
        SELECT id, student_id, grade, grade_lesson, description, lesson_date,
               started_at, ended_at, position, created_at, week_offset, score_before, score_after, variation_counts
        FROM lessons WHERE student_id = $1 ORDER BY position, id
        """,
        target,
    )
    lesson_ids = [l["id"] for l in lessons]

    tasks_by_lesson: dict[int, list] = {}
    tests_by_lesson: dict[int, list] = {}
    custom_by_lesson: dict[int, list] = {}
    if lesson_ids:
        for r in await conn.fetch(
            "SELECT * FROM lesson_custom_problems WHERE lesson_id = ANY($1::int[]) ORDER BY created_at, id",
            lesson_ids,
        ):
            custom_by_lesson.setdefault(r["lesson_id"], []).append(_custom_item(r))
        task_rows = await conn.fetch(
            "SELECT id, lesson_id, task, variation, level, problem, position, created_at, carry_stop FROM lesson_tasks WHERE lesson_id = ANY($1::int[]) ORDER BY position, id",
            lesson_ids,
        )
        for r in task_rows:
            tasks_by_lesson.setdefault(r["lesson_id"], []).append(dict(r))

        test_rows = await conn.fetch(
            """
            SELECT lt.id, lt.lesson_id, lt.test_id, lt.position, t.title
            FROM lesson_tests lt JOIN tests t ON lt.test_id = t.id
            WHERE lt.lesson_id = ANY($1::int[]) ORDER BY lt.position, lt.id
            """,
            lesson_ids,
        )
        for r in test_rows:
            tests_by_lesson.setdefault(r["lesson_id"], []).append(dict(r))

    activity = await _lesson_activity(conn, target, list(lessons), tasks_by_lesson)
    from .interactive_lessons import journal_lessons
    interactive = await journal_lessons(conn, target, list(lessons))
    test_info = await _test_activity(
        conn, target, sorted({r["test_id"] for rows in tests_by_lesson.values() for r in rows})
    )

    goal = await student_goal(conn, target)
    points = await lesson_points(conn, target, list(lessons), _make_bucket_for(list(lessons)), goal)
    exam = await student_exam_date(conn, target)
    total = course_weeks(exam)

    result = []
    unfinished_tests: list = []
    for l in lessons:
        own = [{**t, **test_info.get(t["test_id"], {}), "carried": False} for t in tests_by_lesson.get(l["id"], [])]
        own_ids = {t["test_id"] for t in own}

        carried_tests = []
        for t in unfinished_tests:
            info = test_info.get(t["test_id"], {})
            if t["test_id"] in own_ids or info.get("finished"):
                continue
            carried_tests.append({**t, **info, "carried": True})
        unfinished_tests = [
            t for t in tests_by_lesson.get(l["id"], []) + [c for c in unfinished_tests if c["test_id"] not in own_ids]
            if not test_info.get(t["test_id"], {}).get("finished")
        ]

        placement = points[l["id"]]
        row = dict(l)
        for hidden in ("created_at", "score_before", "score_after", "variation_counts"):
            row.pop(hidden)
        result.append({
            **row,
            "undated": l["lesson_date"] is None,
            "week": placement["week"],
            "weekNumber": week_number(placement["week"], exam),
            "weekIndex": placement["weekIndex"],
            "weekCount": placement["weekCount"],
            "weekTotal": total,
            "points": placement["points"],
            "tasks": tasks_by_lesson.get(l["id"], []),
            "tests": own + carried_tests,
            "custom": custom_by_lesson.get(l["id"], []),
            "interactive": interactive.get(l["id"], []),
            **activity.get(l["id"], {"homework": [], "homeworkExtra": [], "lesson": []}),
        })
    return {"lessons": result, "examDate": exam, "currentId": await current_lesson(conn, target)}


async def _owned_lesson(conn, lesson_id: int) -> int:
    row = await conn.fetchrow("SELECT id FROM lessons WHERE id = $1", lesson_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Урок не найден")
    return row["id"]


async def _lesson_student(conn, lesson_id: int) -> int:
    row = await conn.fetchrow("SELECT student_id FROM lessons WHERE id = $1", lesson_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Урок не найден")
    return row["student_id"]


async def _assert_assignable(conn, student_id: int, task: int, variation: int, level: int, problem: int):
    _coords, by_coords = await _tree_index(conn)
    problem_id = by_coords.get((task, variation, level, problem))
    if problem_id is None:
        raise HTTPException(status_code=404, detail="Задача не найдена")
    total = await conn.fetchval(
        "SELECT count(*) FROM problem_variations WHERE task_tree_id = $1 AND NOT is_hidden", problem_id
    )
    row = await conn.fetchrow(
        "SELECT progress FROM user_progress WHERE user_id = $1 AND task_tree_id = $2",
        student_id, problem_id,
    )
    progress = (row["progress"] if row and row["progress"] else 1)
    if total == 0 or progress > total:
        raise HTTPException(status_code=400, detail="У задачи не осталось попыток, её нельзя задать на дом")


@router.get("/current-target")
async def current_lesson_target(
    student_id: Optional[int] = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target = _resolve_target(user, student_id)
    lessons, bucket_for = await student_lessons(conn, target)
    lesson_id = await current_lesson(conn, target)
    if lesson_id is None:
        return {"target": None}
    points = await lesson_points(conn, target, lessons, bucket_for, await student_goal(conn, target))
    current = points[lesson_id]["points"]
    has_goal = current["target"] is not None
    return {
        "target": {
            "lessonId": lesson_id,
            "before": current["before"],
            "gainedSecondary": current["gainedSecondary"],
            "targetSecondary": current["targetSecondary"],
            "end": current["before"] + current["target"] if has_goal else None,
            "endSecondary": _convert_score(current["before"]) + current["targetSecondary"] if has_goal else None,
        }
    }


@router.get("/next-homework")
async def next_homework_forecast(
    student_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    from .users import _compute_user_progress

    lessons = (await lessons_payload(conn, student_id))["lessons"]
    if not lessons or not lessons[-1]["undated"]:
        return {"forecast": None}
    upcoming = lessons[-1]
    problems: dict = {}
    for box in upcoming["homework"]:
        key = (box["task"], box["variation"], box["level"], box["problem"])
        entry = problems.setdefault(key, {"id": box["problemId"], "solved": False, "carried": box["carried"]})
        entry["solved"] = entry["solved"] or box["state"] == "solved"
    tasks = (await _compute_user_progress(conn, student_id))["userProgress"]["tasks"]
    solved = solved_problems(tasks)
    pending = {entry["id"] for entry in problems.values() if not entry["solved"] and entry["id"] is not None}
    points = upcoming["points"]
    reachable = points["after"] + extra_gain(tasks, solved, pending)
    return {
        "forecast": {
            "lessonId": upcoming["id"],
            "count": len(problems),
            "carried": sum(1 for entry in problems.values() if entry["carried"]),
            "solved": sum(1 for entry in problems.values() if entry["solved"]),
            "gainSecondary": _convert_score(reachable) - _convert_score(points["before"]),
            "targetSecondary": points["targetSecondary"],
        }
    }


async def _homework_tasks(conn, target: int):
    lessons = await conn.fetch(
        "SELECT id, lesson_date FROM lessons WHERE student_id = $1 ORDER BY position, id", target
    )
    if not lessons:
        return None, [], {}

    order = [row["id"] for row in lessons]
    current_id = await current_lesson(conn, target)
    index = order.index(current_id)
    next_id = order[-1] if index < len(order) - 1 and lessons[-1]["lesson_date"] is None else None
    scope = order[: index + 1] + ([next_id] if next_id is not None else [])
    rows = await conn.fetch(
        "SELECT id, lesson_id, task, variation, level, problem, created_at, carry_stop FROM lesson_tasks WHERE lesson_id = ANY($1::int[]) ORDER BY position, id",
        scope,
    )
    _coords, by_coords = await _tree_index(conn)
    done_rows = await conn.fetch(
        """
        SELECT bucket, bucket_lesson_id, problem_id, submitted_at FROM submission_log
        WHERE user_id = $1 AND is_correct = 1 AND attempt_position > 0 AND bucket_lesson_id = ANY($2::int[])
          AND bucket IS DISTINCT FROM 'removed'
        """,
        target, scope,
    )

    def key_of(row):
        return (row["task"], row["variation"], row["level"], row["problem"])

    def done(row, lesson_id, at_home_only):
        problem_id = by_coords.get(key_of(row))
        if problem_id is None:
            return False
        return any(
            r["problem_id"] == problem_id and r["bucket_lesson_id"] == lesson_id
            and (not at_home_only or r["bucket"] == "homework")
            and (row["created_at"] is None or r["submitted_at"] >= row["created_at"])
            for r in done_rows
        )

    def item(r, lesson_id, carried=False, upcoming=False):
        return {
            "id": r["id"], "task": r["task"], "variation": r["variation"], "level": r["level"],
            "problem": r["problem"], "solved": done(r, lesson_id, True), "closed": done(r, lesson_id, False),
            "carried": carried, "next": upcoming,
        }

    tasks = []
    still_due: list = []
    for lesson_id in order[: index + 1]:
        assigned = [r for r in rows if r["lesson_id"] == lesson_id]
        assigned_keys = {key_of(r) for r in assigned}
        carried = [r for r in still_due if r["carry_stop"] != lesson_id and key_of(r) not in assigned_keys]
        if lesson_id == current_id:
            tasks = [item(r, lesson_id) for r in assigned] + [item(r, lesson_id, carried=True) for r in carried]
        still_due = [r for r in assigned + carried if not done(r, lesson_id, False)]
    tasks += [item(r, next_id, upcoming=True) for r in rows if r["lesson_id"] == next_id]
    return current_id, tasks, by_coords


async def open_homework_problems(conn, student_id: int) -> set:
    _lesson_id, tasks, by_coords = await _homework_tasks(conn, student_id)
    return {
        by_coords[key]
        for key in ((t["task"], t["variation"], t["level"], t["problem"]) for t in tasks if not t["closed"])
        if key in by_coords
    }


async def _homework_lesson(conn, student_id: int) -> int | None:
    if await running_lesson(conn, student_id) is not None:
        return await ensure_next_lesson(conn, student_id)
    return await conn.fetchval(
        "SELECT id FROM lessons WHERE student_id = $1 ORDER BY position DESC, id DESC LIMIT 1", student_id
    )


@router.get("/homework")
async def homework_overview(
    student_id: Optional[int] = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    from .interactive_lessons import homework_lessons

    target = _resolve_target(user, student_id)
    lesson_id, tasks, _by_coords = await _homework_tasks(conn, target)
    return {"lessonId": lesson_id, "tasks": tasks, "lessons": await homework_lessons(conn, target)}


@router.post("/homework")
async def add_homework_problem(
    payload: HomeworkProblem,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    lesson_id = await _homework_lesson(conn, payload.student_id)
    if lesson_id is None:
        raise HTTPException(status_code=404, detail="У ученика нет уроков")
    await _assert_assignable(conn, payload.student_id, payload.task, payload.variation, payload.level, payload.problem)
    existing = await conn.fetchval(
        """
        SELECT id FROM lesson_tasks
        WHERE lesson_id = $1 AND task = $2 AND variation = $3 AND level = $4 AND problem = $5
        """,
        lesson_id, payload.task, payload.variation, payload.level, payload.problem,
    )
    if existing is not None:
        return {"id": existing, "lessonId": lesson_id}
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM lesson_tasks WHERE lesson_id = $1", lesson_id
    )
    new_id = await conn.fetchval(
        "INSERT INTO lesson_tasks (lesson_id, task, variation, level, problem, position) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        lesson_id, payload.task, payload.variation, payload.level, payload.problem, max_pos + 1,
    )
    await notify.invalidate(payload.student_id, "homework")
    return {"id": new_id, "lessonId": lesson_id}


@router.post("")
@router.post("/")
async def create_lesson(
    payload: LessonCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if not await conn.fetchval("SELECT true FROM users WHERE id = $1 AND role = 'student'", payload.student_id):
        raise HTTPException(status_code=404, detail="Ученик не найден")
    await conn.execute(
        """
        UPDATE lessons SET lesson_date = (created_at AT TIME ZONE 'Europe/Moscow')::date
        WHERE student_id = $1 AND lesson_date IS NULL
        """,
        payload.student_id,
    )
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM lessons WHERE student_id = $1", payload.student_id
    )
    new_id = await conn.fetchval(
        "INSERT INTO lessons (student_id, position) VALUES ($1, $2) RETURNING id",
        payload.student_id, max_pos + 1,
    )
    await order_lessons(conn, payload.student_id)
    await _freeze_buckets(conn, payload.student_id)
    await settle_points(conn, payload.student_id, *await student_lessons(conn, payload.student_id))
    return {"id": new_id, "position": await conn.fetchval("SELECT position FROM lessons WHERE id = $1", new_id)}


@router.put("/{lesson_id}")
async def update_lesson(
    lesson_id: int,
    payload: LessonUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await _owned_lesson(conn, lesson_id)
    fields = []
    values = []
    idx = 1
    week_offset = payload.week_offset
    if week_offset is None and payload.lesson_date is not None:
        week_offset = 0
    columns = (
        ("grade", payload.grade),
        ("grade_lesson", payload.grade_lesson),
        ("description", payload.description),
        ("lesson_date", payload.lesson_date),
        ("week_offset", week_offset),
    )
    for col, val in columns:
        if val is not None:
            fields.append(f"{col} = ${idx}")
            values.append(val)
            idx += 1
    if not fields:
        return {"status": "ok"}
    values.append(lesson_id)
    await conn.execute(f"UPDATE lessons SET {', '.join(fields)} WHERE id = ${idx}", *values)
    if payload.lesson_date is not None:
        await order_lessons(conn, await _lesson_student(conn, lesson_id))
    return {"status": "ok"}


LESSON_ORDER = "lesson_date NULLS LAST, created_at, id"


async def order_lessons(conn, student_id: int) -> None:
    await conn.execute(
        f"""
        WITH ranked AS (
            SELECT id,
                   row_number() OVER (ORDER BY position, id) AS was,
                   row_number() OVER (ORDER BY {LESSON_ORDER}) AS now
            FROM lessons WHERE student_id = $1
        )
        UPDATE lessons l
        SET position = r.now,
            score_before = CASE WHEN r.was = r.now THEN l.score_before END,
            score_after = CASE WHEN r.was = r.now THEN l.score_after END,
            variation_counts = CASE WHEN r.was = r.now THEN l.variation_counts END
        FROM ranked r
        WHERE l.id = r.id AND (l.position <> r.now OR r.was <> r.now)
        """,
        student_id,
    )


async def ensure_next_lesson(conn, student_id: int) -> int:
    existing = await conn.fetchval(
        "SELECT id FROM lessons WHERE student_id = $1 AND lesson_date IS NULL ORDER BY position, id LIMIT 1", student_id
    )
    if existing is not None:
        return existing
    new_id = await conn.fetchval(
        """
        INSERT INTO lessons (student_id, position)
        VALUES ($1, (SELECT COALESCE(MAX(position), 0) + 1 FROM lessons WHERE student_id = $1))
        RETURNING id
        """,
        student_id,
    )
    await order_lessons(conn, student_id)
    return new_id


async def running_lesson(conn, student_id: int) -> int | None:
    return await conn.fetchval(
        """
        SELECT id FROM lessons
        WHERE student_id = $1 AND started_at IS NOT NULL AND ended_at IS NULL
          AND started_at > now() - make_interval(hours => $2)
        ORDER BY started_at DESC LIMIT 1
        """,
        student_id, LESSON_AUTO_CLOSE_HOURS,
    )


async def current_lesson(conn, student_id: int) -> int | None:
    running = await running_lesson(conn, student_id)
    if running is not None:
        return running
    return await conn.fetchval(
        "SELECT id FROM lessons WHERE student_id = $1 ORDER BY position DESC, id DESC LIMIT 1", student_id
    )


async def student_lessons(conn, student_id: int):
    lessons = list(await conn.fetch(
        """
        SELECT id, started_at, ended_at, lesson_date, created_at, week_offset, score_before, score_after, variation_counts
        FROM lessons WHERE student_id = $1 ORDER BY position, id
        """,
        student_id,
    ))
    return lessons, _make_bucket_for(lessons)


async def _do_start(conn, lesson_id: int) -> datetime:
    student_id = await _lesson_student(conn, lesson_id)
    await _freeze_buckets(conn, student_id)
    now = datetime.now(timezone.utc)
    closed = await conn.fetch(
        """
        UPDATE lessons SET ended_at = $1
        WHERE student_id = $2 AND id <> $3 AND started_at IS NOT NULL AND ended_at IS NULL
        RETURNING id
        """,
        now, student_id, lesson_id,
    )
    for row in closed:
        await _notify_lesson_state(row["id"], False)
    await conn.execute(
        """
        UPDATE lessons
        SET started_at = $1, ended_at = NULL,
            lesson_date = COALESCE(lesson_date, $2)
        WHERE id = $3
        """,
        now, moscow_today(), lesson_id,
    )
    await order_lessons(conn, student_id)
    await _notify_lesson_state(lesson_id, True)
    if not _board_teachers.get(lesson_id):
        _arm_idle_timer(lesson_id)
    return now


async def _do_finish(conn, lesson_id: int) -> datetime:
    student_id = await _lesson_student(conn, lesson_id)
    await _freeze_buckets(conn, student_id)
    now = datetime.now(timezone.utc)
    await conn.execute(
        "UPDATE lessons SET ended_at = $1 WHERE id = $2 AND started_at IS NOT NULL",
        now, lesson_id,
    )
    await ensure_next_lesson(conn, student_id)
    await _notify_lesson_state(lesson_id, False)
    _cancel_idle_timer(lesson_id)
    return now


@router.post("/{lesson_id}/start")
async def start_lesson(
    lesson_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    return {"status": "ok", "started_at": await _do_start(conn, lesson_id)}


@router.post("/{lesson_id}/finish")
async def finish_lesson(
    lesson_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    return {"status": "ok", "ended_at": await _do_finish(conn, lesson_id)}


@router.post("/toggle")
async def toggle_lesson(
    student_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    cutoff = datetime.now(timezone.utc) - timedelta(hours=LESSON_AUTO_CLOSE_HOURS)
    running = await conn.fetchrow(
        """
        SELECT id FROM lessons
        WHERE student_id = $1 AND started_at IS NOT NULL AND ended_at IS NULL AND started_at > $2
        ORDER BY started_at DESC LIMIT 1
        """,
        student_id, cutoff,
    )
    if running:
        await _do_finish(conn, running["id"])
        return {"status": "ok", "active": False, "lessonId": running["id"]}

    last = await conn.fetchrow(
        "SELECT id FROM lessons WHERE student_id = $1 ORDER BY position DESC, id DESC LIMIT 1",
        student_id,
    )
    if last is None:
        raise HTTPException(status_code=400, detail="У ученика ещё нет уроков")
    await _do_start(conn, last["id"])
    return {"status": "ok", "active": True, "lessonId": last["id"]}


@router.delete("/{lesson_id}")
async def delete_lesson(
    lesson_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute("DELETE FROM lessons WHERE id = $1", lesson_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Урок не найден")
    return {"status": "ok"}


@router.post("/{lesson_id}/tasks")
async def add_lesson_task(
    lesson_id: int,
    payload: LessonTaskCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    student_id = await _lesson_student(conn, lesson_id)
    await _assert_assignable(conn, student_id, payload.task, payload.variation, payload.level, payload.problem)
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM lesson_tasks WHERE lesson_id = $1", lesson_id
    )
    new_id = await conn.fetchval(
        "INSERT INTO lesson_tasks (lesson_id, task, variation, level, problem, position) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        lesson_id, payload.task, payload.variation, payload.level, payload.problem, max_pos + 1,
    )
    await notify.invalidate(student_id, "homework")
    return {"id": new_id}


@router.delete("/tasks/{task_id}")
async def delete_lesson_task(
    task_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    student_id = await conn.fetchval(
        "SELECT l.student_id FROM lesson_tasks t JOIN lessons l ON l.id = t.lesson_id WHERE t.id = $1",
        task_id,
    )
    result = await conn.execute("DELETE FROM lesson_tasks WHERE id = $1", task_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Задание не найдено")
    await notify.invalidate(student_id, "homework")
    return {"status": "ok"}


async def _activity_slot(conn, item: ActivityItem, student_id: int):
    if item.lesson_task_id is None:
        return None
    slot = await conn.fetchrow(
        """
        SELECT t.id, t.lesson_id, t.task, t.variation, t.level, t.problem
        FROM lesson_tasks t JOIN lessons l ON l.id = t.lesson_id
        WHERE t.id = $1 AND l.student_id = $2
        """,
        item.lesson_task_id, student_id,
    )
    if slot is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")
    return slot


async def _drop_slot(conn, slot, lesson_id: int):
    if slot["lesson_id"] == lesson_id:
        await conn.execute("DELETE FROM lesson_tasks WHERE id = $1", slot["id"])
    else:
        await conn.execute("UPDATE lesson_tasks SET carry_stop = $1 WHERE id = $2", lesson_id, slot["id"])


async def _rebucket(conn, student_id: int, attempt_ids: list, kind: str, lesson_id: int):
    if attempt_ids:
        await conn.execute(
            "UPDATE submission_log SET bucket = $1, bucket_lesson_id = $2 WHERE user_id = $3 AND attempt_id = ANY($4::int[])",
            kind, lesson_id, student_id, attempt_ids,
        )


async def _activity_changed(conn, student_id: int, lesson_ids: list):
    if lesson_ids:
        await conn.execute(
            "UPDATE lessons SET score_before = NULL, score_after = NULL WHERE id = ANY($1::int[])", lesson_ids
        )
    await notify.invalidate(student_id, "homework")


@router.post("/{lesson_id}/activity/move")
async def move_activity(
    lesson_id: int,
    payload: ActivityMove,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    student_id = await _lesson_student(conn, lesson_id)
    target = payload.to_lesson_id
    if await _lesson_student(conn, target) != student_id:
        raise HTTPException(status_code=400, detail="Уроки разных учеников")
    if payload.to_column != "homework" and not payload.attempt_ids:
        raise HTTPException(status_code=400, detail="Нерешённую задачу нельзя сюда перенести")
    await _freeze_buckets(conn, student_id)
    slot = await _activity_slot(conn, payload, student_id)

    first_send = await conn.fetchval(
        "SELECT min(submitted_at) FROM submission_log WHERE user_id = $1 AND attempt_id = ANY($2::int[])",
        student_id, payload.attempt_ids,
    )
    if slot is not None:
        key = (slot["task"], slot["variation"], slot["level"], slot["problem"])
    else:
        problem_id = await conn.fetchval(
            "SELECT task_tree_id FROM problem_variations WHERE id = ANY($1::int[]) LIMIT 1", payload.attempt_ids
        )
        coords, _by_coords = await _tree_index(conn)
        key = coords.get(problem_id)
    existing = key and await conn.fetchval(
        """
        SELECT id FROM lesson_tasks
        WHERE lesson_id = $1 AND task = $2 AND variation = $3 AND level = $4 AND problem = $5
        """,
        target, *key,
    )
    if payload.to_column == "homework" and key is None:
        raise HTTPException(status_code=400, detail="Задача скрыта, её нельзя задать на дом")

    async with conn.transaction():
        kind = "lesson" if payload.to_column == "lesson" else "homework"
        await _rebucket(conn, student_id, payload.attempt_ids, kind, target)
        if payload.to_column != "homework":
            if slot is not None:
                await _drop_slot(conn, slot, lesson_id)
        elif existing is not None and (slot is None or existing != slot["id"]):
            if slot is not None:
                await _drop_slot(conn, slot, lesson_id)
            await conn.execute(
                "UPDATE lesson_tasks SET created_at = LEAST(created_at, COALESCE($1, created_at)) WHERE id = $2",
                first_send, existing,
            )
        elif existing is None:
            max_pos = await conn.fetchval(
                "SELECT COALESCE(MAX(position), 0) FROM lesson_tasks WHERE lesson_id = $1", target
            )
            if slot is not None:
                await conn.execute(
                    """
                    UPDATE lesson_tasks
                    SET lesson_id = $1, position = $2, carry_stop = NULL,
                        created_at = LEAST(created_at, COALESCE($3, created_at))
                    WHERE id = $4
                    """,
                    target, max_pos + 1, first_send, slot["id"],
                )
            else:
                await conn.execute(
                    """
                    INSERT INTO lesson_tasks (lesson_id, task, variation, level, problem, position, created_at)
                    VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, now()))
                    """,
                    target, *key, max_pos + 1, first_send,
                )
    await _activity_changed(conn, student_id, [lesson_id, target])
    return {"status": "ok"}


@router.post("/{lesson_id}/activity/remove")
async def remove_activity(
    lesson_id: int,
    payload: ActivityItem,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    student_id = await _lesson_student(conn, lesson_id)
    solved = await conn.fetchval(
        "SELECT EXISTS (SELECT 1 FROM submission_log WHERE user_id = $1 AND attempt_id = ANY($2::int[]) AND is_correct = 1)",
        student_id, payload.attempt_ids,
    )
    if solved:
        raise HTTPException(status_code=400, detail="Решённую задачу нельзя убрать из урока")
    await _freeze_buckets(conn, student_id)
    slot = await _activity_slot(conn, payload, student_id)
    async with conn.transaction():
        await _rebucket(conn, student_id, payload.attempt_ids, "removed", lesson_id)
        if slot is not None:
            await _drop_slot(conn, slot, lesson_id)
    await _activity_changed(conn, student_id, [])
    return {"status": "ok"}


@router.post("/{lesson_id}/tests")
async def add_lesson_test(
    lesson_id: int,
    payload: LessonTestCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await _owned_lesson(conn, lesson_id)
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM lesson_tests WHERE lesson_id = $1", lesson_id
    )
    new_id = await conn.fetchval(
        "INSERT INTO lesson_tests (lesson_id, test_id, position) VALUES ($1, $2, $3) RETURNING id",
        lesson_id, payload.test_id, max_pos + 1,
    )
    return {"id": new_id}


@router.delete("/tests/{rel_id}")
async def delete_lesson_test(
    rel_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute("DELETE FROM lesson_tests WHERE id = $1", rel_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Связь не найдена")
    return {"status": "ok"}


CUSTOM_TITLE_MAX = 200


def _custom_item(row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "zone": row["zone"],
        "lessonId": row["lesson_id"],
        "boardLessonId": row["board_lesson_id"],
        "solved": row["solved_at"] is not None,
        "solvedAt": row["solved_at"],
        "createdAt": row["created_at"],
        "x": row["x"],
        "y": row["y"],
        "w": row["w"],
        "h": row["h"],
    }


def _custom_title(title: str) -> str:
    title = " ".join(title.split())
    if not title:
        raise HTTPException(status_code=400, detail="Название задачи не может быть пустым")
    if len(title) > CUSTOM_TITLE_MAX:
        raise HTTPException(status_code=400, detail=f"Название длиннее {CUSTOM_TITLE_MAX} символов")
    return title


def _custom_rect(**values) -> dict:
    for name, value in values.items():
        if value is not None and not math.isfinite(value):
            raise HTTPException(status_code=400, detail="Неверные размеры области")
    for name in ("w", "h"):
        if values.get(name) is not None and values[name] < 1:
            raise HTTPException(status_code=400, detail="Область слишком маленькая")
    return values


async def _custom_problem(conn, problem_id: int):
    row = await conn.fetchrow(
        """
        SELECT p.*, l.student_id FROM lesson_custom_problems p JOIN lessons l ON l.id = p.board_lesson_id
        WHERE p.id = $1
        """,
        problem_id,
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Задача не найдена")
    return row


@router.get("/{lesson_id}/custom-problems")
async def list_custom_problems(
    lesson_id: int,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    student_id = await _lesson_student(conn, lesson_id)
    if user.role != "teacher" and student_id != user.id:
        raise HTTPException(status_code=403, detail="Доступ запрещён")
    rows = await conn.fetch(
        "SELECT * FROM lesson_custom_problems WHERE board_lesson_id = $1 ORDER BY created_at, id", lesson_id
    )
    return {"problems": [_custom_item(r) for r in rows]}


@router.post("/{lesson_id}/custom-problems")
async def create_custom_problem(
    lesson_id: int,
    payload: CustomProblemCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    student_id = await _lesson_student(conn, lesson_id)
    rect = _custom_rect(x=payload.x, y=payload.y, w=payload.w, h=payload.h)
    row = await conn.fetchrow(
        """
        INSERT INTO lesson_custom_problems (board_lesson_id, lesson_id, title, x, y, w, h)
        VALUES ($1, $1, $2, $3, $4, $5, $6) RETURNING *
        """,
        lesson_id, _custom_title(payload.title), rect["x"], rect["y"], rect["w"], rect["h"],
    )
    await notify.invalidate(student_id, "homework")
    return _custom_item(row)


@router.patch("/custom-problems/{problem_id}")
async def update_custom_problem(
    problem_id: int,
    payload: CustomProblemUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    current = await _custom_problem(conn, problem_id)
    rect = _custom_rect(x=payload.x, y=payload.y, w=payload.w, h=payload.h)
    title = _custom_title(payload.title) if payload.title is not None else None
    row = await conn.fetchrow(
        """
        UPDATE lesson_custom_problems SET
            title = COALESCE($2, title),
            x = COALESCE($3, x), y = COALESCE($4, y), w = COALESCE($5, w), h = COALESCE($6, h),
            solved_at = CASE WHEN $7::boolean IS NULL THEN solved_at
                             WHEN $7 THEN COALESCE(solved_at, now()) END
        WHERE id = $1 RETURNING *
        """,
        problem_id, title, rect["x"], rect["y"], rect["w"], rect["h"], payload.solved,
    )
    if dict(row) != {k: v for k, v in current.items() if k != "student_id"}:
        await notify.invalidate(current["student_id"], "homework")
    return _custom_item(row)


@router.post("/custom-problems/{problem_id}/move")
async def move_custom_problem(
    problem_id: int,
    payload: CustomProblemMove,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    current = await _custom_problem(conn, problem_id)
    student_id = current["student_id"]
    target = payload.to_lesson_id
    if target is not None:
        if await _lesson_student(conn, target) != student_id:
            raise HTTPException(status_code=400, detail="Уроки разных учеников")
    elif payload.to_column == "homework":
        target = await _homework_lesson(conn, student_id)
    else:
        target = current["board_lesson_id"]
    row = await conn.fetchrow(
        "UPDATE lesson_custom_problems SET zone = $2, lesson_id = $3 WHERE id = $1 RETURNING *",
        problem_id, payload.to_column, target,
    )
    if (current["zone"], current["lesson_id"]) != (row["zone"], row["lesson_id"]):
        await notify.invalidate(student_id, "homework")
    return _custom_item(row)


@router.delete("/custom-problems/{problem_id}")
async def delete_custom_problem(
    problem_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    current = await _custom_problem(conn, problem_id)
    await conn.execute("DELETE FROM lesson_custom_problems WHERE id = $1", problem_id)
    await notify.invalidate(current["student_id"], "homework")
    return {"status": "ok"}
