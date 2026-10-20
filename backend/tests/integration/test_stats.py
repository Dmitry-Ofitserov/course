from datetime import timedelta

from app import usage

from .helpers import WRONG, submit


async def test_time_and_answers_add_up_per_visit_and_a_long_gap_starts_a_new_visit(db, content, teacher, student):
    variation = await content.variation(task=5, attempts=2)
    await usage.add_time(db, student.id, 0, False)
    await usage.add_time(db, student.id, 40, False)
    await usage.add_time(db, student.id, 20, True)
    await submit(student, variation.problem(1, 1), 1, WRONG)
    await submit(student, variation.problem(1, 2))
    await db.execute("UPDATE usage_sessions SET started_at = started_at - interval '2 hours', last_seen_at = last_seen_at - interval '2 hours'")
    await usage.add_time(db, student.id, 30, False)

    sessions = (await teacher.ok("GET", "/api/stats/activity", params={"user_id": student.id}))["sessions"]
    assert [(s["activeSeconds"], s["boardSeconds"], s["answers"], s["solved"]) for s in sessions] == [(30, 0, 0, 0), (60, 20, 2, 1)]

    summary = await teacher.ok("GET", "/api/stats")
    row = next(r for r in summary["students"] if r["id"] == student.id)
    assert row["total"]["visits"] == 2 and row["total"]["seconds"] == 90 and row["total"]["boardSeconds"] == 20
    assert row["total"]["answers"] == 2 and row["total"]["solved"] == 1
    assert summary["total"]["total"]["seconds"] == 90


async def test_answers_sent_by_the_tutor_are_counted_apart(db, content, teacher, student):
    variation = await content.variation(task=5)
    await submit(teacher, variation.problem(1, 1), student_id=student.id)
    row = next(r for r in (await teacher.ok("GET", "/api/stats"))["students"] if r["id"] == student.id)
    assert row["total"]["answers"] == 0 and row["total"]["teacherAnswers"] == 1
    assert await db.fetchval("SELECT count(*) FROM usage_sessions") == 0


async def test_guests_are_one_anonymous_row_with_who_answered(db, users, teacher):
    for answered in (True, False):
        api = users.client()
        await api.ok("POST", "/api/guest/start")
        me = await api.ok("GET", "/users/me")
        if answered:
            await usage.count_answer(db, me["id"], True)
        await usage.add_time(db, me["id"], 50, False)
    guests_row = (await teacher.ok("GET", "/api/stats"))["guests"]["total"]
    assert (guests_row["visits"], guests_row["answered"], guests_row["seconds"], guests_row["answers"]) == (2, 1, 100, 1)
    activity = await teacher.ok("GET", "/api/stats/activity")
    assert len(activity["sessions"]) == 2 and sum(map(sum, activity["grid"])) == 100


async def test_the_grid_puts_time_on_moscow_weekday_and_hour(db, teacher, student):
    await usage.add_time(db, student.id, 0, False)
    session = await db.fetchval("SELECT id FROM usage_sessions")
    await db.execute(
        "INSERT INTO usage_hours (session_id, hour, active_seconds) VALUES ($1, date_trunc('day', now()) - interval '3 hours' + interval '9 hours', 600)",
        session,
    )
    grid = (await teacher.ok("GET", "/api/stats/activity", params={"user_id": student.id}))["grid"]
    assert max(hour for day in grid for hour in day) == 600
    assert any(day[9] == 600 for day in grid)


async def test_only_the_tutor_sees_stats(student):
    assert (await student.get("/api/stats")).status_code == 403
    assert (await student.get("/api/stats/activity")).status_code == 403


def test_teachers_and_impersonated_tabs_are_not_timed():
    assert usage.Meter(1, "teacher", False).tracked is False
    assert usage.Meter(1, "student", True).tracked is False
    assert usage.Meter(1, "guest", False).tracked is True
