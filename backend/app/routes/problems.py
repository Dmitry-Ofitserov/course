from typing import Any, Dict, List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
import asyncpg
from pydantic import BaseModel

from ..schemas import BatchRequest, SubmitRequest, CodeSaveRequest, SolutionFilesUpdate, HiddenUpdate, ContentUpdate, ContentFilesCleanup, AttemptResetRequest
from ..database import get_db
from ..levels import raise_variation_level, require_level_open, set_variation_level, variation_earned_level
from ..acting import acting_user
from ..security import child_dir
from .. import guests, staging, topics, usage
from .. import notify
from ..solutions import all_solutions, board_images, file_name, public_solutions
from ..condition_files import build_index, normalize_requested, suggestions_for
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from .lessons import _freeze_buckets, open_homework_problems, running_lesson
from .answer_cooldown import answer_cooldown

import html
import json
import re
from urllib.parse import unquote
from math import ceil
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

_ANALYTICAL_IMG_RE = re.compile(r"correct-solutions/analytical/([^\"'<>?#/]+)")


def _embedded_images(html_text: str) -> set:
    return {
        Path(unquote(html.unescape(match)).strip()).name
        for match in _ANALYTICAL_IMG_RE.findall(html_text)
    }


async def _visible_problem_ids(conn, problem_ids: list[int]) -> list[int]:
    rows = await conn.fetch(
        """
        SELECT p.id FROM task_tree p
        JOIN task_tree v ON v.id = p.parent_id
        JOIN task_tree t ON t.id = v.parent_id
        WHERE p.id = ANY($1::int[]) AND NOT p.is_hidden AND NOT v.is_hidden AND NOT t.is_hidden
        """,
        list(problem_ids),
    )
    visible = {row["id"] for row in rows}
    return [problem_id for problem_id in problem_ids if problem_id in visible]


async def _require_visible(conn, user: User, problem_id: int) -> None:
    if user.role != "teacher" and not await _visible_problem_ids(conn, [problem_id]):
        raise HTTPException(status_code=404, detail="Задача не найдена")


def attempt_revealed(progress, position: int, reopened=()) -> bool:
    progress = round(progress) if progress % 1 >= 0.8 else progress // 1
    return progress > position and position not in (reopened or ())


def _stored_condition_files(content) -> list:
    if not isinstance(content, dict):
        return []
    names = []
    for item in (content.get("files") or []):
        if isinstance(item, str):
            names.append(item)
        elif isinstance(item, dict) and isinstance(item.get("filename"), str):
            names.append(item["filename"])
    return names


def _referenced_condition_files(content) -> set:
    """Имена файлов, приложенных к условию задачи."""
    return {Path(name).name for name in _stored_condition_files(content)}


def _referenced_files(content) -> tuple[set, set]:
    """Имена файлов (аналитические + встроенные в текст изображения, и таблицы), на которые ссылается содержимое."""
    analytical, spreadsheet = set(), set()
    if not isinstance(content, dict):
        return analytical, spreadsheet
    solutions = content.get("solutions") or {}
    if isinstance(solutions, dict):
        for f in (solutions.get("analytical") or []):
            if isinstance(f, str):
                analytical.add(Path(f).name)
            elif isinstance(f, dict) and isinstance(f.get("html"), str):
                analytical.update(_embedded_images(f["html"]))
                for src in board_images(f.get("board")):
                    analytical.update(_embedded_images(src))
        for f in (solutions.get("spreadsheet") or []):
            name = file_name(f)
            if name:
                spreadsheet.add(name)
    text = content.get("text")
    if isinstance(text, str):
        analytical.update(_embedded_images(text))
    return analytical, spreadsheet


async def _is_referenced_anywhere(conn, filename: str, exclude_id: int) -> bool:
    row = await conn.fetchval(
        "SELECT 1 FROM problem_variations WHERE id <> $1 AND content::text LIKE '%' || $2 || '%' LIMIT 1",
        exclude_id, filename,
    )
    if row is not None:
        return True
    row = await conn.fetchval(
        """
        SELECT 1 FROM content_revisions
        WHERE entity_kind = 'problem_attempt' AND state = 'draft' AND entity_id <> $1
          AND payload::text LIKE '%' || $2 || '%'
        LIMIT 1
        """,
        exclude_id, filename,
    )
    return row is not None


async def _editable_content(conn, variation_id: int):
    live = await conn.fetchval(
        "SELECT content FROM problem_variations WHERE id = $1", variation_id
    )
    if live is None:
        return None
    drafts = await staging.pending(conn, "problem_attempt", [variation_id])
    payload = (drafts.get(variation_id) or {}).get("payload") or {}
    draft_content = payload.get("content")
    return draft_content if isinstance(draft_content, dict) else live


def _delete_solution_file(solution_type: str, filename: str) -> None:
    name = Path(filename).name
    if not name or solution_type not in ("analytical", "spreadsheet", "condition"):
        return
    path = (
        CONDITION_FILES_DIR / name
        if solution_type == "condition"
        else CORRECT_SOLUTIONS_DIR / solution_type / name
    )
    try:
        if path.exists():
            path.unlink()
    except OSError:
        pass

async def _delete_attempts(conn, attempt_ids: list) -> None:
    if not attempt_ids:
        return
    await conn.execute("DELETE FROM user_solutions WHERE attempt_id = ANY($1::int[])", attempt_ids)
    await conn.execute("DELETE FROM problem_variations WHERE id = ANY($1::int[])", attempt_ids)
    await staging.forget_entities(conn, "problem_attempt", attempt_ids)


async def _problem_attempt_ids(conn, attempt_id: int, with_problem: bool = False):
    problem_id = await conn.fetchval(
        "SELECT task_tree_id FROM problem_variations WHERE id = $1", attempt_id
    )
    if problem_id is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")
    rows = await conn.fetch(
        "SELECT id, position FROM problem_variations WHERE task_tree_id = $1 ORDER BY position, id",
        problem_id,
    )
    rows = await staging.overlay(conn, "problem_attempt", rows, "draft")
    rows.sort(key=lambda row: (row["position"], row["id"]))
    ids = [row["id"] for row in rows]
    return (problem_id, ids) if with_problem else ids


async def _stage_attempt_order(conn, problem_id: int, ordered_ids: list, author_id: int) -> None:
    current = {
        row["id"]: row["position"]
        for row in await staging.overlay(
            conn, "problem_attempt",
            await conn.fetch(
                "SELECT id, position FROM problem_variations WHERE task_tree_id = $1", problem_id
            ),
            "draft",
        )
    }
    changed = [
        (attempt_id, {"position": position})
        for position, attempt_id in enumerate(ordered_ids, start=1)
        if current.get(attempt_id) != position
    ]
    if not changed:
        return
    await staging.stage_order(
        conn, "problem_attempt", f"order-attempts:{problem_id}", changed,
        author_id=author_id, label="Порядок попыток",
    )


async def _delete_problem_attempt(conn, attempt_id: int) -> bool:
    exists = await conn.fetchval("SELECT 1 FROM problem_variations WHERE id = $1", attempt_id)
    if exists is None:
        return False
    await _delete_attempts(conn, [attempt_id])
    return True


async def _renumber_attempts(conn, attempt_ids: list) -> None:
    for position, attempt_id in enumerate(attempt_ids, start=1):
        await conn.execute(
            "UPDATE problem_variations SET position = $1 WHERE id = $2", position, attempt_id
        )

USER_SOLUTIONS_DIR = Path(__file__).parent.parent.parent / "uploads" / "user-solutions"
CORRECT_SOLUTIONS_DIR = Path(__file__).parent.parent.parent / "uploads" / "correct-solutions"
CONDITION_FILES_DIR = Path(__file__).parent.parent.parent / "uploads" / "problem-files"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
SPREADSHEET_EXTENSIONS = {".xlsx", ".xls", ".csv", ".ods"}
FORBIDDEN_CONDITION_EXTENSIONS = {".exe", ".bat", ".cmd", ".com", ".msi", ".sh", ".ps1", ".scr", ".vbs", ".jar", ".html", ".htm", ".js"}

router = APIRouter(prefix="/api/problems", tags=["problems"])

async def _level_problem_ids(
    conn: asyncpg.Connection,
    task_position: int,
    variation_position: int,
    level: int,
    include_hidden: bool,
    view: str = "live",
) -> List[int]:
    nodes = await conn.fetch(
        "SELECT id, parent_id, title, position, is_hidden FROM task_tree ORDER BY position, id"
    )
    nodes = await staging.overlay(conn, "tree_node", nodes, view)
    task = next(
        (n for n in nodes if n["parent_id"] is None and n["position"] == task_position),
        None,
    )
    if task is None:
        return []
    variation = next(
        (
            n for n in nodes
            if n["parent_id"] == task["id"]
            and n["position"] == variation_position
            and (include_hidden or not n["is_hidden"])
        ),
        None,
    )
    if variation is None:
        return []

    problems: List[int] = []
    controls: List[int] = []
    current_level = 1
    is_control = False
    children = sorted(
        (n for n in nodes if n["parent_id"] == variation["id"]),
        key=lambda n: n["position"],
    )
    for node in children:
        title = node["title"]
        if title:
            if title.startswith("lvl"):
                current_level = int(title[3])
                is_control = False
            elif title == "control":
                is_control = True
        if not include_hidden and node["is_hidden"]:
            continue
        if current_level != level:
            continue
        (controls if is_control else problems).append(node["id"])
    return problems + controls


@router.post("/batch")
async def get_problems_batch(
    request: BatchRequest,
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
    view: str = Depends(staging.content_view),
):
    target_user_id = (
        request.user_id
        if user.role == "teacher" and request.user_id is not None
        else user.id
    )
    include_hidden = user.role == "teacher"

    problem_ids = request.problem_ids
    if problem_ids is None:
        if request.task is None or request.variation is None or request.level is None:
            return {"problems": {}}
        problem_ids = await _level_problem_ids(
            conn, request.task, request.variation, request.level, include_hidden, view
        )
    if not include_hidden:
        problem_ids = await _visible_problem_ids(conn, problem_ids)
    if not problem_ids:
        return {"problems": {}}

    problem_attempts_rows = await conn.fetch(
        "SELECT id, content, task_tree_id, position, is_hidden FROM problem_variations WHERE task_tree_id = ANY($1::int[]) ORDER BY task_tree_id, position",
        problem_ids
    )
    problem_attempts_rows = await staging.resolve(conn, "problem_attempt", problem_attempts_rows, view)
    problem_attempts_rows = [
        row for row in problem_attempts_rows if include_hidden or not row["is_hidden"]
    ]
    problem_attempts_ids = [attempt["id"] for attempt in problem_attempts_rows]
    problems_progress = await conn.fetch(
        "SELECT progress, reopened, solved_attempt, task_tree_id FROM user_progress WHERE task_tree_id = ANY($1::int[]) AND user_id = $2",
        problem_ids, target_user_id,
    )
    guest = await guests.is_guest_id(conn, target_user_id)
    mock = None
    solved_at = {row["task_tree_id"]: row["solved_attempt"] for row in problems_progress}
    attempts_solutions = await conn.fetch(
        "SELECT attempt_id, code, analytical, spreadsheet, answer, submission_time, code_updated_at FROM user_solutions WHERE user_id = $1 AND attempt_id = ANY($2::int[])",
        target_user_id, problem_attempts_ids,
    )
    problems_reopened = { problem["task_tree_id"]: problem["reopened"] for problem in problems_progress }
    problems_progress = { problem["task_tree_id"]: problem["progress"] for problem in problems_progress }
    attempts_solutions = { attempt["attempt_id"]: attempt for attempt in attempts_solutions }

    condition_files = {}
    if any(_stored_condition_files(row["content"]) for row in problem_attempts_rows):
        condition_files, _bases, _by_name, _by_base = await build_index(conn)

    problems = {}
    dense_position = {}
    for row in problem_attempts_rows:
        problem_id = row["task_tree_id"]
        attempt_id = row["id"]
        dense_position[problem_id] = dense_position.get(problem_id, 0) + 1
        position = dense_position[problem_id]

        try:
            parsed_content = row["content"]
        except json.JSONDecodeError:
            parsed_content = {"text": row["content"]}

        attempt_is_solved = include_hidden or attempt_revealed(
            problems_progress.get(problem_id, 1), position, problems_reopened.get(problem_id)
        )
        attempt_solutions = {"analytical": attempts_solutions[attempt_id]["analytical"], "spreadsheet": attempts_solutions[attempt_id]["spreadsheet"], "code": attempts_solutions[attempt_id]["code"], "codeUpdatedAt": attempts_solutions[attempt_id]["code_updated_at"]} if attempt_id in attempts_solutions else {"analytical": [], "spreadsheet": [], "code": "", "codeUpdatedAt": None}

        raw_solutions = parsed_content.get("solutions")
        shown_solutions = all_solutions(raw_solutions) if include_hidden else public_solutions(raw_solutions)
        correct_answer = parsed_content["answer"] if attempt_is_solved else []
        if guest and not include_hidden:
            if mock is None:
                mock = await guests.mock_solutions(conn)
            shown_solutions = mock
            own = attempts_solutions[attempt_id]["answer"] if attempt_id in attempts_solutions else []
            own = own if isinstance(own, list) else []
            if attempt_is_solved:
                correct_answer = own if solved_at.get(problem_id) == position else guests.hidden_answer(len(own))

        variation = {
            "id": row["id"],
            "is_hidden": row["is_hidden"],
            "hasDraft": bool(row.get("hasDraft")),
            "content": {
                "text": parsed_content["text"],
                "correctSolutions": {
                    kind: {"len": len(items), "content": items if attempt_is_solved else []}
                    for kind, items in shown_solutions.items()
                },
                "userSolutions": attempt_solutions,
                "correctAnswer": correct_answer,
                "files": condition_files.get(attempt_id, []),
                "userAnswer": attempts_solutions[attempt_id]["answer"] if attempt_id in attempts_solutions else [],
                "submissionTime": attempts_solutions[attempt_id]["submission_time"] if attempt_id in attempts_solutions else None,

            }
        }

        problems.setdefault(problem_id, []).append(variation)
    return {"problems": problems}


@router.post("/{problem_id}/submit")
async def submit_problem_answer(
    problem_id: int,
    request: SubmitRequest,
    student_id: int | None = None,
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
):
    target_id, _ = await acting_user(conn, user, student_id)
    await _require_visible(conn, user, problem_id)
    await require_level_open(conn, user, target_id, problem_id)
    on_behalf = target_id != user.id
    if user.role == "teacher" and not on_behalf:
        raise HTTPException(status_code=403, detail="Не указан ученик")

    def compare_answers(user_answer: list[str], correct_answer: list) -> bool:
        def trimmed(values: list) -> list:
            values = list(values)
            while values and isinstance(values[-1], str) and not values[-1].strip():
                values.pop()
            return values

        user_answer, correct_answer = trimmed(user_answer), trimmed(correct_answer)
        if not user_answer or len(user_answer) != len(correct_answer):
            return False
        
        for x, y in zip(user_answer, correct_answer):
            try:
                if isinstance(y, int) and int(x.strip()) != y:
                    return False
                elif isinstance(y, str) and x.strip().lower() != y.strip().lower():
                    return False
            except ValueError:
                return False
        
        return True
    
    def format_solutions(solutions: Dict[str, Any]) -> Dict[str, Any]:
        formatted = {}
        for key, value in solutions.items():
            formatted[key] = {
                "len": len(value),
                "content": value
            }
        return formatted

    visible_variations = await conn.fetch(
        "SELECT id, content FROM problem_variations WHERE task_tree_id = $1 AND NOT is_hidden ORDER BY position",
        problem_id
    )
    last_attempt_position = len(visible_variations)
    variation_row = (
        visible_variations[request.attempt_position - 1]
        if 1 <= request.attempt_position <= last_attempt_position
        else None
    )
    attempt_id = variation_row["id"] if variation_row else None
    content_json = variation_row["content"] if variation_row else {}

    submission_time = await conn.fetchval(
        "SELECT submission_time FROM user_solutions WHERE user_id = $1 AND attempt_id = $2",
        target_id, attempt_id
    )
    row = await conn.fetchrow(
        "SELECT progress, solved_attempt, last_attempts, reopened FROM user_progress WHERE task_tree_id = $1 AND user_id = $2",
        problem_id, target_id
    )
    progress = row["progress"] if row else 1
    solved_attempt = (row["solved_attempt"] if row else 0) or 0
    last_attempts = row["last_attempts"] if row else None
    reopened = list(row["reopened"] if row else [])
    position = request.attempt_position
    correct_answer = content_json.get("answer", [])
    correct_solutions = content_json.get("solutions", {})

    is_frontier = position == progress
    is_reopened = position in reopened and position < progress
    if variation_row is None or not (is_frontier or is_reopened):
        return {
            "status": "wrong attempt",
            "isCorrect": -1,
            "submissionTime": submission_time,
        }
    homework_attempt = (
        solved_attempt > 0
        and progress <= last_attempt_position
        and problem_id in await open_homework_problems(conn, target_id)
    )
    if homework_attempt and not is_frontier:
        return {
            "status": "homework attempt",
            "isCorrect": -1,
            "homeworkAttempt": progress,
            "submissionTime": submission_time,
        }

    if submission_time and not on_behalf:
        cooldown = await answer_cooldown(conn, in_lesson=await running_lesson(conn, target_id) is not None)
        if (datetime.now(timezone.utc) - submission_time).total_seconds() < cooldown:
            return {
                "status": "timeout",
                "isCorrect": -1,
                "submissionTime": submission_time,
                "cooldown": cooldown,
            }

    guest = await guests.is_guest_id(conn, target_id)
    retry = homework_attempt or position == last_attempt_position
    if guest or compare_answers(request.answer, correct_answer):
        is_correct = 1
    elif retry:
        is_correct = 2
    else:
        is_correct = 0

    if is_frontier and is_correct != 2:
        progress += 1
    if is_reopened and is_correct != 2:
        reopened.remove(position)
    if is_correct == 1 and not solved_attempt:
        solved_attempt = position
    if is_correct == 2 and position == last_attempt_position:
        last_attempts = (last_attempts or 0) + 1

    await conn.execute("""
        INSERT INTO user_progress (user_id, task_tree_id, progress, solved_attempt, last_attempts, reopened)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (user_id, task_tree_id)
        DO UPDATE SET progress = $3, solved_attempt = $4, last_attempts = $5, reopened = $6
    """, target_id, problem_id, progress, solved_attempt, last_attempts, reopened)

    if is_correct == 1:
        variation_id = await conn.fetchval("SELECT parent_id FROM task_tree WHERE id = $1", problem_id)
        if variation_id is not None:
            level = await variation_earned_level(conn, target_id, variation_id)
            if level > 0:
                await raise_variation_level(conn, target_id, variation_id, level)

    current_time = datetime.now(timezone.utc)
    await conn.execute("""
        INSERT INTO user_solutions (user_id, attempt_id, answer, submission_time)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, attempt_id)
        DO UPDATE SET answer = $3, submission_time = $4
    """, target_id, attempt_id, request.answer, current_time)

    await conn.execute("""
        INSERT INTO submission_log (user_id, problem_id, attempt_id, attempt_position, answer, is_correct, submitted_at, by_teacher)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    """, target_id, problem_id, attempt_id, request.attempt_position, request.answer, is_correct, current_time, on_behalf)
    if not on_behalf:
        await usage.count_answer(conn, target_id, is_correct == 1)

    await _freeze_buckets(conn, target_id)
    await notify.invalidate(target_id, "progress", problemId=problem_id)

    result = {
        "status": "successful",
        "isCorrect": is_correct,
        "submissionTime": current_time,
        "progress": progress,
        "solvedAttempt": solved_attempt,
        "lastAttempts": last_attempts,
        "reopened": reopened,
    }
    if is_correct != 2 and guest:
        result["answer"] = request.answer
        result["solutions"] = format_solutions(await guests.mock_solutions(conn))
        result.update(await topics.problem_marks(conn, problem_id))
    elif is_correct != 2:
        result["answer"] = correct_answer
        shown = all_solutions(correct_solutions) if user.role == "teacher" else public_solutions(correct_solutions)
        result["solutions"] = format_solutions(shown)
        result.update(await topics.problem_marks(conn, problem_id))
    return result


async def _resolve_attempt_id(conn, problem_id: int, attempt_position: int):
    rows = await conn.fetch(
        "SELECT id FROM problem_variations WHERE task_tree_id = $1 AND NOT is_hidden ORDER BY position",
        problem_id,
    )
    if 1 <= attempt_position <= len(rows):
        return rows[attempt_position - 1]["id"]
    return None


@router.post("/{problem_id}/code")
async def save_solution_code(
    problem_id: int,
    request: CodeSaveRequest,
    student_id: int | None = None,
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
):
    target_id, _ = await acting_user(conn, user, student_id)
    await _require_visible(conn, user, problem_id)
    await require_level_open(conn, user, target_id, problem_id)
    attempt_id = await _resolve_attempt_id(conn, problem_id, request.attempt_position)
    if attempt_id is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")
    row = await conn.fetchrow(
        "SELECT code, code_updated_at FROM user_solutions WHERE user_id = $1 AND attempt_id = $2",
        target_id, attempt_id,
    )
    stored_at = row["code_updated_at"] if row else None
    if stored_at is not None and (request.base_updated_at is None or stored_at > request.base_updated_at):
        raise HTTPException(status_code=409, detail={
            "message": "Код изменён в другом окне",
            "code": row["code"] or "",
            "codeUpdatedAt": stored_at.isoformat(),
        })

    saved_at = datetime.now(timezone.utc)
    await conn.execute("""
        INSERT INTO user_solutions (user_id, attempt_id, code, code_updated_at)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, attempt_id)
        DO UPDATE SET code = $3, code_updated_at = $4
    """, target_id, attempt_id, request.code, saved_at)
    await notify.invalidate(target_id, "solution", problemId=problem_id)
    return {"status": "ok", "codeUpdatedAt": saved_at.isoformat()}


@router.post("/{problem_id}/files")
async def upload_solution_file(
    problem_id: int,
    solution_type: str = Form(...),
    attempt_position: int = Form(...),
    task: int = Form(...),
    variation: int = Form(...),
    level: int = Form(...),
    position: int = Form(...),
    file: UploadFile = File(...),
    student_id: int | None = None,
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
):
    if guests.is_guest(user):
        raise HTTPException(status_code=403, detail="В пробном аккаунте файлы не загружаются")
    target_id, target_login = await acting_user(conn, user, student_id)
    await _require_visible(conn, user, problem_id)
    await require_level_open(conn, user, target_id, problem_id)
    if solution_type not in ("analytical", "spreadsheet"):
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")

    extension = Path(file.filename or "").suffix.lower()
    allowed = IMAGE_EXTENSIONS if solution_type == "analytical" else SPREADSHEET_EXTENSIONS
    if extension not in allowed:
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")

    attempt_id = await _resolve_attempt_id(conn, problem_id, attempt_position)
    if attempt_id is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")

    user_dir = child_dir(USER_SOLUTIONS_DIR, target_login)
    user_dir.mkdir(parents=True, exist_ok=True)
    base = f"{task}_{variation}_{level}_{position}_{attempt_position}"
    filename = f"{base}{extension}"
    counter = 1
    while (user_dir / filename).exists():
        filename = f"{base}_{counter}{extension}"
        counter += 1
    (user_dir / filename).write_bytes(await file.read())

    column = "analytical" if solution_type == "analytical" else "spreadsheet"
    current = await conn.fetchval(
        f"SELECT {column} FROM user_solutions WHERE user_id = $1 AND attempt_id = $2",
        target_id, attempt_id,
    )
    files_list = list(current) if current else []
    files_list.append(filename)
    await conn.execute(f"""
        INSERT INTO user_solutions (user_id, attempt_id, {column})
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, attempt_id)
        DO UPDATE SET {column} = $3
    """, target_id, attempt_id, files_list)

    await notify.invalidate(target_id, "solution", problemId=problem_id)
    return {"filename": filename, "files": files_list}


@router.put("/{problem_id}/files")
async def update_solution_files(
    problem_id: int,
    payload: SolutionFilesUpdate,
    student_id: int | None = None,
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
):
    target_id, target_login = await acting_user(conn, user, student_id)
    await _require_visible(conn, user, problem_id)
    await require_level_open(conn, user, target_id, problem_id)
    if payload.solution_type not in ("analytical", "spreadsheet"):
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")

    attempt_id = await _resolve_attempt_id(conn, problem_id, payload.attempt_position)
    if attempt_id is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")

    column = "analytical" if payload.solution_type == "analytical" else "spreadsheet"
    current = await conn.fetchval(
        f"SELECT {column} FROM user_solutions WHERE user_id = $1 AND attempt_id = $2",
        target_id, attempt_id,
    )
    current = list(current) if current else []
    current_set = set(current)
    new_list = [f for f in payload.files if f in current_set]
    removed = [f for f in current if f not in set(new_list)]

    user_dir = child_dir(USER_SOLUTIONS_DIR, target_login)
    for name in removed:
        if "/" not in name and "\\" not in name and ".." not in name:
            (user_dir / name).unlink(missing_ok=True)

    await conn.execute(f"""
        INSERT INTO user_solutions (user_id, attempt_id, {column})
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, attempt_id)
        DO UPDATE SET {column} = $3
    """, target_id, attempt_id, new_list)

    await notify.invalidate(target_id, "solution", problemId=problem_id)
    return {"files": new_list}


@router.post("/{problem_id}/reset")
async def reset_problem_attempt(
    problem_id: int,
    payload: AttemptResetRequest,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    target_id, _ = await acting_user(conn, teacher, payload.student_id)
    if target_id == teacher.id:
        raise HTTPException(status_code=400, detail="Не указан ученик")

    rows = await conn.fetch(
        "SELECT id FROM problem_variations WHERE task_tree_id = $1 AND NOT is_hidden ORDER BY position",
        problem_id,
    )
    position = payload.attempt_position
    if not 1 <= position <= len(rows):
        raise HTTPException(status_code=404, detail="Попытка не найдена")
    attempt_id = rows[position - 1]["id"]

    await conn.execute(
        "DELETE FROM submission_log WHERE user_id = $1 AND problem_id = $2 AND attempt_position = $3",
        target_id, problem_id, position,
    )
    await conn.execute(
        "UPDATE user_solutions SET answer = $3, submission_time = NULL WHERE user_id = $1 AND attempt_id = $2",
        target_id, attempt_id, [],
    )
    last_attempts = await conn.fetchval(
        "SELECT count(*) FROM submission_log WHERE user_id = $1 AND problem_id = $2 AND is_correct = 2 AND attempt_position = $3",
        target_id, problem_id, len(rows),
    )
    row = await conn.fetchrow(
        "SELECT progress, solved_attempt, reopened FROM user_progress WHERE user_id = $1 AND task_tree_id = $2",
        target_id, problem_id,
    )
    progress = row["progress"] if row else 1
    solved_attempt = (row["solved_attempt"] if row else 0) or 0
    reopened = set(row["reopened"] if row else [])
    if position < progress:
        reopened.add(position)
    if solved_attempt == position:
        solved_attempt = await conn.fetchval(
            """
            SELECT min(attempt_position) FROM submission_log
            WHERE user_id = $1 AND problem_id = $2 AND is_correct = 1 AND attempt_position <> ALL($3::int[])
            """,
            target_id, problem_id, sorted(reopened),
        ) or 0
    await conn.execute(
        """
        INSERT INTO user_progress (user_id, task_tree_id, progress, solved_attempt, last_attempts, reopened)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (user_id, task_tree_id)
        DO UPDATE SET progress = $3, solved_attempt = $4, last_attempts = $5, reopened = $6
        """,
        target_id, problem_id, progress, solved_attempt, last_attempts, sorted(reopened),
    )

    variation_id = await conn.fetchval("SELECT parent_id FROM task_tree WHERE id = $1", problem_id)
    if variation_id is not None:
        level = await variation_earned_level(conn, target_id, variation_id)
        await set_variation_level(conn, target_id, variation_id, level)

    await notify.invalidate(target_id, "progress", problemId=problem_id)
    return {"status": "ok", "progress": progress, "solvedAttempt": solved_attempt, "reopened": sorted(reopened)}


@router.post("/variations/{variation_id}/hidden")
async def set_variation_hidden(
    variation_id: int,
    payload: HiddenUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM problem_variations WHERE id = $1", variation_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")

    if payload.is_hidden:
        await conn.execute("UPDATE problem_variations SET is_hidden = true WHERE id = $1", variation_id)
        await staging.drop_keys(conn, "problem_attempt", variation_id, ["hidden"])
        await staging.bump_version(conn)
        return {"status": "ok", "is_hidden": True, "staged": False}

    await staging.stage(
        conn, "problem_attempt", variation_id, {"hidden": False}, author_id=teacher.id,
    )
    return {"status": "ok", "is_hidden": False, "staged": True}


DEFAULT_CONTENT = {"text": "", "answer": [], "solutions": {"analytical": [], "spreadsheet": [], "code": []}}


@router.post("/{problem_id}/attempts")
async def create_attempt(
    problem_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM problem_variations WHERE task_tree_id = $1",
        problem_id,
    )
    await conn.execute(
        "SELECT setval(pg_get_serial_sequence('problem_variations','id'), (SELECT COALESCE(MAX(id),1) FROM problem_variations))"
    )
    new_id = await conn.fetchval(
        "INSERT INTO problem_variations (task_tree_id, position, content, is_hidden) VALUES ($1, $2, $3, true) RETURNING id",
        problem_id, max_pos + 1, dict(DEFAULT_CONTENT),
    )
    await staging.stage(
        conn, "problem_attempt", new_id, {"hidden": False}, op="create",
        author_id=teacher.id, label="Новая попытка",
    )
    return {"id": new_id, "position": max_pos + 1}


@router.post("/variations/{variation_id}/move")
async def move_attempt(
    variation_id: int,
    direction: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if direction not in ("up", "down"):
        raise HTTPException(status_code=400, detail="Неизвестное направление")
    async with conn.transaction():
        problem_id, ids = await _problem_attempt_ids(conn, variation_id, with_problem=True)
        index = ids.index(variation_id)
        target = index - 1 if direction == "up" else index + 1
        if not 0 <= target < len(ids):
            raise HTTPException(status_code=400, detail="Попытку некуда сдвигать")
        ids[index], ids[target] = ids[target], ids[index]
        await _stage_attempt_order(conn, problem_id, ids, teacher.id)
    return {"position": target + 1}


@router.delete("/variations/{variation_id}")
async def delete_attempt(
    variation_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    async with conn.transaction():
        problem_id, ids = await _problem_attempt_ids(conn, variation_id, with_problem=True)
        if len(ids) <= 1:
            raise HTTPException(status_code=400, detail="Нельзя удалить единственную попытку задачи")

        pending_create = await conn.fetchval(
            "SELECT 1 FROM content_revisions WHERE entity_kind = 'problem_attempt' AND entity_id = $1 AND state = 'draft' AND op = 'create'",
            variation_id,
        )
        remaining = [i for i in ids if i != variation_id]

        if pending_create:
            await _delete_attempts(conn, [variation_id])
            await _stage_attempt_order(conn, problem_id, remaining, teacher.id)
            await staging.bump_version(conn)
            return {"status": "ok", "staged": False}

        await staging.stage(
            conn, "problem_attempt", variation_id, {}, op="delete",
            author_id=teacher.id, group_key=f"order-attempts:{problem_id}", label="Попытка удалена",
        )
        await _stage_attempt_order(conn, problem_id, remaining, teacher.id)
        await staging.bump_version(conn)
    return {"status": "ok", "staged": True}


@router.put("/variations/{variation_id}/content")
async def update_variation_content(
    variation_id: int,
    payload: ContentUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    current = await _editable_content(conn, variation_id)
    if current is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")
    live = await conn.fetchval("SELECT content FROM problem_variations WHERE id = $1", variation_id)

    new_content = dict(current) if isinstance(current, dict) else {}
    new_content["solutions"] = all_solutions((live or {}).get("solutions") if isinstance(live, dict) else None)
    if payload.text is not None:
        new_content["text"] = payload.text
    if payload.answer is not None:
        new_content["answer"] = payload.answer
    if payload.files or (payload.files is not None and "files" in new_content):
        new_content["files"] = [Path(name).name for name in payload.files]
    new_analytical, new_spreadsheet = _referenced_files(new_content)
    new_condition = _referenced_condition_files(new_content)

    session = payload.session_uploads or {}
    session_analytical = {Path(f).name for f in (session.get("analytical") or []) if isinstance(f, str)}
    session_spreadsheet = {Path(f).name for f in (session.get("spreadsheet") or []) if isinstance(f, str)}
    session_condition = {Path(f).name for f in (session.get("condition") or []) if isinstance(f, str)}

    orphan_analytical = session_analytical - new_analytical
    orphan_spreadsheet = session_spreadsheet - new_spreadsheet
    orphan_condition = session_condition - new_condition

    staged = await staging.stage_field(
        conn, "problem_attempt", variation_id, "content", new_content,
        author_id=teacher.id,
    )

    for name in orphan_analytical:
        if not await _is_referenced_anywhere(conn, name, variation_id):
            _delete_solution_file("analytical", name)
    for name in orphan_spreadsheet:
        if not await _is_referenced_anywhere(conn, name, variation_id):
            _delete_solution_file("spreadsheet", name)
    for name in orphan_condition:
        if not await _is_referenced_anywhere(conn, name, variation_id):
            _delete_solution_file("condition", name)

    return {"status": "ok", "staged": staged}


class AnalyticalPageItem(BaseModel):
    html: str
    hidden: bool = False
    board: Optional[dict] = None


class SpreadsheetItem(BaseModel):
    name: str
    hidden: bool = False


class SolutionsUpdate(BaseModel):
    code: Optional[List[str]] = None
    analytical: Optional[List[Union[str, AnalyticalPageItem]]] = None
    spreadsheet: Optional[List[Union[str, SpreadsheetItem]]] = None
    session_uploads: Optional[Dict[str, List[str]]] = None


def _item(value):
    return value.model_dump(exclude_none=True) if isinstance(value, BaseModel) else value


async def _used_by_attempt_drafts(conn, variation_id: int, filename: str) -> bool:
    return await conn.fetchval(
        """
        SELECT 1 FROM content_revisions
        WHERE entity_kind = 'problem_attempt' AND entity_id = $1 AND state IN ('draft', 'scheduled')
          AND payload::text LIKE '%' || $2 || '%'
        LIMIT 1
        """,
        variation_id, filename,
    ) is not None


@router.put("/variations/{variation_id}/solutions")
async def update_variation_solutions(
    variation_id: int,
    payload: SolutionsUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    """Эталонные решения пишутся сразу, без черновика: что видно ученику, решают пустой код и скрытые файлы."""
    spreadsheet = None
    if payload.spreadsheet is not None:
        spreadsheet = []
        for value in payload.spreadsheet:
            item = _item(value)
            name = file_name(item)
            if not name:
                raise HTTPException(status_code=400, detail="Пустое имя файла")
            spreadsheet.append({**item, "name": name} if isinstance(item, dict) else name)

    async with conn.transaction():
        live = await conn.fetchval(
            "SELECT content FROM problem_variations WHERE id = $1 FOR UPDATE", variation_id
        )
        if live is None:
            raise HTTPException(status_code=404, detail="Попытка не найдена")
        content = dict(live) if isinstance(live, dict) else {}
        old = all_solutions(content.get("solutions"))
        new = dict(old)
        if payload.code is not None:
            new["code"] = payload.code
        if payload.analytical is not None:
            new["analytical"] = [_item(page) for page in payload.analytical]
        if spreadsheet is not None:
            new["spreadsheet"] = spreadsheet
        content["solutions"] = new
        if new != old:
            await conn.execute(
                "UPDATE problem_variations SET content = $2 WHERE id = $1", variation_id, content
            )
            await staging.set_pending_subkey(conn, "problem_attempt", variation_id, "content", "solutions", new)
            await staging.bump_version(conn)

    old_analytical, old_spreadsheet = _referenced_files({"solutions": old})
    new_analytical, new_spreadsheet = _referenced_files(content)
    session = payload.session_uploads or {}
    for solution_type, before, after in (
        ("analytical", old_analytical, new_analytical),
        ("spreadsheet", old_spreadsheet, new_spreadsheet),
    ):
        uploaded = {Path(f).name for f in (session.get(solution_type) or []) if isinstance(f, str)}
        for name in (before | uploaded) - after:
            if await _used_by_attempt_drafts(conn, variation_id, name):
                continue
            if not await _is_referenced_anywhere(conn, name, variation_id):
                _delete_solution_file(solution_type, name)

    return {"solutions": new}


@router.post("/variations/{variation_id}/content-files/cleanup")
async def cleanup_content_files(
    variation_id: int,
    payload: ContentFilesCleanup,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    """Удаляет файлы, загруженные в незавершённой сессии редактирования (при отмене изменений),
    если они не используются ни одним сохранённым содержимым."""
    for name in {Path(f).name for f in payload.analytical}:
        if not await _is_referenced_anywhere(conn, name, -1):
            _delete_solution_file("analytical", name)
    for name in {Path(f).name for f in payload.spreadsheet}:
        if not await _is_referenced_anywhere(conn, name, -1):
            _delete_solution_file("spreadsheet", name)
    for name in {Path(f).name for f in payload.condition}:
        if not await _is_referenced_anywhere(conn, name, -1):
            _delete_solution_file("condition", name)
    return {"status": "ok"}


@router.post("/variations/{variation_id}/content-file")
async def upload_content_file(
    variation_id: int,
    solution_type: str = Form(...),
    file: UploadFile = File(...),
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if solution_type not in ("analytical", "spreadsheet", "condition"):
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")
    extension = Path(file.filename or "").suffix.lower()
    if solution_type == "condition":
        if extension in FORBIDDEN_CONDITION_EXTENSIONS:
            raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")
    else:
        allowed = IMAGE_EXTENSIONS if solution_type == "analytical" else SPREADSHEET_EXTENSIONS
        if extension not in allowed:
            raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")

    if solution_type == "condition":
        CONDITION_FILES_DIR.mkdir(parents=True, exist_ok=True)
        filename = f"{uuid4().hex}{extension}"
        (CONDITION_FILES_DIR / filename).write_bytes(await file.read())
        _files, bases, _by_name, _by_base = await build_index(conn)
        return {"filename": filename, "base": bases.get(variation_id), "ext": extension}

    target_dir = CORRECT_SOLUTIONS_DIR / solution_type
    target_dir.mkdir(parents=True, exist_ok=True)
    safe = Path(file.filename or "file").name
    filename = safe
    counter = 1
    while (target_dir / filename).exists():
        filename = f"{Path(safe).stem}_{counter}{Path(safe).suffix}"
        counter += 1
    (target_dir / filename).write_bytes(await file.read())
    return {"filename": filename, "name": safe}


@router.get("/condition-files")
async def list_condition_files(
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    """Все координатные имена файлов условия."""
    files_by_attempt, _bases, _by_name, _by_base = await build_index(conn)
    names = {entry["name"] for entries in files_by_attempt.values() for entry in entries}

    def order(name: str):
        head = name.split(".", 1)[0]
        return (int(head) if head.isdigit() else 0, name)

    return {"names": sorted(names, key=order)}


class ConditionFilesResolve(BaseModel):
    names: List[str]


@router.post("/condition-files/resolve")
async def resolve_condition_files(
    payload: ConditionFilesResolve,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    """Координатное имя («17.а.1.2.1.txt») → файл условия, для интерпретатора."""
    requested = list(dict.fromkeys(normalize_requested(name) for name in payload.names[:50]))
    _files, _bases, by_name, names_by_base = await build_index(conn)

    found, missing = [], []
    for name in requested:
        match = by_name.get(name)
        if match is None:
            missing.append({"requested": name, "suggestions": suggestions_for(name, names_by_base)})
            continue
        _attempt_id, filename, canonical = match
        found.append({"requested": name, "name": canonical, "filename": filename})
    return {"files": found, "missing": missing}


staging.register_deleter("problem_attempt", _delete_problem_attempt)
