import re
from datetime import date, timedelta

import pytest

from app.routes.parent import PARENT_THROTTLE
from app.security import IP_FAILURE_LIMIT

from .test_access import api_routes
from .test_exams import answer, make_test

ANONYMOUS = "Скрытый ученик"


@pytest.fixture(autouse=True)
def clean_throttle():
    PARENT_THROTTLE.failures.clear()
    yield
    PARENT_THROTTLE.failures.clear()


async def link_of(api, student_id: int | None = None) -> str:
    params = {"student_id": student_id} if student_id else None
    return (await api.ok("GET", "/api/parent-link", params=params))["token"]


async def test_every_student_gets_one_short_stable_link(teacher, student):
    token = await link_of(student)
    assert re.fullmatch(r"[A-Za-z0-9]{8}", token)
    assert await link_of(student) == token
    assert await link_of(teacher, student.id) == token
    assert (await teacher.get("/api/parent-link")).status_code == 400


async def test_links_differ_between_students(users, student):
    other = await users.student("Маша")
    assert await link_of(student) != await link_of(other)


async def test_a_guest_sees_the_progress_without_logging_in(anonymous, teacher, student):
    lesson = (await teacher.ok("POST", "/api/lessons", json={"student_id": student.id}))["id"]
    await teacher.ok("PUT", f"/api/lessons/{lesson}", json={"description": "Для родителей", "grade": "5"})
    response = await anonymous.get(f"/api/parent/{await link_of(student)}")
    assert response.status_code == 200
    data = response.json()
    assert data["login"] == "Петя"
    assert [(l["description"], l["grade"]) for l in data["lessons"]] == [("Для родителей", "5")]
    assert "tasks" in data["userProgress"] and len(data["conversion"]) == 30 and data["taskGroups"]
    assert response.headers["cache-control"] == "no-store"
    assert "noindex" in response.headers["x-robots-tag"]
    assert response.headers["referrer-policy"] == "no-referrer"


async def test_unknown_and_malformed_links_are_404(anonymous, student):
    await link_of(student)
    for token in ("AAAAAAAA", "short", "../users", "Ab3dEf7h-"):
        assert (await anonymous.get(f"/api/parent/{token}")).status_code == 404


async def test_guessing_is_throttled_per_address(anonymous, student):
    token = await link_of(student)
    for _ in range(IP_FAILURE_LIMIT):
        assert (await anonymous.get("/api/parent/AAAAAAAA")).status_code == 404
    assert (await anonymous.get(f"/api/parent/{token}")).status_code == 429


async def test_a_new_link_kills_the_old_one(anonymous, teacher, student):
    old = await link_of(student)
    new = (await teacher.ok("POST", "/api/parent-link/reset", params={"student_id": student.id}))["token"]
    assert new != old and await link_of(student) == new
    assert (await anonymous.get(f"/api/parent/{old}")).status_code == 404
    assert (await anonymous.get(f"/api/parent/{new}")).status_code == 200
    assert (await student.post("/api/parent-link/reset")).status_code == 403


async def test_the_parent_page_has_no_way_to_write(anonymous, student):
    token = await link_of(student)
    methods = {
        method
        for path, route in api_routes()
        if path.startswith("/api/parent/")
        for method in route.methods - {"HEAD", "OPTIONS"}
    }
    assert methods == {"GET"}
    for method in ("POST", "PUT", "PATCH", "DELETE"):
        assert (await anonymous.request(method, f"/api/parent/{token}")).status_code == 405


async def test_a_blocked_student_has_no_parent_page(db, anonymous, student):
    token = await link_of(student)
    await db.execute("UPDATE users SET is_active = false WHERE id = $1", student.id)
    assert (await anonymous.get(f"/api/parent/{token}")).status_code == 404


async def test_the_leaderboard_is_seen_as_the_student_sees_it(users, teacher, student):
    await users.student("Тайный", is_anonymous=True)
    await student.ok("PATCH", "/users/me/privacy", json={"is_anonymous": True})
    board = (await teacher.ok("GET", f"/api/parent/{await link_of(student)}"))["leaderboard"]
    names = {e["login"] for e in board}
    assert names == {"Петя", ANONYMOUS}


async def test_the_start_date_is_the_first_lesson_already_held(db, teacher, student):
    today = date.today()
    lessons = [(await teacher.ok("POST", "/api/lessons", json={"student_id": student.id}))["id"] for _ in range(3)]
    for lesson, day in zip(lessons, (today - timedelta(days=20), today - timedelta(days=3), None)):
        if day:
            await db.execute("UPDATE lessons SET lesson_date = $1 WHERE id = $2", day, lesson)
    await db.execute("UPDATE lessons SET lesson_date = $1 WHERE id = $2", today + timedelta(days=30), lessons[0])
    board = (await student.ok("GET", "/users/leaderboard"))["leaderboard"]
    assert board[0]["startedAt"] == (today - timedelta(days=3)).isoformat()


async def test_a_student_without_dated_lessons_has_no_start(teacher, student):
    await teacher.ok("POST", "/api/lessons", json={"student_id": student.id})
    assert (await student.ok("GET", "/users/leaderboard"))["leaderboard"][0]["startedAt"] is None


async def test_test_results_carry_the_finish_time_and_correct_count(db, anonymous, teacher, student):
    test_id = await make_test(teacher, db, answers={1: ["5"], 2: ["6"]})
    await answer(student, test_id, 1, ["5"])
    await answer(student, test_id, 2, ["нет"])
    await answer(student, test_id, 3, ["7"])
    token = await link_of(student)
    before = (await anonymous.ok("GET", f"/api/parent/{token}"))["mockResults"][0]
    assert (before["correctCount"], before["answeredCount"], before["submittedAt"]) == (1, 3, None)
    await student.ok("POST", f"/api/tests/{test_id}/submit")
    after = (await anonymous.ok("GET", f"/api/parent/{token}"))["mockResults"][0]
    assert after["submittedAt"] is not None and after["taskCount"] == 27


async def test_hidden_content_never_reaches_parents(db, anonymous, content, student):
    variation = await content.variation()
    await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", variation.problem(1, 2).id)
    tree = (await anonymous.ok("GET", f"/api/parent/{await link_of(student)}"))["userProgress"]["tasks"]
    ids = [p["id"] for p in tree["17"]["variations"][str(variation.position)]["levels"]["lvl1"]["problems"]]
    assert variation.problem(1, 2).id not in ids


async def test_parents_get_visible_tooltips_only(db, anonymous, student):
    await db.execute(
        "INSERT INTO info_tooltips (subject_type, subject_key, content, is_hidden) VALUES "
        "('task', '1', $1, false), ('task', '2', $2, true)",
        {"blocks": [{"title": "Видно", "body": "<p>текст</p>", "format": "html"}]},
        {"blocks": [{"title": "Скрыто", "body": "<p>тайна</p>", "format": "html"}]},
    )
    tooltips = (await anonymous.ok("GET", f"/api/parent/{await link_of(student)}"))["tooltips"]
    tasks = [(t["subject_key"], t["blocks"][0]["title"]) for t in tooltips if t["subject_type"] == "task"]
    assert tasks == [("1", "Видно")]


async def test_parents_see_the_current_goal(anonymous, teacher, student):
    token = await link_of(student)
    assert (await anonymous.ok("GET", f"/api/parent/{token}"))["goal"] is None
    deadline = (date.today() + timedelta(weeks=10)).isoformat()
    await teacher.ok("PUT", "/api/goals", json={"student_id": student.id, "target_primary": 20, "deadline": deadline})
    goal = (await anonymous.ok("GET", f"/api/parent/{token}"))["goal"]
    assert goal == (await teacher.ok("GET", "/api/goals", params={"student_id": student.id}))["goal"]
    assert goal["targetPrimary"] == 20 and goal["weeksLeft"] >= 10
