import time

import pytest
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import security
from app.auth.backend import get_jwt_strategy
from app.main import app

from .builders import attempt_content
from .conftest import PASSWORD, UPLOADS_DIR, _TokenUser
from .helpers import WRONG, submit

EVIL = "https://evil.example"


def place(*parts: str, data: bytes = b"file") -> None:
    path = UPLOADS_DIR.joinpath(*parts)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


async def sign_in(users, login: str, password: str):
    return await users.client().post("/auth/login", data={"username": login, "password": password})


class TestAccountEscalation:
    async def test_a_student_cannot_make_themselves_a_teacher(self, db, student):
        response = await student.patch("/users/me", json={"role": "teacher", "password": "x", "login": "hacker"})
        assert response.status_code == 405
        assert await db.fetchrow("SELECT login, role FROM users WHERE id = $1", student.id) == ("Петя", "student")
        assert (await student.get("/users/students")).status_code == 403

    @pytest.mark.parametrize("method", ["GET", "PATCH", "DELETE"])
    async def test_the_library_user_routes_are_gone(self, teacher, student, method):
        response = await teacher.request(method, f"/users/{student.id}", json={"role": "teacher"})
        assert response.status_code in (404, 405)

    async def test_users_me_still_answers(self, student):
        assert (await student.ok("GET", "/users/me"))["login"] == "Петя"

    @pytest.mark.parametrize("path", ["/docs", "/openapi.json", "/redoc", "/tasks/", "/tasks/17/topics",
                                      "/tasks/17/variations/1/levels/1"])
    async def test_no_public_introspection_or_dead_routes(self, anonymous, path):
        assert (await anonymous.get(path)).status_code in (404, 405)


class TestCrossSite:
    async def test_writes_from_another_site_are_refused(self, db, student):
        response = await student.patch("/users/me/privacy", json={"is_anonymous": True}, headers={"Origin": EVIL})
        assert response.status_code == 403
        assert await db.fetchval("SELECT is_anonymous FROM users WHERE id = $1", student.id) is False

    async def test_writes_from_the_site_itself_pass(self, student):
        response = await student.patch("/users/me/privacy", json={"is_anonymous": True},
                                       headers={"Origin": security.PUBLIC_URL})
        assert response.status_code == 200

    async def test_a_login_form_on_another_site_is_refused(self, users):
        await users.create("student", "Маша")
        response = await users.client().post("/auth/login", data={"username": "Маша", "password": PASSWORD},
                                             headers={"Origin": EVIL})
        assert response.status_code == 403


class TestLoginThrottling:
    async def test_an_account_locks_after_repeated_failures(self, users):
        await users.create("student", "Маша")
        for _ in range(security.ACCOUNT_FAILURE_LIMIT):
            assert (await sign_in(users, "Маша", "не тот")).status_code == 400
        locked = await sign_in(users, "маша", PASSWORD)
        assert locked.status_code == 429
        assert "Слишком много" in locked.json()["detail"]

    async def test_a_lock_does_not_touch_other_accounts(self, users):
        await users.create("student", "Маша")
        await users.create("student", "Даша")
        for _ in range(security.ACCOUNT_FAILURE_LIMIT):
            await sign_in(users, "Маша", "не тот")
        assert (await sign_in(users, "Даша", PASSWORD)).status_code == 204

    async def test_a_success_resets_the_account_counter(self, users):
        await users.create("student", "Маша")
        for _ in range(security.ACCOUNT_FAILURE_LIMIT - 1):
            await sign_in(users, "Маша", "не тот")
        assert (await sign_in(users, "Маша", PASSWORD)).status_code == 204
        assert (await sign_in(users, "Маша", "не тот")).status_code == 400
        assert (await sign_in(users, "Маша", PASSWORD)).status_code == 204

    async def test_one_address_guessing_many_accounts_is_stopped(self, users):
        await users.create("student", "Маша")
        for n in range(security.IP_FAILURE_LIMIT):
            assert (await sign_in(users, f"нет-{n}", "не тот")).status_code == 400
        assert (await sign_in(users, "Маша", PASSWORD)).status_code == 429


class TestPasswords:
    async def test_short_passwords_are_refused_everywhere(self, db, teacher, student):
        assert (await teacher.post("/users", json={"login": "Новый", "password": "12345"})).status_code == 400
        assert await db.fetchval("SELECT count(*) FROM users WHERE login = 'Новый'") == 0
        assert (await teacher.patch(f"/users/{student.id}/password", json={"new_password": "short"})).status_code == 400
        response = await student.patch("/users/me/password", json={"current_password": PASSWORD, "new_password": "short"})
        assert response.status_code == 400

    def test_production_refuses_a_weak_or_known_secret(self, monkeypatch):
        monkeypatch.setattr(security, "COOKIE_SECURE", True)
        for secret in ("short", next(iter(security.KNOWN_DEV_SECRETS))):
            with pytest.raises(RuntimeError):
                security.check_secret(secret)
        security.check_secret("x" * 48)


class TestUploadAccess:
    async def test_guests_get_nothing(self, anonymous):
        place("theory", "a.png")
        assert (await anonymous.get("/uploads/theory/a.png")).status_code == 401

    async def test_solution_files_are_private_to_the_student_and_teacher(self, users, teacher, student):
        place("user-solutions", "Петя", "1_1_1_1_1.png")
        other = await users.student("Маша")
        url = "/uploads/user-solutions/Петя/1_1_1_1_1.png"
        assert (await student.get(url)).status_code == 200
        assert (await teacher.get(url)).status_code == 200
        assert (await other.get(url)).status_code == 404

    async def solution_attempt(self, db, content, attempts: int = 2):
        problem = (await content.variation(attempts=attempts)).problem(1, 1)
        body = attempt_content(problem.answers[0])
        body["solutions"]["analytical"] = ["ref.png"]
        await db.execute("UPDATE problem_variations SET content = $2 WHERE id = $1", problem.attempts[0], body)
        place("correct-solutions", "analytical", "ref.png")
        return problem

    async def test_a_reference_solution_opens_only_after_the_attempt_is_passed(self, db, content, users, teacher, student):
        problem = await self.solution_attempt(db, content)
        url = "/uploads/correct-solutions/analytical/ref.png"
        assert (await student.get(url)).status_code == 404
        assert (await teacher.get(url)).status_code == 200
        await submit(student, problem, 1, WRONG)
        assert (await student.get(url)).status_code == 200
        other = await users.student("Маша")
        assert (await other.get(url)).status_code == 404

    async def test_a_reference_solution_of_a_hidden_attempt_stays_closed(self, db, content, student):
        problem = await self.solution_attempt(db, content)
        await submit(student, problem, 1, WRONG)
        await db.execute("UPDATE problem_variations SET is_hidden = true WHERE id = $1", problem.attempts[0])
        assert (await student.get("/uploads/correct-solutions/analytical/ref.png")).status_code == 404

    async def test_an_image_inside_a_solution_page_opens_only_after_the_attempt(self, db, content, student):
        problem = (await content.variation(attempts=2)).problem(1, 1)
        body = attempt_content(problem.answers[0])
        body["solutions"]["analytical"] = [{"html": '<p>Шаг 1</p><img src="http://localhost/backend/uploads/correct-solutions/analytical/шаг.png">'}]
        await db.execute("UPDATE problem_variations SET content = $2 WHERE id = $1", problem.attempts[0], body)
        place("correct-solutions", "analytical", "шаг.png")
        url = "/uploads/correct-solutions/analytical/шаг.png"
        assert (await student.get(url)).status_code == 404
        await submit(student, problem, 1, WRONG)
        assert (await student.get(url)).status_code == 200

    async def test_an_image_in_a_condition_is_open_before_solving(self, db, content, student):
        problem = (await content.variation()).problem(1, 1)
        body = attempt_content(problem.answers[0], '<p><img src="http://localhost/backend/uploads/correct-solutions/analytical/схема 1.png"></p>')
        await db.execute("UPDATE problem_variations SET content = $2 WHERE id = $1", problem.attempts[0], body)
        place("correct-solutions", "analytical", "схема 1.png")
        assert (await student.get("/uploads/correct-solutions/analytical/схема 1.png")).status_code == 200
        await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", problem.id)
        assert (await student.get("/uploads/correct-solutions/analytical/схема 1.png")).status_code == 404

    async def test_exam_reference_files_open_after_submitting(self, db, teacher, student):
        from .test_exams import make_test
        test_id = await make_test(teacher, db)
        await db.execute(
            "UPDATE test_tasks SET content = jsonb_set(jsonb_set(content, '{solutions}', '{}'::jsonb, true), "
            "'{solutions,analytical}', '[\"exam-ref.png\"]') WHERE test_id = $1 AND task_number = 1", test_id,
        )
        await db.execute(
            "UPDATE test_tasks SET content = jsonb_set(content, '{text}', "
            "'\"<img src=\\\"/backend/uploads/test-solutions/analytical/exam-pic.png\\\">\"') "
            "WHERE test_id = $1 AND task_number = 2", test_id,
        )
        place("test-solutions", "analytical", "exam-ref.png")
        place("test-solutions", "analytical", "exam-pic.png")
        assert (await student.get("/uploads/test-solutions/analytical/exam-pic.png")).status_code == 200
        assert (await student.get("/uploads/test-solutions/analytical/exam-ref.png")).status_code == 404
        await student.ok("POST", f"/api/tests/{test_id}/submit")
        assert (await student.get("/uploads/test-solutions/analytical/exam-ref.png")).status_code == 200

    async def test_board_images_are_visible_to_that_lessons_student_only(self, db, users, teacher, student):
        other = await users.student("Маша")
        board = {"objects": [{"type": "image", "src": "http://localhost/backend/uploads/board/доска.png"}]}
        await db.execute("INSERT INTO lessons (student_id, position, board) VALUES ($1, 1, $2)", student.id, board)
        place("board", "доска.png")
        assert (await student.get("/uploads/board/доска.png")).status_code == 200
        assert (await teacher.get("/uploads/board/доска.png")).status_code == 200
        assert (await other.get("/uploads/board/доска.png")).status_code == 404

    async def test_uploaded_html_can_never_run_as_the_site(self, student):
        place("user-solutions", "Петя", "evil.html", data=b"<script>fetch('/users/me')</script>")
        response = await student.get("/uploads/user-solutions/Петя/evil.html")
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["content-security-policy"].startswith("sandbox")
        assert response.headers["cross-origin-resource-policy"] == "same-origin"

    async def test_pdfs_stay_viewable(self, student):
        place("problem-files", "a.pdf", data=b"%PDF-1.4")
        response = await student.get("/uploads/problem-files/a.pdf")
        assert response.headers["content-type"] == "application/pdf"
        assert "content-security-policy" not in response.headers


class TestSockets:
    @pytest.fixture
    async def cookie(self, users):
        row = await users.create("student", "Сокет")
        return {"course_auth": await get_jwt_strategy().write_token(_TokenUser(row["id"]))}

    @pytest.fixture
    async def blocked_cookie(self, users):
        row = await users.create("student", "Заблокирован", is_active=False)
        return {"course_auth": await get_jwt_strategy().write_token(_TokenUser(row["id"]))}

    def connect(self, cookies: dict, origin: str):
        client = TestClient(app, cookies=cookies)
        return client.websocket_connect("/ws/presence", headers={"Origin": origin})

    def test_the_site_itself_connects(self, cookie):
        with self.connect(cookie, security.PUBLIC_URL) as socket:
            assert socket.receive_json()["type"] == "presence"

    def test_another_site_is_refused(self, cookie):
        with pytest.raises(WebSocketDisconnect):
            with self.connect(cookie, EVIL) as socket:
                socket.receive_json()

    def test_a_blocked_account_is_refused(self, blocked_cookie):
        with pytest.raises(WebSocketDisconnect):
            with self.connect(blocked_cookie, security.PUBLIC_URL) as socket:
                socket.receive_json()


class TestNamesAsPaths:
    @pytest.mark.parametrize("login", ["..", "../theory", "a/b", "a\\b", ".скрытый", "tab\tname"])
    async def test_a_student_cannot_rename_into_a_path(self, db, student, login):
        assert (await student.patch("/users/me/login", json={"login": login})).status_code == 400
        assert await db.fetchval("SELECT login FROM users WHERE id = $1", student.id) == "Петя"

    async def test_a_teacher_cannot_either(self, teacher, student):
        assert (await teacher.patch(f"/users/students/{student.id}", json={"login": "../x"})).status_code == 400
        assert (await teacher.post("/users", json={"login": "../x", "password": "пароль-123"})).status_code == 400

    async def test_the_database_refuses_it_too(self, db):
        import asyncpg
        with pytest.raises(asyncpg.CheckViolationError):
            await db.execute("INSERT INTO users (login, password) VALUES ('../x', 'x')")
        with pytest.raises(asyncpg.CheckViolationError):
            await db.execute("INSERT INTO users (login, password, role) VALUES ('ok', 'x', 'admin')")


class TestLogoutWhileImpersonating:
    async def test_logout_forgets_the_teacher_session_too(self, teacher, student):
        await teacher.ok("POST", f"/api/impersonate/{student.id}")
        response = await teacher.post("/auth/logout")
        assert response.status_code == 204
        cleared = [c for c in response.headers.get_list("set-cookie") if c.startswith("course_impersonator=")]
        assert cleared and ("Max-Age=0" in cleared[0] or "expires=" in cleared[0].lower())
        assert "course_impersonator" not in teacher.client.cookies
        assert (await teacher.post("/api/impersonate/stop/return")).status_code == 400


class TestHiddenProblems:
    async def hidden_problem(self, db, content, where: str):
        variation = await content.variation()
        problem = variation.problem(1, 2)
        target = problem.id if where == "problem" else variation.id
        await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", target)
        return variation, problem

    @pytest.mark.parametrize("where", ["problem", "variation"])
    async def test_a_hidden_problem_is_not_handed_out_by_id(self, db, content, teacher, student, where):
        variation, problem = await self.hidden_problem(db, content, where)
        visible = variation.problem(1, 1)
        got = (await student.ok("POST", "/api/problems/batch", json={"problem_ids": [problem.id, visible.id]}))["problems"]
        assert str(problem.id) not in got
        assert (str(visible.id) in got) is (where == "problem")
        assert str(problem.id) in (await teacher.ok("POST", "/api/problems/batch", json={"problem_ids": [problem.id]}))["problems"]

    @pytest.mark.parametrize("where", ["problem", "variation"])
    async def test_a_hidden_problem_cannot_be_answered_or_saved(self, db, content, teacher, student, where):
        _, problem = await self.hidden_problem(db, content, where)
        answer = {"attempt_position": 1, "answer": ["неверно"]}
        assert (await student.post(f"/api/problems/{problem.id}/submit", json=answer)).status_code == 404
        assert (await student.post(f"/api/problems/{problem.id}/code", json={"attempt_position": 1, "code": "x"})).status_code == 404
        assert (await student.put(f"/api/problems/{problem.id}/files",
                                  json={"attempt_position": 1, "solution_type": "analytical", "files": []})).status_code == 404
        acting = await teacher.post(f"/api/problems/{problem.id}/submit", params={"student_id": student.id}, json=answer)
        assert acting.status_code == 200


class TestPythonWidgetOutsideLessons:
    @pytest.fixture
    async def board(self, db, users):
        from app.routes import board
        board.rooms.clear()
        student = await users.create("student", "Питон")
        lesson_id = await db.fetchval(
            "INSERT INTO lessons (student_id, position, board) VALUES ($1, 1, $2) RETURNING id",
            student["id"], {"objects": [{"id": "py", "type": "widget", "kind": "python", "code": "print(1)"}]},
        )
        cookie = {"course_auth": await get_jwt_strategy().write_token(_TokenUser(student["id"]))}
        yield lesson_id, cookie
        board.rooms.clear()

    def push(self, lesson_id: int, cookie: dict) -> dict:
        client = TestClient(app, cookies=cookie)
        with client.websocket_connect(f"/ws/board/{lesson_id}", headers={"Origin": security.PUBLIC_URL}) as socket:
            assert socket.receive_json()["type"] == "state"
            socket.send_json({"type": "code_join", "id": "py"})
            joined = socket.receive_json()
            assert joined["type"] == "code_doc" and joined["doc"] == "print(1)"
            socket.send_json({"type": "code_push", "id": "py", "version": joined["version"],
                              "updates": [{"clientID": "x", "changes": [8, [0, "", "2"]]}]})
            while True:
                reply = socket.receive_json()
                if reply.get("id") == "py":
                    return reply

    def test_a_student_cannot_edit_without_a_running_lesson(self, board):
        reply = self.push(*board)
        assert reply["type"] == "code_doc" and reply["doc"] == "print(1)"

    async def test_a_student_can_edit_during_a_lesson(self, db, board):
        lesson_id, cookie = board
        await db.execute("UPDATE lessons SET started_at = now() WHERE id = $1", lesson_id)
        import asyncio
        reply = await asyncio.to_thread(self.push, lesson_id, cookie)
        assert reply["type"] == "code_updates"


class TestProblemWidgetCode:
    """Код ученика в виджете задачи — общий документ доски, который сохраняется в его решение."""

    @pytest.fixture
    async def board(self, db, users, content):
        from app.routes import board
        board.rooms.clear()
        student = await users.create("student", "Кодер")
        variation = await content.variation(attempts=2)
        problem = variation.problem(1, 1)
        widget = {"id": "w", "type": "widget", "kind": "problem", "x": 0, "y": 0, "w": 400, "h": 300,
                  "state": {"task": 17, "variation": variation.position, "level": 1, "problem": 1, "attempt": None}}
        lesson_id = await db.fetchval(
            "INSERT INTO lessons (student_id, position, board, started_at) VALUES ($1, 1, $2, now()) RETURNING id",
            student["id"], {"objects": [widget]},
        )
        await db.execute(
            "INSERT INTO user_solutions (user_id, attempt_id, code) VALUES ($1, $2, 'print(1)')",
            student["id"], problem.attempts[1],
        )
        cookie = {"course_auth": await get_jwt_strategy().write_token(_TokenUser(student["id"]))}
        yield lesson_id, cookie, student["id"], problem
        board.rooms.clear()

    def push(self, lesson_id: int, cookie: dict, doc_id: str, linger: float = 0) -> tuple[dict, dict]:
        client = TestClient(app, cookies=cookie)
        with client.websocket_connect(f"/ws/board/{lesson_id}", headers={"Origin": security.PUBLIC_URL}) as socket:
            assert socket.receive_json()["type"] == "state"
            socket.send_json({"type": "code_join", "id": doc_id})
            joined = socket.receive_json()
            assert joined["type"] == "code_doc"
            socket.send_json({"type": "code_push", "id": doc_id, "version": joined["version"],
                              "updates": [{"clientID": "x", "changes": [len(joined["doc"]), [0, "", "#"]]}]})
            while True:
                reply = socket.receive_json()
                if reply.get("id") == doc_id:
                    time.sleep(linger)
                    return joined, reply

    async def test_the_student_code_is_shared_and_saved(self, db, board):
        import asyncio
        lesson_id, cookie, student_id, problem = board
        joined, reply = await asyncio.to_thread(self.push, lesson_id, cookie, f"w#{problem.id}:2", 2.5)
        assert joined["doc"] == "print(1)" and reply["type"] == "code_updates"
        for _ in range(50):
            code = await db.fetchval(
                "SELECT code FROM user_solutions WHERE user_id = $1 AND attempt_id = $2", student_id, problem.attempts[1],
            )
            if code != "print(1)":
                break
            await asyncio.sleep(0.1)
        assert code == "print(1)\n#"

    async def test_a_hidden_problem_stays_read_only(self, db, board):
        import asyncio
        lesson_id, cookie, student_id, problem = board
        await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", problem.id)
        joined, reply = await asyncio.to_thread(self.push, lesson_id, cookie, f"w#{problem.id}:1")
        assert reply["type"] == "code_doc" and reply["doc"] == ""
        assert await db.fetchval("SELECT count(*) FROM user_solutions WHERE attempt_id = $1", problem.attempts[0]) == 0

    def test_a_doc_needs_a_problem_widget(self, board):
        lesson_id, cookie, _, problem = board
        client = TestClient(app, cookies=cookie)
        with client.websocket_connect(f"/ws/board/{lesson_id}", headers={"Origin": security.PUBLIC_URL}) as socket:
            assert socket.receive_json()["type"] == "state"
            socket.send_json({"type": "code_join", "id": f"nope#{problem.id}:1"})
            socket.send_json({"type": "code_join", "id": "w"})
            socket.send_json({"type": "cursor", "x": 1, "y": 1})
            socket.send_json({"type": "code_join", "id": f"w#{problem.id}:1"})
            assert socket.receive_json()["id"] == f"w#{problem.id}:1"


class TestSecretBoardWidgets:
    WIDGET = {"id": "w", "type": "widget", "kind": "problem", "x": 0, "y": 0, "w": 400, "h": 300,
              "state": {"task": 1, "variation": 1, "level": 1, "problem": 1, "attempt": None}, "secret": True}

    @pytest.fixture
    async def board(self, db, users):
        from app.routes import board
        board.rooms.clear()
        student = await users.create("student", "Тайна")
        teacher = await users.create("teacher", "Наставник")
        lesson_id = await db.fetchval(
            "INSERT INTO lessons (student_id, position, board) VALUES ($1, 1, $2) RETURNING id",
            student["id"], {"objects": [self.WIDGET, {"id": "py", "type": "widget", "kind": "python", "code": ""}]},
        )
        cookies = {}
        for name, row in (("student", student), ("teacher", teacher)):
            cookies[name] = {"course_auth": await get_jwt_strategy().write_token(_TokenUser(row["id"]))}
        yield lesson_id, cookies
        board.rooms.clear()

    def send_then_read(self, lesson_id: int, cookie: dict, messages: list[dict]) -> dict:
        client = TestClient(app, cookies=cookie)
        with client.websocket_connect(f"/ws/board/{lesson_id}", headers={"Origin": security.PUBLIC_URL}) as socket:
            assert socket.receive_json()["type"] == "state"
            for message in messages:
                socket.send_json(message)
            socket.send_json({"type": "code_join", "id": "py"})
            while socket.receive_json()["type"] != "code_doc":
                pass
        with client.websocket_connect(f"/ws/board/{lesson_id}", headers={"Origin": security.PUBLIC_URL}) as socket:
            state = socket.receive_json()
        return next(o for o in state["objects"] if o["id"] == "w")

    def test_a_student_cannot_lift_secret_mode(self, board):
        lesson_id, cookies = board
        widget = self.send_then_read(lesson_id, cookies["student"], [
            {"type": "patch", "id": "w", "fields": {"secret": False, "x": 50}},
            {"type": "update", "object": {**self.WIDGET, "secret": False, "y": 70}},
        ])
        assert widget["secret"] is True and widget["y"] == 70

    def test_the_teacher_switches_secret_mode(self, board):
        lesson_id, cookies = board
        widget = self.send_then_read(lesson_id, cookies["teacher"], [{"type": "patch", "id": "w", "fields": {"secret": False}}])
        assert widget["secret"] is False
