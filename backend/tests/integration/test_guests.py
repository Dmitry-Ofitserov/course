from datetime import timedelta

from app import guests

from .helpers import WRONG, batch, publish_all, submit
from .test_exams import answer, make_test


async def start_guest(users):
    api = users.client()
    started = await api.ok("POST", "/api/guest/start")
    me = await api.ok("GET", "/users/me")
    api.user = {"id": me["id"], "login": me["login"], "role": me["role"]}
    return api, started


async def test_a_visitor_gets_a_fresh_guest_without_a_password(db, content, users):
    await content.variation(task=5)
    first, started = await start_guest(users)
    second, _ = await start_guest(users)
    assert first.user["role"] == "guest" and first.user["login"] == f"Гость {started['number']}"
    assert first.user["id"] != second.user["id"]
    assert await db.fetchval("SELECT count(*) FROM guest_accounts") == 2
    assert await db.fetchval("SELECT count(*) FROM lessons WHERE student_id = $1", first.id) == 3


async def test_guests_never_show_up_for_the_tutor_or_real_students(db, users, teacher, student):
    guest, _ = await start_guest(users)
    students = await teacher.ok("GET", "/users/students")
    assert guest.id not in [row["id"] for row in (students if isinstance(students, list) else students.get("students", []))]
    board = (await student.ok("GET", "/users/leaderboard"))["leaderboard"]
    assert guest.id not in [entry["id"] for entry in board]


async def test_a_guest_sees_made_up_classmates_around_themselves(users, student):
    guest, _ = await start_guest(users)
    payload = await guest.ok("GET", "/users/leaderboard")
    logins = [entry["login"] for entry in payload["leaderboard"]]
    assert payload["mock"] is True and guest.login in logins and "Алина" in logins and student.login not in logins


async def test_the_starting_data_never_holds_a_real_answer(db, content, users):
    for _ in range(3):
        await content.variation(task=5, attempts=2)
    guest, _ = await start_guest(users)
    rows = await db.fetch(
        """
        SELECT us.answer, pv.content->'answer' AS correct FROM user_solutions us
        JOIN problem_variations pv ON pv.id = us.attempt_id WHERE us.user_id = $1
        """,
        guest.id,
    )
    assert all(row["answer"] != row["correct"] for row in rows)


async def test_every_guest_answer_counts_and_only_mock_solutions_come_back(db, content, users):
    variation = await content.variation(task=5)
    guest, _ = await start_guest(users)
    await db.execute("DELETE FROM user_progress WHERE user_id = $1", guest.id)
    problem = variation.problem(1, 1)
    result = await submit(guest, problem, 1, WRONG)
    assert result["isCorrect"] == 1 and result["answer"] == WRONG
    assert result["solutions"]["code"]["content"] == [guests.MOCK_CODE]
    shown = (await batch(guest, [problem.id]))[str(problem.id)][0]["content"]
    assert shown["correctAnswer"] == WRONG
    assert shown["correctSolutions"]["code"]["content"] == [guests.MOCK_CODE]
    assert problem.answers[0][0] not in str(shown)


async def test_a_revealed_attempt_the_guest_did_not_solve_hides_the_answer(db, content, users):
    variation = await content.variation(task=5, attempts=2)
    guest, _ = await start_guest(users)
    problem = variation.problem(1, 1)
    await db.execute("DELETE FROM user_progress WHERE user_id = $1", guest.id)
    await db.execute(
        "INSERT INTO user_progress (user_id, task_tree_id, progress, solved_attempt, last_attempts) VALUES ($1, $2, 2, 0, 0)",
        guest.id, problem.id,
    )
    await db.execute(
        "INSERT INTO user_solutions (user_id, attempt_id, answer) VALUES ($1, $2, $3) ON CONFLICT (user_id, attempt_id) DO UPDATE SET answer = $3",
        guest.id, problem.attempts[0], ["12"],
    )
    shown = (await batch(guest, [problem.id]))[str(problem.id)][0]["content"]
    assert shown["correctAnswer"] == [guests.HIDDEN_ANSWER]


async def test_guest_tests_score_their_own_answers_and_hide_the_real_ones(db, teacher, users):
    test_id = await make_test(teacher, db, answers={1: ["секрет"], 2: ["тайна"]})
    guest, _ = await start_guest(users)
    assert await db.fetchval("SELECT count(*) FROM test_submissions WHERE user_id = $1", guest.id) == 1
    await db.execute("DELETE FROM test_submissions WHERE user_id = $1", guest.id)
    await db.execute("DELETE FROM test_answers WHERE user_id = $1", guest.id)
    await db.execute("UPDATE guest_accounts SET wrong_test_tasks = '{}' WHERE user_id = $1", guest.id)
    (await answer(guest, test_id, 1, ["7"])).raise_for_status()
    await guest.ok("POST", f"/api/tests/{test_id}/submit")
    results = await guest.ok("GET", f"/api/tests/{test_id}/results")
    assert results["tasks"][0]["points"] == 1 and results["tasks"][0]["correctAnswer"] == ["7"]
    assert results["tasks"][1]["correctAnswer"] == [guests.HIDDEN_ANSWER]
    solve = await guest.ok("GET", f"/api/tests/{test_id}/solve")
    assert "секрет" not in str(solve) and "тайна" not in str(solve) and "секрет" not in str(results)
    assert solve["tasks"][0]["correctSolutions"]["code"] == [guests.MOCK_CODE]


async def test_locked_tooltip_sections_stay_sealed_for_guests(db, content, teacher, users):
    variation = await content.variation(task=5)
    tag = (await teacher.ok("POST", f"/api/topics/{(await teacher.ok('POST', f'/api/topics/variations/{variation.id}', json={'title': 'Тема'}))['id']}/tags", json={"title": "Тег"}))["id"]
    await teacher.ok("PUT", f"/api/topics/problems/{variation.problem(1, 1).id}", json={"topic_ids": [], "tag_ids": [tag]})
    await teacher.ok("PUT", "/api/tooltips", json={
        "subject_type": "tag", "subject_key": str(tag),
        "blocks": [{"title": "Как", "body": "<p>секрет</p>", "format": "html", "locked": True}],
    })
    await publish_all(teacher, db)
    guest, _ = await start_guest(users)
    await submit(guest, variation.problem(1, 1), 1, WRONG)
    record = next(r for r in (await guest.ok("GET", "/api/tooltips"))["tooltips"] if r["subject_type"] == "tag")
    assert record["blocks"][0]["sealed"] is True and record["blocks"][0]["guest"] is True


async def test_account_settings_and_file_uploads_are_off_for_guests(users):
    guest, _ = await start_guest(users)
    assert (await guest.patch("/users/me/password", json={"current_password": "x", "new_password": "123456"})).status_code == 403
    assert (await guest.patch("/users/me/privacy", json={"is_anonymous": True})).status_code == 403
    assert (await guest.get("/api/parent-link")).status_code == 403


async def test_a_guest_left_alone_for_ten_minutes_is_wiped_but_their_visit_stays_counted(db, users):
    guest, _ = await start_guest(users)
    await db.execute("UPDATE guest_accounts SET seen_at = now() - $1::interval", guests.IDLE_LIMIT + timedelta(seconds=5))
    assert await guests.sweep() == 1
    assert await db.fetchval("SELECT count(*) FROM users WHERE id = $1", guest.id) == 0
    assert await db.fetchval("SELECT count(*) FROM lessons WHERE student_id = $1", guest.id) == 0
    assert await db.fetchval("SELECT count(*) FROM usage_sessions WHERE guest_number IS NOT NULL AND user_id IS NULL") == 1
    assert (await guest.get("/users/me")).status_code == 401


async def test_a_guest_still_on_the_site_is_kept(db, users):
    guest, _ = await start_guest(users)
    await db.execute("UPDATE guest_accounts SET seen_at = now() - interval '1 hour'")
    guests.set_live_check(lambda user_id: user_id == guest.id)
    try:
        assert await guests.sweep() == 0
    finally:
        guests.set_live_check(lambda user_id: False)


async def test_starting_over_reseeds_and_leaving_deletes(db, content, users):
    await content.variation(task=5)
    guest, _ = await start_guest(users)
    await db.execute("DELETE FROM lessons WHERE student_id = $1", guest.id)
    await guest.ok("POST", "/api/guest/restart")
    assert await db.fetchval("SELECT count(*) FROM lessons WHERE student_id = $1", guest.id) == 3
    await guest.ok("POST", "/api/guest/leave")
    assert await db.fetchval("SELECT count(*) FROM users WHERE id = $1", guest.id) == 0


async def test_one_address_can_start_only_a_few_guests_an_hour(users):
    for _ in range(guests.GUEST_THROTTLE.limit):
        await start_guest(users)
    assert (await users.client().post("/api/guest/start")).status_code == 429


async def test_real_students_cannot_use_the_guest_routes(student):
    assert (await student.post("/api/guest/restart")).status_code == 403
    assert (await student.post("/api/guest/leave")).status_code == 403


async def test_the_tutor_edits_what_guests_see_instead_of_reference_solutions(db, content, teacher, student, users):
    assert (await teacher.ok("GET", "/api/guest/solutions"))["code"] == [guests.MOCK_CODE]
    assert (await student.get("/api/guest/solutions")).status_code == 403
    assert (await teacher.put("/api/guest/solutions", json={"code": ["  "], "analytical": []})).status_code == 400

    image = await teacher.ok("POST", "/api/guest/solutions/image", files={"file": ("рисунок.png", b"png")})
    page = {"html": f'<img src="/backend/uploads/guest-solutions/{image["filename"]}">', "board": {"objects": [], "stage": {}}}
    saved = await teacher.ok("PUT", "/api/guest/solutions", json={"code": ["print(1)", ""], "analytical": [page]})
    assert saved["code"] == ["print(1)"] and saved["analytical"][0]["board"] == page["board"]

    variation = await content.variation(task=5)
    guest, _ = await start_guest(users)
    await db.execute("DELETE FROM user_progress WHERE user_id = $1", guest.id)
    problem = variation.problem(1, 1)
    result = await submit(guest, problem, 1, WRONG)
    assert result["solutions"]["code"]["content"] == ["print(1)"]
    assert result["solutions"]["analytical"]["content"] == [{"html": page["html"]}]
    shown = (await batch(guest, [problem.id]))[str(problem.id)][0]["content"]
    assert shown["correctSolutions"]["analytical"]["content"] == [{"html": page["html"]}]
    assert (await guest.get(f"/uploads/guest-solutions/{image['filename']}")).status_code == 200


async def test_guests_get_the_tutors_sample_spreadsheets(db, content, teacher, users):
    first = await teacher.ok("POST", "/api/guest/solutions/spreadsheet", files={"file": ("разбор.xlsx", b"x")})
    second = await teacher.ok("POST", "/api/guest/solutions/spreadsheet", files={"file": ("разбор.xlsx", b"y")})
    assert first["filename"] == "разбор.xlsx" and second["filename"] == "разбор_1.xlsx"
    assert (await teacher.post("/api/guest/solutions/spreadsheet", files={"file": ("a.exe", b"x")})).status_code == 400
    bad = {"code": [], "analytical": [], "spreadsheet": ["../schema.sql"]}
    assert (await teacher.put("/api/guest/solutions", json=bad)).status_code == 400
    saved = await teacher.ok("PUT", "/api/guest/solutions", json={"code": [], "analytical": [], "spreadsheet": ["разбор.xlsx"]})
    assert saved == {"code": [], "analytical": [], "spreadsheet": ["разбор.xlsx"]}

    variation = await content.variation(task=5)
    guest, _ = await start_guest(users)
    await db.execute("DELETE FROM user_progress WHERE user_id = $1", guest.id)
    result = await submit(guest, variation.problem(1, 1), 1, WRONG)
    assert result["solutions"]["spreadsheet"]["content"] == [{"name": "разбор.xlsx", "guest": True}]
    assert result["solutions"]["code"]["content"] == []
    assert (await guest.get("/uploads/guest-solutions/разбор.xlsx")).status_code == 200
