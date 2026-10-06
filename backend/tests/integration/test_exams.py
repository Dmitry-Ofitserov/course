import base64
import json

import pytest

from app import kompege

from .conftest import UPLOADS_DIR
from .helpers import publish_all


async def make_test(teacher, db, title: str = "Вариант 1", answers: dict | None = None, publish: bool = True) -> int:
    test_id = (await teacher.ok("POST", "/api/tests/panels/1/tests", json={"title": title}))["id"]
    for number, answer in (answers or {}).items():
        await db.execute(
            "UPDATE test_tasks SET content = jsonb_set(content, '{answer}', $3) WHERE test_id = $1 AND task_number = $2",
            test_id, number, answer,
        )
    if publish:
        await publish_all(teacher, db)
    return test_id


async def answer(api, test_id: int, number: int, values: list, student_id: int | None = None):
    params = {"student_id": student_id} if student_id else None
    return await api.post(f"/api/tests/{test_id}/tasks/{number}/answer", json={"answer": values}, params=params)


async def test_a_new_test_has_27_tasks_and_is_hidden_until_published(db, teacher, student):
    test_id = await make_test(teacher, db, publish=False)
    assert await db.fetchval("SELECT count(*) FROM test_tasks WHERE test_id = $1", test_id) == 27
    assert (await student.get(f"/api/tests/{test_id}/solve")).status_code == 404
    assert (await student.get(f"/api/tests/{test_id}/results")).status_code == 404
    await publish_all(teacher, db)
    assert (await student.get(f"/api/tests/{test_id}/solve")).status_code == 200


async def test_correct_answers_are_revealed_only_after_submitting(db, teacher, student):
    test_id = await make_test(teacher, db, answers={1: ["5"]})
    solve = await student.ok("GET", f"/api/tests/{test_id}/solve")
    assert "correctAnswer" not in solve["tasks"][0]
    await student.ok("POST", f"/api/tests/{test_id}/submit")
    solve = await student.ok("GET", f"/api/tests/{test_id}/solve")
    assert solve["submitted"] is True and solve["tasks"][0]["correctAnswer"] == ["5"]


async def test_results_do_not_leak_answers_before_submitting(db, teacher, student):
    test_id = await make_test(teacher, db, answers={1: ["секрет"]})
    response = await student.get(f"/api/tests/{test_id}/results")
    leaked = response.status_code == 200 and "секрет" in response.text
    assert not leaked


async def test_answers_are_saved_and_counted(db, teacher, student):
    test_id = await make_test(teacher, db)
    (await answer(student, test_id, 3, ["42"])).raise_for_status()
    (await answer(student, test_id, 4, ["  "])).raise_for_status()
    solve = await student.ok("GET", f"/api/tests/{test_id}/solve")
    assert solve["answeredCount"] == 1
    assert solve["tasks"][2]["answer"] == ["42"]


async def test_a_submitted_test_is_locked_for_the_student_but_not_the_teacher(db, teacher, student):
    test_id = await make_test(teacher, db)
    await student.ok("POST", f"/api/tests/{test_id}/submit")
    assert (await answer(student, test_id, 1, ["1"])).status_code == 409
    assert (await answer(teacher, test_id, 1, ["1"], student_id=student.id)).status_code == 200


async def test_reopening_unlocks_the_test(db, teacher, student):
    test_id = await make_test(teacher, db)
    await student.ok("POST", f"/api/tests/{test_id}/submit")
    await teacher.ok("DELETE", f"/api/tests/{test_id}/submission", params={"student_id": student.id})
    assert (await answer(student, test_id, 1, ["1"])).status_code == 200


async def test_teachers_do_not_submit_tests_for_themselves(db, teacher):
    test_id = await make_test(teacher, db)
    assert (await teacher.post(f"/api/tests/{test_id}/submit")).status_code == 403


async def test_scoring_gives_two_points_for_26_and_27(db, teacher, student):
    test_id = await make_test(teacher, db, answers={1: ["abc"], 2: ["7"], 26: ["1", "2"], 27: ["3", "4"]})
    for number, values in ((1, [" ABC "]), (2, ["8"]), (26, ["1", "2"]), (27, ["3"])):
        await answer(student, test_id, number, values)
    await student.ok("POST", f"/api/tests/{test_id}/submit")
    results = await student.ok("GET", f"/api/tests/{test_id}/results")
    points = {t["taskNumber"]: t["points"] for t in results["tasks"] if t["points"]}
    assert points == {1: 1, 26: 2}
    assert (results["primaryScore"], results["maxPrimary"]) == (3, 29)
    mine = await student.ok("GET", "/api/tests/my-results")
    assert [(r["testId"], r["primaryScore"]) for r in mine["results"]] == [(test_id, 3)]


async def test_scoring_ignores_draft_answer_keys(db, teacher, student):
    test_id = await make_test(teacher, db, answers={1: ["старый"]})
    await answer(student, test_id, 1, ["новый"])
    await teacher.ok("PUT", f"/api/tests/{test_id}/tasks/1/content",
                     json={"text": "", "answer": ["новый"], "solutions": {}, "files": []})
    await student.ok("POST", f"/api/tests/{test_id}/submit")
    assert (await student.ok("GET", f"/api/tests/{test_id}/results"))["primaryScore"] == 0
    await publish_all(teacher, db)
    assert (await student.ok("GET", f"/api/tests/{test_id}/results"))["primaryScore"] == 1


async def test_the_board_hides_unpublished_tests_from_students(db, teacher, student):
    visible = await make_test(teacher, db, "Опубликован")
    hidden = await make_test(teacher, db, "Черновик", publish=False)
    board = await student.ok("GET", "/api/tests/board")
    ids = {t["id"] for panel in board["panels"] for t in panel["tests"]}
    assert visible in ids and hidden not in ids


class FakeKompege:
    PNG = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    )

    def __init__(self):
        self.tasks = [
            {"number": 1, "text": r"<p>Найдите \(x\)</p><script>alert(1)</script>" + '<img src="/img/a.png">', "key": "007"},
            {"number": 110, "text": "<p>Старое задание</p>", "key": "1"},
            {"number": 27, "text": "<p>Файлы</p>", "key": "10 20\\n30 40",
             "files": [{"url": "/files/27.txt", "name": "27_A.txt"}, {"url": "/files/x.exe", "name": "x.exe"}]},
            {"number": 27, "text": "<p>Альтернатива</p>", "key": "1 2"},
        ]

    async def fetch(self, url: str, limit=None) -> bytes:
        if url.endswith("/api/v1/variant/kim/25001"):
            return json.dumps({"description": "Демо", "tasks": self.tasks}).encode()
        if url.endswith("/img/a.png"):
            return self.PNG
        if url.endswith("/files/27.txt"):
            return b"1 2 3"
        raise kompege.KompegeError("нет в фейке", 404)


@pytest.fixture
def fake_kompege(monkeypatch) -> FakeKompege:
    fake = FakeKompege()
    monkeypatch.setattr(kompege, "fetch", fake.fetch)
    return fake


class TestKompegeImport:
    async def test_preview_drops_retired_tasks_and_suggests_numbers(self, fake_kompege, teacher):
        preview = await teacher.ok("GET", "/api/tests/import/kompege/variant", params={"source": "kompege.ru/variant?kim=25001"})
        assert [t["kompegeNumber"] for t in preview["tasks"]] == [1, 27, 27]
        assert [t["number"] for t in preview["tasks"]] == [1, 27, 27]
        assert preview["tasks"][0]["answer"] == ["007"]

    async def test_import_stores_sanitized_content_and_copies_files(self, db, fake_kompege, teacher):
        result = await teacher.ok("POST", "/api/tests/import/kompege", json={
            "kim": 25001, "title": "Демо", "numbers": [1, 27, None], "api_base": "http://api.test", "panel_id": 1,
        })
        rows = {r["task_number"]: r["content"] for r in await db.fetch(
            "SELECT task_number, content FROM test_tasks WHERE test_id = $1", result["id"])}
        first = rows[1]
        assert "<script>" not in first["text"] and "$x$" in first["text"]
        assert "http://api.test/uploads/test-files/" in first["text"]
        assert first["answer"] == ["007"]
        assert rows[27]["answer"] == ["10", "20", "30", "40"]
        assert [f["name"] for f in rows[27]["files"]] == ["27_A.txt"]
        assert (UPLOADS_DIR / "test-files" / rows[27]["files"][0]["filename"]).read_bytes() == b"1 2 3"
        assert rows[2]["text"] == ""
        assert any("x.exe" in w for w in result["warnings"])
        assert await db.fetchrow("SELECT is_hidden, source FROM tests WHERE id = $1", result["id"]) == (True, "kompege:25001")

    async def test_a_second_import_is_refused(self, db, fake_kompege, teacher):
        body = {"kim": 25001, "title": "Демо", "numbers": [1, None, None], "api_base": "http://api.test", "panel_id": 1}
        await teacher.ok("POST", "/api/tests/import/kompege", json=body)
        assert (await teacher.post("/api/tests/import/kompege", json=body)).status_code == 409

    @pytest.mark.parametrize("numbers, status", [([None, None, None], 400), ([28, None, None], 400), ([1], 409)])
    async def test_bad_numbering_is_refused(self, db, fake_kompege, teacher, numbers, status):
        response = await teacher.post("/api/tests/import/kompege", json={
            "kim": 25001, "title": "Демо", "numbers": numbers, "api_base": "http://api.test", "panel_id": 1,
        })
        assert response.status_code == status
        assert await db.fetchval("SELECT count(*) FROM tests") == 0

    async def test_the_api_base_must_be_a_plain_url(self, fake_kompege, teacher):
        response = await teacher.post("/api/tests/import/kompege", json={
            "kim": 25001, "title": "Демо", "numbers": [1, None, None], "api_base": "javascript:alert(1)", "panel_id": 1,
        })
        assert response.status_code == 400

    async def test_import_into_a_new_panel(self, db, fake_kompege, teacher):
        result = await teacher.ok("POST", "/api/tests/import/kompege", json={
            "kim": 25001, "title": "Демо", "numbers": [1, None, None], "api_base": "http://api.test",
            "new_panel": {"title": "kompege", "zone": "custom"},
        })
        assert await db.fetchrow("SELECT title, zone FROM test_panels WHERE id = $1", result["panelId"]) == ("kompege", "custom")

    async def test_copies_of_one_task_become_neighbouring_slots_sharing_its_points(self, db, fake_kompege, teacher, student):
        result = await teacher.ok("POST", "/api/tests/import/kompege", json={
            "kim": 25001, "title": "Демо", "numbers": [1, 27, 27], "api_base": "http://api.test", "panel_id": 1,
        })
        test_id = result["id"]
        await publish_all(teacher, db)
        solve = await student.ok("GET", f"/api/tests/{test_id}/solve")
        assert solve["total"] == 28
        assert [(t["taskNumber"], t["examNumber"]) for t in solve["tasks"][-3:]] == [(26, 26), (27, 27), (28, 27)]
        await answer(student, test_id, 27, ["10", "20", "30", "40"])
        await answer(student, test_id, 28, ["9", "9"])
        await student.ok("POST", f"/api/tests/{test_id}/submit")
        results = await student.ok("GET", f"/api/tests/{test_id}/results")
        copies = [(t["examNumber"], t["maxPoints"], t["points"]) for t in results["tasks"] if t["examNumber"] == 27]
        assert copies == [(27, 1, 1), (27, 1, 0)]
        assert (results["primaryScore"], results["maxPrimary"]) == (1, 29)
        assert (await student.ok("GET", "/api/tests/my-results"))["results"][0]["primaryScore"] == 1
