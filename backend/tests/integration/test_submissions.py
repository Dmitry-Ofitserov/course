import pytest

from .builders import attempt_content
from .helpers import WRONG, batch, expire_cooldown, my_variation, progress_row, submit


async def log_rows(db, user_id: int) -> list[dict]:
    rows = await db.fetch(
        "SELECT problem_id, attempt_id, attempt_position, is_correct FROM submission_log WHERE user_id = $1 ORDER BY id",
        user_id,
    )
    return [dict(row) for row in rows]


async def test_correct_answer_solves_on_the_current_attempt(db, content, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    result = await submit(student, problem)
    assert result["status"] == "successful" and result["isCorrect"] == 1
    assert result["answer"] == problem.answers[0]
    assert await progress_row(db, student.id, problem.id) == {"progress": 2, "solved_attempt": 1, "last_attempts": None}
    assert await log_rows(db, student.id) == [
        {"problem_id": problem.id, "attempt_id": problem.attempts[0], "attempt_position": 1, "is_correct": 1},
    ]


async def test_wrong_answer_with_attempts_left_moves_to_the_next_attempt(db, content, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    result = await submit(student, problem, answer=WRONG)
    assert result["isCorrect"] == 0
    assert await progress_row(db, student.id, problem.id) == {"progress": 2, "solved_attempt": 0, "last_attempts": None}


async def test_solving_on_a_later_attempt_records_that_attempt(db, content, student):
    problem = (await content.variation(attempts=3)).problem(1, 1)
    await submit(student, problem, 1, WRONG)
    result = await submit(student, problem, 2)
    assert result["isCorrect"] == 1
    assert await progress_row(db, student.id, problem.id) == {"progress": 3, "solved_attempt": 2, "last_attempts": None}


async def test_wrong_on_the_last_attempt_freezes_progress_and_counts(db, content, student):
    problem = (await content.variation(attempts=1)).problem(1, 1)
    result = await submit(student, problem, answer=WRONG)
    assert result["isCorrect"] == 2
    assert "answer" not in result
    assert await progress_row(db, student.id, problem.id) == {"progress": 1, "solved_attempt": 0, "last_attempts": 1}


async def test_last_attempt_has_a_60_second_cooldown(db, content, student):
    problem = (await content.variation(attempts=1)).problem(1, 1)
    await submit(student, problem, answer=WRONG)
    again = await submit(student, problem, answer=problem.answers[0])
    assert again["status"] == "timeout" and again["isCorrect"] == -1
    assert await progress_row(db, student.id, problem.id) == {"progress": 1, "solved_attempt": 0, "last_attempts": 1}
    assert len(await log_rows(db, student.id)) == 1


async def test_last_attempt_can_be_retried_after_the_cooldown(db, content, student):
    problem = (await content.variation(attempts=1)).problem(1, 1)
    await submit(student, problem, answer=WRONG)
    await expire_cooldown(db, student.id)
    assert (await submit(student, problem, answer=WRONG))["isCorrect"] == 2
    assert (await progress_row(db, student.id, problem.id))["last_attempts"] == 2
    await expire_cooldown(db, student.id)
    assert (await submit(student, problem))["isCorrect"] == 1
    assert await progress_row(db, student.id, problem.id) == {"progress": 2, "solved_attempt": 1, "last_attempts": 2}


@pytest.mark.parametrize("position", [0, 2, 3])
async def test_submitting_for_another_attempt_is_refused_and_changes_nothing(db, content, student, position):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    result = await submit(student, problem, position, answer=["x"])
    assert result["status"] == "wrong attempt" and result["isCorrect"] == -1
    assert await progress_row(db, student.id, problem.id) is None
    assert await log_rows(db, student.id) == []


async def test_a_solved_attempt_cannot_be_resubmitted(db, content, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    await submit(student, problem)
    again = await submit(student, problem, 1)
    assert again["isCorrect"] == -1 and again["status"] == "wrong attempt"


async def test_solving_after_a_solve_on_the_next_attempt_keeps_the_first_solved_attempt(db, content, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    await submit(student, problem, 1)
    await submit(student, problem, 2)
    assert (await progress_row(db, student.id, problem.id))["solved_attempt"] == 1


@pytest.mark.parametrize("stored, typed, correct", [
    (["abc"], [" ABC "], True),
    (["abc"], ["abd"], False),
    ([7], ["007"], True),
    ([7], [" 7 "], True),
    ([7], ["7.0"], False),
    ([7], ["семь"], False),
    (["1", "2"], ["1", "2"], True),
    (["1", "2"], ["2", "1"], False),
    (["1", "2"], ["1"], False),
    (["0012"], ["12"], False),
])
async def test_answer_comparison(db, content, student, stored, typed, correct):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    await db.execute("UPDATE problem_variations SET content = $2 WHERE id = $1",
                     problem.attempts[0], attempt_content(stored))
    result = await submit(student, problem, answer=typed)
    assert result["isCorrect"] == (1 if correct else 0)


async def test_hidden_attempts_are_skipped_when_counting_positions(db, content, student):
    problem = (await content.variation(attempts=1)).problem(1, 1)
    await content.add_attempt(problem, hidden=True)
    third = await content.add_attempt(problem)
    assert (await submit(student, problem, 1, WRONG))["isCorrect"] == 0
    result = await submit(student, problem, 2, problem.answers[2])
    assert result["isCorrect"] == 1
    assert (await log_rows(db, student.id))[-1]["attempt_id"] == third


async def test_batch_hides_hidden_attempts_from_students_but_not_teachers(content, student, teacher):
    problem = (await content.variation(attempts=1)).problem(1, 1)
    hidden = await content.add_attempt(problem, hidden=True)
    assert [a["id"] for a in (await batch(student, [problem.id]))[str(problem.id)]] == [problem.attempts[0]]
    teacher_view = (await batch(teacher, [problem.id], user_id=student.id))[str(problem.id)]
    assert [a["id"] for a in teacher_view] == [problem.attempts[0], hidden]


async def test_batch_reveals_the_reference_answer_only_after_moving_past_the_attempt(content, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    before = (await batch(student, [problem.id]))[str(problem.id)]
    assert [a["content"]["correctAnswer"] for a in before] == [[], []]
    assert before[0]["content"]["correctSolutions"]["code"] == {"len": 1, "content": []}
    await submit(student, problem, 1, WRONG)
    after = (await batch(student, [problem.id]))[str(problem.id)]
    assert after[0]["content"]["correctAnswer"] == problem.answers[0]
    assert after[0]["content"]["correctSolutions"]["code"]["content"] == ["print(42)"]
    assert after[1]["content"]["correctAnswer"] == []
    assert after[0]["content"]["userAnswer"] == WRONG


async def test_batch_for_another_user_is_ignored_for_students(content, users, student):
    other = await users.student("Маша")
    problem = (await content.variation()).problem(1, 1)
    await submit(other, problem)
    mine = (await batch(student, [problem.id], user_id=other.id))[str(problem.id)]
    assert mine[0]["content"]["userAnswer"] == []


async def test_batch_does_not_hand_out_hidden_problems_to_students(content, db, student):
    variation = await content.variation()
    problem = variation.problem(1, 2)
    await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", problem.id)
    level = await student.ok("POST", "/api/problems/batch", json={"task": 17, "variation": variation.position, "level": 1})
    assert str(problem.id) not in level["problems"]
    assert str(variation.problem(1, 1).id) in level["problems"]


async def test_teacher_must_name_a_student_to_submit(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    response = await teacher.post(f"/api/problems/{problem.id}/submit", json={"attempt_position": 1, "answer": ["x"]})
    assert response.status_code == 403


async def test_teacher_submits_for_a_student_without_cooldown(db, content, teacher, student):
    problem = (await content.variation(attempts=1)).problem(1, 1)
    assert (await submit(teacher, problem, answer=WRONG, student_id=student.id))["isCorrect"] == 2
    assert (await submit(teacher, problem, student_id=student.id))["isCorrect"] == 1
    assert await progress_row(db, student.id, problem.id) == {"progress": 2, "solved_attempt": 1, "last_attempts": 1}
    assert await progress_row(db, teacher.id, problem.id) is None


async def test_teacher_acting_still_obeys_the_current_attempt(content, teacher, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    result = await submit(teacher, problem, 2, student_id=student.id)
    assert result["isCorrect"] == -1


@pytest.mark.parametrize("target", ["missing", "teacher"])
async def test_teacher_cannot_act_for_a_non_student(content, users, teacher, target):
    problem = (await content.variation()).problem(1, 1)
    other = 99999 if target == "missing" else (await users.create("teacher", "Второй учитель"))["id"]
    response = await teacher.post(f"/api/problems/{problem.id}/submit", params={"student_id": other},
                                  json={"attempt_position": 1, "answer": problem.answers[0]})
    assert response.status_code == 404


async def test_student_passing_someone_elses_id_only_affects_themselves(db, content, users, student):
    other = await users.student("Маша")
    problem = (await content.variation()).problem(1, 1)
    await submit(student, problem, student_id=other.id)
    assert await progress_row(db, other.id, problem.id) is None
    assert (await progress_row(db, student.id, problem.id))["solved_attempt"] == 1


async def test_solving_all_level_controls_raises_the_medal(content, student):
    variation = await content.variation(levels=((1, 2), (1, 1), (1, 0)))
    for control in variation.controls(1)[:1]:
        await submit(student, control)
    assert (await my_variation(student, 17, variation.position))["curlvl"] == 0
    await submit(student, variation.controls(1)[1])
    state = await my_variation(student, 17, variation.position)
    assert state["curlvl"] == 1 and state["realLevel"] == 1 and state["pendingControls"] == []
    await submit(student, variation.controls(2)[0])
    assert (await my_variation(student, 17, variation.position))["curlvl"] == 2


async def test_the_medal_survives_controls_added_later(db, content, student):
    variation = await content.variation(levels=((1, 1), (1, 0), (1, 0)))
    await submit(student, variation.controls(1)[0])
    await db.execute("UPDATE task_tree SET position = position + 1 WHERE parent_id = $1 AND position > 2", variation.id)
    new_control = await db.fetchval(
        "INSERT INTO task_tree (parent_id, title, position) VALUES ($1, '', 3) RETURNING id", variation.id,
    )
    await db.execute("INSERT INTO problem_variations (task_tree_id, position, content) VALUES ($1, 1, $2)",
                     new_control, attempt_content(["x"]))
    state = await my_variation(student, 17, variation.position)
    assert state["curlvl"] == 1 and state["realLevel"] == 0
    assert state["pendingControls"] == [{"level": 1, "count": 1}]
    assert [c["id"] for c in state["levels"]["lvl1"]["controls"]] == [variation.controls(1)[0].id, new_control]


async def test_hidden_problems_are_absent_from_the_student_tree(db, content, student, teacher):
    variation = await content.variation()
    hidden = variation.problem(1, 2)
    await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", hidden.id)
    mine = await my_variation(student, 17, variation.position)
    assert hidden.id not in [p["id"] for p in mine["levels"]["lvl1"]["problems"]]
    tree = (await teacher.ok("GET", f"/users/{student.id}/progress"))["userProgress"]["tasks"]["17"]
    assert hidden.id in [p["id"] for p in tree["variations"][str(variation.position)]["levels"]["lvl1"]["problems"]]


async def test_students_cannot_read_another_students_progress(users, student):
    other = await users.create("student", "Маша")
    assert (await student.get(f"/users/{other['id']}/progress")).status_code == 403


class TestLevelGate:
    async def post(self, api, problem, answer=None):
        return await api.post(f"/api/problems/{problem.id}/submit",
                              json={"attempt_position": 1, "answer": answer or problem.answers[0]})

    async def test_a_level_opens_only_after_the_previous_controls(self, db, content, student):
        variation = await content.variation()
        locked = variation.problem(2, 1)
        response = await self.post(student, locked)
        assert response.status_code == 403 and "Уровень 2" in response.json()["detail"]
        assert (await student.post(f"/api/problems/{locked.id}/code",
                                   json={"attempt_position": 1, "code": "print(1)"})).status_code == 403
        assert await progress_row(db, student.id, locked.id) is None
        assert (await self.post(student, variation.problem(3, 1))).status_code == 403
        await submit(student, variation.controls(1)[0])
        assert (await self.post(student, locked)).status_code == 200

    async def test_a_level_without_controls_does_not_hold_back_the_next(self, content, student):
        variation = await content.variation(levels=((1, 0), (1, 1), (1, 0)))
        assert (await self.post(student, variation.problem(2, 1))).status_code == 200
        assert (await self.post(student, variation.problem(3, 1))).status_code == 403

    async def test_the_first_level_and_its_controls_are_always_open(self, content, student):
        variation = await content.variation()
        assert (await self.post(student, variation.problem(1, 1))).status_code == 200
        assert (await self.post(student, variation.controls(1)[0])).status_code == 200

    async def test_a_level_the_student_already_worked_in_stays_open(self, db, content, student):
        variation = await content.variation(levels=((1, 0), (1, 0), (1, 0)))
        await submit(student, variation.problem(2, 1))
        await db.execute("UPDATE task_tree SET position = position + 1 WHERE parent_id = $1 AND position >= 2", variation.id)
        await db.execute("INSERT INTO task_tree (parent_id, title, position) VALUES ($1, 'control', 2)", variation.id)
        assert (await self.post(student, variation.problem(2, 1))).status_code == 200
        assert (await self.post(student, variation.problem(3, 1))).status_code == 403

    async def test_a_control_added_to_a_passed_level_does_not_lock_the_next_one(self, db, content, student):
        variation = await content.variation()
        await submit(student, variation.controls(1)[0])
        await db.execute("UPDATE task_tree SET position = position + 1 WHERE parent_id = $1 AND position > 3", variation.id)
        added = await db.fetchval(
            "INSERT INTO task_tree (parent_id, title, position) VALUES ($1, '', 4) RETURNING id", variation.id
        )
        await db.execute(
            "INSERT INTO problem_variations (task_tree_id, position, content) VALUES ($1, 1, $2)",
            added, attempt_content(["x"]),
        )
        assert (await self.post(student, variation.problem(2, 1))).status_code == 200

    async def test_a_teacher_acting_for_the_student_is_not_locked(self, content, teacher, student):
        variation = await content.variation()
        result = await submit(teacher, variation.problem(3, 1), student_id=student.id)
        assert result["isCorrect"] == 1


async def set_answer(db, attempt_id: int, answer: list) -> None:
    await db.execute(
        "UPDATE problem_variations SET content = jsonb_set(content, '{answer}', $2::jsonb) WHERE id = $1",
        attempt_id, answer,
    )


@pytest.mark.parametrize("answer, correct", [
    (["7", "", "8", "9", "10", ""], 1),
    (["7", "", "8", "9", "10"], 1),
    (["7", "1", "8", "9", "10", ""], 0),
    (["7", "", "8", "9", "", "10"], 0),
])
async def test_blank_cells_after_the_answer_are_ignored(db, content, student, answer, correct):
    problem = (await content.variation(task=19, attempts=2)).problem(1, 1)
    await set_answer(db, problem.attempts[0], [7, "", 8, 9, 10])
    assert (await submit(student, problem, answer=answer))["isCorrect"] == correct


async def test_a_blank_answer_never_matches_a_problem_with_no_answer(db, content, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    await set_answer(db, problem.attempts[0], [])
    assert (await submit(student, problem, answer=[""]))["isCorrect"] == 0
