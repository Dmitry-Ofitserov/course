from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
import asyncpg
from pydantic import BaseModel

from ..schemas import BatchRequest, SubmitRequest, CodeSaveRequest, SolutionFilesUpdate, HiddenUpdate, ContentUpdate, ContentFilesCleanup
from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User

import json
import re
from math import ceil
from datetime import datetime, timezone
from pathlib import Path

_ANALYTICAL_IMG_RE = re.compile(r"correct-solutions/analytical/([^\"'\s/?]+)")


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
        for f in (solutions.get("spreadsheet") or []):
            if isinstance(f, str):
                spreadsheet.add(Path(f).name)
    text = content.get("text")
    if isinstance(text, str):
        for m in _ANALYTICAL_IMG_RE.findall(text):
            analytical.add(Path(m).name)
    return analytical, spreadsheet


async def _is_referenced_anywhere(conn, filename: str, exclude_id: int) -> bool:
    row = await conn.fetchval(
        "SELECT 1 FROM problem_variations WHERE id <> $1 AND content::text LIKE '%' || $2 || '%' LIMIT 1",
        exclude_id, filename,
    )
    return row is not None


def _delete_solution_file(solution_type: str, filename: str) -> None:
    name = Path(filename).name
    if not name or solution_type not in ("analytical", "spreadsheet"):
        return
    path = CORRECT_SOLUTIONS_DIR / solution_type / name
    try:
        if path.exists():
            path.unlink()
    except OSError:
        pass

USER_SOLUTIONS_DIR = Path(__file__).parent.parent.parent / "uploads" / "user-solutions"
CORRECT_SOLUTIONS_DIR = Path(__file__).parent.parent.parent / "uploads" / "correct-solutions"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
SPREADSHEET_EXTENSIONS = {".xlsx", ".xls", ".csv", ".ods"}

router = APIRouter(prefix="/api/problems", tags=["problems"])

@router.post("/batch")
async def get_problems_batch(
    request: BatchRequest,
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
):
    if not request.problem_ids:
        return {"problems": {}}
    target_user_id = (
        request.user_id
        if user.role == "teacher" and request.user_id is not None
        else user.id
    )
    include_hidden = user.role == "teacher"
    problem_attempts_rows = await conn.fetch(
        "SELECT id, content, task_tree_id, position, is_hidden FROM problem_variations WHERE task_tree_id = ANY($1::int[]) ORDER BY task_tree_id, position",
        request.problem_ids
    )
    problem_attempts_rows = [
        row for row in problem_attempts_rows if include_hidden or not row["is_hidden"]
    ]
    problem_attempts_ids = [attempt["id"] for attempt in problem_attempts_rows]
    problems_progress = await conn.fetch(
        "SELECT progress, task_tree_id FROM user_progress WHERE task_tree_id = ANY($1::int[]) AND user_id = $2",
        request.problem_ids, target_user_id,
    )
    attempts_solutions = await conn.fetch(
        "SELECT attempt_id, code, analytical, spreadsheet, answer, submission_time FROM user_solutions WHERE user_id = $1 AND attempt_id = ANY($2::int[])",
        target_user_id, problem_attempts_ids,
    )
    problems_progress = { problem["task_tree_id"]: problem["progress"] for problem in problems_progress }
    attempts_solutions = { attempt["attempt_id"]: attempt for attempt in attempts_solutions }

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

        problem_progress = problems_progress.get(problem_id, 1)
        problem_progress = round(problem_progress) if problem_progress%1 >= 0.8 else problem_progress//1
        attempt_is_solved = include_hidden or problem_progress > position
        attempt_solutions = {"analytical": attempts_solutions[attempt_id]["analytical"], "spreadsheet": attempts_solutions[attempt_id]["spreadsheet"], "code": attempts_solutions[attempt_id]["code"]} if attempt_id in attempts_solutions else {"analytical": [], "spreadsheet": [], "code": ""}

        variation = {
            "id": row["id"],
            "is_hidden": row["is_hidden"],
            "content": {
                "text": parsed_content["text"],
                "correctSolutions": {
                    "analytical": {
                        "len": len(parsed_content["solutions"].get("analytical", [])),
                        "content": parsed_content["solutions"].get("analytical", []) if attempt_is_solved else []
                    },
                    "spreadsheet": {
                        "len": len(parsed_content["solutions"].get("spreadsheet", [])),
                        "content": parsed_content["solutions"].get("spreadsheet", []) if attempt_is_solved else []
                    },
                    "code": {
                        "len": len(parsed_content["solutions"].get("code", [])),
                        "content": parsed_content["solutions"].get("code", []) if attempt_is_solved else []
                    },
                } if "solutions" in parsed_content  else {
                    "analytical": {
                        "len": 0,
                        "content": [],
                    },
                    "spreadsheet": {
                        "len": 0,
                        "content": [],
                    },
                    "code": {
                        "len": 0,
                        "content": [],
                    },
                },
                "userSolutions": attempt_solutions,
                "correctAnswer": parsed_content["answer"] if attempt_is_solved else [],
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
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
):
    if user.role == "teacher":
        raise HTTPException(status_code=403, detail="Преподаватели не могут отправлять ответы")

    def compare_answers(user_answer: list[str], correct_answer: list) -> bool:
        if len(user_answer) != len(correct_answer):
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
        user.id, attempt_id
    )
    problem_progress_rows = await conn.fetchrow(
        "SELECT progress, solved_attempt, last_attempts FROM user_progress WHERE task_tree_id = $1 AND user_id = $2",
        problem_id, user.id
    )
    if problem_progress_rows is None:
        problem_progress = 1
        problem_solved_attempt = 0
        problem_last_attempts = None
    else:
        problem_progress = problem_progress_rows["progress"]
        problem_solved_attempt = problem_progress_rows["solved_attempt"]
        problem_last_attempts = problem_progress_rows["last_attempts"]
    correct_answer = content_json.get("answer", [])
    correct_solutions = content_json.get("solutions", {})
    if request.attempt_position != problem_progress or request.attempt_position > last_attempt_position:
        return {
            "status": "wrong attempt", 
            "isCorrect": -1, 
            "submissionTime": submission_time,
        }
    
    if submission_time:
        time_since_last = datetime.now(timezone.utc) - submission_time
        if time_since_last.total_seconds() < 60:
            return {
                "status": "timeout",
                "is_correct": -1,
                "submissionTime": submission_time,
            }
    
    is_correct = None
    if compare_answers(request.answer, correct_answer):
        is_correct = 1
    elif request.attempt_position < last_attempt_position:
        is_correct = 0
    else:
        is_correct = 2

    if is_correct != 2: problem_progress += 1
    if is_correct == 1 and (problem_solved_attempt == 0 or problem_solved_attempt == None): problem_solved_attempt = problem_progress - 1
    if is_correct == 2: 
        if problem_last_attempts != None: 
            problem_last_attempts += 1
        else:
            problem_last_attempts = 1

    await conn.execute("""
        INSERT INTO user_progress (user_id, task_tree_id, progress, solved_attempt, last_attempts)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (user_id, task_tree_id)
        DO UPDATE SET progress = $3, solved_attempt = $4, last_attempts = $5
    """, user.id, problem_id, problem_progress, problem_solved_attempt, problem_last_attempts)

    current_time = datetime.now(timezone.utc)
    await conn.execute("""
        INSERT INTO user_solutions (user_id, attempt_id, answer, submission_time)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, attempt_id)
        DO UPDATE SET answer = $3, submission_time = $4
    """, user.id, attempt_id, request.answer, current_time)

    if is_correct == 1:
        return {
            "status": "successful",
            "isCorrect": 1,
            "answer": correct_answer,
            "solutions": format_solutions(correct_solutions),
            "submissionTime": current_time,
        }
    elif is_correct == 0:
        return {
            "status" : "successful",
            "isCorrect": 0,
            "answer": correct_answer,
            "solutions": format_solutions(correct_solutions),
            "submissionTime": current_time,
        }
    else:
        return {
            "status": "successful",
            "isCorrect": 2,
            "submissionTime": current_time,
        }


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
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
):
    if user.role == "teacher":
        raise HTTPException(status_code=403, detail="Преподаватели не могут сохранять решения")
    attempt_id = await _resolve_attempt_id(conn, problem_id, request.attempt_position)
    if attempt_id is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")
    await conn.execute("""
        INSERT INTO user_solutions (user_id, attempt_id, code)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, attempt_id)
        DO UPDATE SET code = $3
    """, user.id, attempt_id, request.code)
    return {"status": "ok"}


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
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
):
    if user.role == "teacher":
        raise HTTPException(status_code=403, detail="Преподаватели не могут загружать решения")
    if solution_type not in ("analytical", "spreadsheet"):
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")

    extension = Path(file.filename or "").suffix.lower()
    allowed = IMAGE_EXTENSIONS if solution_type == "analytical" else SPREADSHEET_EXTENSIONS
    if extension not in allowed:
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")

    attempt_id = await _resolve_attempt_id(conn, problem_id, attempt_position)
    if attempt_id is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")

    user_dir = USER_SOLUTIONS_DIR / user.login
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
        user.id, attempt_id,
    )
    files_list = list(current) if current else []
    files_list.append(filename)
    await conn.execute(f"""
        INSERT INTO user_solutions (user_id, attempt_id, {column})
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, attempt_id)
        DO UPDATE SET {column} = $3
    """, user.id, attempt_id, files_list)

    return {"filename": filename, "files": files_list}


@router.put("/{problem_id}/files")
async def update_solution_files(
    problem_id: int,
    payload: SolutionFilesUpdate,
    conn: asyncpg.Connection = Depends(get_db),
    user: User = Depends(current_active_user),
):
    if user.role == "teacher":
        raise HTTPException(status_code=403, detail="Преподаватели не могут редактировать решения")
    if payload.solution_type not in ("analytical", "spreadsheet"):
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")

    attempt_id = await _resolve_attempt_id(conn, problem_id, payload.attempt_position)
    if attempt_id is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")

    column = "analytical" if payload.solution_type == "analytical" else "spreadsheet"
    current = await conn.fetchval(
        f"SELECT {column} FROM user_solutions WHERE user_id = $1 AND attempt_id = $2",
        user.id, attempt_id,
    )
    current = list(current) if current else []
    current_set = set(current)
    new_list = [f for f in payload.files if f in current_set]
    removed = [f for f in current if f not in set(new_list)]

    user_dir = USER_SOLUTIONS_DIR / user.login
    for name in removed:
        if "/" not in name and "\\" not in name and ".." not in name:
            (user_dir / name).unlink(missing_ok=True)

    await conn.execute(f"""
        INSERT INTO user_solutions (user_id, attempt_id, {column})
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, attempt_id)
        DO UPDATE SET {column} = $3
    """, user.id, attempt_id, new_list)

    return {"files": new_list}


@router.post("/variations/{variation_id}/hidden")
async def set_variation_hidden(
    variation_id: int,
    payload: HiddenUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute(
        "UPDATE problem_variations SET is_hidden = $1 WHERE id = $2",
        payload.is_hidden, variation_id,
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Попытка не найдена")
    return {"status": "ok", "is_hidden": payload.is_hidden}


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
    return {"id": new_id, "position": max_pos + 1}


@router.put("/variations/{variation_id}/content")
async def update_variation_content(
    variation_id: int,
    payload: ContentUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    current = await conn.fetchval(
        "SELECT content FROM problem_variations WHERE id = $1", variation_id
    )
    if current is None:
        raise HTTPException(status_code=404, detail="Попытка не найдена")

    old_analytical, old_spreadsheet = _referenced_files(current if isinstance(current, dict) else {})

    new_content = dict(current) if isinstance(current, dict) else {}
    new_content["text"] = payload.text
    new_content["answer"] = payload.answer
    new_content["solutions"] = payload.solutions
    new_analytical, new_spreadsheet = _referenced_files(new_content)

    session = payload.session_uploads or {}
    session_analytical = {Path(f).name for f in (session.get("analytical") or []) if isinstance(f, str)}
    session_spreadsheet = {Path(f).name for f in (session.get("spreadsheet") or []) if isinstance(f, str)}

    # Файлы, которые ранее использовались или были загружены в этой сессии, но больше не нужны
    orphan_analytical = (old_analytical | session_analytical) - new_analytical
    orphan_spreadsheet = (old_spreadsheet | session_spreadsheet) - new_spreadsheet

    await conn.execute(
        "UPDATE problem_variations SET content = $1 WHERE id = $2",
        new_content, variation_id,
    )

    for name in orphan_analytical:
        if not await _is_referenced_anywhere(conn, name, variation_id):
            _delete_solution_file("analytical", name)
    for name in orphan_spreadsheet:
        if not await _is_referenced_anywhere(conn, name, variation_id):
            _delete_solution_file("spreadsheet", name)

    return {"status": "ok"}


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
    return {"status": "ok"}


@router.post("/variations/{variation_id}/content-file")
async def upload_content_file(
    variation_id: int,
    solution_type: str = Form(...),
    file: UploadFile = File(...),
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if solution_type not in ("analytical", "spreadsheet"):
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")
    extension = Path(file.filename or "").suffix.lower()
    allowed = IMAGE_EXTENSIONS if solution_type == "analytical" else SPREADSHEET_EXTENSIONS
    if extension not in allowed:
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")

    target_dir = CORRECT_SOLUTIONS_DIR / solution_type
    target_dir.mkdir(parents=True, exist_ok=True)
    safe = Path(file.filename or "file").name
    filename = safe
    counter = 1
    while (target_dir / filename).exists():
        filename = f"{Path(safe).stem}_{counter}{Path(safe).suffix}"
        counter += 1
    (target_dir / filename).write_bytes(await file.read())
    return {"filename": filename}


class TopicUpdate(BaseModel):
    topic_ids: List[int]


@router.get("/{problem_id}/topics")
async def get_problem_topics(
    problem_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    topics = await conn.fetch(
        "SELECT topic_id FROM topics_has_task_tree WHERE task_tree_id = $1",
        problem_id,
    )
    return {"topic_ids": [row["topic_id"] for row in topics]}


@router.post("/{problem_id}/topics")
async def update_problem_topics(
    problem_id: int,
    payload: TopicUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    await conn.execute(
        "DELETE FROM topics_has_task_tree WHERE task_tree_id = $1",
        problem_id,
    )
    for topic_id in payload.topic_ids:
        await conn.execute(
            "INSERT INTO topics_has_task_tree (topic_id, task_tree_id) VALUES ($1, $2)",
            topic_id,
            problem_id,
        )
    return {"status": "ok"}

