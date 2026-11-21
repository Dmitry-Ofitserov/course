import asyncio
import random
import secrets
import shutil
from datetime import datetime, time as day_time, timedelta, timezone
from pathlib import Path

from fastapi_users.password import PasswordHelper

from .database import connection
from .scoring import _convert_score
from .security import Throttle, child_dir

GUEST_ROLE = "guest"
IDLE_LIMIT = timedelta(minutes=10)
SWEEP_SECONDS = 60
MAX_LIVE_GUESTS = 50
GUEST_THROTTLE = Throttle(limit=5, window=3600)
MOSCOW = timezone(timedelta(hours=3))
UPLOADS_DIR = Path(__file__).parent.parent / "uploads"
HIDDEN_ANSWER = "скрыто"

MOCK_CODE = (
    "# Это пробный аккаунт: здесь будет эталонное решение.\n"
    "# В настоящем аккаунте оно открывается после ответа на задачу.\n"
    "print('Эталонное решение откроется в настоящем аккаунте')"
)
MOCK_PAGE = {
    "html": "<p><b>Пробный аккаунт.</b> Здесь будет разбор решения от преподавателя: "
            "в настоящем аккаунте он открывается после ответа на задачу.</p>",
}
MOCK_SOLUTIONS = {"code": [MOCK_CODE], "analytical": [MOCK_PAGE], "spreadsheet": []}
SOLUTIONS_KEY = "guest_solutions"
MAX_CODE_SOLUTIONS = 10
MAX_PAGES = 20
MAX_SPREADSHEETS = 10

MOCK_STUDENTS = [
    ("Алина", 24.5), ("Богдан", 21.0), ("Варя", 19.5), ("Глеб", 17.0), ("Даша", 15.5),
    ("Егор", 13.0), ("Женя", 11.0), ("Злата", 8.5), ("Илья", 6.0), ("Кира", 3.5),
]

LESSON_NOTES = [
    "Познакомились с сайтом и разобрали первые задания: как читать условие и с чего начинать решение.",
    "Повторили перевод чисел между системами счисления и решили несколько задач на доске.",
    "Разбираем контрольные задания и то, что не получилось дома.",
]

_live_check = lambda user_id: False  # noqa: E731
_on_wipe: list = []


def set_live_check(check) -> None:
    global _live_check
    _live_check = check


def on_wipe(callback) -> None:
    _on_wipe.append(callback)


def is_guest(user) -> bool:
    return getattr(user, "role", None) == GUEST_ROLE


async def is_guest_id(conn, user_id: int) -> bool:
    return await conn.fetchval("SELECT role FROM users WHERE id = $1", user_id) == GUEST_ROLE


def _stored_solutions(value) -> dict:
    value = value if isinstance(value, dict) else {}
    code = [item for item in value.get("code") or [] if isinstance(item, str)]
    pages = [page for page in value.get("analytical") or [] if isinstance(page, dict) and isinstance(page.get("html"), str)]
    sheets = [name for name in value.get("spreadsheet") or [] if isinstance(name, str)]
    if not code and not pages and not sheets:
        return {**MOCK_SOLUTIONS, "code": list(MOCK_SOLUTIONS["code"]), "analytical": list(MOCK_SOLUTIONS["analytical"])}
    return {"code": code, "analytical": pages, "spreadsheet": sheets}


async def editable_solutions(conn) -> dict:
    return _stored_solutions(await conn.fetchval("SELECT value FROM course_settings WHERE key = $1", SOLUTIONS_KEY))


async def mock_solutions(conn) -> dict:
    """Что гость видит вместо эталонных решений: страницы без доски, только непустой код."""
    stored = await editable_solutions(conn)
    return {
        "code": [code for code in stored["code"] if code.strip()],
        "analytical": [{"html": page["html"]} for page in stored["analytical"]],
        "spreadsheet": [{"name": name, "guest": True} for name in stored["spreadsheet"]],
    }


async def save_solutions(conn, code: list[str], pages: list[dict], sheets: list[str]) -> dict:
    value = {"code": code, "analytical": pages, "spreadsheet": sheets}
    await conn.execute(
        """
        INSERT INTO course_settings (key, value) VALUES ($1, $2)
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        """,
        SOLUTIONS_KEY, value,
    )
    return await editable_solutions(conn)


def hidden_answer(size: int) -> list:
    return [HIDDEN_ANSWER] * max(size, 1)


def mock_leaderboard(own: dict) -> list:
    entries = [
        {
            "id": -index - 1,
            "login": name,
            "anonymous": False,
            "redacted": False,
            "primaryScore": primary,
            "secondaryScore": _convert_score(primary),
            "lastSubmission": None,
            "startedAt": None,
            "mock": True,
        }
        for index, (name, primary) in enumerate(MOCK_STUDENTS)
    ]
    entries.append(own)
    entries.sort(key=lambda e: (e["primaryScore"], e["secondaryScore"]), reverse=True)
    return entries


async def live_count(conn) -> int:
    return await conn.fetchval("SELECT count(*) FROM guest_accounts")


async def create(conn) -> tuple[int, int]:
    number = await conn.fetchval(
        "SELECT COALESCE(MAX(guest_number), 0) + 1 FROM usage_sessions WHERE guest_number IS NOT NULL"
    )
    login = f"Гость {number}"
    while await conn.fetchval("SELECT 1 FROM users WHERE login = $1", login):
        number += 1
        login = f"Гость {number}"
    password = PasswordHelper().hash(secrets.token_urlsafe(32))
    user_id = await conn.fetchval(
        "INSERT INTO users (login, password, role, is_active, is_verified) VALUES ($1, $2, $3, true, true) RETURNING id",
        login, password, GUEST_ROLE,
    )
    await conn.execute("INSERT INTO guest_accounts (user_id, number) VALUES ($1, $2)", user_id, number)
    now = datetime.now(timezone.utc)
    await conn.execute(
        "INSERT INTO usage_sessions (user_id, guest_number, started_at, last_seen_at) VALUES ($1, $2, $3, $3)",
        user_id, number, now,
    )
    await seed(conn, user_id)
    return user_id, number


async def touch(conn, user_id: int) -> None:
    await conn.execute("UPDATE guest_accounts SET seen_at = now() WHERE user_id = $1", user_id)


async def _board_images(conn, user_id: int) -> set[str]:
    names = set()
    for row in await conn.fetch("SELECT board::text AS board FROM lessons WHERE student_id = $1 AND board IS NOT NULL", user_id):
        text = row["board"] or ""
        start = 0
        while (index := text.find("/uploads/board/", start)) != -1:
            start = index + len("/uploads/board/")
            end = start
            while end < len(text) and text[end] not in "\"'?#) \\<>":
                end += 1
            if end > start:
                names.add(text[start:end])
    return names


async def wipe(conn, user_id: int) -> list[str]:
    images = await _board_images(conn, user_id)
    lesson_ids = [row["id"] for row in await conn.fetch("SELECT id FROM lessons WHERE student_id = $1", user_id)]
    await conn.execute("DELETE FROM lessons WHERE student_id = $1", user_id)
    for table in ("user_progress", "user_solutions", "submission_log", "test_answers", "test_submissions", "test_user_solutions",
                  "interactive_lesson_progress"):
        await conn.execute(f"DELETE FROM {table} WHERE user_id = $1", user_id)
    await conn.execute("DELETE FROM student_goals WHERE student_id = $1", user_id)
    await conn.execute("UPDATE guest_accounts SET wrong_test_tasks = '{}' WHERE user_id = $1", user_id)
    for callback in _on_wipe:
        for lesson_id in lesson_ids:
            callback(lesson_id)
    return sorted(images)


def _remove_files(login: str, images: list[str]) -> None:
    for name in images:
        if "/" in name or "\\" in name or name.startswith("."):
            continue
        (UPLOADS_DIR / "board" / name).unlink(missing_ok=True)
    try:
        folder = child_dir(UPLOADS_DIR / "user-solutions", login)
    except Exception:
        return
    shutil.rmtree(folder, ignore_errors=True)


async def restart(conn, user_id: int) -> None:
    login = await conn.fetchval("SELECT login FROM users WHERE id = $1", user_id)
    images = await wipe(conn, user_id)
    await seed(conn, user_id)
    _remove_files(login, images)


async def delete(conn, user_id: int) -> None:
    login = await conn.fetchval("SELECT login FROM users WHERE id = $1 AND role = $2", user_id, GUEST_ROLE)
    if login is None:
        return
    images = await wipe(conn, user_id)
    await conn.execute("DELETE FROM users WHERE id = $1", user_id)
    _remove_files(login, images)


async def sweep() -> int:
    async with connection() as conn:
        stale = await conn.fetch(
            "SELECT user_id FROM guest_accounts WHERE seen_at < now() - $1::interval", IDLE_LIMIT,
        )
        removed = 0
        for row in stale:
            if _live_check(row["user_id"]):
                continue
            async with conn.transaction():
                await delete(conn, row["user_id"])
            removed += 1
    return removed


async def sweep_loop() -> None:
    while True:
        try:
            await sweep()
        except Exception as error:
            print(f"[guests] sweep failed: {error}", flush=True)
        await asyncio.sleep(SWEEP_SECONDS)


async def _structure(conn):
    from .routes.lessons import _tree_index

    coords, _ = await _tree_index(conn)
    attempts: dict[int, list[int]] = {}
    for row in await conn.fetch(
        """
        SELECT pv.id, pv.task_tree_id FROM problem_variations pv
        WHERE NOT pv.is_hidden AND pv.task_tree_id = ANY($1::int[]) ORDER BY pv.task_tree_id, pv.position
        """,
        list(coords),
    ):
        attempts.setdefault(row["task_tree_id"], []).append(row["id"])
    controls = set()
    nodes = await conn.fetch("SELECT id, parent_id, title, position FROM task_tree WHERE parent_id IS NOT NULL ORDER BY position, id")
    by_parent: dict[int, list] = {}
    for node in nodes:
        by_parent.setdefault(node["parent_id"], []).append(node)
    for siblings in by_parent.values():
        control = False
        for node in siblings:
            title = node["title"] or ""
            if title.startswith("lvl"):
                control = False
            elif title == "control":
                control = True
            if control:
                controls.add(node["id"])
    variations: dict[tuple, dict] = {}
    for problem_id, (task, variation, level, number) in coords.items():
        if not attempts.get(problem_id):
            continue
        entry = variations.setdefault((task, variation), {1: [], 2: [], 3: []})
        entry.setdefault(level, []).append((number, problem_id, problem_id in controls))
    for entry in variations.values():
        for level in entry:
            entry[level].sort()
    return variations, attempts


def _answer(rng: random.Random, size: int) -> list[str]:
    return [str(rng.randint(2, 999)) for _ in range(max(size, 1))]


async def seed(conn, user_id: int) -> None:
    from .routes.lessons import _freeze_buckets, order_lessons

    rng = random.Random()
    now = datetime.now(timezone.utc)
    today = now.astimezone(MOSCOW).date()

    lesson_ids = []
    for days_ago, note, grades in ((14, LESSON_NOTES[0], ("5", "5")), (7, LESSON_NOTES[1], ("4", "5"))):
        day = today - timedelta(days=days_ago)
        started = datetime.combine(day, day_time(16, 0), MOSCOW)
        lesson_ids.append(await conn.fetchval(
            """
            INSERT INTO lessons (student_id, position, lesson_date, started_at, ended_at, created_at, description, grade, grade_lesson)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id
            """,
            user_id, len(lesson_ids) + 1, day, started, started + timedelta(minutes=90),
            started - timedelta(days=3), note, grades[0], grades[1],
        ))
    await conn.execute(
        """
        INSERT INTO lessons (student_id, position, lesson_date, started_at, created_at, description)
        VALUES ($1, 3, $2, $3, $4, $5)
        """,
        user_id, today, now - timedelta(minutes=1), now - timedelta(days=6), LESSON_NOTES[2],
    )
    await order_lessons(conn, user_id)

    sizes = {row["id"]: row["answers"] for row in await conn.fetch("SELECT id, answers FROM task_answer_counts")}
    variations, attempts = await _structure(conn)
    log_window = (now - timedelta(days=20), now - timedelta(hours=2))
    progress_rows, solution_rows, log_rows = [], [], []
    homework_candidates = []

    def moment() -> datetime:
        start, end = log_window
        return start + (end - start) * rng.random()

    first_variation = {}
    for (task, variation) in sorted(variations):
        first_variation.setdefault(task, variation)
    for (task, variation), levels in sorted(variations.items()):
        started_task = rng.random() < 0.6
        if not started_task or (variation != first_variation[task] and rng.random() < 0.5):
            continue
        size = sizes.get(task, 1)
        open_level = True
        for level, chance, control_chance in ((1, 0.85, 0.7), (2, 0.45, 0.35), (3, 0.2, 0.1)):
            if not open_level:
                break
            controls_solved = True
            for number, problem_id, control in levels.get(level, []):
                ids = attempts[problem_id]
                solve = rng.random() < (control_chance if control else chance)
                if control and not solve:
                    controls_solved = False
                if solve:
                    position = 2 if len(ids) > 1 and rng.random() < 0.25 else 1
                    for wrong in range(1, position):
                        at = moment()
                        solution_rows.append((ids[wrong - 1], _answer(rng, size), at))
                        log_rows.append((problem_id, ids[wrong - 1], wrong, 0, at))
                    at = moment()
                    solution_rows.append((ids[position - 1], _answer(rng, size), at))
                    log_rows.append((problem_id, ids[position - 1], position, 1, at))
                    progress_rows.append((problem_id, position + 1, position))
                elif not control and len(ids) > 1 and rng.random() < 0.3:
                    at = moment()
                    solution_rows.append((ids[0], _answer(rng, size), at))
                    log_rows.append((problem_id, ids[0], 1, 0, at))
                    progress_rows.append((problem_id, 2, None))
                    homework_candidates.append((task, variation, level, number))
                elif level == 1:
                    homework_candidates.append((task, variation, level, number))
            open_level = controls_solved

    await conn.executemany(
        "INSERT INTO user_progress (user_id, task_tree_id, progress, solved_attempt, last_attempts) VALUES ($1, $2, $3, $4, 0)",
        [(user_id, problem_id, progress, solved) for problem_id, progress, solved in progress_rows],
    )
    await conn.executemany(
        """
        INSERT INTO user_solutions (user_id, attempt_id, answer, submission_time) VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, attempt_id) DO UPDATE SET answer = $3, submission_time = $4
        """,
        [(user_id, attempt_id, answer, at) for attempt_id, answer, at in solution_rows],
    )
    await conn.executemany(
        """
        INSERT INTO submission_log (user_id, problem_id, attempt_id, attempt_position, answer, is_correct, submitted_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        """,
        [(user_id, problem_id, attempt_id, position, ["*"], correct, at) for problem_id, attempt_id, position, correct, at in log_rows],
    )
    await _freeze_buckets(conn, user_id)

    rng.shuffle(homework_candidates)
    given = datetime.combine(today - timedelta(days=7), day_time(17, 30), MOSCOW)
    for index, (task, variation, level, number) in enumerate(homework_candidates[:3], start=1):
        await conn.execute(
            """
            INSERT INTO lesson_tasks (lesson_id, task, variation, level, problem, position, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            """,
            lesson_ids[-1], task, variation, level, number, index, given,
        )

    wrong_tasks = []
    tests = await conn.fetch(
        "SELECT t.id FROM tests t JOIN test_panels p ON p.id = t.panel_id WHERE NOT t.is_hidden ORDER BY p.position, t.position, t.id LIMIT 2"
    )
    for index, test in enumerate(tests):
        submitted = now - timedelta(days=10 - index * 6)
        for task in await conn.fetch("SELECT id, task_number FROM test_tasks WHERE test_id = $1", test["id"]):
            answer = _answer(rng, 1)
            if rng.random() < 0.35:
                wrong_tasks.append(task["id"])
            await conn.execute(
                "INSERT INTO test_answers (user_id, test_task_id, answer, updated_at) VALUES ($1, $2, $3, $4)",
                user_id, task["id"], answer, submitted,
            )
        await conn.execute(
            "INSERT INTO test_submissions (user_id, test_id, submitted_at) VALUES ($1, $2, $3)",
            user_id, test["id"], submitted,
        )
    await conn.execute("UPDATE guest_accounts SET wrong_test_tasks = $2 WHERE user_id = $1", user_id, wrong_tasks)
