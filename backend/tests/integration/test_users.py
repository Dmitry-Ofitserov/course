import pytest

from .conftest import PASSWORD, UPLOADS_DIR
from .helpers import submit

ANONYMOUS = "Скрытый ученик"


async def board_names(api) -> dict[int, str]:
    return {e["id"]: e["login"] for e in (await api.ok("GET", "/users/leaderboard"))["leaderboard"]}


async def sign_in(users, login: str, password: str = PASSWORD):
    client = users.client()
    response = await client.post("/auth/login", data={"username": login, "password": password})
    return client, response.status_code


class TestRename:
    async def test_teacher_renames_a_student(self, teacher, student):
        result = await teacher.ok("PATCH", f"/users/students/{student.id}", json={"login": "  Пётр  "})
        assert result == {"status": "ok", "login": "Пётр"}
        assert (await student.ok("GET", "/users/me"))["login"] == "Пётр"

    @pytest.mark.parametrize("login, status", [("", 400), ("   ", 400), ("я" * 65, 400), ("маша", 409), ("МАША", 409)])
    async def test_bad_names_are_refused(self, users, teacher, student, login, status):
        await users.create("student", "Маша")
        response = await teacher.patch(f"/users/students/{student.id}", json={"login": login})
        assert response.status_code == status

    async def test_teachers_cannot_be_renamed_through_the_student_route(self, users, teacher):
        other = await users.create("teacher", "Второй")
        assert (await teacher.patch(f"/users/students/{other['id']}", json={"login": "x"})).status_code == 404

    async def test_a_renamed_student_signs_in_with_the_new_name_only(self, users, teacher, student):
        await teacher.ok("PATCH", f"/users/students/{student.id}", json={"login": "Пётр"})
        assert (await sign_in(users, "Пётр"))[1] == 204
        assert (await sign_in(users, "Петя"))[1] == 400

    async def test_solution_files_follow_a_rename(self, teacher, student):
        old = UPLOADS_DIR / "user-solutions" / "Петя"
        old.mkdir(parents=True)
        (old / "photo.png").write_bytes(b"png")
        await teacher.ok("PATCH", f"/users/students/{student.id}", json={"login": "Пётр"})
        assert not old.exists()
        assert (UPLOADS_DIR / "user-solutions" / "Пётр" / "photo.png").read_bytes() == b"png"
        assert (await student.get("/uploads/user-solutions/Пётр/photo.png")).status_code == 200

    async def test_a_student_renames_themselves_and_keeps_the_session(self, student):
        await student.ok("PATCH", "/users/me/login", json={"login": "Петр Иванов"})
        assert (await student.ok("GET", "/users/me"))["login"] == "Петр Иванов"

    async def test_a_teacher_cannot_use_the_self_rename(self, teacher):
        assert (await teacher.patch("/users/me/login", json={"login": "x"})).status_code == 403


class TestOrder:
    async def test_the_full_list_reorders_students(self, users, teacher):
        a, b, c = [await users.create("student", name) for name in ("А", "Б", "В")]
        await teacher.ok("POST", "/users/students/order", json={"ids": [c["id"], a["id"], b["id"]]})
        listed = (await teacher.ok("GET", "/users/students"))["students"]
        assert [s["id"] for s in listed] == [c["id"], a["id"], b["id"]]

    async def test_a_partial_list_is_refused(self, users, teacher):
        a, b = [await users.create("student", name) for name in ("А", "Б")]
        assert (await teacher.post("/users/students/order", json={"ids": [a["id"]]})).status_code == 400
        assert (await teacher.post("/users/students/order", json={"ids": [a["id"], b["id"], teacher.id]})).status_code == 200


class TestAnonymity:
    async def test_a_hidden_student_is_redacted_for_other_students_only(self, users, teacher, student):
        hidden = await users.student("Тайный", is_anonymous=True)
        assert (await board_names(student))[hidden.id] == ANONYMOUS
        assert (await board_names(hidden))[hidden.id] == "Тайный"
        assert (await board_names(teacher))[hidden.id] == "Тайный"

    async def test_redacted_rows_keep_the_score(self, users, content, student):
        hidden = await users.student("Тайный", is_anonymous=True)
        problem = (await content.variation()).problem(1, 1)
        await submit(hidden, problem)
        row = next(e for e in (await student.ok("GET", "/users/leaderboard"))["leaderboard"] if e["id"] == hidden.id)
        assert row["redacted"] is True and row["primaryScore"] > 0

    async def test_the_overview_is_open_to_everyone_but_redacted_the_same_way(self, users, teacher, student):
        hidden = await users.student("Тайный", is_anonymous=True)
        seen = await student.ok("GET", f"/users/students/{hidden.id}/overview")
        assert (seen["login"], seen["redacted"]) == (ANONYMOUS, True)
        assert (await teacher.ok("GET", f"/users/students/{hidden.id}/overview"))["login"] == "Тайный"
        assert (await student.get(f"/users/students/{teacher.id}/overview")).status_code == 404

    async def test_the_overview_never_shows_hidden_content(self, db, users, content, teacher, student):
        variation = await content.variation()
        await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", variation.problem(1, 2).id)
        tree = (await teacher.ok("GET", f"/users/students/{student.id}/overview"))["userProgress"]["tasks"]
        ids = [p["id"] for p in tree["17"]["variations"][str(variation.position)]["levels"]["lvl1"]["problems"]]
        assert variation.problem(1, 2).id not in ids

    async def test_a_student_toggles_their_own_flag(self, users, student):
        other = await users.student("Маша")
        result = await student.ok("PATCH", "/users/me/privacy", json={"is_anonymous": True}, params={"student_id": other.id})
        assert result["studentId"] == student.id
        assert (await board_names(other))[student.id] == ANONYMOUS
        assert (await board_names(student))[other.id] == "Маша"

    async def test_a_teacher_toggles_the_viewed_student(self, users, teacher, student):
        assert (await teacher.patch("/users/me/privacy", json={"is_anonymous": True})).status_code == 400
        await teacher.ok("PATCH", "/users/me/privacy", json={"is_anonymous": True}, params={"student_id": student.id})
        other = await users.student("Маша")
        assert (await board_names(other))[student.id] == ANONYMOUS


class TestDeactivation:
    async def test_a_deactivated_student_leaves_the_leaderboard_but_still_signs_in(self, users, teacher, student):
        await teacher.ok("PATCH", f"/users/students/{student.id}/deactivated", json={"deactivated": True})
        other = await users.student("Маша")
        assert student.id not in await board_names(other)
        assert student.id not in await board_names(teacher)
        assert (await board_names(student))[student.id] == "Петя"
        assert (await teacher.ok("GET", "/users/students/deactivated"))["students"] == [{"id": student.id, "login": "Петя"}]
        _, status = await sign_in(users, "Петя")
        assert status == 204

    async def test_activating_brings_the_student_back(self, users, teacher, student):
        await teacher.ok("PATCH", f"/users/students/{student.id}/deactivated", json={"deactivated": True})
        await teacher.ok("PATCH", f"/users/students/{student.id}/deactivated", json={"deactivated": False})
        assert student.id in await board_names(teacher)
        assert (await teacher.ok("GET", "/users/students/deactivated"))["students"] == []

    async def test_only_students_can_be_deactivated(self, users, teacher, student):
        other = await users.student("Маша")
        assert (await teacher.patch(f"/users/students/{teacher.id}/deactivated", json={"deactivated": True})).status_code == 404
        assert (await student.patch(f"/users/students/{other.id}/deactivated", json={"deactivated": True})).status_code == 403


class TestAccounts:
    async def test_a_created_account_is_always_a_student(self, db, teacher):
        created = await teacher.ok("POST", "/users", json={"login": "Новый", "password": "пароль123", "role": "teacher"})
        assert await db.fetchval("SELECT role FROM users WHERE id = $1", created["id"]) == "student"
        again = await teacher.post("/users", json={"login": "Новый", "password": "x"})
        assert again.status_code == 400

    async def test_changing_the_own_password_needs_the_current_one(self, users, student):
        assert (await student.patch("/users/me/password", json={"current_password": "нет", "new_password": "новый-пароль"})).status_code == 400
        await student.ok("PATCH", "/users/me/password", json={"current_password": PASSWORD, "new_password": "новый-пароль"})
        assert (await sign_in(users, "Петя", "новый-пароль"))[1] == 204

    async def test_a_teacher_resets_only_student_passwords(self, users, teacher, student):
        await teacher.ok("PATCH", f"/users/{student.id}/password", json={"new_password": "сброс-пароль"})
        assert (await sign_in(users, "Петя", "сброс-пароль"))[1] == 204
        other = await users.create("teacher", "Второй")
        assert (await teacher.patch(f"/users/{other['id']}/password", json={"new_password": "x"})).status_code == 404


class TestImpersonation:
    async def test_a_teacher_becomes_the_student_and_returns(self, teacher, student):
        started = await teacher.ok("POST", f"/api/impersonate/{student.id}")
        assert started["targetLogin"] == "Петя"
        assert (await teacher.ok("GET", "/users/me"))["login"] == "Петя"
        assert await teacher.ok("GET", "/api/impersonate/status") == {"active": True, "actorLogin": "teacher", "targetLogin": "Петя"}

        returned = await teacher.ok("POST", "/api/impersonate/stop/return")
        assert returned["actorLogin"] == "teacher"
        assert (await teacher.ok("GET", "/users/me"))["login"] == "teacher"
        assert "course_impersonator" not in teacher.client.cookies
        assert (await teacher.ok("GET", "/api/impersonate/status"))["active"] is False

    async def test_while_impersonating_teacher_powers_are_gone(self, users, teacher, student):
        other = await users.create("student", "Маша")
        await teacher.ok("POST", f"/api/impersonate/{student.id}")
        assert (await teacher.get("/users/students")).status_code == 403
        assert (await teacher.post(f"/api/impersonate/{other['id']}")).status_code == 403

    async def test_writes_land_on_the_student(self, db, content, teacher, student):
        problem = (await content.variation()).problem(1, 1)
        await teacher.ok("POST", f"/api/impersonate/{student.id}")
        await submit(teacher, problem)
        assert await db.fetchval("SELECT user_id FROM submission_log") == student.id

    @pytest.mark.parametrize("target, status", [("teacher", 400), ("missing", 404), ("inactive", 404)])
    async def test_invalid_targets_are_refused(self, users, teacher, target, status):
        if target == "teacher":
            target_id = (await users.create("teacher", "Второй"))["id"]
        elif target == "inactive":
            target_id = (await users.create("student", "Ушёл", is_active=False))["id"]
        else:
            target_id = 99999
        assert (await teacher.post(f"/api/impersonate/{target_id}")).status_code == status
        assert "course_impersonator" not in teacher.client.cookies

    async def test_returning_needs_the_impersonator_cookie(self, student):
        assert (await student.post("/api/impersonate/stop/return")).status_code == 400

    async def test_a_student_cannot_forge_a_way_into_a_teacher_session(self, student):
        own = student.client.cookies["course_auth"]
        student.client.cookies.set("course_impersonator", own)
        response = await student.post("/api/impersonate/stop/return")
        assert response.status_code == 401
        assert (await student.ok("GET", "/users/me"))["login"] == "Петя"


class TestCodeConflicts:
    async def save(self, api, problem, code, base=None, student_id=None):
        params = {"student_id": student_id} if student_id else None
        return await api.post(f"/api/problems/{problem.id}/code", params=params,
                              json={"attempt_position": 1, "code": code, "base_updated_at": base})

    async def test_saves_chain_on_the_returned_stamp(self, content, student):
        problem = (await content.variation()).problem(1, 1)
        first = (await self.save(student, problem, "a = 1")).json()
        second = await self.save(student, problem, "a = 2", first["codeUpdatedAt"])
        assert second.status_code == 200

    async def test_a_stale_window_gets_409_with_the_current_code(self, content, student):
        problem = (await content.variation()).problem(1, 1)
        first = (await self.save(student, problem, "a = 1")).json()
        await self.save(student, problem, "a = 2", first["codeUpdatedAt"])
        stale = await self.save(student, problem, "a = 3", first["codeUpdatedAt"])
        assert stale.status_code == 409
        assert stale.json()["detail"]["code"] == "a = 2"

    async def test_a_client_without_a_stamp_cannot_overwrite(self, content, student):
        problem = (await content.variation()).problem(1, 1)
        await self.save(student, problem, "a = 1")
        assert (await self.save(student, problem, "a = 9")).status_code == 409

    async def test_a_teacher_edit_conflicts_with_the_students_window(self, content, teacher, student):
        problem = (await content.variation()).problem(1, 1)
        first = (await self.save(student, problem, "ученик")).json()
        await self.save(teacher, problem, "учитель", first["codeUpdatedAt"], student_id=student.id)
        assert (await self.save(student, problem, "ученик 2", first["codeUpdatedAt"])).status_code == 409

    async def test_a_submission_does_not_count_as_a_code_edit(self, content, student):
        problem = (await content.variation(attempts=2)).problem(1, 1)
        first = (await self.save(student, problem, "a = 1")).json()
        await submit(student, problem, 1, ["неверно"])
        assert (await self.save(student, problem, "a = 2", first["codeUpdatedAt"])).status_code == 200


class TestUploadGuards:
    def place(self, *parts: str, data: bytes = b"ok"):
        path = UPLOADS_DIR.joinpath(*parts)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    async def test_an_existing_file_is_served_to_signed_in_users_only(self, anonymous, student):
        self.place("problems", "a.png")
        assert (await student.get("/uploads/problems/a.png")).content == b"ok"
        assert (await anonymous.get("/uploads/problems/a.png")).status_code == 401

    @pytest.mark.parametrize("url", [
        "/uploads/problems/..",
        "/uploads/problems/..%2F..%2Fapp%2Fmain.py",
        "/uploads/problem-files/..%2F..%2Fapp%2Fmain.py",
        "/uploads/problem-files/..%5C..%5Capp%5Cmain.py",
        "/uploads/test-files/..%2Fmain.py",
        "/uploads/user-solutions/..%2F..%2Fapp/main.py",
        "/uploads/user-solutions/../main.py",
        "/uploads/theory/..%2F..%2Fapp%2Fmain.py",
        "/uploads/tooltips/..%2F..%2Fapp%2Fmain.py",
        "/uploads/board/..%2F..%2Fapp%2Fmain.py",
        "/uploads/correct-solutions/..%2F..%2Fapp/main.py",
        "/uploads/test-solutions/..%2F..%2Fapp/main.py",
    ])
    async def test_traversal_never_escapes_uploads(self, teacher, url):
        response = await teacher.get(url)
        assert response.status_code in (400, 404, 422)
        assert b"FastAPI" not in response.content

    async def test_the_condition_file_download_name_cannot_carry_a_path(self, student):
        self.place("problem-files", "uuid.txt")
        response = await student.get("/uploads/problem-files/uuid.txt", params={"name": "../../17.а.1.1.1.txt"})
        assert response.status_code == 200
        disposition = response.headers["content-disposition"]
        assert ".." not in disposition and "/" not in disposition.split("filename")[-1]
