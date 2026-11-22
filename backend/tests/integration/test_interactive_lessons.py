from .test_topics import tag, topic


async def place(teacher, variation, key="15a1-x", before=None, tag_ids=(), hidden=False) -> int:
    body = {"key": key, "title": "Урок", "variation_id": variation.id, "level": 1,
            "before_id": before, "tag_ids": list(tag_ids), "is_hidden": hidden}
    return (await teacher.ok("PUT", "/api/interactive-lessons", json=body))["id"]


async def lessons(api, task=15, student_id=None) -> list[dict]:
    params = {"task": task} | ({"student_id": student_id} if student_id is not None else {})
    return (await api.ok("GET", "/api/interactive-lessons", params=params))["lessons"]


SNAPSHOT = {"pos": 3, "done": {"0": True}, "fin": False, "state": {"rev": 1}, "rating": None, "comment": None}


class TestPlacement:
    async def test_a_lesson_stands_before_its_problem_with_its_conditions(self, content, teacher, student):
        variation = await content.variation(task=15)
        first = variation.problem(1, 1)
        basics = await tag(teacher, await topic(teacher, variation, "Базовая теория"), "Ручной подбор A")
        await place(teacher, variation, before=first.id, tag_ids=[basics])
        [lesson] = await lessons(student)
        assert (lesson["key"], lesson["level"], lesson["beforeId"], lesson["variationId"]) == ("15a1-x", 1, first.id, variation.id)
        assert lesson["tags"] == [{"id": basics, "title": "Ручной подбор A"}]
        assert lesson["progress"] is None

    async def test_placing_again_by_key_updates_the_same_lesson(self, content, teacher):
        variation = await content.variation(task=15)
        first = await place(teacher, variation)
        again = await place(teacher, variation, before=variation.problem(1, 2).id)
        assert first == again
        [lesson] = await lessons(teacher)
        assert lesson["beforeId"] == variation.problem(1, 2).id

    async def test_problem_and_tags_must_come_from_the_lessons_variation(self, content, teacher):
        mine, other = await content.variation(task=15), await content.variation(task=15)
        foreign = await tag(teacher, await topic(teacher, other, "Чужая"), "Чужое условие")
        body = {"key": "k", "title": "Урок", "variation_id": mine.id, "level": 1}
        assert (await teacher.put("/api/interactive-lessons", json=body | {"before_id": other.problem(1, 1).id})).status_code == 400
        assert (await teacher.put("/api/interactive-lessons", json=body | {"tag_ids": [foreign]})).status_code == 400

    async def test_students_never_see_hidden_lessons_or_lessons_of_hidden_variations(self, content, teacher, student):
        shown = await content.variation(task=15)
        secret = await content.variation(task=15, hidden=True)
        await place(teacher, shown, key="15a1-hidden", hidden=True)
        await place(teacher, secret, key="15a1-secret")
        await place(teacher, shown, key="15a1-shown")
        assert [l["key"] for l in await lessons(student)] == ["15a1-shown"]
        every = {l["key"]: l["id"] for l in await lessons(teacher)}
        assert len(every) == 3
        for key in ("15a1-hidden", "15a1-secret"):
            assert (await student.put(f"/api/interactive-lessons/{every[key]}/progress", json={"state": {}})).status_code == 404

    async def test_deleting_a_problem_keeps_the_lesson_at_the_end_of_its_level(self, content, teacher, db):
        variation = await content.variation(task=15)
        problem = variation.problem(1, 1)
        lesson_id = await place(teacher, variation, before=problem.id)
        await db.execute("DELETE FROM problem_variations WHERE task_tree_id = $1", problem.id)
        await db.execute("DELETE FROM task_tree WHERE id = $1", problem.id)
        assert await db.fetchval("SELECT before_id FROM interactive_lessons WHERE id = $1", lesson_id) is None


class TestProgress:
    async def test_progress_is_saved_and_finishing_is_kept(self, content, teacher, student):
        variation = await content.variation(task=15)
        lesson_id = await place(teacher, variation)
        await student.ok("PUT", f"/api/interactive-lessons/{lesson_id}/progress", json={"state": SNAPSHOT})
        [lesson] = await lessons(student)
        assert lesson["progress"] == {"state": SNAPSHOT, "finished": False, "rating": None, "comment": None}
        await student.ok("PUT", f"/api/interactive-lessons/{lesson_id}/progress",
                         json={"state": SNAPSHOT, "finished": True, "rating": "5+", "comment": "  Понятно  "})
        await student.ok("PUT", f"/api/interactive-lessons/{lesson_id}/progress", json={"state": SNAPSHOT, "finished": False, "rating": "5+"})
        [lesson] = await lessons(student)
        assert lesson["progress"]["finished"] is True
        assert lesson["progress"]["rating"] == "5+"

    async def test_the_teacher_reads_a_students_progress_and_feedback(self, content, teacher, users):
        variation = await content.variation(task=15)
        lesson_id = await place(teacher, variation)
        pupil = await users.student("Аня")
        await pupil.ok("PUT", f"/api/interactive-lessons/{lesson_id}/progress",
                       json={"state": SNAPSHOT, "finished": True, "rating": "4", "comment": "Слайд 3 непонятный"})
        [lesson] = await lessons(teacher, student_id=pupil.user["id"])
        assert lesson["progress"]["finished"] is True
        [feedback] = (await teacher.ok("GET", "/api/interactive-lessons/feedback"))["feedback"]
        assert (feedback["login"], feedback["rating"], feedback["comment"]) == ("Аня", "4", "Слайд 3 непонятный")
        assert (await pupil.get("/api/interactive-lessons/feedback")).status_code == 403

    async def test_bad_ratings_and_teachers_are_refused(self, content, teacher, student):
        variation = await content.variation(task=15)
        lesson_id = await place(teacher, variation)
        url = f"/api/interactive-lessons/{lesson_id}/progress"
        assert (await student.put(url, json={"state": {}, "rating": "6"})).status_code == 400
        assert (await student.put(url, json={"state": {"x": "y" * 30000}})).status_code == 400
        assert (await teacher.put(url, json={"state": {}})).status_code == 403


class TestTutorButtons:
    async def test_the_teacher_hides_and_moves_a_lesson(self, content, teacher, student):
        variation = await content.variation(task=15)
        lesson_id = await place(teacher, variation, before=variation.problem(1, 1).id)
        await teacher.ok("PATCH", f"/api/interactive-lessons/{lesson_id}", json={"is_hidden": True})
        assert await lessons(student) == []
        await teacher.ok("PATCH", f"/api/interactive-lessons/{lesson_id}", json={"is_hidden": False, "before_id": None, "position": 3})
        [lesson] = await lessons(student)
        assert (lesson["beforeId"], lesson["position"]) == (None, 3)
        other = await content.variation(task=15)
        assert (await teacher.patch(f"/api/interactive-lessons/{lesson_id}", json={"before_id": other.problem(1, 1).id})).status_code == 400

    async def test_a_lesson_given_as_homework_is_done_once_the_student_finishes_it(self, content, teacher, student):
        variation = await content.variation(task=15)
        lesson_id = await place(teacher, variation)
        me = student.user["id"]
        await teacher.ok("POST", "/api/lessons", json={"student_id": me})
        homework = await teacher.ok("POST", "/api/interactive-lessons/homework", json={"student_id": me, "lesson_id": lesson_id})
        [item] = (await student.ok("GET", "/api/lessons/homework"))["lessons"]
        assert (item["key"], item["task"], item["level"], item["solved"], item["carried"]) == ("15a1-x", 15, 1, False, False)
        await student.ok("PUT", f"/api/interactive-lessons/{lesson_id}/progress", json={"state": SNAPSHOT, "finished": True})
        [item] = (await student.ok("GET", "/api/lessons/homework"))["lessons"]
        assert item["solved"] is True
        assert (await student.delete(f"/api/interactive-lessons/homework/{homework['id']}")).status_code == 403
        await teacher.ok("DELETE", f"/api/interactive-lessons/homework/{homework['id']}")
        assert (await student.ok("GET", "/api/lessons/homework"))["lessons"] == []

    async def test_unfinished_lesson_homework_carries_to_the_next_lesson(self, content, teacher, student):
        variation = await content.variation(task=15)
        lesson_id = await place(teacher, variation)
        me = student.user["id"]
        first = (await teacher.ok("POST", "/api/lessons", json={"student_id": me}))["id"]
        await teacher.ok("POST", "/api/interactive-lessons/homework", json={"student_id": me, "lesson_id": lesson_id})
        await teacher.ok("PUT", f"/api/lessons/{first}", json={"lesson_date": "2026-01-10"})
        await teacher.ok("POST", "/api/lessons", json={"student_id": me})
        [item] = (await student.ok("GET", "/api/lessons/homework"))["lessons"]
        assert item["carried"] is True

    async def test_the_journal_shows_lesson_homework_and_turns_it_solved(self, content, teacher, student):
        variation = await content.variation(task=15)
        lesson_id = await place(teacher, variation)
        me = student.user["id"]
        first = (await teacher.ok("POST", "/api/lessons", json={"student_id": me}))["id"]
        await teacher.ok("POST", "/api/interactive-lessons/homework", json={"student_id": me, "lesson_id": lesson_id})
        await teacher.ok("PUT", f"/api/lessons/{first}", json={"lesson_date": "2026-01-10"})
        second = (await teacher.ok("POST", "/api/lessons", json={"student_id": me}))["id"]

        def journal(payload):
            return {row["id"]: [(i["key"], i["solved"], i["carried"]) for i in row["interactive"]] for row in payload["lessons"]}

        assert journal(await student.ok("GET", "/api/lessons")) == {first: [("15a1-x", False, False)], second: [("15a1-x", False, True)]}
        await student.ok("PUT", f"/api/interactive-lessons/{lesson_id}/progress", json={"state": SNAPSHOT, "finished": True})
        assert journal(await student.ok("GET", "/api/lessons")) == {first: [("15a1-x", True, False)], second: []}
