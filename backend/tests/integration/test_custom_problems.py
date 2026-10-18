from .test_lessons import lesson, new_lesson

REGION = {"x": 10.0, "y": 20.0, "w": 300.0, "h": 200.0}


async def create(teacher, lesson_id: int, title: str = "Задача из школы") -> dict:
    return await teacher.ok("POST", f"/api/lessons/{lesson_id}/custom-problems", json={"title": title, **REGION})


async def test_a_custom_problem_appears_in_its_lesson_column(teacher, student):
    lesson_id = await new_lesson(teacher, student)
    created = await create(teacher, lesson_id, "  Задача   из школы ")
    assert created["title"] == "Задача из школы"
    assert (created["zone"], created["lessonId"], created["boardLessonId"]) == ("lesson", lesson_id, lesson_id)
    shown = (await lesson(student, lesson_id))["custom"]
    assert [(c["id"], c["zone"], c["solved"]) for c in shown] == [(created["id"], "lesson", False)]


async def test_the_board_lists_its_regions_for_the_teacher_and_the_student(users, teacher, student):
    lesson_id = await new_lesson(teacher, student)
    created = await create(teacher, lesson_id)
    for api in (teacher, student):
        problems = (await api.ok("GET", f"/api/lessons/{lesson_id}/custom-problems"))["problems"]
        assert [(p["id"], p["x"], p["w"]) for p in problems] == [(created["id"], 10.0, 300.0)]
    other = await users.student("Маша")
    assert (await other.get(f"/api/lessons/{lesson_id}/custom-problems")).status_code == 403


async def test_a_name_is_required_and_the_region_must_have_a_size(teacher, student):
    lesson_id = await new_lesson(teacher, student)
    url = f"/api/lessons/{lesson_id}/custom-problems"
    assert (await teacher.post(url, json={"title": "   ", **REGION})).status_code == 400
    assert (await teacher.post(url, json={"title": "x", **REGION, "w": 0})).status_code == 400
    assert (await teacher.post(url, json={"title": "x" * 201, **REGION})).status_code == 400


async def test_only_the_teacher_ticks_it_and_unticking_clears_the_time(teacher, student):
    lesson_id = await new_lesson(teacher, student)
    created = await create(teacher, lesson_id)
    url = f"/api/lessons/custom-problems/{created['id']}"
    assert (await student.patch(url, json={"solved": True})).status_code == 403
    ticked = await teacher.ok("PATCH", url, json={"solved": True})
    assert ticked["solved"] and ticked["solvedAt"]
    again = await teacher.ok("PATCH", url, json={"solved": True})
    assert again["solvedAt"] == ticked["solvedAt"]
    renamed = await teacher.ok("PATCH", url, json={"title": "Новое имя", "x": 50})
    assert (renamed["title"], renamed["x"], renamed["y"], renamed["solved"]) == ("Новое имя", 50.0, 20.0, True)
    cleared = await teacher.ok("PATCH", url, json={"solved": False})
    assert not cleared["solved"] and cleared["solvedAt"] is None


async def test_moving_to_homework_from_the_board_follows_the_homework_rule(teacher, student):
    lesson_id = await new_lesson(teacher, student)
    await teacher.ok("POST", f"/api/lessons/{lesson_id}/start")
    created = await create(teacher, lesson_id)
    moved = await teacher.ok("POST", f"/api/lessons/custom-problems/{created['id']}/move", json={"to_column": "homework"})
    assert moved["zone"] == "homework" and moved["lessonId"] != lesson_id
    upcoming = await lesson(teacher, moved["lessonId"], student.id)
    assert upcoming["undated"] and [c["id"] for c in upcoming["custom"]] == [created["id"]]
    assert (await lesson(teacher, lesson_id, student.id))["custom"] == []

    back = await teacher.ok("POST", f"/api/lessons/custom-problems/{created['id']}/move", json={"to_column": "lesson"})
    assert (back["zone"], back["lessonId"]) == ("lesson", lesson_id)
    assert back["boardLessonId"] == lesson_id


async def test_dragging_moves_it_into_any_lesson_of_the_same_student(users, teacher, student):
    first = await new_lesson(teacher, student)
    second = await new_lesson(teacher, student)
    created = await create(teacher, first)
    url = f"/api/lessons/custom-problems/{created['id']}/move"
    moved = await teacher.ok("POST", url, json={"to_column": "homework", "to_lesson_id": second})
    assert (moved["zone"], moved["lessonId"], moved["boardLessonId"]) == ("homework", second, first)
    other_lesson = await new_lesson(teacher, await users.student("Маша"))
    assert (await teacher.post(url, json={"to_column": "lesson", "to_lesson_id": other_lesson})).status_code == 400


async def test_deleting_removes_it_and_deleting_the_board_lesson_takes_it_along(db, teacher, student):
    first = await new_lesson(teacher, student)
    second = await new_lesson(teacher, student)
    kept = await create(teacher, first)
    dropped = await create(teacher, first, "Вторая")
    await teacher.ok("POST", f"/api/lessons/custom-problems/{kept['id']}/move",
                     json={"to_column": "homework", "to_lesson_id": second})
    await teacher.ok("DELETE", f"/api/lessons/custom-problems/{dropped['id']}")
    assert [c["id"] for c in (await lesson(teacher, second, student.id))["custom"]] == [kept["id"]]
    assert (await teacher.delete(f"/api/lessons/custom-problems/{dropped['id']}")).status_code == 404
    await teacher.ok("DELETE", f"/api/lessons/{first}")
    assert await db.fetchval("SELECT count(*) FROM lesson_custom_problems") == 0
