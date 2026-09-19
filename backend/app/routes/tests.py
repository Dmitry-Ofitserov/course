from typing import Any, Dict, List
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
import asyncpg
from pydantic import BaseModel

from ..database import get_db
from ..auth.backend import current_active_user, current_teacher
from ..auth.models import User
from ..schemas import HiddenUpdate
from ..scoring import _convert_score
from ..acting import acting_user

router = APIRouter(prefix="/api/tests", tags=["tests"])

NUM_TASKS = 27

TEST_SOLUTIONS_DIR = Path(__file__).parent.parent.parent / "uploads" / "test-solutions"
USER_SOLUTIONS_DIR = Path(__file__).parent.parent.parent / "uploads" / "user-solutions"
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
SPREADSHEET_EXTENSIONS = {".xlsx", ".xls", ".csv", ".ods"}


def _default_task_content():
    return {"text": "", "answer": [], "solutions": {"analytical": [], "spreadsheet": [], "code": []}}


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


class TestCodeSave(BaseModel):
    code: str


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
    }


@router.put("/{test_id}/tasks/{task_number}/content")
async def update_task_content(
    test_id: int,
    task_number: int,
    payload: TaskContentUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    new_content = {"text": payload.text, "answer": payload.answer, "solutions": payload.solutions}
    result = await conn.execute(
        "UPDATE test_tasks SET content = $1 WHERE test_id = $2 AND task_number = $3",
        new_content, test_id, task_number,
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Задание не найдено")
    return {"status": "ok"}


@router.post("/{test_id}/tasks/{task_number}/content-file")
async def upload_task_file(
    test_id: int,
    task_number: int,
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

    tasks = await conn.fetch(
        "SELECT id, task_number, content FROM test_tasks WHERE test_id = $1 ORDER BY task_number",
        test_id,
    )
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
            "SELECT test_task_id, code, analytical, spreadsheet FROM test_user_solutions WHERE user_id = $1 AND test_task_id = ANY($2::int[])",
            target_id, task_ids,
        )
        solutions = {
            r["test_task_id"]: {
                "code": r["code"] or "",
                "analytical": list(r["analytical"]) if r["analytical"] else [],
                "spreadsheet": list(r["spreadsheet"]) if r["spreadsheet"] else [],
            }
            for r in sol_rows
        }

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
            "content": {"text": text},
            "answer": ans,
            "userSolutions": solutions.get(t["id"], {"code": "", "analytical": [], "spreadsheet": []}),
        }
        if reveal:
            correct = content.get("answer", [])
            sols = content.get("solutions", {}) if isinstance(content.get("solutions"), dict) else {}
            task_out["correctAnswer"] = correct if isinstance(correct, list) else []
            task_out["correctSolutions"] = {
                "analytical": sols.get("analytical", []) if isinstance(sols.get("analytical"), list) else [],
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


async def _compute_primary(conn, test_id: int, user_id: int):
    tasks = await conn.fetch(
        "SELECT id, task_number, content FROM test_tasks WHERE test_id = $1 ORDER BY task_number",
        test_id,
    )
    task_ids = [t["id"] for t in tasks]
    answers: dict[int, list] = {}
    if task_ids:
        rows = await conn.fetch(
            "SELECT test_task_id, answer FROM test_answers WHERE user_id = $1 AND test_task_id = ANY($2::int[])",
            user_id, task_ids,
        )
        answers = {r["test_task_id"]: (r["answer"] if isinstance(r["answer"], list) else []) for r in rows}

    def norm(seq):
        return [str(x).strip().lower() for x in (seq or [])]

    primary = 0
    max_primary = 0
    answered = 0
    for t in tasks:
        content = t["content"] if isinstance(t["content"], dict) else {}
        correct = content.get("answer", []) if isinstance(content, dict) else []
        correct = correct if isinstance(correct, list) else []
        user_ans = answers.get(t["id"], [])
        user_ans = user_ans if isinstance(user_ans, list) else []
        if any(str(x).strip() for x in user_ans):
            answered += 1
        max_points = 2 if t["task_number"] in TWO_POINT_TASKS else 1
        max_primary += max_points
        correct_norm = norm(correct)
        if any(c != "" for c in correct_norm):
            user_norm = norm(user_ans)
            while len(user_norm) < len(correct_norm):
                user_norm.append("")
            user_norm = user_norm[: len(correct_norm)]
            if user_norm == correct_norm:
                primary += max_points
    return primary, max_primary, answered


@router.get("/my-results")
async def my_test_results(
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    target = student_id if (user.role == "teacher" and student_id is not None) else user.id
    rows = await conn.fetch(
        """
        SELECT DISTINCT tt.test_id, t.title, p.title AS panel_title
        FROM test_answers ta
        JOIN test_tasks tt ON ta.test_task_id = tt.id
        JOIN tests t ON tt.test_id = t.id
        JOIN test_panels p ON t.panel_id = p.id
        WHERE ta.user_id = $1
        ORDER BY tt.test_id
        """,
        target,
    )
    results = []
    for r in rows:
        primary, max_primary, answered = await _compute_primary(conn, r["test_id"], target)
        results.append({
            "testId": r["test_id"],
            "title": r["title"],
            "panelTitle": r["panel_title"],
            "primaryScore": primary,
            "maxPrimary": max_primary,
            "answeredCount": answered,
        })
    return {"results": results}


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
    tasks = await conn.fetch(
        "SELECT id, task_number, content FROM test_tasks WHERE test_id = $1 ORDER BY task_number",
        test_id,
    )
    task_ids = [t["id"] for t in tasks]
    answers: dict[int, list] = {}
    if task_ids:
        rows = await conn.fetch(
            "SELECT test_task_id, answer FROM test_answers WHERE user_id = $1 AND test_task_id = ANY($2::int[])",
            target_id, task_ids,
        )
        answers = {r["test_task_id"]: (r["answer"] if isinstance(r["answer"], list) else []) for r in rows}

    def norm(seq):
        return [str(x).strip().lower() for x in (seq or [])]

    result_tasks = []
    primary = 0
    max_primary = 0
    answered = 0
    for t in tasks:
        content = t["content"] if isinstance(t["content"], dict) else {}
        correct = content.get("answer", []) if isinstance(content, dict) else []
        correct = correct if isinstance(correct, list) else []
        user_ans = answers.get(t["id"], [])
        user_ans = user_ans if isinstance(user_ans, list) else []

        if any(str(x).strip() for x in user_ans):
            answered += 1

        max_points = 2 if t["task_number"] in TWO_POINT_TASKS else 1
        max_primary += max_points

        points = 0
        correct_norm = norm(correct)
        has_correct = any(c != "" for c in correct_norm)
        if has_correct:
            user_norm = norm(user_ans)
            while len(user_norm) < len(correct_norm):
                user_norm.append("")
            user_norm = user_norm[: len(correct_norm)]
            if user_norm == correct_norm:
                points = max_points
        primary += points

        result_tasks.append({
            "taskNumber": t["task_number"],
            "maxPoints": max_points,
            "points": points,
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
    await conn.execute(
        """
        INSERT INTO test_user_solutions (user_id, test_task_id, code)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, test_task_id) DO UPDATE SET code = $3
        """,
        target_id, task_id, payload.code,
    )
    return {"status": "ok"}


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

    user_dir = USER_SOLUTIONS_DIR / target_login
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

    user_dir = USER_SOLUTIONS_DIR / target_login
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
    return {"files": new_list}


@router.get("/board")
async def get_board(
    student_id: int | None = None,
    user: User = Depends(current_active_user),
    conn: asyncpg.Connection = Depends(get_db),
):
    panels = await conn.fetch(
        "SELECT id, title, position, zone FROM test_panels ORDER BY position, id"
    )
    tests = await conn.fetch(
        "SELECT id, panel_id, title, position, is_hidden FROM tests ORDER BY panel_id, position, id"
    )

    is_teacher = user.role == "teacher"
    target = student_id if (is_teacher and student_id is not None) else user.id

    all_tasks = await conn.fetch("SELECT id, test_id, task_number, content FROM test_tasks")
    tasks_by_test: dict[int, list] = {}
    task_meta: dict[int, tuple] = {}
    for r in all_tasks:
        content = r["content"] if isinstance(r["content"], dict) else {}
        correct = content.get("answer", []) if isinstance(content, dict) else []
        correct = correct if isinstance(correct, list) else []
        tasks_by_test.setdefault(r["test_id"], []).append(r["id"])
        task_meta[r["id"]] = (r["test_id"], r["task_number"], correct)

    def norm(seq):
        return [str(x).strip().lower() for x in (seq or [])]

    def score_for(test_id: int, answers: dict[int, list]):
        primary = 0
        attempted = False
        for task_id in tasks_by_test.get(test_id, []):
            _, task_number, correct = task_meta[task_id]
            user_ans = answers.get(task_id, [])
            user_ans = user_ans if isinstance(user_ans, list) else []
            if any(str(x).strip() for x in user_ans):
                attempted = True
            max_points = 2 if task_number in TWO_POINT_TASKS else 1
            correct_norm = norm(correct)
            if any(c != "" for c in correct_norm):
                user_norm = norm(user_ans)
                while len(user_norm) < len(correct_norm):
                    user_norm.append("")
                user_norm = user_norm[: len(correct_norm)]
                if user_norm == correct_norm:
                    primary += max_points
        return primary, attempted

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

    def your_score(test_id: int):
        if test_id not in my_by_test:
            return None
        primary, attempted = score_for(test_id, my_by_test[test_id])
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
    return {"id": new_id, "title": payload.title, "position": max_pos + 1, "is_hidden": True}


@router.put("/tests/{test_id}")
async def rename_test(
    test_id: int,
    payload: TitlePayload,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute(
        "UPDATE tests SET title = $1 WHERE id = $2", payload.title, test_id
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Вариант не найден")
    return {"status": "ok"}


@router.delete("/tests/{test_id}")
async def delete_test(
    test_id: int,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute("DELETE FROM tests WHERE id = $1", test_id)
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Вариант не найден")
    return {"status": "ok"}


@router.post("/tests/{test_id}/hidden")
async def set_test_hidden(
    test_id: int,
    payload: HiddenUpdate,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    result = await conn.execute(
        "UPDATE tests SET is_hidden = $1 WHERE id = $2", payload.is_hidden, test_id
    )
    if result.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Вариант не найден")
    return {"status": "ok", "is_hidden": payload.is_hidden}


@router.post("/tests/{test_id}/move")
async def move_test(
    test_id: int,
    direction: str,
    teacher: User = Depends(current_teacher),
    conn: asyncpg.Connection = Depends(get_db),
):
    if direction not in ("up", "down"):
        raise HTTPException(status_code=400, detail="Недопустимое направление")
    test = await conn.fetchrow("SELECT id, panel_id, position FROM tests WHERE id = $1", test_id)
    if test is None:
        raise HTTPException(status_code=404, detail="Вариант не найден")

    if direction == "up":
        neighbor = await conn.fetchrow(
            "SELECT id, position FROM tests WHERE panel_id = $1 AND position < $2 ORDER BY position DESC LIMIT 1",
            test["panel_id"], test["position"],
        )
    else:
        neighbor = await conn.fetchrow(
            "SELECT id, position FROM tests WHERE panel_id = $1 AND position > $2 ORDER BY position ASC LIMIT 1",
            test["panel_id"], test["position"],
        )
    if neighbor is None:
        return {"status": "ok"}

    await conn.execute("UPDATE tests SET position = $1 WHERE id = $2", neighbor["position"], test["id"])
    await conn.execute("UPDATE tests SET position = $1 WHERE id = $2", test["position"], neighbor["id"])
    return {"status": "ok"}
