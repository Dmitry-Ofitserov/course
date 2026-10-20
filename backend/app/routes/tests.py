from typing import Any, Dict, List
from pathlib import Path
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
import asyncpg
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..schemas import HiddenUpdate
from ..scoring import _convert_score
from ..acting import acting_user
from ..security import child_dir
from .. import guests, staging, usage
from ..solutions import public_page
from .. import notify

router = APIRouter(prefix="/api/tests", tags=["tests"])

NUM_TASKS = 27

TEST_SOLUTIONS_DIR = Path(__file__).parent.parent.parent / "uploads" / "test-solutions"
USER_SOLUTIONS_DIR = Path(__file__).parent.parent.parent / "uploads" / "user-solutions"
TEST_FILES_DIR = Path(__file__).parent.parent.parent / "uploads" / "test-files"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
SPREADSHEET_EXTENSIONS = {".xlsx", ".xls", ".csv", ".ods"}
FORBIDDEN_CONDITION_EXTENSIONS = {".exe", ".bat", ".cmd", ".com", ".msi", ".sh", ".ps1", ".scr", ".vbs", ".jar", ".html", ".htm", ".js"}


def _default_task_content():
    return {"text": "", "answer": [], "solutions": {"analytical": [], "spreadsheet": [], "code": []}, "files": []}


def _condition_files(content) -> list[dict]:
    if not isinstance(content, dict):
        return []
    files = []
    for item in content.get("files") or []:
        if isinstance(item, dict) and isinstance(item.get("filename"), str):
            filename = Path(item["filename"]).name
            if filename:
                files.append({"filename": filename, "name": Path(str(item.get("name") or "")).name or filename})
    return files


class TitlePayload(BaseModel):
    title: str


class PanelCreate(BaseModel):
    title: str
    zone: str = "yearly"


class TestAnswerPayload(BaseModel):
    answer: List[Any]


class TaskContentUpdate(BaseModel):
    text: str
    answer: List[Any]
    solutions: Dict[str, List[Any]]
    files: List[Dict[str, Any]] = []


class TestCodeSave(BaseModel):
    code: str
    base_updated_at: datetime | None = None


class TestSolutionFilesUpdate(BaseModel):
    solution_type: str
    files: List[str]


async def _get_test_task_id(conn, test_id: int, task_number: int) -> int | None:
    return await conn.fetchval(
        "SELECT id FROM test_tasks WHERE test_id = $1 AND task_number = $2",
        test_id, task_number,
    )


@router.get("/{test_id}/tasks/{task_number}/content")
async def get_task_content(
    test_id: int,
    task_number: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    row = await conn.fetchrow(
        "SELECT content FROM test_tasks WHERE test_id = $1 AND task_number = $2",
        test_id, task_number,
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")
    content = row["content"] if isinstance(row["content"], dict) else {}
    return {
        "text": content.get("text", ""),
        "answer": content.get("answer", []),
        "solutions": content.get("solutions", {"analytical": [], "spreadsheet": [], "code": []}),
        "files": _condition_files(content),
    }


@router.put("/{test_id}/tasks/{task_number}/content")
async def update_task_content(
    test_id: int,
    task_number: int,
    payload: TaskContentUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    new_content = {
        "text": payload.text,
        "answer": payload.answer,
        "solutions": payload.solutions,
        "files": _condition_files({"files": payload.files}),
    }
    task_id = await _get_test_task_id(conn, test_id, task_number)
    if task_id is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")
    live = (await staging.live_payload(conn, "test_task", task_id) or {}).get("content") or {}
    draft = ((await staging.pending(conn, "test_task", [task_id])).get(task_id) or {}).get("payload") or {}
    if not new_content["files"] and "files" not in draft.get("content", live):
        del new_content["files"]
    staged = await staging.stage_field(conn, "test_task", task_id, "content", new_content, author_id=teacher.id)
    return {"status": "ok", "staged": staged}


@router.post("/{test_id}/tasks/{task_number}/content-file")
async def upload_task_file(
    test_id: int,
    task_number: int,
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
        TEST_FILES_DIR.mkdir(parents=True, exist_ok=True)
        filename = f"{uuid4().hex}{extension}"
        (TEST_FILES_DIR / filename).write_bytes(await file.read())
        return {"filename": filename, "name": Path(file.filename or filename).name}
    allowed = IMAGE_EXTENSIONS if solution_type == "analytical" else SPREADSHEET_EXTENSIONS
    if extension not in allowed:
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")

    target_dir = TEST_SOLUTIONS_DIR / solution_type
    target_dir.mkdir(parents=True, exist_ok=True)
    safe = Path(file.filename or "file").name
    filename = safe
    counter = 1
    while (target_dir / filename).exists():
        filename = f"{Path(safe).stem}_{counter}{Path(safe).suffix}"
        counter += 1
    (target_dir / filename).write_bytes(await file.read())
    return {"filename": filename}


@router.get("/{test_id}/solve")
async def get_test_solve(
    test_id: int,
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
    view: str = Depends(staging.content_view),
):
    test = await conn.fetchrow("SELECT id, title, is_hidden FROM tests WHERE id = $1", test_id)
    if test is None:
        raise HTTPException(status_code=404, detail="Вариант не найден")
    if test["is_hidden"] and user.role != "teacher":
        raise HTTPException(status_code=404, detail="Вариант не найден")

    target_id = student_id if user.role == "teacher" and student_id is not None else user.id
    submitted = await conn.fetchval(
        "SELECT true FROM test_submissions WHERE user_id = $1 AND test_id = $2",
        target_id, test_id,
    ) or False
    reveal = bool(submitted) or user.role == "teacher"

    tasks = await _test_slots(conn, test_id)
    tasks = await staging.resolve(conn, "test_task", tasks, view)
    task_ids = [t["id"] for t in tasks]
    answers: dict[int, list] = {}
    solutions: dict[int, dict] = {}
    if task_ids:
        rows = await conn.fetch(
            "SELECT test_task_id, answer FROM test_answers WHERE user_id = $1 AND test_task_id = ANY($2::int[])",
            target_id, task_ids,
        )
        answers = {r["test_task_id"]: (r["answer"] if isinstance(r["answer"], list) else []) for r in rows}

        sol_rows = await conn.fetch(
            "SELECT test_task_id, code, analytical, spreadsheet, code_updated_at FROM test_user_solutions WHERE user_id = $1 AND test_task_id = ANY($2::int[])",
            target_id, task_ids,
        )
        solutions = {
            r["test_task_id"]: {
                "code": r["code"] or "",
                "analytical": list(r["analytical"]) if r["analytical"] else [],
                "spreadsheet": list(r["spreadsheet"]) if r["spreadsheet"] else [],
                "codeUpdatedAt": r["code_updated_at"],
            }
            for r in sol_rows
        }

    guest_wrong = await guest_wrong_tasks(conn, target_id)
    mock = None
    result_tasks = []
    answered = 0
    for t in tasks:
        ans = answers.get(t["id"], [])
        if any(str(x).strip() for x in ans):
            answered += 1
        content = t["content"] if isinstance(t["content"], dict) else {}
        text = content.get("text", "")
        task_out = {
            "taskNumber": t["task_number"],
            "examNumber": t["exam_number"],
            "content": {"text": text, "files": _condition_files(content)},
            "answer": ans,
            "userSolutions": solutions.get(t["id"], {"code": "", "analytical": [], "spreadsheet": []}),
        }
        if reveal and guest_wrong is not None and user.role != "teacher":
            task_out["correctAnswer"] = (
                ans if _has_answer(ans) and t["id"] not in guest_wrong else [guests.HIDDEN_ANSWER]
            )
            if mock is None:
                mock = await guests.mock_solutions(conn)
            task_out["correctSolutions"] = {
                "analytical": mock["analytical"],
                "spreadsheet": mock["spreadsheet"],
                "code": mock["code"],
            }
        elif reveal:
            correct = content.get("answer", [])
            sols = content.get("solutions", {}) if isinstance(content.get("solutions"), dict) else {}
            task_out["correctAnswer"] = correct if isinstance(correct, list) else []
            pages = sols.get("analytical", []) if isinstance(sols.get("analytical"), list) else []
            task_out["correctSolutions"] = {
                "analytical": pages if user.role == "teacher" else [public_page(page) for page in pages],
                "spreadsheet": sols.get("spreadsheet", []) if isinstance(sols.get("spreadsheet"), list) else [],
                "code": sols.get("code", []) if isinstance(sols.get("code"), list) else [],
            }
        result_tasks.append(task_out)

    return {
        "id": test["id"],
        "title": test["title"],
        "kim": 25000000 + test_id,
        "br": 2832000000 + test_id,
        "tasks": result_tasks,
        "answeredCount": answered,
        "total": len(tasks),
        "submitted": bool(submitted),
    }


TWO_POINT_TASKS = {26, 27}
EXAM_NUMBER = "COALESCE(exam_number, task_number)"


def _norm(seq) -> list[str]:
    return [str(x).strip().lower() for x in (seq or [])]


def _has_answer(answer) -> bool:
    return isinstance(answer, list) and any(str(x).strip() for x in answer)


def answer_matches(correct, user_answer) -> bool:
    correct_norm = _norm(correct if isinstance(correct, list) else [])
    if not any(c != "" for c in correct_norm):
        return False
    user_norm = _norm(user_answer if isinstance(user_answer, list) else [])
    user_norm = (user_norm + [""] * len(correct_norm))[: len(correct_norm)]
    return user_norm == correct_norm


def score_slots(slots: list[tuple[int, int, list]], answers: dict[int, list]) -> dict:
    groups: dict[int, list] = {}
    for task_id, exam_number, correct in slots:
        groups.setdefault(exam_number, []).append((task_id, correct))
    points: dict[int, float] = {}
    max_points: dict[int, float] = {}
    max_primary = 0
    for exam_number, members in groups.items():
        weight = 2 if exam_number in TWO_POINT_TASKS else 1
        max_primary += weight
        share = weight / len(members)
        for task_id, correct in members:
            max_points[task_id] = share
            points[task_id] = share if answer_matches(correct, answers.get(task_id, [])) else 0
    primary = round(sum(points.values()), 6)
    answered = sum(1 for task_id, _, _ in slots if _has_answer(answers.get(task_id)))
    return {
        "primary": int(primary) if primary.is_integer() else primary,
        "max_primary": max_primary,
        "answered": answered,
        "points": points,
        "max_points": max_points,
    }


async def guest_wrong_tasks(conn, user_id: int) -> set | None:
    row = await conn.fetchrow("SELECT wrong_test_tasks FROM guest_accounts WHERE user_id = $1", user_id)
    return set(row["wrong_test_tasks"]) if row else None


def guest_slots(slots: list[tuple[int, int, list]], answers: dict[int, list], wrong: set) -> list[tuple[int, int, list]]:
    return [
        (task_id, exam_number, answers[task_id] if _has_answer(answers.get(task_id)) and task_id not in wrong else [guests.HIDDEN_ANSWER])
        for task_id, exam_number, _correct in slots
    ]


async def scored_slots(conn, user_id: int, tasks, answers: dict[int, list]) -> list[tuple[int, int, list]]:
    slots = [_slot(t) for t in tasks]
    wrong = await guest_wrong_tasks(conn, user_id)
    return slots if wrong is None else guest_slots(slots, answers, wrong)


def _slot(row) -> tuple[int, int, list]:
    content = row["content"] if isinstance(row["content"], dict) else {}
    correct = content.get("answer", [])
    return row["id"], row["exam_number"], correct if isinstance(correct, list) else []


async def _test_slots(conn, test_id: int):
    return await conn.fetch(
        f"SELECT id, task_number, {EXAM_NUMBER} AS exam_number, content FROM test_tasks WHERE test_id = $1 ORDER BY task_number",
        test_id,
    )


async def _user_answers(conn, user_id: int, task_ids: list[int]) -> dict[int, list]:
    if not task_ids:
        return {}
    rows = await conn.fetch(
        "SELECT test_task_id, answer FROM test_answers WHERE user_id = $1 AND test_task_id = ANY($2::int[])",
        user_id, task_ids,
    )
    return {r["test_task_id"]: (r["answer"] if isinstance(r["answer"], list) else []) for r in rows}


async def _compute_primary(conn, test_id: int, user_id: int):
    tasks = await _test_slots(conn, test_id)
    answers = await _user_answers(conn, user_id, [t["id"] for t in tasks])
    score = score_slots(await scored_slots(conn, user_id, tasks, answers), answers)
    return score["primary"], score["max_primary"], score["answered"]


@router.get("/my-results")
async def my_test_results(
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target = student_id if (user.role == "teacher" and student_id is not None) else user.id
    return {"results": await mock_results(conn, target)}


async def mock_results(conn: asyncpg.Connection, target: int) -> list:
    rows = await conn.fetch(
        """
        SELECT DISTINCT tt.test_id, t.title, p.title AS panel_title, s.submitted_at
        FROM test_answers ta
        JOIN test_tasks tt ON ta.test_task_id = tt.id
        JOIN tests t ON tt.test_id = t.id
        JOIN test_panels p ON t.panel_id = p.id
        LEFT JOIN test_submissions s ON s.test_id = tt.test_id AND s.user_id = ta.user_id
        WHERE ta.user_id = $1
        ORDER BY tt.test_id
        """,
        target,
    )
    results = []
    for r in rows:
        tasks = await _test_slots(conn, r["test_id"])
        answers = await _user_answers(conn, target, [t["id"] for t in tasks])
        score = score_slots(await scored_slots(conn, target, tasks, answers), answers)
        results.append({
            "testId": r["test_id"],
            "title": r["title"],
            "panelTitle": r["panel_title"],
            "primaryScore": score["primary"],
            "maxPrimary": score["max_primary"],
            "answeredCount": score["answered"],
            "correctCount": sum(1 for value in score["points"].values() if value > 0),
            "taskCount": len(tasks),
            "submittedAt": r["submitted_at"],
        })
    return results


@router.get("/{test_id}/results")
async def get_test_results(
    test_id: int,
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    test = await conn.fetchrow("SELECT id, title, is_hidden FROM tests WHERE id = $1", test_id)
    if test is None:
        raise HTTPException(status_code=404, detail="Вариант не найден")
    if test["is_hidden"] and user.role != "teacher":
        raise HTTPException(status_code=404, detail="Вариант не найден")

    target_id = student_id if user.role == "teacher" and student_id is not None else user.id
    if user.role != "teacher" and not await conn.fetchval(
        "SELECT true FROM test_submissions WHERE user_id = $1 AND test_id = $2", target_id, test_id,
    ):
        raise HTTPException(status_code=403, detail="Результаты откроются после завершения варианта")
    tasks = await _test_slots(conn, test_id)
    answers = await _user_answers(conn, target_id, [t["id"] for t in tasks])
    slots = await scored_slots(conn, target_id, tasks, answers)
    score = score_slots(slots, answers)
    primary, max_primary, answered = score["primary"], score["max_primary"], score["answered"]
    correct_of = {task_id: correct for task_id, _, correct in slots}

    result_tasks = []
    for t in tasks:
        correct = correct_of[t["id"]]
        user_ans = answers.get(t["id"], [])
        result_tasks.append({
            "taskNumber": t["task_number"],
            "examNumber": t["exam_number"],
            "maxPoints": score["max_points"][t["id"]],
            "points": score["points"][t["id"]],
            "yourAnswer": user_ans,
            "correctAnswer": correct,
        })

    return {
        "id": test["id"],
        "title": test["title"],
        "kim": 25000000 + test_id,
        "br": 2832000000 + test_id,
        "total": len(tasks),
        "answeredCount": answered,
        "primaryScore": primary,
        "maxPrimary": max_primary,
        "tasks": result_tasks,
    }


@router.post("/{test_id}/tasks/{task_number}/answer")
async def save_test_answer(
    test_id: int,
    task_number: int,
    payload: TestAnswerPayload,
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target_id, _ = await acting_user(conn, user, student_id)
    already_submitted = await conn.fetchval(
        "SELECT true FROM test_submissions WHERE user_id = $1 AND test_id = $2",
        target_id, test_id,
    )
    if already_submitted and user.role != "teacher":
        raise HTTPException(status_code=409, detail="Вариант уже сдан")
    task = await conn.fetchrow(
        "SELECT id FROM test_tasks WHERE test_id = $1 AND task_number = $2",
        test_id, task_number,
    )
    if task is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")
    await conn.execute(
        """
        INSERT INTO test_answers (user_id, test_task_id, answer, updated_at)
        VALUES ($1, $2, $3, now())
        ON CONFLICT (user_id, test_task_id) DO UPDATE SET answer = $3, updated_at = now()
        """,
        target_id, task["id"], payload.answer,
    )
    await notify.invalidate(target_id, "test", testId=test_id)
    return {"status": "ok"}


@router.post("/{test_id}/submit")
async def submit_test(
    test_id: int,
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target_id, _ = await acting_user(conn, user, student_id)
    if target_id == user.id and user.role == "teacher":
        raise HTTPException(status_code=403, detail="Преподаватели не сдают варианты")
    test = await conn.fetchrow("SELECT id FROM tests WHERE id = $1", test_id)
    if test is None:
        raise HTTPException(status_code=404, detail="Вариант не найден")
    await conn.execute(
        """
        INSERT INTO test_submissions (user_id, test_id)
        VALUES ($1, $2)
        ON CONFLICT (user_id, test_id) DO NOTHING
        """,
        target_id, test_id,
    )
    if target_id == user.id:
        await usage.count_answer(conn, target_id, False)
    await notify.invalidate(target_id, "test", testId=test_id)
    return {"status": "ok"}


@router.delete("/{test_id}/submission")
async def reopen_test(
    test_id: int,
    student_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    target_id, _ = await acting_user(conn, teacher, student_id)
    if target_id == teacher.id:
        raise HTTPException(status_code=400, detail="Не указан ученик")
    await conn.execute(
        "DELETE FROM test_submissions WHERE user_id = $1 AND test_id = $2",
        target_id, test_id,
    )
    await notify.invalidate(target_id, "test", testId=test_id)
    return {"status": "ok"}


@router.post("/{test_id}/tasks/{task_number}/solution/code")
async def save_test_solution_code(
    test_id: int,
    task_number: int,
    payload: TestCodeSave,
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target_id, _ = await acting_user(conn, user, student_id)
    task_id = await _get_test_task_id(conn, test_id, task_number)
    if task_id is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")
    row = await conn.fetchrow(
        "SELECT code, code_updated_at FROM test_user_solutions WHERE user_id = $1 AND test_task_id = $2",
        target_id, task_id,
    )
    stored_at = row["code_updated_at"] if row else None
    if stored_at is not None and (payload.base_updated_at is None or stored_at > payload.base_updated_at):
        raise HTTPException(status_code=409, detail={
            "message": "Код изменён в другом окне",
            "code": row["code"] or "",
            "codeUpdatedAt": stored_at.isoformat(),
        })

    saved_at = datetime.now(timezone.utc)
    await conn.execute(
        """
        INSERT INTO test_user_solutions (user_id, test_task_id, code, code_updated_at)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, test_task_id) DO UPDATE SET code = $3, code_updated_at = $4
        """,
        target_id, task_id, payload.code, saved_at,
    )
    await notify.invalidate(target_id, "test", testId=test_id)
    return {"status": "ok", "codeUpdatedAt": saved_at.isoformat()}


@router.post("/{test_id}/tasks/{task_number}/solution/files")
async def upload_test_solution_file(
    test_id: int,
    task_number: int,
    solution_type: str = Form(...),
    file: UploadFile = File(...),
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    if guests.is_guest(user):
        raise HTTPException(status_code=403, detail="В пробном аккаунте файлы не загружаются")
    target_id, target_login = await acting_user(conn, user, student_id)
    if solution_type not in ("analytical", "spreadsheet"):
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")
    extension = Path(file.filename or "").suffix.lower()
    allowed = IMAGE_EXTENSIONS if solution_type == "analytical" else SPREADSHEET_EXTENSIONS
    if extension not in allowed:
        raise HTTPException(status_code=400, detail="Неподдерживаемый тип файла")

    task_id = await _get_test_task_id(conn, test_id, task_number)
    if task_id is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")

    user_dir = child_dir(USER_SOLUTIONS_DIR, target_login)
    user_dir.mkdir(parents=True, exist_ok=True)
    base = f"test{test_id}_{task_number}"
    filename = f"{base}{extension}"
    counter = 1
    while (user_dir / filename).exists():
        filename = f"{base}_{counter}{extension}"
        counter += 1
    (user_dir / filename).write_bytes(await file.read())

    column = "analytical" if solution_type == "analytical" else "spreadsheet"
    current = await conn.fetchval(
        f"SELECT {column} FROM test_user_solutions WHERE user_id = $1 AND test_task_id = $2",
        target_id, task_id,
    )
    files_list = list(current) if current else []
    files_list.append(filename)
    await conn.execute(
        f"""
        INSERT INTO test_user_solutions (user_id, test_task_id, {column})
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, test_task_id) DO UPDATE SET {column} = $3
        """,
        target_id, task_id, files_list,
    )
    await notify.invalidate(target_id, "test", testId=test_id)
    return {"filename": filename, "files": files_list}


@router.put("/{test_id}/tasks/{task_number}/solution/files")
async def update_test_solution_files(
    test_id: int,
    task_number: int,
    payload: TestSolutionFilesUpdate,
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target_id, target_login = await acting_user(conn, user, student_id)
    if payload.solution_type not in ("analytical", "spreadsheet"):
        raise HTTPException(status_code=400, detail="Недопустимый тип решения")
    task_id = await _get_test_task_id(conn, test_id, task_number)
    if task_id is None:
        raise HTTPException(status_code=404, detail="Задание не найдено")

    column = "analytical" if payload.solution_type == "analytical" else "spreadsheet"
    current = await conn.fetchval(
        f"SELECT {column} FROM test_user_solutions WHERE user_id = $1 AND test_task_id = $2",
        target_id, task_id,
    )
    current = list(current) if current else []
    current_set = set(current)
    new_list = [f for f in payload.files if f in current_set]
    removed = [f for f in current if f not in set(new_list)]

    user_dir = child_dir(USER_SOLUTIONS_DIR, target_login)
    for name in removed:
        if "/" not in name and "\\" not in name and ".." not in name:
            (user_dir / name).unlink(missing_ok=True)

    await conn.execute(
        f"""
        INSERT INTO test_user_solutions (user_id, test_task_id, {column})
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, test_task_id) DO UPDATE SET {column} = $3
        """,
        target_id, task_id, new_list,
    )
    await notify.invalidate(target_id, "test", testId=test_id)
    return {"files": new_list}


@router.get("/board")
async def get_board(
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
    view: str = Depends(staging.content_view),
):
    panels = await conn.fetch(
        "SELECT id, title, position, zone FROM test_panels ORDER BY position, id"
    )
    tests = await conn.fetch(
        "SELECT id, panel_id, title, position, is_hidden FROM tests ORDER BY panel_id, position, id"
    )
    tests = await staging.resolve(conn, "test", tests, view)

    is_teacher = user.role == "teacher"
    target = student_id if (is_teacher and student_id is not None) else user.id

    all_tasks = await conn.fetch(f"SELECT id, test_id, {EXAM_NUMBER} AS exam_number, content FROM test_tasks")
    slots_by_test: dict[int, list] = {}
    task_meta: dict[int, tuple] = {}
    for r in all_tasks:
        slots_by_test.setdefault(r["test_id"], []).append(_slot(r))
        task_meta[r["id"]] = (r["test_id"],)

    def score_for(test_id: int, answers: dict[int, list]):
        score = score_slots(slots_by_test.get(test_id, []), answers)
        return score["primary"], score["answered"] > 0

    student_rows = await conn.fetch(
        """
        SELECT ta.user_id, ta.test_task_id, ta.answer
        FROM test_answers ta JOIN users u ON ta.user_id = u.id
        WHERE u.role = 'student'
        """
    )
    by_user_test: dict[tuple, dict] = {}
    for a in student_rows:
        meta = task_meta.get(a["test_task_id"])
        if meta is None:
            continue
        ans = a["answer"] if isinstance(a["answer"], list) else []
        by_user_test.setdefault((a["user_id"], meta[0]), {})[a["test_task_id"]] = ans

    primaries_by_test: dict[int, list] = {}
    for (_uid, test_id), answers in by_user_test.items():
        primary, attempted = score_for(test_id, answers)
        if attempted:
            primaries_by_test.setdefault(test_id, []).append(primary)

    my_rows = await conn.fetch(
        "SELECT test_task_id, answer FROM test_answers WHERE user_id = $1", target
    )
    my_by_test: dict[int, dict] = {}
    for a in my_rows:
        meta = task_meta.get(a["test_task_id"])
        if meta is None:
            continue
        ans = a["answer"] if isinstance(a["answer"], list) else []
        my_by_test.setdefault(meta[0], {})[a["test_task_id"]] = ans

    my_wrong = await guest_wrong_tasks(conn, target)

    def your_score(test_id: int):
        if test_id not in my_by_test:
            return None
        answers = my_by_test[test_id]
        if my_wrong is not None:
            score = score_slots(guest_slots(slots_by_test.get(test_id, []), answers, my_wrong), answers)
            primary, attempted = score["primary"], score["answered"] > 0
        else:
            primary, attempted = score_for(test_id, answers)
        return round(_convert_score(primary)) if attempted else None

    tests_by_panel: dict[int, list] = {}
    for t in tests:
        if not is_teacher and t["is_hidden"]:
            continue
        primaries = primaries_by_test.get(t["id"], [])
        solved_count = len(primaries)
        average_score = (
            round(sum(_convert_score(p) for p in primaries) / solved_count)
            if solved_count
            else None
        )
        tests_by_panel.setdefault(t["panel_id"], []).append({
            "id": t["id"],
            "title": t["title"],
            "position": t["position"],
            "is_hidden": t["is_hidden"],
            "solvedCount": solved_count,
            "averageScore": average_score,
            "yourScore": your_score(t["id"]),
        })

    result = []
    for p in panels:
        result.append({
            "id": p["id"],
            "title": p["title"],
            "position": p["position"],
            "zone": p["zone"],
            "tests": tests_by_panel.get(p["id"], []),
        })
    return {"panels": result, "solvedTests": []}


@router.post("/panels")
async def create_panel(
    payload: PanelCreate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    zone = payload.zone if payload.zone in ("yearly", "custom") else "yearly"
    min_pos = await conn.fetchval("SELECT COALESCE(MIN(position), 1) FROM test_panels")
    position = min_pos - 1
    new_id = await conn.fetchval(
        "INSERT INTO test_panels (title, position, zone) VALUES ($1, $2, $3) RETURNING id",
        payload.title, position, zone,
    )
    return {"id": new_id, "title": payload.title, "position": position, "zone": zone}


@router.put("/panels/{panel_id}")
async def rename_panel(
    panel_id: int,
    payload: TitlePayload,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute(
        "UPDATE test_panels SET title = $1 WHERE id = $2", payload.title, panel_id
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Панель не найдена")
    return {"status": "ok"}


@router.delete("/panels/{panel_id}")
async def delete_panel(
    panel_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute("DELETE FROM test_panels WHERE id = $1", panel_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Панель не найдена")
    return {"status": "ok"}


@router.post("/panels/{panel_id}/tests")
async def create_test(
    panel_id: int,
    payload: TitlePayload,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    panel = await conn.fetchrow("SELECT id FROM test_panels WHERE id = $1", panel_id)
    if panel is None:
        raise HTTPException(status_code=404, detail="Панель не найдена")
    max_pos = await conn.fetchval(
        "SELECT COALESCE(MAX(position), 0) FROM tests WHERE panel_id = $1", panel_id
    )
    new_id = await conn.fetchval(
        "INSERT INTO tests (panel_id, title, position, is_hidden) VALUES ($1, $2, $3, true) RETURNING id",
        panel_id, payload.title, max_pos + 1,
    )
    for n in range(1, NUM_TASKS + 1):
        await conn.execute(
            "INSERT INTO test_tasks (test_id, task_number, content) VALUES ($1, $2, $3)",
            new_id, n, _default_task_content(),
        )
    await staging.stage(
        conn, "test", new_id, {"hidden": False}, op="create",
        author_id=teacher.id, label=f"Новый вариант «{payload.title}»",
    )
    return {"id": new_id, "title": payload.title, "position": max_pos + 1, "is_hidden": True}


@router.put("/tests/{test_id}")
async def rename_test(
    test_id: int,
    payload: TitlePayload,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM tests WHERE id = $1", test_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Вариант не найден")
    await staging.stage(conn, "test", test_id, {"title": payload.title}, author_id=teacher.id)
    return {"status": "ok"}


@router.delete("/tests/{test_id}")
async def delete_test(
    test_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM tests WHERE id = $1", test_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Вариант не найден")

    pending_create = await conn.fetchval(
        "SELECT 1 FROM content_revisions WHERE entity_kind = 'test' AND entity_id = $1 AND state = 'draft' AND op = 'create'",
        test_id,
    )
    if pending_create:
        await _perform_delete_test(conn, test_id)
        await staging.bump_version(conn)
        return {"status": "ok", "staged": False}

    await staging.stage(
        conn, "test", test_id, {}, op="delete", author_id=teacher.id, label="Вариант удалён",
    )
    await staging.bump_version(conn)
    return {"status": "ok", "staged": True}


async def _perform_delete_test(conn, test_id: int) -> bool:
    task_ids = [r["id"] for r in await conn.fetch("SELECT id FROM test_tasks WHERE test_id = $1", test_id)]
    result = await conn.execute("DELETE FROM tests WHERE id = $1", test_id)
    await staging.forget_entities(conn, "test", [test_id])
    await staging.forget_entities(conn, "test_task", task_ids)
    return not result.endswith(" 0")


@router.post("/tests/{test_id}/hidden")
async def set_test_hidden(
    test_id: int,
    payload: HiddenUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    exists = await conn.fetchval("SELECT 1 FROM tests WHERE id = $1", test_id)
    if exists is None:
        raise HTTPException(status_code=404, detail="Вариант не найден")

    if payload.is_hidden:
        await conn.execute("UPDATE tests SET is_hidden = true WHERE id = $1", test_id)
        await staging.drop_keys(conn, "test", test_id, ["hidden"])
        await staging.bump_version(conn)
        return {"status": "ok", "is_hidden": True, "staged": False}

    await staging.stage(conn, "test", test_id, {"hidden": False}, author_id=teacher.id)
    return {"status": "ok", "is_hidden": False, "staged": True}


@router.post("/tests/{test_id}/move")
async def move_test(
    test_id: int,
    direction: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if direction not in ("up", "down"):
        raise HTTPException(status_code=400, detail="Недопустимое направление")
    panel_id = await conn.fetchval("SELECT panel_id FROM tests WHERE id = $1", test_id)
    if panel_id is None:
        raise HTTPException(status_code=404, detail="Вариант не найден")

    rows = await staging.overlay(
        conn, "test",
        await conn.fetch(
            "SELECT id, position FROM tests WHERE panel_id = $1 ORDER BY position, id", panel_id
        ),
        "draft",
    )
    rows.sort(key=lambda row: (row["position"], row["id"]))
    index = next(i for i, row in enumerate(rows) if row["id"] == test_id)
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
            conn, "test", f"order-tests:{panel_id}", changed,
            author_id=teacher.id, label="Порядок вариантов",
        )
    return {"status": "ok", "staged": True}


staging.register_deleter("test", _perform_delete_test)
