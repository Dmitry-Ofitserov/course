from datetime import datetime, timedelta, timezone

import pytest

from app.routes.staging import _publish_due

from .builders import attempt_content
from .helpers import batch, my_variation, publish_all, student_variation


def edit(text: str, answer: list | None = None) -> dict:
    return {"text": text, "answer": answer or ["1"], "solutions": {"analytical": [], "spreadsheet": [], "code": []}, "files": []}


async def text_of(api, problem_id: int, draft: bool = False, user_id: int | None = None) -> list[str]:
    attempts = (await batch(api, [problem_id], user_id=user_id, draft=draft)).get(str(problem_id), [])
    return [attempt["content"]["text"] for attempt in attempts]


def problem_ids(variation_state: dict, level: str = "lvl1", kind: str = "problems") -> list[int]:
    return [p["id"] for p in variation_state["levels"][level][kind]]


async def test_content_edit_is_a_draft_until_published(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("Новое условие"))

    original = f"Условие {problem.id}.1"
    assert await text_of(student, problem.id) == [original]
    assert await text_of(teacher, problem.id) == [original]
    assert await text_of(teacher, problem.id, draft=True) == ["Новое условие"]
    assert await db.fetchval("SELECT content->>'text' FROM problem_variations WHERE id = $1", problem.attempts[0]) == original

    result = await publish_all(teacher, db)
    assert result["applied"] == 1
    assert await text_of(student, problem.id) == ["Новое условие"]


async def test_students_cannot_opt_into_the_draft_view(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("Черновик"))
    attempts = (await batch(student, [problem.id], draft=True))[str(problem.id)]
    assert attempts[0]["content"]["text"] == f"Условие {problem.id}.1"
    assert attempts[0]["hasDraft"] is False


async def test_live_view_flags_drafts_for_the_teacher(content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("Черновик"))
    assert (await batch(teacher, [problem.id]))[str(problem.id)][0]["hasDraft"] is True
    assert (await batch(student, [problem.id]))[str(problem.id)][0]["hasDraft"] is False


async def test_the_draft_view_never_changes_the_answer_that_is_checked(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("x", ["новый"]))
    result = await student.ok("POST", f"/api/problems/{problem.id}/submit",
                              json={"attempt_position": 1, "answer": ["новый"]})
    assert result["isCorrect"] == 2


async def test_two_edits_squash_into_one_draft(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    url = f"/api/problems/variations/{problem.attempts[0]}/content"
    await teacher.ok("PUT", url, json=edit("Первая правка"))
    await teacher.ok("PUT", url, json=edit("Вторая правка"))
    drafts = await content.drafts()
    assert len(drafts) == 1
    assert drafts[0]["payload"]["content"]["text"] == "Вторая правка"


async def test_an_edit_equal_to_live_creates_no_draft(db, content, teacher):
    problem = (await content.variation()).problem(1, 1)
    live = {**attempt_content(problem.answers[0], f"Условие {problem.id}.1"), "files": []}
    await db.execute("UPDATE problem_variations SET content = $2 WHERE id = $1", problem.attempts[0], live)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=live)
    assert await content.drafts() == []


async def test_saving_an_unchanged_legacy_problem_creates_no_draft(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    live = attempt_content(problem.answers[0], f"Условие {problem.id}.1")
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json={**live, "files": []})
    assert await content.drafts() == []


async def test_saving_the_same_draft_again_changes_nothing(db, content, teacher):
    problem = (await content.variation()).problem(1, 1)
    url = f"/api/problems/variations/{problem.attempts[0]}/content"
    assert (await teacher.ok("PUT", url, json=edit("Черновик")))["staged"] is True
    before = await db.fetchval("SELECT updated_at FROM content_revisions WHERE state = 'draft'")
    assert (await teacher.ok("PUT", url, json=edit("Черновик")))["staged"] is False
    assert await db.fetchval("SELECT updated_at FROM content_revisions WHERE state = 'draft'") == before


async def test_editing_back_to_live_discards_the_draft(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    url = f"/api/problems/variations/{problem.attempts[0]}/content"
    await teacher.ok("PUT", url, json={"text": "Временно"})
    assert len(await content.drafts()) == 1
    await teacher.ok("PUT", url, json={"text": f"Условие {problem.id}.1"})
    assert await content.drafts() == []


async def test_a_partial_save_keeps_the_fields_it_does_not_send(db, content, teacher):
    problem = (await content.variation()).problem(1, 1)
    url = f"/api/problems/variations/{problem.attempts[0]}/content"
    await teacher.ok("PUT", url, json={"text": "Новое условие"})
    await teacher.ok("PUT", url, json={"answer": ["99"]})
    drafts = await content.drafts()
    assert len(drafts) == 1
    staged = drafts[0]["payload"]["content"]
    assert staged["text"] == "Новое условие"
    assert staged["answer"] == ["99"]
    assert staged["solutions"]["code"] == ["print(42)"]


async def test_saving_an_unchanged_exam_task_creates_no_draft(db, content, teacher):
    test_id = (await teacher.ok("POST", "/api/tests/panels/1/tests", json={"title": "Вариант"}))["id"]
    await publish_all(teacher, db)
    stored = {"text": "<p>Условие</p>", "answer": ["012"], "solutions": {"analytical": ["a.png"], "spreadsheet": [], "code": []}}
    await db.execute("UPDATE test_tasks SET content = $2 WHERE test_id = $1 AND task_number = 1", test_id, stored)
    url = f"/api/tests/{test_id}/tasks/1/content"
    assert (await teacher.ok("PUT", url, json={**stored, "files": []}))["staged"] is False
    assert await content.drafts() == []


async def test_pending_count_header_follows_the_teachers_own_edit(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    response = await teacher.put(f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("x"))
    assert response.headers["X-Pending-Changes"] == "1"
    listing = await teacher.ok("GET", "/api/staging/pending")
    assert listing["count"] == 1


async def test_discarding_drafts_resets_the_pending_count_header(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("x"))
    ids = [i for group in (await teacher.ok("GET", "/api/staging/pending"))["groups"] for change in group["changes"] for i in change["ids"]]
    response = await teacher.post("/api/staging/discard", json={"revision_ids": ids})
    assert response.headers["X-Pending-Changes"] == "0"
    assert (await teacher.get("/api/staging/version")).headers["X-Pending-Changes"] == "0"


async def test_publish_bumps_the_content_version(db, content, teacher):
    problem = (await content.variation()).problem(1, 1)
    before = int((await teacher.get("/api/staging/version")).headers["X-Content-Version"])
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("x"))
    result = await publish_all(teacher, db)
    assert result["version"] == before + 1
    assert (await teacher.get("/api/staging/version")).headers["X-Content-Version"] == str(before + 1)


async def test_discard_drops_the_draft_and_keeps_live(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("Отменить"))
    ids = [d["id"] for d in await content.drafts()]
    await teacher.ok("POST", "/api/staging/discard", json={"revision_ids": ids})
    assert await content.drafts() == []
    assert await text_of(teacher, problem.id, draft=True) == [f"Условие {problem.id}.1"]


async def test_new_variation_is_invisible_until_one_publish_reveals_all_of_it(db, teacher, student):
    created = await teacher.ok("POST", "/tasks/5/variations", json={"title": "Новая"})
    assert await my_variation(student, 5, created["position"]) is None

    listing = await teacher.ok("GET", "/api/staging/pending")
    assert listing["count"] == 1
    drafts = await db.fetch("SELECT id, group_key FROM content_revisions WHERE state = 'draft'")
    assert len(drafts) == 7
    assert {row["group_key"] for row in drafts} == {f"new-variation:{created['id']}"}

    await teacher.ok("POST", "/api/staging/publish", json={"revision_ids": [drafts[-1]["id"]]})
    state = await my_variation(student, 5, created["position"])
    assert state is not None
    assert [len(state["levels"][f"lvl{n}"]["problems"]) for n in (1, 2, 3)] == [1, 1, 1]
    hidden = await db.fetchval(
        "SELECT count(*) FROM task_tree WHERE is_hidden AND (id = $1 OR parent_id = $1)", created["id"]
    )
    assert hidden == 0
    assert await db.fetchval("SELECT count(*) FROM problem_variations WHERE is_hidden") == 0


async def test_new_variation_appears_in_the_teachers_draft_tree(teacher, users):
    created = await teacher.ok("POST", "/tasks/5/variations", json={})
    other = await users.create("student", "Маша")
    tree = (await teacher.ok("GET", f"/users/{other['id']}/progress", draft=True))["userProgress"]["tasks"]
    assert str(created["position"]) in tree["5"]["variations"]


async def test_deleting_an_unpublished_variation_leaves_no_ghost_rows(db, teacher):
    created = await teacher.ok("POST", "/tasks/5/variations", json={})
    result = await teacher.ok("DELETE", f"/tasks/variations/{created['id']}")
    assert result["staged"] is False
    assert await db.fetchval("SELECT count(*) FROM content_revisions") == 0
    assert await db.fetchval("SELECT count(*) FROM task_tree WHERE parent_id IS NOT NULL") == 0
    assert (await teacher.ok("GET", "/api/staging/pending"))["count"] == 0


async def test_deleting_a_live_variation_is_staged(db, content, teacher, student):
    variation = await content.variation()
    result = await teacher.ok("DELETE", f"/tasks/variations/{variation.id}")
    assert result["staged"] is True
    assert await my_variation(student, 17, variation.position) is not None
    assert await my_variation(teacher, 17, variation.position) is not None
    assert await my_variation(teacher, 17, variation.position, draft=True) is None
    await publish_all(teacher, db)
    assert await my_variation(student, 17, variation.position) is None
    assert await db.fetchval("SELECT count(*) FROM task_tree WHERE id = $1", variation.id) == 0
    assert await db.fetchval("SELECT count(*) FROM content_revisions WHERE state = 'draft'") == 0


async def test_hiding_is_immediate(db, content, teacher, student):
    variation = await content.variation()
    problem = variation.problem(1, 2)
    before = int((await teacher.get("/api/staging/version")).headers["X-Content-Version"])
    result = await teacher.ok("POST", f"/tasks/nodes/{problem.id}/hidden", json={"is_hidden": True})
    assert result["staged"] is False
    assert problem.id not in problem_ids(await my_variation(student, 17, variation.position))
    after = int((await teacher.get("/api/staging/version")).headers["X-Content-Version"])
    assert after == before + 1


async def test_revealing_is_staged(db, content, teacher, student):
    variation = await content.variation()
    problem = variation.problem(1, 2)
    await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", problem.id)
    result = await teacher.ok("POST", f"/tasks/nodes/{problem.id}/hidden", json={"is_hidden": False})
    assert result["staged"] is True
    assert problem.id not in problem_ids(await my_variation(student, 17, variation.position))
    await publish_all(teacher, db)
    assert problem.id in problem_ids(await my_variation(student, 17, variation.position))


async def test_hiding_again_cancels_a_staged_reveal(db, content, teacher):
    problem = (await content.variation()).problem(1, 2)
    await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", problem.id)
    await teacher.ok("POST", f"/tasks/nodes/{problem.id}/hidden", json={"is_hidden": False})
    assert len(await content.drafts()) == 1
    await teacher.ok("POST", f"/tasks/nodes/{problem.id}/hidden", json={"is_hidden": True})
    assert await content.drafts() == []


async def test_hiding_keeps_other_draft_keys(db, content, teacher):
    problem = (await content.variation()).problem(1, 1)
    attempt = problem.attempts[0]
    await db.execute("UPDATE problem_variations SET is_hidden = true WHERE id = $1", attempt)
    await teacher.ok("PUT", f"/api/problems/variations/{attempt}/content", json=edit("Правка"))
    await teacher.ok("POST", f"/api/problems/variations/{attempt}/hidden", json={"is_hidden": False})
    await teacher.ok("POST", f"/api/problems/variations/{attempt}/hidden", json={"is_hidden": True})
    drafts = await content.drafts()
    assert len(drafts) == 1 and set(drafts[0]["payload"]) == {"content"}


async def test_hiding_an_attempt_is_immediate(db, content, teacher, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    await teacher.ok("POST", f"/api/problems/variations/{problem.attempts[1]}/hidden", json={"is_hidden": True})
    assert [a["id"] for a in (await batch(student, [problem.id]))[str(problem.id)]] == [problem.attempts[0]]


async def test_deleting_a_live_problem_is_staged_and_rewrites_markers_on_publish(db, content, teacher, student):
    variation = await content.variation(levels=((2, 1), (1, 0), (1, 0)))
    first, second = variation.level(1)[:2]
    result = await teacher.ok("DELETE", f"/tasks/nodes/{first.id}")
    assert result["staged"] is True
    assert problem_ids(await my_variation(student, 17, variation.position))[0] == first.id

    draft = await student_variation(teacher, student.id, 17, variation.position, draft=True)
    assert first.id not in problem_ids(draft)

    await publish_all(teacher, db)
    assert await db.fetchval("SELECT count(*) FROM task_tree WHERE id = $1", first.id) == 0
    assert await db.fetchval("SELECT title FROM task_tree WHERE id = $1", second.id) == "lvl1"
    state = await my_variation(student, 17, variation.position)
    assert problem_ids(state) == [second.id]
    assert problem_ids(state, kind="controls") == [variation.controls(1)[0].id]


async def test_deleting_the_only_problem_of_a_level_is_refused(content, teacher):
    variation = await content.variation(levels=((2, 0), (1, 0), (1, 0)))
    response = await teacher.delete(f"/tasks/nodes/{variation.problem(2, 1).id}")
    assert response.status_code == 400
    assert await content.drafts() == []


async def test_inserting_a_problem_is_a_hidden_create_until_published(db, content, teacher, student):
    variation = await content.variation(levels=((1, 0), (1, 0), (1, 0)))
    anchor = variation.problem(1, 1)
    created = await teacher.ok("POST", f"/tasks/nodes/{anchor.id}/insert-problem")
    assert created["problem_id"] not in problem_ids(await my_variation(student, 17, variation.position))
    await publish_all(teacher, db)
    assert problem_ids(await my_variation(student, 17, variation.position)) == [anchor.id, created["problem_id"]]


async def test_inserting_before_a_marker_moves_the_marker(db, content, teacher):
    variation = await content.variation(levels=((1, 0), (1, 0), (1, 0)))
    anchor = variation.problem(2, 1)
    created = await teacher.ok("POST", f"/tasks/nodes/{anchor.id}/insert-problem", params={"before": True})
    titles = dict(await db.fetch("SELECT id, title FROM task_tree WHERE id = ANY($1::int[])",
                                 [anchor.id, created["problem_id"]]))
    assert titles == {created["problem_id"]: "lvl2", anchor.id: ""}


async def test_deleting_an_unpublished_problem_is_immediate(db, content, teacher):
    variation = await content.variation(levels=((1, 0), (1, 0), (1, 0)))
    created = await teacher.ok("POST", f"/tasks/nodes/{variation.problem(1, 1).id}/insert-problem")
    result = await teacher.ok("DELETE", f"/tasks/nodes/{created['problem_id']}")
    assert result["staged"] is False
    assert await db.fetchval("SELECT count(*) FROM task_tree WHERE id = $1", created["problem_id"]) == 0
    assert await db.fetchval("SELECT count(*) FROM content_revisions") == 0


async def test_reordering_is_staged_and_live_order_is_untouched(db, content, teacher, student):
    variation = await content.variation(levels=((3, 0), (1, 0), (1, 0)))
    a, b, c = variation.level(1)
    result = await teacher.ok("POST", f"/tasks/nodes/{c.id}/move", params={"direction": "up"})
    assert result == {"level": 1, "problem": 2}
    assert problem_ids(await my_variation(student, 17, variation.position)) == [a.id, b.id, c.id]
    draft = await student_variation(teacher, student.id, 17, variation.position, draft=True)
    assert problem_ids(draft) == [a.id, c.id, b.id]
    await publish_all(teacher, db)
    assert problem_ids(await my_variation(student, 17, variation.position)) == [a.id, c.id, b.id]


async def test_a_second_move_builds_on_the_first(db, content, teacher, student):
    variation = await content.variation(levels=((3, 0), (1, 0), (1, 0)))
    a, b, c = variation.level(1)
    await teacher.ok("POST", f"/tasks/nodes/{c.id}/move", params={"direction": "up"})
    result = await teacher.ok("POST", f"/tasks/nodes/{c.id}/move", params={"direction": "up"})
    assert result == {"level": 1, "problem": 1}
    await publish_all(teacher, db)
    assert problem_ids(await my_variation(student, 17, variation.position)) == [c.id, a.id, b.id]
    assert await db.fetchval("SELECT title FROM task_tree WHERE id = $1", c.id) == "lvl1"
    assert await db.fetchval("SELECT title FROM task_tree WHERE id = $1", a.id) == ""


async def test_moving_past_the_last_problem_turns_it_into_a_control(db, content, teacher, student):
    variation = await content.variation(levels=((2, 1), (1, 0), (1, 0)))
    a, b = variation.level(1)[:2]
    control = variation.controls(1)[0]
    await teacher.ok("POST", f"/tasks/nodes/{b.id}/move", params={"direction": "down"})
    await publish_all(teacher, db)
    state = await my_variation(student, 17, variation.position)
    assert problem_ids(state) == [a.id]
    assert problem_ids(state, kind="controls") == [b.id, control.id]


async def test_moving_a_problem_into_the_next_level(db, content, teacher, student):
    variation = await content.variation(levels=((2, 0), (1, 0), (1, 0)))
    a, b = variation.level(1)
    await teacher.ok("POST", f"/tasks/nodes/{b.id}/move", params={"direction": "down"})
    result = await teacher.ok("POST", f"/tasks/nodes/{b.id}/move", params={"direction": "down"})
    assert result["level"] == 2
    await publish_all(teacher, db)
    state = await my_variation(student, 17, variation.position)
    assert problem_ids(state) == [a.id]
    assert problem_ids(state, "lvl2") == [b.id, variation.problem(2, 1).id]


async def test_a_move_that_empties_a_level_is_refused(content, teacher):
    variation = await content.variation(levels=((1, 0), (1, 0), (1, 0)))
    response = await teacher.post(f"/tasks/nodes/{variation.problem(1, 1).id}/move", params={"direction": "down"})
    assert response.status_code == 400
    assert await content.drafts() == []


async def test_a_level_cannot_start_with_a_control(content, teacher):
    variation = await content.variation(levels=((1, 1), (1, 0), (1, 0)))
    response = await teacher.post(f"/tasks/nodes/{variation.problem(1, 1).id}/move", params={"direction": "down"})
    assert response.status_code == 400


async def test_moving_off_either_end_is_refused(content, teacher):
    variation = await content.variation(levels=((2, 0), (1, 0), (2, 0)))
    assert (await teacher.post(f"/tasks/nodes/{variation.problem(1, 1).id}/move", params={"direction": "up"})).status_code == 400
    last = variation.level(3)[-1]
    await teacher.ok("POST", f"/tasks/nodes/{last.id}/move", params={"direction": "down"})
    assert (await teacher.post(f"/tasks/nodes/{last.id}/move", params={"direction": "down"})).status_code == 400


async def test_publishing_a_reorder_remaps_homework(db, content, teacher, student):
    variation = await content.variation(levels=((3, 0), (1, 0), (1, 0)))
    c = variation.problem(1, 3)
    lesson = await db.fetchval("INSERT INTO lessons (student_id, position) VALUES ($1, 1) RETURNING id", student.id)
    await db.execute(
        "INSERT INTO lesson_tasks (lesson_id, task, variation, level, problem, position) VALUES ($1, 17, $2, 1, 3, 1)",
        lesson, variation.position,
    )
    await teacher.ok("POST", f"/tasks/nodes/{c.id}/move", params={"direction": "up"})
    assert await db.fetchval("SELECT problem FROM lesson_tasks") == 3
    await publish_all(teacher, db)
    assert await db.fetchval("SELECT problem FROM lesson_tasks") == 2


async def test_new_attempt_is_a_hidden_create(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    created = await teacher.ok("POST", f"/api/problems/{problem.id}/attempts")
    assert created["position"] == 2
    assert len((await batch(student, [problem.id]))[str(problem.id)]) == 1
    await publish_all(teacher, db)
    assert len((await batch(student, [problem.id]))[str(problem.id)]) == 2


async def test_the_last_attempt_cannot_be_deleted(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    response = await teacher.delete(f"/api/problems/variations/{problem.attempts[0]}")
    assert response.status_code == 400


async def test_deleting_an_attempt_is_staged(db, content, teacher, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    await teacher.ok("DELETE", f"/api/problems/variations/{problem.attempts[0]}")
    assert len((await batch(student, [problem.id]))[str(problem.id)]) == 2
    await publish_all(teacher, db)
    remaining = (await batch(student, [problem.id]))[str(problem.id)]
    assert [a["id"] for a in remaining] == [problem.attempts[1]]
    assert await db.fetchval("SELECT position FROM problem_variations WHERE id = $1", problem.attempts[1]) == 1


async def test_moving_attempts_is_staged(db, content, teacher, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    await teacher.ok("POST", f"/api/problems/variations/{problem.attempts[1]}/move", params={"direction": "up"})
    assert [a["id"] for a in (await batch(student, [problem.id]))[str(problem.id)]] == problem.attempts
    await publish_all(teacher, db)
    assert [a["id"] for a in (await batch(student, [problem.id]))[str(problem.id)]] == problem.attempts[::-1]


async def test_renaming_a_task_updates_card_and_tree_together_on_publish(db, content, teacher, student):
    await content.variation(task=17)
    await teacher.ok("PUT", "/api/task-groups/tasks/17/title", json={"title": "Новое имя"})
    cards = {c["id"]: c["title"] for g in (await student.ok("GET", "/api/task-groups"))["groups"] for c in g["tasks"]}
    assert cards["17"] == "Пары/тройки чисел в файле"
    await publish_all(teacher, db)
    cards = {c["id"]: c["title"] for g in (await student.ok("GET", "/api/task-groups"))["groups"] for c in g["tasks"]}
    assert cards["17"] == "Новое имя"
    assert await db.fetchval("SELECT title FROM task_tree WHERE parent_id IS NULL AND position = 17") == "Новое имя"


async def test_renaming_the_merged_card_renames_its_stored_position(db, content, teacher):
    await content.variation(task=19)
    await teacher.ok("PUT", "/api/task-groups/tasks/19-21/title", json={"title": "Игры"})
    await publish_all(teacher, db)
    assert await db.fetchval("SELECT title FROM task_tree WHERE parent_id IS NULL AND position = 19") == "Игры"


async def test_answer_counts_are_staged(db, teacher, student):
    await teacher.ok("PUT", "/api/answer-counts", json={"counts": {"25": 14}})
    assert (await student.ok("GET", "/api/answer-counts"))["counts"]["25"] == 28
    assert (await teacher.ok("GET", "/api/answer-counts", draft=True))["counts"]["25"] == 14
    await publish_all(teacher, db)
    assert (await student.ok("GET", "/api/answer-counts"))["counts"]["25"] == 14


async def test_setting_an_answer_count_back_discards_its_draft(teacher, content):
    await teacher.ok("PUT", "/api/answer-counts", json={"counts": {"25": 14}})
    await teacher.ok("PUT", "/api/answer-counts", json={"counts": {"25": 28}})
    assert await content.drafts() == []


async def test_invalid_answer_counts_are_refused(teacher):
    for counts in ({"25": 3}, {"25": 0}, {"25": 102}, {"28": 1}):
        assert (await teacher.put("/api/answer-counts", json={"counts": counts})).status_code == 400


async def test_score_conversion_is_staged_and_rescores_on_publish(db, teacher, student):
    table = await teacher.ok("PUT", "/api/score-conversion", json={"values": {"1": 10, "2": 15}})
    assert table["values"][:3] == [0, 10, 15] and table["drafts"] == [1, 2]
    assert (await student.ok("GET", "/api/score-conversion"))["values"][:3] == [0, 7, 14]
    assert (await student.ok("GET", "/api/score-conversion"))["drafts"] == []
    await publish_all(teacher, db)
    assert (await student.ok("GET", "/api/score-conversion"))["values"][:3] == [0, 10, 15]
    from app.scoring import _convert_score
    assert _convert_score(1.5) == 12.5


async def test_score_conversion_must_not_decrease(teacher, content):
    for values in ({"1": 30}, {"0": -1}, {"29": 101}, {"30": 100}):
        assert (await teacher.put("/api/score-conversion", json={"values": values})).status_code == 400
    assert await content.drafts() == []


async def test_score_conversion_changes_publish_together(db, teacher, content):
    await teacher.ok("PUT", "/api/score-conversion", json={"values": {"5": 35, "6": 41}})
    drafts = await content.drafts()
    assert len(drafts) == 2 and len({d["group_key"] for d in drafts}) == 1


def later(hours: int = 1) -> str:
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


async def test_scheduling_moves_drafts_out_of_the_pool(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("По расписанию"))
    ids = [d["id"] for d in await content.drafts()]
    await teacher.ok("POST", "/api/staging/schedule", json={"revision_ids": ids, "at": later()})
    assert await content.drafts() == []
    assert (await teacher.ok("GET", "/api/staging/pending"))["count"] == 0
    assert await text_of(teacher, problem.id, draft=True) == ["По расписанию"]
    assert await text_of(student, problem.id) == [f"Условие {problem.id}.1"]


async def test_students_see_only_when_the_next_publish_is(content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    assert (await student.ok("GET", "/api/staging/upcoming")) == {"at": None}
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("x"))
    ids = [d["id"] for d in await content.drafts()]
    at = later(5)
    await teacher.ok("POST", "/api/staging/schedule", json={"revision_ids": ids, "at": at})
    upcoming = await student.ok("GET", "/api/staging/upcoming")
    assert set(upcoming) == {"at"}
    assert datetime.fromisoformat(upcoming["at"]) == datetime.fromisoformat(at)


async def test_an_edit_after_scheduling_is_a_new_draft(content, teacher, db):
    problem = (await content.variation()).problem(1, 1)
    url = f"/api/problems/variations/{problem.attempts[0]}/content"
    await teacher.ok("PUT", url, json=edit("Запланировано"))
    ids = [d["id"] for d in await content.drafts()]
    await teacher.ok("POST", "/api/staging/schedule", json={"revision_ids": ids, "at": later()})
    await teacher.ok("PUT", url, json=edit("Позже"))
    drafts = await content.drafts()
    assert len(drafts) == 1 and drafts[0]["payload"]["content"]["text"] == "Позже"
    assert await db.fetchval("SELECT count(*) FROM content_revisions WHERE state = 'scheduled'") == 1


async def test_cancelling_a_schedule_returns_the_drafts(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("x"))
    ids = [d["id"] for d in await content.drafts()]
    scheduled = await teacher.ok("POST", "/api/staging/schedule", json={"revision_ids": ids, "at": later()})
    await teacher.ok("DELETE", f"/api/staging/scheduled/{scheduled['changesetId']}")
    assert [d["id"] for d in await content.drafts()] == ids
    assert (await teacher.delete(f"/api/staging/scheduled/{scheduled['changesetId']}")).status_code == 404


async def test_scheduling_in_the_past_is_refused(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("x"))
    ids = [d["id"] for d in await content.drafts()]
    response = await teacher.post("/api/staging/schedule", json={"revision_ids": ids, "at": later(-1)})
    assert response.status_code == 400


async def test_the_scheduler_publishes_what_is_due(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json=edit("В срок"))
    ids = [d["id"] for d in await content.drafts()]
    scheduled = await teacher.ok("POST", "/api/staging/schedule", json={"revision_ids": ids, "at": later()})
    await _publish_due(db)
    assert await text_of(student, problem.id) == [f"Условие {problem.id}.1"]
    await db.execute("UPDATE content_changesets SET scheduled_at = now() - interval '1 minute' WHERE id = $1",
                     scheduled["changesetId"])
    await _publish_due(db)
    assert await text_of(student, problem.id) == ["В срок"]
    assert await db.fetchval("SELECT status FROM content_changesets WHERE id = $1", scheduled["changesetId"]) == "published"
    assert (await student.ok("GET", "/api/staging/upcoming")) == {"at": None}


async def test_scoring_ignores_drafts(db, content, teacher, student):
    variation = await content.variation(levels=((1, 0), (1, 0), (1, 0)))
    problem = variation.problem(1, 1)
    await student.ok("POST", f"/api/problems/{problem.id}/submit", json={"attempt_position": 1, "answer": problem.answers[0]})
    await teacher.ok("POST", f"/tasks/nodes/{problem.id}/insert-problem")
    entries = (await student.ok("GET", "/users/leaderboard"))["leaderboard"]
    mine = next(row for row in entries if row["id"] == student.id)
    assert abs(mine["primaryScore"] - 0.4) < 1e-9


async def test_only_a_request_that_stages_a_draft_says_so(content, teacher):
    problem = (await content.variation()).problem(1, 1)
    url = f"/api/problems/variations/{problem.attempts[0]}/content"
    staged = await teacher.put(url, json={"text": "Правка"})
    assert staged.headers.get("X-Draft-Staged") == "1"
    again = await teacher.put(url, json={"text": "Правка"})
    assert "X-Draft-Staged" not in again.headers
    hidden = await teacher.post(f"/tasks/nodes/{problem.id}/hidden", json={"is_hidden": True})
    assert "X-Draft-Staged" not in hidden.headers
    revealed = await teacher.post(f"/tasks/nodes/{problem.id}/hidden", json={"is_hidden": False})
    assert revealed.headers.get("X-Draft-Staged") == "1"


async def test_saving_solution_pages_keeps_images_whose_names_have_spaces(db, content, teacher):
    from urllib.parse import quote

    from .conftest import UPLOADS_DIR

    folder = UPLOADS_DIR / "correct-solutions" / "analytical"
    folder.mkdir(parents=True, exist_ok=True)
    kept = ["01_алгоритм решения.png", "photo_2026-08-25_21-27-24 (2).jpg", "Нир (2) Image[16].jpg"]
    for name in [*kept, "dropped.png"]:
        (folder / name).write_bytes(b"image")
    problem = (await content.variation()).problem(1, 1)
    live = {
        **attempt_content(problem.answers[0], f"Условие {problem.id}.1"),
        "solutions": {"analytical": [*kept, "dropped.png"], "spreadsheet": [], "code": []},
    }
    await db.execute("UPDATE problem_variations SET content = $2 WHERE id = $1", problem.attempts[0], live)

    base = "http://site/backend/uploads/correct-solutions/analytical/"
    pages = [
        {"html": f'<img src="{base}{kept[0]}" />'},
        {"html": f'<img src="{base}{kept[1]}">'},
        {"html": f'<img src="{base}{quote(kept[2])}">'},
    ]
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/solutions", json={"analytical": pages})
    assert [name for name in kept if not (folder / name).exists()] == []
    assert not (folder / "dropped.png").exists()


async def test_renaming_a_variation_is_staged_until_published(db, content, teacher, student):
    variation = await content.variation()
    url = f"/tasks/variations/{variation.id}/title"
    assert (await teacher.ok("PUT", url, json={"title": "  Длины   дорог 2 "}))["title"] == "Длины дорог 2"
    assert (await my_variation(student, variation.task, variation.position))["title"] != "Длины дорог 2"
    assert (await student_variation(teacher, student.id, variation.task, variation.position, draft=True))["title"] == "Длины дорог 2"
    await publish_all(teacher, db)
    assert (await my_variation(student, variation.task, variation.position))["title"] == "Длины дорог 2"


async def test_a_variation_name_must_be_given_and_belong_to_a_variation(content, teacher, student):
    variation = await content.variation()
    url = f"/tasks/variations/{variation.id}/title"
    assert (await teacher.put(url, json={"title": "   "})).status_code == 400
    assert (await teacher.put(url, json={"title": "я" * 101})).status_code == 400
    assert (await teacher.put(f"/tasks/variations/{variation.problem(1, 1).id}/title", json={"title": "x"})).status_code == 404
    assert (await student.put(url, json={"title": "x"})).status_code == 403
