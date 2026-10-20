import asyncio
import datetime
import http.cookiejar
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

if os.environ.get("E2E_SANDBOX") != "1" or not os.environ.get("DB_NAME", "").endswith("_e2e"):
    raise SystemExit("Заполнение для браузерных тестов запускается только в песочнице docker-compose.e2e.yml")

import asyncpg
from fastapi_users.password import PasswordHelper

from app import database

BACKEND = os.environ["E2E_BACKEND_URL"]
STUDENT_PASSWORD = "student-e2e"
TEACHER_LOGIN = os.environ["TEACHER_LOGIN"]
TEACHER_PASSWORD = os.environ["TEACHER_PASSWORD"]
ANSWER = "7"

VARIATIONS = [
    (1, "Дороги", "Длины дорог", ((2, 1), (1, 1), (1, 0))),
    (2, "Таблица истинности", "Строки таблицы", ((1, 0), (1, 0), (1, 0))),
]


class Client:
    def __init__(self, login: str, password: str):
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.call("POST", "/auth/login", form={"username": login, "password": password})

    def call(self, method: str, path: str, body=None, form=None):
        data, headers = None, {}
        if form is not None:
            data = urllib.parse.urlencode(form).encode()
            headers["Content-Type"] = "application/x-www-form-urlencoded"
        elif body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(BACKEND + path, data=data, headers=headers, method=method)
        with self.opener.open(request) as response:
            raw = response.read()
        return json.loads(raw) if raw else None


async def seed_content(conn: asyncpg.Connection) -> dict:
    password = PasswordHelper().hash(STUDENT_PASSWORD)
    for position, login in enumerate(["Аня", "Борис", "Вера"], start=1):
        await conn.execute(
            "INSERT INTO users (login, password, role, is_active, is_verified, position) VALUES ($1, $2, 'student', true, true, $3)",
            login, password, position,
        )

    problems: dict = {}
    variations: dict = {}
    for task, task_title, variation_title, levels in VARIATIONS:
        task_id = await conn.fetchval(
            "INSERT INTO task_tree (parent_id, title, position) VALUES (NULL, $1, $2) RETURNING id", task_title, task,
        )
        variation_id = await conn.fetchval(
            "INSERT INTO task_tree (parent_id, title, position) VALUES ($1, $2, 1) RETURNING id", task_id, variation_title,
        )
        variations[task] = variation_id
        node_position = 0
        for level, (plain, controls) in enumerate(levels, start=1):
            for index in range(plain + controls):
                node_position += 1
                title = f"lvl{level}" if index == 0 else "control" if index == plain else ""
                problem_id = await conn.fetchval(
                    "INSERT INTO task_tree (parent_id, title, position) VALUES ($1, $2, $3) RETURNING id",
                    variation_id, title, node_position,
                )
                kind = "контрольная" if index >= plain else "задача"
                text = f"<p>{task}.а.{level}.{index + 1}: {kind}. Найдите значение выражения $2^3 - 1$.</p>"
                content = {"text": text, "answer": [ANSWER], "solutions": {"analytical": [], "spreadsheet": [], "code": ["print(2 ** 3 - 1)"]}}
                for attempt in range(1, 5 if (task, level, index) == (2, 1, 0) else 2):
                    await conn.execute(
                        "INSERT INTO problem_variations (task_tree_id, position, content) VALUES ($1, $2, $3)",
                        problem_id, attempt, content,
                    )
                problems[(task, level, index + 1)] = problem_id

    slides = [
        ("<h2>Системы счисления</h2><p>Число $1011_2 = 11_{10}$.</p>", [0]),
        ("<h2>Дороги</h2><p>Длина пути равна сумме длин дорог.</p>", [1]),
        ("<h2>Общий приём</h2><p>Этот слайд есть в заданиях 1 и 2.</p>", [1, 2]),
    ]
    for text, tasks in slides:
        slide_id = await conn.fetchval(
            "INSERT INTO theory_slides (content) VALUES ($1) RETURNING id", {"text": text},
        )
        for task in tasks:
            await conn.execute(
                """
                INSERT INTO theory_slide_tasks (slide_id, task_id, position)
                VALUES ($1, $2, (SELECT COALESCE(MAX(position), 0) + 1 FROM theory_slide_tasks WHERE task_id = $2))
                """,
                slide_id, task,
            )

    graphs = await conn.fetchval(
        "INSERT INTO topics (title, variation_id, position) VALUES ('Графы', $1, 1) RETURNING id", variations[1],
    )
    await conn.execute("INSERT INTO topics (title, variation_id, position) VALUES ('Таблицы', $1, 2)", variations[1])
    roads = await conn.fetchval(
        "INSERT INTO tags (topic_id, title, position) VALUES ($1, 'Сумма дорог', 1) RETURNING id", graphs,
    )
    await conn.execute("INSERT INTO tags (topic_id, title, position) VALUES ($1, 'Кратчайший путь', 2)", graphs)
    await conn.execute(
        "INSERT INTO topics_has_task_tree (topic_id, task_tree_id) VALUES ($1, $2)", graphs, problems[(1, 1, 1)],
    )
    await conn.execute(
        "INSERT INTO tags_has_task_tree (tag_id, task_tree_id) VALUES ($1, $2)", roads, problems[(1, 1, 1)],
    )
    return problems


def seed_activity(problems: dict, student_id: int) -> None:
    teacher = Client(TEACHER_LOGIN, TEACHER_PASSWORD)
    anya = Client("Аня", STUDENT_PASSWORD)
    lesson = teacher.call("POST", "/api/lessons", {"student_id": student_id})["id"]
    teacher.call("POST", f"/api/lessons/{lesson}/start")
    teacher.call("POST", f"/api/lessons/{lesson}/finish")
    today = datetime.date.today()
    deadline = today - datetime.timedelta(days=today.weekday()) + datetime.timedelta(weeks=9)
    teacher.call("PUT", "/api/goals", {"student_id": student_id, "target_primary": 20, "deadline": deadline.isoformat()})
    for number in (1, 2):
        result = anya.call("POST", f"/api/problems/{problems[(1, 1, number)]}/submit", {"attempt_position": 1, "answer": [ANSWER]})
        assert result["isCorrect"] == 1, result


async def main() -> None:
    conn = await asyncpg.connect(
        user=database.DB_USER, password=database.DB_PASSWORD, host=database.DB_HOST, database=database.DB_NAME,
    )
    await database.init_jsonb_codec(conn)
    try:
        if await conn.fetchval("SELECT count(*) FROM users WHERE role = 'student'"):
            raise SystemExit("База песочницы уже заполнена")
        problems = await seed_content(conn)
        student_id = await conn.fetchval("SELECT id FROM users WHERE login = 'Аня'")
    finally:
        await conn.close()
    seed_activity(problems, student_id)
    print(f"Песочница заполнена: {len(problems)} задач, ученики Аня, Борис и Вера")


if __name__ == "__main__":
    asyncio.run(main())
