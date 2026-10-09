from .conftest import UPLOADS_DIR
from .helpers import WRONG, batch, publish_all, submit
from .test_security import place

BASE = "http://localhost/backend/uploads/correct-solutions/analytical/"


def solutions_url(problem) -> str:
    return f"/api/problems/variations/{problem.attempts[0]}/solutions"


async def shown(api, problem, user_id: int | None = None, draft: bool = False) -> dict:
    attempt = (await batch(api, [problem.id], user_id, draft=draft))[str(problem.id)][0]
    return {kind: value["content"] for kind, value in attempt["content"]["correctSolutions"].items()}


async def live_solutions(db, problem) -> dict:
    return (await db.fetchval("SELECT content FROM problem_variations WHERE id = $1", problem.attempts[0]))["solutions"]


async def test_solutions_are_saved_live_without_a_draft(db, content, teacher):
    problem = (await content.variation()).problem(1, 1)
    version = await db.fetchval("SELECT version FROM content_version")
    saved = await teacher.ok("PUT", solutions_url(problem), json={"code": ["print(1)", ""]})
    assert saved["solutions"]["code"] == ["print(1)", ""]
    assert (await live_solutions(db, problem))["code"] == ["print(1)", ""]
    assert await content.drafts() == []
    assert await db.fetchval("SELECT version FROM content_version") == version + 1


async def test_a_partial_save_keeps_the_other_kinds(db, content, teacher):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", solutions_url(problem), json={"spreadsheet": [{"name": "t.xlsx", "hidden": True}]})
    assert await live_solutions(db, problem) == {
        "code": ["print(42)"], "analytical": [], "spreadsheet": [{"name": "t.xlsx", "hidden": True}],
    }


async def test_students_get_only_written_code_and_unhidden_files(db, content, teacher, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    await teacher.ok("PUT", solutions_url(problem), json={
        "code": ["print(1)", "  \n", ""],
        "analytical": [{"html": "<p>Видно</p>"}, {"html": "<p>Скрыто</p>", "hidden": True}, "legacy.png"],
        "spreadsheet": [{"name": "a.xlsx", "hidden": True}, {"name": "b.xlsx"}, "c.xlsx"],
    })
    await submit(student, problem, 1, WRONG)
    assert await shown(student, problem) == {
        "code": ["print(1)"],
        "analytical": [{"html": "<p>Видно</p>", "hidden": False}, "legacy.png"],
        "spreadsheet": [{"name": "b.xlsx", "hidden": False}, "c.xlsx"],
    }
    teacher_view = await shown(teacher, problem, student.id)
    assert len(teacher_view["code"]) == 3 and len(teacher_view["analytical"]) == 3 and len(teacher_view["spreadsheet"]) == 3


async def test_the_answer_reveal_filters_hidden_solutions_too(content, teacher, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    await teacher.ok("PUT", solutions_url(problem), json={"code": [""], "analytical": [{"html": "<p>x</p>", "hidden": True}]})
    revealed = (await submit(student, problem, 1, WRONG))["solutions"]
    assert revealed["code"] == {"len": 0, "content": []}
    assert revealed["analytical"] == {"len": 0, "content": []}


async def test_a_pending_condition_draft_takes_the_new_solutions(db, content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    await teacher.ok("PUT", f"/api/problems/variations/{problem.attempts[0]}/content", json={"text": "Новое условие"})
    await teacher.ok("PUT", solutions_url(problem), json={"code": ["print(2)"]})
    assert (await shown(teacher, problem, draft=True))["code"] == ["print(2)"]
    await publish_all(teacher, db)
    stored = await db.fetchval("SELECT content FROM problem_variations WHERE id = $1", problem.attempts[0])
    assert stored["text"] == "Новое условие" and stored["solutions"]["code"] == ["print(2)"]


async def test_the_condition_route_never_stages_solutions(db, content, teacher):
    problem = (await content.variation()).problem(1, 1)
    url = f"/api/problems/variations/{problem.attempts[0]}/content"
    await teacher.ok("PUT", url, json={"text": "Другое", "solutions": {"analytical": [], "spreadsheet": [], "code": ["взлом"]}})
    await publish_all(teacher, db)
    assert (await live_solutions(db, problem))["code"] == ["print(42)"]


async def test_a_hidden_page_keeps_its_image_closed(db, content, teacher, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    place("correct-solutions", "analytical", "разбор.png")
    page = {"html": f'<img src="{BASE}разбор.png">', "hidden": True}
    await teacher.ok("PUT", solutions_url(problem), json={"analytical": [page]})
    await submit(student, problem, 1, WRONG)
    url = "/uploads/correct-solutions/analytical/разбор.png"
    assert (await student.get(url)).status_code == 404
    await teacher.ok("PUT", solutions_url(problem), json={"analytical": [{**page, "hidden": False}]})
    assert (await student.get(url)).status_code == 200


async def test_a_hidden_spreadsheet_stays_closed(content, teacher, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    place("correct-solutions", "spreadsheet", "t.xlsx")
    await teacher.ok("PUT", solutions_url(problem), json={"spreadsheet": [{"name": "t.xlsx", "hidden": True}]})
    await submit(student, problem, 1, WRONG)
    url = "/uploads/correct-solutions/spreadsheet/t.xlsx"
    assert (await student.get(url)).status_code == 404
    await teacher.ok("PUT", solutions_url(problem), json={"spreadsheet": [{"name": "t.xlsx", "hidden": False}]})
    assert (await student.get(url)).status_code == 200


async def test_dropped_files_are_deleted_unless_still_used(db, content, teacher):
    folder = UPLOADS_DIR / "correct-solutions"
    for name in ("кадр 1.png", "схема.png", "черновой.png"):
        place("correct-solutions", "analytical", name)
    place("correct-solutions", "spreadsheet", "t.xlsx")
    problem = (await content.variation()).problem(1, 1)
    await db.execute(
        "UPDATE problem_variations SET content = jsonb_set(content, '{text}', to_jsonb($2::text)) WHERE id = $1",
        problem.attempts[0], f'<img src="{BASE}схема.png">',
    )
    await teacher.ok("PUT", solutions_url(problem), json={
        "analytical": [{"html": f'<img src="{BASE}кадр 1.png">'}, {"html": f'<img src="{BASE}схема.png">'}],
        "spreadsheet": ["t.xlsx"],
    })
    await teacher.ok("PUT", solutions_url(problem), json={
        "analytical": [], "spreadsheet": [], "session_uploads": {"analytical": ["черновой.png"]},
    })
    assert not (folder / "analytical" / "кадр 1.png").exists()
    assert not (folder / "analytical" / "черновой.png").exists()
    assert not (folder / "spreadsheet" / "t.xlsx").exists()
    assert (folder / "analytical" / "схема.png").exists()


async def test_bad_items_are_refused(content, teacher, student):
    problem = (await content.variation()).problem(1, 1)
    assert (await teacher.put(solutions_url(problem), json={"spreadsheet": [{"name": ""}]})).status_code == 400
    assert (await teacher.put(solutions_url(problem), json={"analytical": [{"hidden": True}]})).status_code == 422
    assert (await teacher.put(solutions_url(problem), json={"code": [1]})).status_code == 422
    assert (await student.put(solutions_url(problem), json={"code": ["x"]})).status_code == 403
    assert (await teacher.put("/api/problems/variations/999999/solutions", json={"code": []})).status_code == 404
