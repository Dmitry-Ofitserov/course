from .helpers import WRONG, batch, expire_cooldown, submit


async def reset(teacher, student, problem, position: int) -> dict:
    return await teacher.ok("POST", f"/api/problems/{problem.id}/reset",
                            json={"attempt_position": position, "student_id": student.id})


async def stored(db, student, problem) -> dict:
    row = await db.fetchrow(
        "SELECT progress, solved_attempt, last_attempts, reopened FROM user_progress WHERE user_id = $1 AND task_tree_id = $2",
        student.id, problem.id,
    )
    return dict(row)


async def revealed(student, problem) -> list[bool]:
    attempts = (await batch(student, [problem.id]))[str(problem.id)]
    return [attempt["content"]["correctAnswer"] != [] for attempt in attempts]


async def assign_homework(teacher, student, variation, level: int, number: int) -> None:
    lesson_id = (await teacher.ok("POST", "/api/lessons", json={"student_id": student.id}))["id"]
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/finish")
    (await teacher.post("/api/lessons/homework", json={
        "student_id": student.id, "task": variation.task, "variation": variation.position,
        "level": level, "problem": number,
    })).raise_for_status()


class TestReopenedAttempt:
    async def test_resetting_an_earlier_attempt_keeps_the_problem_solved_and_the_later_attempts(self, db, content, teacher, student):
        problem = (await content.variation(attempts=4)).problem(1, 1)
        for position in (1, 2, 3):
            assert (await submit(student, problem, position, WRONG))["isCorrect"] == 0
        assert (await submit(student, problem, 4))["isCorrect"] == 1

        result = await reset(teacher, student, problem, 3)
        assert result == {"status": "ok", "progress": 5, "solvedAttempt": 4, "reopened": [3]}
        assert await stored(db, student, problem) == {"progress": 5, "solved_attempt": 4, "last_attempts": 0, "reopened": [3]}
        assert await revealed(student, problem) == [True, True, False, True]

    async def test_a_reset_attempt_gets_one_try_like_any_other(self, db, content, teacher, student):
        problem = (await content.variation(attempts=4)).problem(1, 1)
        for position in (1, 2, 3):
            await submit(student, problem, position, WRONG)
        await submit(student, problem, 4)
        await reset(teacher, student, problem, 3)

        wrong = await submit(student, problem, 3, WRONG)
        assert wrong["isCorrect"] == 0
        assert wrong["answer"] == problem.answers[2]
        assert await stored(db, student, problem) == {"progress": 5, "solved_attempt": 4, "last_attempts": 0, "reopened": []}
        assert await revealed(student, problem) == [True, True, True, True]
        await expire_cooldown(db, student.id)
        assert (await submit(student, problem, 3))["status"] == "wrong attempt"

    async def test_a_correct_answer_on_a_reset_attempt_closes_it_too(self, db, content, teacher, student):
        problem = (await content.variation(attempts=3)).problem(1, 1)
        await submit(student, problem, 1, WRONG)
        await submit(student, problem, 2)
        await reset(teacher, student, problem, 1)
        assert (await submit(student, problem, 1))["isCorrect"] == 1
        assert await stored(db, student, problem) == {"progress": 3, "solved_attempt": 2, "last_attempts": 0, "reopened": []}
        assert await revealed(student, problem) == [True, True, False]

    async def test_the_current_attempt_stays_open_beside_a_reopened_one(self, db, content, teacher, student):
        problem = (await content.variation(attempts=3)).problem(1, 1)
        await submit(student, problem, 1, WRONG)
        await reset(teacher, student, problem, 1)
        assert (await submit(student, problem, 2, WRONG))["isCorrect"] == 0
        assert await stored(db, student, problem) == {"progress": 3, "solved_attempt": 0, "last_attempts": 0, "reopened": [1]}
        assert (await submit(student, problem, 1))["isCorrect"] == 1
        assert await stored(db, student, problem) == {"progress": 3, "solved_attempt": 1, "last_attempts": 0, "reopened": []}

    async def test_an_answered_earlier_attempt_cannot_be_answered_again(self, content, student):
        problem = (await content.variation(attempts=3)).problem(1, 1)
        await submit(student, problem, 1, WRONG)
        assert (await submit(student, problem, 1))["status"] == "wrong attempt"
        assert (await submit(student, problem, 3))["status"] == "wrong attempt"

    async def test_resetting_the_solved_attempt_falls_back_to_another_correct_one(self, db, content, teacher, student):
        problem = (await content.variation(attempts=3)).problem(1, 1)
        await submit(student, problem, 1, WRONG)
        await reset(teacher, student, problem, 1)
        await submit(student, problem, 2)
        await expire_cooldown(db, student.id)
        await submit(student, problem, 1)
        assert (await stored(db, student, problem))["solved_attempt"] == 2
        assert (await reset(teacher, student, problem, 2))["solvedAttempt"] == 1

    async def test_the_teacher_sees_reopened_attempts_in_the_progress_tree(self, content, teacher, student):
        variation = await content.variation(attempts=2)
        problem = variation.problem(1, 1)
        await submit(student, problem, 1, WRONG)
        await reset(teacher, student, problem, 1)
        tree = (await teacher.ok("GET", f"/users/{student.id}/progress"))["userProgress"]["tasks"]
        entry = tree[str(variation.task)]["variations"][str(variation.position)]["levels"]["lvl1"]["problems"][0]
        assert (entry["progress"], entry["reopened"]) == (2, [1])

    async def test_the_last_attempt_still_counts_its_tries(self, db, content, student):
        problem = (await content.variation(attempts=2)).problem(1, 1)
        await submit(student, problem, 1, WRONG)
        assert (await submit(student, problem, 2, WRONG))["isCorrect"] == 2
        assert (await stored(db, student, problem))["last_attempts"] == 1


class TestHomeworkAttempt:
    async def test_a_solved_problem_given_as_homework_keeps_its_answer_hidden_after_a_mistake(self, db, content, teacher, student):
        variation = await content.variation(attempts=3)
        problem = variation.problem(1, 1)
        await submit(student, problem, 1)
        await assign_homework(teacher, student, variation, 1, 1)

        wrong = await submit(student, problem, 2, WRONG)
        assert wrong["isCorrect"] == 2 and "answer" not in wrong
        assert await stored(db, student, problem) == {"progress": 2, "solved_attempt": 1, "last_attempts": None, "reopened": []}
        assert await revealed(student, problem) == [True, False, False]
        assert (await submit(student, problem, 2))["status"] == "timeout"

        await expire_cooldown(db, student.id)
        assert (await submit(student, problem, 2, WRONG))["isCorrect"] == 2
        await expire_cooldown(db, student.id)
        assert (await submit(student, problem, 2))["isCorrect"] == 1
        assert (await stored(db, student, problem))["progress"] == 3
        assert await revealed(student, problem) == [True, True, False]
        homework = await student.ok("GET", "/api/lessons/homework")
        assert [task["solved"] for task in homework["tasks"]] == [True]

    async def test_only_the_homework_attempt_takes_answers_while_the_homework_is_open(self, db, content, teacher, student):
        variation = await content.variation(attempts=3)
        problem = variation.problem(1, 1)
        await submit(student, problem, 1, WRONG)
        await submit(student, problem, 2)
        await reset(teacher, student, problem, 1)
        await assign_homework(teacher, student, variation, 1, 1)

        refused = await submit(student, problem, 1)
        assert (refused["status"], refused["isCorrect"], refused["homeworkAttempt"]) == ("homework attempt", -1, 3)
        assert (await stored(db, student, problem))["reopened"] == [1]

        assert (await submit(student, problem, 3))["isCorrect"] == 1
        assert (await submit(student, problem, 1, WRONG))["isCorrect"] == 0
        assert (await stored(db, student, problem))["reopened"] == []

    async def test_without_homework_a_solved_problem_keeps_the_usual_attempts(self, content, student):
        problem = (await content.variation(attempts=3)).problem(1, 1)
        await submit(student, problem, 1)
        assert (await submit(student, problem, 2, WRONG))["isCorrect"] == 0

    async def test_an_unsolved_problem_given_as_homework_keeps_the_usual_attempts(self, content, teacher, student):
        variation = await content.variation(attempts=3)
        problem = variation.problem(1, 1)
        await assign_homework(teacher, student, variation, 1, 1)
        assert (await submit(student, problem, 1, WRONG))["isCorrect"] == 0


class TestCooldownSetting:
    async def test_the_default_is_a_minute_and_everyone_can_read_it(self, teacher, student):
        assert (await student.ok("GET", "/api/answer-cooldown")) == {"seconds": 60, "lessonSeconds": 60}
        assert (await teacher.ok("GET", "/api/answer-cooldown")) == {"seconds": 60, "lessonSeconds": 60}

    async def test_only_the_teacher_changes_it_within_bounds(self, teacher, student):
        assert (await student.put("/api/answer-cooldown", json={"seconds": 5})).status_code == 403
        assert (await teacher.put("/api/answer-cooldown", json={"seconds": -1})).status_code == 422
        assert (await teacher.put("/api/answer-cooldown", json={"seconds": 3601})).status_code == 422
        assert (await teacher.put("/api/answer-cooldown", json={"seconds": 5, "lessonSeconds": 3601})).status_code == 422
        assert (await teacher.ok("PUT", "/api/answer-cooldown", json={"seconds": 15})) == {"seconds": 15, "lessonSeconds": 60}
        assert (await teacher.ok("PUT", "/api/answer-cooldown", json={"seconds": 15, "lessonSeconds": 5})) == {"seconds": 15, "lessonSeconds": 5}
        assert (await teacher.ok("PUT", "/api/answer-cooldown", json={"seconds": 20})) == {"seconds": 20, "lessonSeconds": 5}
        assert (await student.ok("GET", "/api/answer-cooldown")) == {"seconds": 20, "lessonSeconds": 5}

    async def test_the_submit_route_waits_the_configured_time(self, db, content, teacher, student):
        problem = (await content.variation(attempts=1)).problem(1, 1)
        await submit(student, problem, 1, WRONG)
        timeout = await submit(student, problem, 1, WRONG)
        assert (timeout["status"], timeout["cooldown"]) == ("timeout", 60)
        await teacher.ok("PUT", "/api/answer-cooldown", json={"seconds": 0})
        assert (await submit(student, problem, 1, WRONG))["isCorrect"] == 2
        await teacher.ok("PUT", "/api/answer-cooldown", json={"seconds": 120})
        await expire_cooldown(db, student.id)
        assert (await submit(student, problem, 1, WRONG))["status"] == "timeout"

    async def test_a_running_lesson_uses_the_lesson_pause(self, db, content, teacher, student):
        problem = (await content.variation(attempts=1)).problem(1, 1)
        await teacher.ok("PUT", "/api/answer-cooldown", json={"seconds": 0, "lessonSeconds": 120})
        await submit(student, problem, 1, WRONG)
        assert (await submit(student, problem, 1, WRONG))["isCorrect"] == 2

        await teacher.ok("POST", "/api/lessons", json={"student_id": student.id})
        await teacher.ok("POST", "/api/lessons/toggle", params={"student_id": student.id})
        timeout = await submit(student, problem, 1, WRONG)
        assert (timeout["status"], timeout["cooldown"]) == ("timeout", 120)
        acting = await submit(teacher, problem, 1, WRONG, student_id=student.id)
        assert acting["isCorrect"] == 2

        await teacher.ok("POST", "/api/lessons/toggle", params={"student_id": student.id})
        assert (await submit(student, problem, 1, WRONG))["isCorrect"] == 2


class TestBoardElements:
    ELEMENT = {"id": "e1", "name": "Карточка", "objects": [{"id": "a", "type": "shape", "kind": "rect", "x": 0, "y": 0, "w": 10, "h": 10}]}

    async def test_the_teacher_saves_and_reads_own_elements(self, teacher, student):
        assert (await teacher.ok("GET", "/api/board-elements")) == {"elements": []}
        assert (await student.get("/api/board-elements")).status_code == 403
        assert (await student.put("/api/board-elements", json={"elements": [self.ELEMENT]})).status_code == 403
        assert (await teacher.ok("PUT", "/api/board-elements", json={"elements": [self.ELEMENT]})) == {"elements": [self.ELEMENT]}
        assert (await teacher.ok("GET", "/api/board-elements")) == {"elements": [self.ELEMENT]}

    async def test_rubbish_is_refused(self, teacher):
        assert (await teacher.put("/api/board-elements", json={"elements": [{**self.ELEMENT, "name": ""}]})).status_code == 422
        assert (await teacher.put("/api/board-elements", json={"elements": [{**self.ELEMENT, "objects": []}]})).status_code == 422
        assert (await teacher.put("/api/board-elements", json={"elements": [self.ELEMENT, self.ELEMENT]})).status_code == 400
