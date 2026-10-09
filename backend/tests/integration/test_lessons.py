from datetime import date, timedelta

import pytest

from app.routes import lessons as lessons_module

from .helpers import WRONG, expire_cooldown, my_variation, progress_row, submit


async def new_lesson(teacher, student) -> int:
    return (await teacher.ok("POST", "/api/lessons", json={"student_id": student.id}))["id"]


async def lessons_of(api, student_id: int | None = None) -> list[dict]:
    params = {"student_id": student_id} if student_id else None
    return (await api.ok("GET", "/api/lessons", params=params))["lessons"]


async def lesson(api, lesson_id: int, student_id: int | None = None) -> dict:
    return next(l for l in await lessons_of(api, student_id) if l["id"] == lesson_id)


async def assign(teacher, student, variation, level: int, number: int):
    return await teacher.post("/api/lessons/homework", json={
        "student_id": student.id, "task": variation.task, "variation": variation.position,
        "level": level, "problem": number,
    })


async def homework(api, student_id: int | None = None) -> dict:
    params = {"student_id": student_id} if student_id else None
    return await api.ok("GET", "/api/lessons/homework", params=params)


def boxes(column: list[dict]) -> list[tuple]:
    return [(b["problem"], b["attempt"], b["state"]) for b in column]


async def backdate(db, lesson_id: int, hours_ago: int, length: int = 1):
    await db.execute(
        "UPDATE lessons SET started_at = now() - make_interval(hours => $2), "
        "ended_at = now() - make_interval(hours => $2 - $3) WHERE id = $1",
        lesson_id, hours_ago, length,
    )


async def test_a_new_lesson_is_listed_for_teacher_and_student(teacher, student):
    lesson_id = await new_lesson(teacher, student)
    assert [l["id"] for l in await lessons_of(teacher, student.id)] == [lesson_id]
    assert [l["id"] for l in await lessons_of(student)] == [lesson_id]


async def test_a_student_cannot_list_someone_elses_lessons(users, teacher, student):
    other = await users.student("Маша")
    await new_lesson(teacher, other)
    assert await lessons_of(student, other.id) == []


async def test_starting_a_lesson_fills_the_date_and_closes_the_others(db, teacher, student):
    first = await new_lesson(teacher, student)
    second = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{first}/start")
    await teacher.ok("POST", f"/api/lessons/{second}/start")
    rows = {r["id"]: r for r in await db.fetch("SELECT id, started_at, ended_at, lesson_date FROM lessons")}
    assert rows[first]["ended_at"] is not None
    assert rows[second]["ended_at"] is None
    assert rows[second]["lesson_date"] is not None
    assert await lessons_module.lesson_is_active(db, second)
    assert not await lessons_module.lesson_is_active(db, first)


async def test_starting_arms_the_idle_timer_and_finishing_cancels_it(teacher, student):
    lesson_id = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    assert lesson_id in lessons_module._idle_timers
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/finish")
    assert lesson_id not in lessons_module._idle_timers


async def test_a_lesson_older_than_six_hours_is_not_active(db, teacher, student):
    lesson_id = await new_lesson(teacher, student)
    await db.execute("UPDATE lessons SET started_at = now() - interval '7 hours' WHERE id = $1", lesson_id)
    assert not await lessons_module.lesson_is_active(db, lesson_id)


async def test_toggle_starts_the_last_lesson_then_finishes_it(teacher, student):
    assert (await teacher.post("/api/lessons/toggle", params={"student_id": student.id})).status_code == 400
    await new_lesson(teacher, student)
    last = await new_lesson(teacher, student)
    started = await teacher.ok("POST", "/api/lessons/toggle", params={"student_id": student.id})
    assert started == {"status": "ok", "active": True, "lessonId": last}
    finished = await teacher.ok("POST", "/api/lessons/toggle", params={"student_id": student.id})
    assert finished == {"status": "ok", "active": False, "lessonId": last}


async def test_setting_a_date_resets_the_week_shift(db, teacher, student):
    lesson_id = await new_lesson(teacher, student)
    await teacher.ok("PUT", f"/api/lessons/{lesson_id}", json={"week_offset": -1})
    await teacher.ok("PUT", f"/api/lessons/{lesson_id}", json={"lesson_date": "2026-10-01"})
    assert await db.fetchval("SELECT week_offset FROM lessons WHERE id = $1", lesson_id) == 0


async def test_starting_keeps_a_week_shift_made_beforehand(db, teacher, student):
    lesson_id = await new_lesson(teacher, student)
    await teacher.ok("PUT", f"/api/lessons/{lesson_id}", json={"week_offset": -1})
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    assert await db.fetchval("SELECT week_offset FROM lessons WHERE id = $1", lesson_id) == -1


async def test_lesson_label_numbers_weeks_and_splits_shared_weeks(db, teacher, student):
    first = await new_lesson(teacher, student)
    second = await new_lesson(teacher, student)
    await db.execute("UPDATE lessons SET lesson_date = '2026-09-02'")
    await db.execute("UPDATE course_settings SET value = '[{\"date\": \"2027-06-01\", \"title\": \"\"}]' WHERE key = 'exam_dates'")
    listed = {l["id"]: l for l in await lessons_of(teacher, student.id)}
    assert listed[first]["weekNumber"] == 1
    assert (listed[first]["weekIndex"], listed[first]["weekCount"]) == (1, 2)
    assert (listed[second]["weekIndex"], listed[second]["weekCount"]) == (2, 2)
    assert listed[first]["weekTotal"] == listed[second]["weekTotal"] == (date(2027, 5, 31) - date(2026, 8, 31)).days // 7 + 1


async def test_every_lesson_shows_the_same_course_length(db, teacher, student):
    first = await new_lesson(teacher, student)
    second = await new_lesson(teacher, student)
    await db.execute("UPDATE lessons SET lesson_date = '2026-09-02' WHERE id = $1", first)
    await db.execute("UPDATE lessons SET lesson_date = '2026-09-30' WHERE id = $1", second)
    await db.execute(
        "UPDATE course_settings SET value = '[{\"date\": \"2027-06-01\", \"title\": \"\"}, {\"date\": \"2027-07-01\", \"title\": \"резерв\"}]' WHERE key = 'exam_dates'"
    )
    listed = {l["id"]: l for l in await lessons_of(teacher, student.id)}
    assert (listed[first]["weekNumber"], listed[second]["weekNumber"]) == (1, 5)
    assert listed[first]["weekTotal"] == listed[second]["weekTotal"] == 40


async def test_a_lesson_after_the_exam_moves_the_whole_course_to_the_next_date(db, users, teacher, student):
    first = await new_lesson(teacher, student)
    late = await new_lesson(teacher, student)
    await db.execute("UPDATE lessons SET lesson_date = '2026-09-02' WHERE id = $1", first)
    await db.execute("UPDATE lessons SET lesson_date = '2027-06-09' WHERE id = $1", late)
    await db.execute(
        "UPDATE course_settings SET value = '[{\"date\": \"2027-06-01\", \"title\": \"\"}, {\"date\": \"2027-07-01\", \"title\": \"резерв\"}]' WHERE key = 'exam_dates'"
    )
    listed = {l["id"]: l for l in await lessons_of(teacher, student.id)}
    assert listed[first]["weekTotal"] == listed[late]["weekTotal"] == 44
    assert listed[late]["weekNumber"] == 41
    other = await users.student("Маша")
    await new_lesson(teacher, other)
    await db.execute("UPDATE lessons SET lesson_date = '2026-10-07' WHERE student_id = $1", other.id)
    assert [l["weekTotal"] for l in await lessons_of(teacher, other.id)] == [40]


async def test_work_during_a_lesson_is_frozen_into_it(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    lesson_id = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    await submit(student, problem)
    assert await db.fetchrow("SELECT bucket, bucket_lesson_id FROM submission_log") == ("lesson", lesson_id)
    assert boxes((await lesson(teacher, lesson_id, student.id))["lesson"]) == [(1, 1, "solved")]


async def test_work_after_a_lesson_is_homework_of_that_lesson(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    lesson_id = await new_lesson(teacher, student)
    await backdate(db, lesson_id, hours_ago=3)
    await submit(student, problem)
    assert await db.fetchrow("SELECT bucket, bucket_lesson_id FROM submission_log") == ("homework", lesson_id)
    assert boxes((await lesson(teacher, lesson_id, student.id))["homeworkExtra"]) == [(1, 1, "solved")]


async def test_work_before_any_lesson_belongs_to_none(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    await submit(student, problem)
    lesson_id = await new_lesson(teacher, student)
    assert await db.fetchval("SELECT bucket FROM submission_log") is None
    listed = await lesson(teacher, lesson_id, student.id)
    assert listed["lesson"] == listed["homework"] == listed["homeworkExtra"] == []


async def test_frozen_work_does_not_move_when_windows_change(db, content, teacher, student):
    variation = await content.variation()
    lesson_id = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    await submit(student, variation.problem(1, 1))
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/finish")
    await submit(student, variation.problem(1, 2))
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/finish")
    buckets = [tuple(r) for r in await db.fetch("SELECT problem_id, bucket FROM submission_log ORDER BY id")]
    assert buckets == [(variation.problem(1, 1).id, "lesson"), (variation.problem(1, 2).id, "homework")]


async def test_assigned_homework_counts_only_work_done_after_it_was_given(db, content, teacher, student):
    variation = await content.variation(attempts=2)
    lesson_id = await new_lesson(teacher, student)
    await backdate(db, lesson_id, hours_ago=3)
    await submit(student, variation.problem(1, 1), 1, WRONG)
    (await assign(teacher, student, variation, 1, 1)).raise_for_status()
    overview = await homework(student)
    assert [(t["problem"], t["solved"]) for t in overview["tasks"]] == [(1, False)]
    listed = await lesson(teacher, lesson_id, student.id)
    assert boxes(listed["homeworkExtra"]) == [(1, 1, "failed")]
    assert [(b["problem"], b["state"]) for b in listed["homework"]] == [(1, "unsolved")]

    await submit(student, variation.problem(1, 1), 2)
    assert [(t["problem"], t["solved"]) for t in (await homework(student))["tasks"]] == [(1, True)]
    listed = await lesson(teacher, lesson_id, student.id)
    assert boxes(listed["homework"]) == [(1, 2, "solved")]


async def test_homework_solved_during_a_lesson_counts_as_lesson_work(db, content, teacher, student):
    variation = await content.variation()
    lesson_id = await new_lesson(teacher, student)
    (await assign(teacher, student, variation, 1, 1)).raise_for_status()
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    await submit(student, variation.problem(1, 1))
    await submit(student, variation.problem(1, 2))
    listed = await lesson(teacher, lesson_id, student.id)
    assert [(b["problem"], b["state"], b["extra"]) for b in listed["homework"]] == [(1, "unsolved", False)]
    assert boxes(listed["lesson"]) == [(1, 1, "solved"), (2, 1, "solved")]
    overview = (await homework(student))["tasks"]
    assert [(t["problem"], t["solved"], t["closed"]) for t in overview] == [(1, False, True)]

    await teacher.ok("POST", f"/api/lessons/{lesson_id}/finish")
    following = (await lessons_of(student))[-1]
    assert following["undated"] and following["homework"] == []


async def test_assigning_twice_returns_the_existing_slot(teacher, student, content):
    variation = await content.variation()
    await new_lesson(teacher, student)
    first = (await assign(teacher, student, variation, 1, 1)).json()
    second = (await assign(teacher, student, variation, 1, 1)).json()
    assert first == second


async def test_assigning_needs_a_lesson_and_an_existing_problem(teacher, student, content):
    variation = await content.variation()
    assert (await assign(teacher, student, variation, 1, 1)).status_code == 404
    await new_lesson(teacher, student)
    assert (await assign(teacher, student, variation, 1, 9)).status_code == 404


async def test_a_problem_solved_on_its_last_attempt_cannot_be_assigned(db, content, teacher, student):
    variation = await content.variation(attempts=2)
    await new_lesson(teacher, student)
    problem = variation.problem(1, 1)
    await submit(student, problem, 1, WRONG)
    await submit(student, problem, 2)
    assert (await assign(teacher, student, variation, 1, 1)).status_code == 400


async def test_a_failed_last_attempt_can_still_be_assigned(db, content, teacher, student):
    variation = await content.variation(attempts=1)
    await new_lesson(teacher, student)
    await submit(student, variation.problem(1, 1), 1, WRONG)
    assert (await progress_row(db, student.id, variation.problem(1, 1).id))["last_attempts"] == 1
    assert (await assign(teacher, student, variation, 1, 1)).status_code == 200


async def test_a_problem_solved_early_shows_the_attempt_the_student_is_on(db, content, teacher, student):
    variation = await content.variation(attempts=2)
    await submit(student, variation.problem(1, 1))
    lesson_id = await new_lesson(teacher, student)
    (await assign(teacher, student, variation, 1, 1)).raise_for_status()
    box = (await lesson(teacher, lesson_id, student.id))["homework"][0]
    assert (box["state"], box["attempt"], box["extra"]) == ("unsolved", 2, True)


async def test_unsolved_homework_carries_to_the_next_lesson(db, content, teacher, student):
    variation = await content.variation()
    first = await new_lesson(teacher, student)
    await backdate(db, first, hours_ago=5)
    (await assign(teacher, student, variation, 1, 1)).raise_for_status()
    (await assign(teacher, student, variation, 1, 2)).raise_for_status()
    await submit(student, variation.problem(1, 2))
    second = await new_lesson(teacher, student)

    overview = await homework(student)
    assert overview["lessonId"] == second
    assert [(t["problem"], t["carried"]) for t in overview["tasks"]] == [(1, True)]
    listed = await lesson(teacher, second, student.id)
    assert [(b["problem"], b["carried"]) for b in listed["homework"]] == [(1, True)]


async def test_activity_remove_refuses_solved_work(db, content, teacher, student):
    variation = await content.variation()
    lesson_id = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    await submit(student, variation.problem(1, 1))
    response = await teacher.post(f"/api/lessons/{lesson_id}/activity/remove",
                                  json={"attempt_ids": [variation.problem(1, 1).attempts[0]]})
    assert response.status_code == 400


async def test_activity_remove_hides_unsolved_work_and_its_slot(db, content, teacher, student):
    variation = await content.variation(attempts=2)
    lesson_id = await new_lesson(teacher, student)
    slot = (await assign(teacher, student, variation, 1, 1)).json()["id"]
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    await submit(student, variation.problem(1, 1), 1, WRONG)
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/activity/remove",
                     json={"attempt_ids": [variation.problem(1, 1).attempts[0]], "lesson_task_id": slot})
    assert await db.fetchval("SELECT bucket FROM submission_log") == "removed"
    assert await db.fetchval("SELECT count(*) FROM lesson_tasks") == 0
    listed = await lesson(teacher, lesson_id, student.id)
    assert listed["homework"] == listed["lesson"] == listed["homeworkExtra"] == []


async def test_removing_a_carried_slot_keeps_the_previous_lessons_record(db, content, teacher, student):
    variation = await content.variation()
    first = await new_lesson(teacher, student)
    slot = (await assign(teacher, student, variation, 1, 1)).json()["id"]
    second = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{second}/activity/remove", json={"attempt_ids": [], "lesson_task_id": slot})
    assert await db.fetchrow("SELECT lesson_id, carry_stop FROM lesson_tasks WHERE id = $1", slot) == (first, second)
    assert (await homework(student))["tasks"] == []


async def test_moving_extra_work_into_homework_creates_a_slot_that_counts(db, content, teacher, student):
    variation = await content.variation()
    lesson_id = await new_lesson(teacher, student)
    await backdate(db, lesson_id, hours_ago=3)
    await submit(student, variation.problem(1, 1))
    attempt = variation.problem(1, 1).attempts[0]
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/activity/move",
                     json={"attempt_ids": [attempt], "to_lesson_id": lesson_id, "to_column": "homework"})
    listed = await lesson(teacher, lesson_id, student.id)
    assert boxes(listed["homework"]) == [(1, 1, "solved")]
    assert listed["homeworkExtra"] == []
    assert [(t["problem"], t["solved"]) for t in (await homework(student))["tasks"]] == [(1, True)]


async def test_moving_work_into_the_lesson_column_drops_its_slot(db, content, teacher, student):
    variation = await content.variation()
    lesson_id = await new_lesson(teacher, student)
    slot = (await assign(teacher, student, variation, 1, 1)).json()["id"]
    await backdate(db, lesson_id, hours_ago=3)
    await submit(student, variation.problem(1, 1))
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/activity/move", json={
        "attempt_ids": [variation.problem(1, 1).attempts[0]], "lesson_task_id": slot,
        "to_lesson_id": lesson_id, "to_column": "lesson",
    })
    listed = await lesson(teacher, lesson_id, student.id)
    assert boxes(listed["lesson"]) == [(1, 1, "solved")]
    assert listed["homework"] == []


async def test_an_unsolved_box_cannot_leave_the_homework_column(content, teacher, student):
    variation = await content.variation()
    lesson_id = await new_lesson(teacher, student)
    slot = (await assign(teacher, student, variation, 1, 1)).json()["id"]
    response = await teacher.post(f"/api/lessons/{lesson_id}/activity/move", json={
        "attempt_ids": [], "lesson_task_id": slot, "to_lesson_id": lesson_id, "to_column": "lesson",
    })
    assert response.status_code == 400


async def test_work_cannot_move_between_students(users, content, teacher, student):
    other = await users.student("Маша")
    mine = await new_lesson(teacher, student)
    theirs = await new_lesson(teacher, other)
    response = await teacher.post(f"/api/lessons/{mine}/activity/move",
                                  json={"attempt_ids": [], "to_lesson_id": theirs, "to_column": "homework"})
    assert response.status_code == 400


async def test_a_move_clears_the_stored_points_of_both_lessons(db, content, teacher, student):
    variation = await content.variation()
    first = await new_lesson(teacher, student)
    await backdate(db, first, hours_ago=5)
    await submit(student, variation.problem(1, 1))
    second = await new_lesson(teacher, student)
    await lessons_of(teacher, student.id)
    assert await db.fetchval("SELECT score_after FROM lessons WHERE id = $1", first) is not None
    await teacher.ok("POST", f"/api/lessons/{first}/activity/move", json={
        "attempt_ids": [variation.problem(1, 1).attempts[0]], "to_lesson_id": second, "to_column": "homework",
    })
    assert await db.fetchval("SELECT score_after FROM lessons WHERE id = $1", first) is None


async def test_lesson_points_add_up_to_the_leaderboard_score(db, content, teacher, student):
    variation = await content.variation(levels=((2, 0), (1, 0), (1, 0)))
    first = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{first}/start")
    await submit(student, variation.problem(1, 1))
    await teacher.ok("POST", f"/api/lessons/{first}/finish")
    second = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{second}/start")
    await submit(student, variation.problem(2, 1))
    listed = {l["id"]: l["points"] for l in await lessons_of(teacher, student.id)}
    assert abs(listed[first]["gained"] - 0.2) < 1e-9
    assert abs(listed[second]["gained"] - 0.35) < 1e-9
    board = (await student.ok("GET", "/users/leaderboard"))["leaderboard"]
    total = next(e["primaryScore"] for e in board if e["id"] == student.id)
    assert abs(listed[second]["before"] + listed[second]["gained"] - total) < 1e-9


async def test_past_lessons_never_lose_points(db, content, teacher, student):
    variation = await content.variation(levels=((1, 0), (1, 0), (1, 0)))
    first = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{first}/start")
    await submit(student, variation.problem(1, 1))
    await teacher.ok("POST", f"/api/lessons/{first}/finish")
    await new_lesson(teacher, student)
    before = {l["id"]: l["points"]["gained"] for l in await lessons_of(teacher, student.id)}[first]
    await teacher.ok("POST", f"/api/problems/{variation.problem(1, 1).id}/reset",
                     json={"attempt_position": 1, "student_id": student.id})
    after = {l["id"]: l["points"]["gained"] for l in await lessons_of(teacher, student.id)}[first]
    assert abs(before - 0.4) < 1e-9 and abs(after - before) < 1e-9


async def test_deleting_a_lesson_takes_its_homework(db, teacher, student, content):
    variation = await content.variation()
    lesson_id = await new_lesson(teacher, student)
    (await assign(teacher, student, variation, 1, 1)).raise_for_status()
    await teacher.ok("DELETE", f"/api/lessons/{lesson_id}")
    assert await db.fetchval("SELECT count(*) FROM lesson_tasks") == 0
    assert (await teacher.delete(f"/api/lessons/{lesson_id}")).status_code == 404


async def test_creating_a_lesson_for_a_missing_user_is_refused(teacher):
    response = await teacher.post("/api/lessons", json={"student_id": 99999})
    assert response.status_code == 404


async def test_creating_a_lesson_for_a_teacher_is_refused(users, teacher):
    other = await users.create("teacher", "Второй учитель")
    response = await teacher.post("/api/lessons", json={"student_id": other["id"]})
    assert response.status_code == 404


class TestReset:
    async def test_reset_makes_only_that_attempt_solvable_again(self, db, content, teacher, student):
        problem = (await content.variation(attempts=3)).problem(1, 1)
        await submit(student, problem, 1, WRONG)
        await submit(student, problem, 2)
        await student.ok("POST", f"/api/problems/{problem.id}/code", json={"attempt_position": 1, "code": "print(1)"})
        result = await teacher.ok("POST", f"/api/problems/{problem.id}/reset",
                                  json={"attempt_position": 1, "student_id": student.id})
        assert result == {"status": "ok", "progress": 3, "solvedAttempt": 2, "reopened": [1]}
        assert await db.fetchval("SELECT count(*) FROM submission_log WHERE attempt_position = 1") == 0
        assert await db.fetchval("SELECT count(*) FROM submission_log WHERE attempt_position = 2") == 1
        first = await db.fetchrow("SELECT answer, submission_time, code FROM user_solutions WHERE attempt_id = $1",
                                  problem.attempts[0])
        assert (first["answer"], first["submission_time"], first["code"]) == ([], None, "print(1)")

    async def test_resetting_the_solved_attempt_unsolves_the_problem(self, db, content, teacher, student):
        problem = (await content.variation(attempts=2)).problem(1, 1)
        await submit(student, problem, 1)
        await teacher.ok("POST", f"/api/problems/{problem.id}/reset",
                         json={"attempt_position": 1, "student_id": student.id})
        assert await progress_row(db, student.id, problem.id) == {"progress": 2, "solved_attempt": 0, "last_attempts": 0}
        assert (await submit(student, problem, 1))["isCorrect"] == 1
        assert await progress_row(db, student.id, problem.id) == {"progress": 2, "solved_attempt": 1, "last_attempts": 0}

    async def test_reset_recounts_exhausted_tries(self, db, content, teacher, student):
        problem = (await content.variation(attempts=1)).problem(1, 1)
        await submit(student, problem, 1, WRONG)
        await expire_cooldown(db, student.id)
        await submit(student, problem, 1, WRONG)
        await teacher.ok("POST", f"/api/problems/{problem.id}/reset",
                         json={"attempt_position": 1, "student_id": student.id})
        assert (await progress_row(db, student.id, problem.id))["last_attempts"] == 0

    async def test_reset_hides_the_reference_answer_again(self, content, teacher, student):
        from .helpers import batch
        problem = (await content.variation(attempts=2)).problem(1, 1)
        await submit(student, problem, 1, WRONG)
        assert (await batch(student, [problem.id]))[str(problem.id)][0]["content"]["correctAnswer"] != []
        await teacher.ok("POST", f"/api/problems/{problem.id}/reset",
                         json={"attempt_position": 1, "student_id": student.id})
        assert (await batch(student, [problem.id]))[str(problem.id)][0]["content"]["correctAnswer"] == []

    async def test_reset_may_lower_the_medal(self, content, teacher, student):
        variation = await content.variation(levels=((1, 1), (1, 0), (1, 0)))
        control = variation.controls(1)[0]
        await submit(student, control)
        assert (await my_variation(student, 17, variation.position))["curlvl"] == 1
        await teacher.ok("POST", f"/api/problems/{control.id}/reset",
                         json={"attempt_position": 1, "student_id": student.id})
        assert (await my_variation(student, 17, variation.position))["curlvl"] == 0

    @pytest.mark.parametrize("position", [0, 2])
    async def test_reset_of_a_missing_attempt_is_404(self, content, teacher, student, position):
        problem = (await content.variation()).problem(1, 1)
        response = await teacher.post(f"/api/problems/{problem.id}/reset",
                                      json={"attempt_position": position, "student_id": student.id})
        assert response.status_code == 404

    async def test_reset_needs_a_student(self, content, teacher):
        problem = (await content.variation()).problem(1, 1)
        response = await teacher.post(f"/api/problems/{problem.id}/reset",
                                      json={"attempt_position": 1, "student_id": teacher.id})
        assert response.status_code == 400


class TestGoals:
    def monday(self, weeks: int) -> str:
        today = date.today()
        return (today - timedelta(days=today.weekday()) + timedelta(weeks=weeks)).isoformat()

    async def test_a_goal_is_set_read_and_dropped(self, teacher, student):
        body = {"student_id": student.id, "target_primary": 20, "deadline": self.monday(10)}
        await teacher.ok("PUT", "/api/goals", json=body)
        goal = await student.ok("GET", "/api/goals")
        assert goal["goal"]["targetPrimary"] == 20
        await teacher.ok("DELETE", "/api/goals", params={"student_id": student.id})
        assert (await student.ok("GET", "/api/goals"))["goal"] is None

    async def test_a_student_has_at_most_one_goal_and_keeps_its_start_week(self, db, teacher, student):
        await teacher.ok("PUT", "/api/goals", json={"student_id": student.id, "target_primary": 20, "deadline": self.monday(10)})
        start = await db.fetchval("SELECT start_week FROM student_goals")
        await db.execute("UPDATE student_goals SET start_week = start_week - 14")
        await teacher.ok("PUT", "/api/goals", json={"student_id": student.id, "target_primary": 25, "deadline": self.monday(12)})
        assert await db.fetchval("SELECT count(*) FROM student_goals") == 1
        assert await db.fetchval("SELECT start_week FROM student_goals") == start - timedelta(days=14)

    async def test_a_deadline_in_the_past_is_refused(self, teacher, student):
        response = await teacher.put("/api/goals", json={"student_id": student.id, "target_primary": 20,
                                                         "deadline": self.monday(-2)})
        assert response.status_code == 400

    async def test_the_current_lesson_is_the_running_one_else_the_last(self, content, teacher, student):
        variation = await content.variation()
        assert (await student.ok("GET", "/api/lessons/current-target"))["target"] is None
        await teacher.ok("PUT", "/api/goals", json={"student_id": student.id, "target_primary": 20, "deadline": self.monday(9)})
        held = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{held}/start")
        assert (await student.ok("GET", "/api/lessons/current-target"))["target"]["lessonId"] == held
        await teacher.ok("POST", f"/api/lessons/{held}/finish")

        following = (await lessons_of(student))[-1]
        assert following["id"] != held and following["undated"]
        current = (await student.ok("GET", "/api/lessons/current-target"))["target"]
        assert current["lessonId"] == following["id"] and current["gainedSecondary"] == 0
        assert current["targetSecondary"] is not None

        for number in (1, 2):
            await submit(student, variation.problem(1, number))
        after = (await student.ok("GET", "/api/lessons/current-target"))["target"]
        assert after["lessonId"] == following["id"] and after["gainedSecondary"] > 0
        assert (await teacher.ok("GET", "/api/lessons/current-target", params={"student_id": student.id}))["target"] == after
        assert boxes((await lesson(student, following["id"]))["homeworkExtra"]) == [(1, 1, "solved"), (2, 1, "solved")]

    async def test_lessons_are_ordered_by_date_whatever_order_they_were_made_or_run(self, db, teacher, student):
        first, second, third = [await new_lesson(teacher, student) for _ in range(3)]
        await teacher.ok("PUT", f"/api/lessons/{first}", json={"lesson_date": str(date.today() + timedelta(days=14))})
        await teacher.ok("PUT", f"/api/lessons/{third}", json={"lesson_date": str(date.today() - timedelta(days=7))})
        assert [l["id"] for l in await lessons_of(student)] == [third, second, first]
        assert [r["position"] for r in await db.fetch("SELECT position FROM lessons ORDER BY position")] == [1, 2, 3]
        assert (await student.ok("GET", "/api/lessons/current-target"))["target"]["lessonId"] == first
        await teacher.ok("POST", f"/api/lessons/{second}/start")
        assert [l["id"] for l in await lessons_of(student)] == [third, second, first]

    async def test_a_lesson_that_changes_place_recomputes_its_points(self, db, teacher, student):
        first, second = [await new_lesson(teacher, student) for _ in range(2)]
        await db.execute("UPDATE lessons SET score_before = 1, score_after = 2")
        await teacher.ok("PUT", f"/api/lessons/{second}", json={"lesson_date": str(date.today() - timedelta(days=30))})
        rows = await db.fetch("SELECT id, score_before FROM lessons ORDER BY position")
        assert [r["id"] for r in rows] == [second, first]
        assert [r["score_before"] for r in rows] != [1, 1]

    async def test_the_current_lesson_reports_its_gain_without_a_goal(self, content, teacher, student):
        variation = await content.variation()
        lesson = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{lesson}/start")
        await submit(student, variation.problem(1, 1))
        current = (await student.ok("GET", "/api/lessons/current-target"))["target"]
        assert current["lessonId"] == lesson and current["gainedSecondary"] > 0
        assert (current["targetSecondary"], current["end"], current["endSecondary"]) == (None, None, None)


class TestNextLesson:
    async def test_finishing_a_lesson_opens_one_undated_next_lesson(self, teacher, student):
        first = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{first}/start")
        await teacher.ok("POST", f"/api/lessons/{first}/finish")
        await teacher.ok("POST", f"/api/lessons/{first}/start")
        await teacher.ok("POST", f"/api/lessons/{first}/finish")
        listed = await lessons_of(student)
        assert [l["undated"] for l in listed] == [False, True]
        assert listed[0]["lesson_date"] is not None and listed[1]["lesson_date"] is None

    async def test_starting_the_undated_lesson_gives_it_today(self, teacher, student):
        first = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{first}/start")
        await teacher.ok("POST", f"/api/lessons/{first}/finish")
        following = (await lessons_of(student))[-1]["id"]
        await teacher.ok("POST", f"/api/lessons/{following}/start")
        started = next(l for l in await lessons_of(student) if l["id"] == following)
        assert not started["undated"] and started["lesson_date"] is not None
        assert [l["id"] for l in await lessons_of(student)][-1] == following

    async def test_homework_given_during_a_lesson_goes_to_the_next_one(self, content, teacher, student):
        variation = await content.variation()
        running = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{running}/start")
        given = (await assign(teacher, student, variation, 1, 1)).json()
        listed = await lessons_of(student)
        assert [l["id"] for l in listed][0] == running and listed[-1]["undated"]
        assert given["lessonId"] == listed[-1]["id"]
        overview = await homework(teacher, student.id)
        assert overview["lessonId"] == running
        assert [(t["problem"], t["next"]) for t in overview["tasks"]] == [(1, True)]

        await teacher.ok("POST", f"/api/lessons/{running}/finish")
        assert len(await lessons_of(student)) == 2
        overview = await homework(teacher, student.id)
        assert overview["lessonId"] == listed[-1]["id"]
        assert [(t["problem"], t["next"]) for t in overview["tasks"]] == [(1, False)]

    async def test_next_lesson_homework_solved_during_the_lesson_moves_into_the_lesson(self, content, teacher, student):
        variation = await content.variation()
        running = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{running}/start")
        await assign(teacher, student, variation, 1, 1)
        await submit(student, variation.problem(1, 1))
        listed = await lessons_of(student)
        assert listed[-1]["undated"] and listed[-1]["homework"] == []
        assert boxes(listed[0]["lesson"]) == [(1, 1, "solved")]

    async def test_work_before_a_lesson_existed_is_not_counted_in_it(self, content, teacher, student):
        variation = await content.variation()
        await submit(student, variation.problem(1, 1))
        first = await new_lesson(teacher, student)
        listed = await lesson(student, first)
        assert listed["homeworkExtra"] == [] and listed["points"]["gained"] == 0

    async def test_a_new_lesson_dates_the_waiting_one_and_takes_its_place(self, teacher, student):
        first = await new_lesson(teacher, student)
        second = await new_lesson(teacher, student)
        listed = await lessons_of(student)
        assert [(l["id"], l["undated"]) for l in listed] == [(first, False), (second, True)]


class TestCarryChain:
    async def test_unsolved_homework_keeps_moving_to_the_newest_lesson(self, content, teacher, student):
        variation = await content.variation()
        first = await new_lesson(teacher, student)
        await assign(teacher, student, variation, 1, 1)
        await teacher.ok("POST", f"/api/lessons/{first}/start")
        await teacher.ok("POST", f"/api/lessons/{first}/finish")
        second = (await lessons_of(student))[-1]["id"]
        await assign(teacher, student, variation, 1, 2)
        await teacher.ok("POST", f"/api/lessons/{second}/start")
        await assign(teacher, student, variation, 2, 1)
        third = (await lessons_of(student))[-1]
        assert third["undated"]
        carried = [(b["level"], b["problem"]) for b in third["homework"] if b["carried"]]
        assert sorted(carried) == [(1, 1), (1, 2)]
        assert [(b["level"], b["problem"]) for b in third["homework"] if not b["carried"]] == [(2, 1)]
        overview = (await homework(teacher, student.id))["tasks"]
        assert sorted((t["level"], t["problem"], t["carried"], t["next"]) for t in overview) == [
            (1, 1, True, False), (1, 2, False, False), (2, 1, False, True),
        ]

    async def test_homework_solved_on_the_way_stops_moving(self, content, teacher, student):
        variation = await content.variation()
        first = await new_lesson(teacher, student)
        await assign(teacher, student, variation, 1, 1)
        await teacher.ok("POST", f"/api/lessons/{first}/start")
        await teacher.ok("POST", f"/api/lessons/{first}/finish")
        await submit(student, variation.problem(1, 1))
        second = (await lessons_of(student))[-1]["id"]
        await teacher.ok("POST", f"/api/lessons/{second}/start")
        await teacher.ok("POST", f"/api/lessons/{second}/finish")
        listed = await lessons_of(student)
        assert [(b["problem"], b["state"], b["carried"]) for b in listed[1]["homework"]] == [(1, "solved", True)]
        assert listed[2]["homework"] == []

    async def test_removing_a_carried_slot_later_keeps_the_lessons_in_between(self, content, teacher, student):
        variation = await content.variation()
        first = await new_lesson(teacher, student)
        slot = (await assign(teacher, student, variation, 1, 1)).json()["id"]
        await teacher.ok("POST", f"/api/lessons/{first}/start")
        await teacher.ok("POST", f"/api/lessons/{first}/finish")
        second = (await lessons_of(student))[-1]["id"]
        await teacher.ok("POST", f"/api/lessons/{second}/start")
        await teacher.ok("POST", f"/api/lessons/{second}/finish")
        third = (await lessons_of(student))[-1]["id"]
        await teacher.ok("POST", f"/api/lessons/{third}/activity/remove", json={"attempt_ids": [], "lesson_task_id": slot})
        listed = {l["id"]: l for l in await lessons_of(student)}
        assert [b["carried"] for b in listed[second]["homework"]] == [True]
        assert listed[third]["homework"] == []

    async def test_an_unfinished_test_keeps_moving_too(self, db, teacher, student):
        test_id = (await teacher.ok("POST", "/api/tests/panels/1/tests", json={"title": "Пробник"}))["id"]
        first = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{first}/tests", json={"test_id": test_id})
        await teacher.ok("POST", f"/api/lessons/{first}/start")
        await teacher.ok("POST", f"/api/lessons/{first}/finish")
        second = (await lessons_of(student))[-1]["id"]
        await teacher.ok("POST", f"/api/lessons/{second}/start")
        await teacher.ok("POST", f"/api/lessons/{second}/finish")
        listed = await lessons_of(teacher, student.id)
        assert [[t["carried"] for t in l["tests"]] for l in listed] == [[False], [True], [True]]


class TestNextHomeworkForecast:
    async def forecast(self, teacher, student):
        return (await teacher.ok("GET", "/api/lessons/next-homework", params={"student_id": student.id}))["forecast"]

    async def test_it_counts_the_next_lessons_problems_and_what_they_would_bring(self, content, teacher, student):
        variation = await content.variation()
        assert await self.forecast(teacher, student) is None
        running = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{running}/start")
        assert await self.forecast(teacher, student) is None
        await assign(teacher, student, variation, 1, 1)
        first = await self.forecast(teacher, student)
        assert (first["count"], first["solved"], first["carried"]) == (1, 0, 0)
        assert first["gainSecondary"] > 0
        await assign(teacher, student, variation, 1, 2)
        second = await self.forecast(teacher, student)
        assert second["count"] == 2 and second["gainSecondary"] > first["gainSecondary"]

    async def test_solving_the_levels_control_in_the_lesson_leaves_nothing_to_gain(self, content, teacher, student):
        variation = await content.variation()
        running = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{running}/start")
        await assign(teacher, student, variation, 1, 2)
        assert (await self.forecast(teacher, student))["gainSecondary"] > 0
        await submit(student, variation.problem(1, 3))
        assert (await self.forecast(teacher, student))["gainSecondary"] == pytest.approx(0)

    async def test_solving_during_the_lesson_lowers_the_next_target(self, content, teacher, student):
        variation = await content.variation()
        monday = date.today() - timedelta(days=date.today().weekday())
        await teacher.ok("PUT", "/api/goals", json={"student_id": student.id, "target_primary": 20,
                                                     "deadline": str(monday + timedelta(weeks=9))})
        running = await new_lesson(teacher, student)
        await teacher.ok("POST", f"/api/lessons/{running}/start")
        await assign(teacher, student, variation, 2, 1)
        before = (await self.forecast(teacher, student))["targetSecondary"]
        await submit(student, variation.problem(1, 1))
        assert (await self.forecast(teacher, student))["targetSecondary"] < before

    async def test_students_cannot_ask_for_it(self, student):
        assert (await student.get("/api/lessons/next-homework", params={"student_id": student.id})).status_code == 403


async def test_a_passed_upper_level_marks_the_unpassed_lower_one_as_updated(content, teacher, student):
    variation = await content.variation(levels=((1, 1), (1, 2), (1, 1)))
    await submit(student, variation.problem(1, 2))
    await submit(student, variation.problem(2, 2))
    await submit(teacher, variation.problem(3, 2), student_id=student.id)
    tree = (await student.ok("GET", "/users/me/progress"))["userProgress"]["tasks"]
    state = tree["17"]["variations"][str(variation.position)]
    assert state["curlvl"] == 3
    assert state["realLevel"] == 1
    assert state["pendingControls"] == [{"level": 2, "count": 1}]
