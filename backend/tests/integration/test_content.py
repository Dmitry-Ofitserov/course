import pytest

from .helpers import publish_all


async def slides(api, draft: bool = False) -> list[dict]:
    return (await api.ok("GET", "/api/theory/slides", draft=draft))["slides"]


async def new_slide(teacher, task_id: int = 5, **kw) -> int:
    return (await teacher.ok("POST", "/api/theory/slides", json={"task_id": task_id, **kw}))["id"]


class TestSlides:
    async def test_a_new_slide_is_hidden_until_published(self, db, teacher, student):
        slide = await new_slide(teacher)
        await teacher.ok("PUT", f"/api/theory/slides/{slide}", json={"text": "Теория"})
        assert await slides(student) == []
        assert [s["content"]["text"] for s in await slides(teacher, draft=True)] == ["Теория"]
        await publish_all(teacher, db)
        assert [s["content"]["text"] for s in await slides(student)] == ["Теория"]

    async def test_inserting_beside_a_neighbour_splices_the_order(self, db, teacher, student):
        a = await new_slide(teacher)
        b = await new_slide(teacher)
        await publish_all(teacher, db)
        middle = await new_slide(teacher, neighbor_id=a, side="right")
        first = await new_slide(teacher, neighbor_id=a, side="left")
        assert [s["id"] for s in await slides(student)] == [a, b]
        await publish_all(teacher, db)
        assert [s["id"] for s in await slides(student)] == [first, a, middle, b]

    async def test_moving_is_staged_and_builds_on_the_draft_order(self, db, teacher, student):
        a, b, c = [await new_slide(teacher) for _ in range(3)]
        await publish_all(teacher, db)
        await teacher.ok("POST", f"/api/theory/slides/{c}/move", params={"direction": "up"})
        await teacher.ok("POST", f"/api/theory/slides/{c}/move", params={"direction": "up"})
        assert [s["id"] for s in await slides(student)] == [a, b, c]
        assert [s["id"] for s in await slides(teacher, draft=True)] == [c, a, b]
        await publish_all(teacher, db)
        assert [s["id"] for s in await slides(student)] == [c, a, b]

    async def test_deleting_a_live_slide_is_staged(self, db, teacher, student):
        slide = await new_slide(teacher)
        await publish_all(teacher, db)
        assert (await teacher.ok("DELETE", f"/api/theory/slides/{slide}"))["staged"] is True
        assert len(await slides(student)) == 1
        assert await slides(teacher, draft=True) == []
        await publish_all(teacher, db)
        assert await slides(student) == []

    async def test_hide_is_immediate_reveal_is_staged(self, db, teacher, student):
        slide = await new_slide(teacher)
        await publish_all(teacher, db)
        await teacher.ok("POST", f"/api/theory/slides/{slide}/hidden", json={"is_hidden": True})
        assert await slides(student) == []
        await teacher.ok("POST", f"/api/theory/slides/{slide}/hidden", json={"is_hidden": False})
        assert await slides(student) == []
        flags = (await slides(teacher))[0]
        assert flags["pendingReveal"] is True and flags["pendingCreate"] is False
        await publish_all(teacher, db)
        assert len(await slides(student)) == 1

    async def test_group_assignment_is_immediate_and_survives_group_deletion(self, db, teacher, student):
        slide = await new_slide(teacher)
        await publish_all(teacher, db)
        group = await teacher.ok("POST", "/api/theory/groups", json={"title": "Основы", "color": "#FF0000"})
        await teacher.ok("POST", f"/api/theory/slides/{slide}/group", json={"group_id": group["id"]})
        assert (await slides(student))[0]["group_id"] == group["id"]
        await teacher.ok("DELETE", f"/api/theory/groups/{group['id']}")
        assert (await slides(student))[0]["group_id"] is None

    async def test_one_slide_can_belong_to_several_tasks(self, db, teacher, student):
        shared = await new_slide(teacher, task_id=5)
        other = await new_slide(teacher, task_id=7)
        await publish_all(teacher, db)
        result = await teacher.ok("PUT", f"/api/theory/slides/{shared}/tasks", json={"task_ids": [5, 7]})
        assert result["tasks"] == [5, 7]
        placed = [(s["task_id"], s["id"], s["tasks"]) for s in await slides(student)]
        assert placed == [(5, shared, [5, 7]), (7, other, [7]), (7, shared, [5, 7])]

        await teacher.ok("POST", f"/api/theory/slides/{shared}/move", params={"direction": "up", "task_id": 7})
        await publish_all(teacher, db)
        assert [(s["task_id"], s["id"]) for s in await slides(student)] == [(5, shared), (7, shared), (7, other)]
        assert (await teacher.post(f"/api/theory/slides/{shared}/move", params={"direction": "up"})).status_code == 400

    async def test_basic_theory_is_task_zero_and_never_mixed_with_tasks(self, db, teacher, student):
        slide = await new_slide(teacher, task_id=0)
        await publish_all(teacher, db)
        assert [(s["task_id"], s["tasks"]) for s in await slides(student)] == [(0, [0])]
        moved = await teacher.ok("PUT", f"/api/theory/slides/{slide}/tasks", json={"task_ids": [0, 3]})
        assert moved["tasks"] == [3]
        emptied = await teacher.ok("PUT", f"/api/theory/slides/{slide}/tasks", json={"task_ids": []})
        assert emptied["tasks"] == [0]
        assert (await teacher.put(f"/api/theory/slides/{slide}/tasks", json={"task_ids": [28]})).status_code == 400

    async def test_deleting_a_shared_slide_removes_it_everywhere(self, db, teacher, student):
        slide = await new_slide(teacher, task_id=5)
        await teacher.ok("PUT", f"/api/theory/slides/{slide}/tasks", json={"task_ids": [5, 9]})
        await publish_all(teacher, db)
        await teacher.ok("DELETE", f"/api/theory/slides/{slide}")
        await publish_all(teacher, db)
        assert await slides(student) == []
        assert await db.fetchval("SELECT count(*) FROM theory_slide_tasks") == 0

    @pytest.mark.parametrize("color", ["red", "#12345", "#GGGGGG", "url(x)"])
    async def test_bad_group_colours_are_refused(self, teacher, color):
        assert (await teacher.post("/api/theory/groups", json={"title": "x", "color": color})).status_code == 400


class TestTooltips:
    async def save(self, teacher, subject_type="task", key="17", blocks=None):
        blocks = [{"title": "Совет", "body": "<p>текст</p>", "format": "html"}] if blocks is None else blocks
        return await teacher.put("/api/tooltips", json={"subject_type": subject_type, "subject_key": key, "blocks": blocks})

    async def tips(self, api, draft=False):
        return (await api.ok("GET", "/api/tooltips", draft=draft))["tooltips"]

    async def test_a_new_tooltip_is_published_before_students_see_it(self, db, teacher, student):
        (await self.save(teacher)).raise_for_status()
        assert await self.tips(student) == []
        await publish_all(teacher, db)
        assert [t["blocks"][0]["title"] for t in await self.tips(student)] == ["Совет"]

    async def test_saving_no_blocks_deletes_the_row_and_its_draft(self, db, teacher):
        (await self.save(teacher)).raise_for_status()
        (await self.save(teacher, blocks=[])).raise_for_status()
        assert await db.fetchval("SELECT count(*) FROM info_tooltips") == 0
        assert (await teacher.ok("GET", "/api/staging/pending"))["count"] == 0

    async def test_hidden_tooltips_are_filtered_for_students(self, db, teacher, student):
        (await self.save(teacher)).raise_for_status()
        await publish_all(teacher, db)
        await teacher.ok("POST", "/api/tooltips/hidden", json={"subject_type": "task", "subject_key": "17", "is_hidden": True})
        assert await self.tips(student) == []

    @pytest.mark.parametrize("subject_type, key", [("tooltip", "1"), ("task", ""), ("task", "x" * 201)])
    async def test_bad_subjects_are_refused(self, teacher, subject_type, key):
        assert (await self.save(teacher, subject_type, key)).status_code == 400

    async def test_deleting_a_variation_takes_its_tooltip(self, db, content, teacher):
        variation = await content.variation()
        (await self.save(teacher, "variation", str(variation.id))).raise_for_status()
        await publish_all(teacher, db)
        await teacher.ok("DELETE", f"/tasks/variations/{variation.id}")
        await publish_all(teacher, db)
        assert await db.fetchval("SELECT count(*) FROM info_tooltips") == 0


class TestTaskGroups:
    async def test_a_group_with_cards_cannot_be_deleted(self, teacher):
        assert (await teacher.delete("/api/task-groups/1")).status_code == 400

    async def test_an_empty_group_is_deleted_with_its_tooltip(self, db, teacher):
        group = await teacher.ok("POST", "/api/task-groups", json={"title": "Новая", "type": "code"})
        await teacher.put("/api/tooltips", json={"subject_type": "group", "subject_key": group["slug"],
                                                 "blocks": [{"title": "x", "body": "y"}]})
        await publish_all(teacher, db)
        await teacher.ok("DELETE", f"/api/task-groups/{group['id']}")
        assert await db.fetchval("SELECT count(*) FROM info_tooltips") == 0

    @pytest.mark.xfail(strict=True, reason="НАХОДКА: удаление группы удаляет строку подсказки без staging.forget_entities — черновик остаётся призраком в /staging")
    async def test_deleting_a_group_leaves_no_ghost_draft(self, db, teacher):
        group = await teacher.ok("POST", "/api/task-groups", json={"title": "Новая", "type": "code"})
        await teacher.put("/api/tooltips", json={"subject_type": "group", "subject_key": group["slug"],
                                                 "blocks": [{"title": "x", "body": "y"}]})
        await teacher.ok("DELETE", f"/api/task-groups/{group['id']}")
        assert await db.fetchval("SELECT count(*) FROM content_revisions WHERE state = 'draft'") == 0

    async def test_new_groups_get_a_slug_and_a_free_slot(self, teacher):
        first = await teacher.ok("POST", "/api/task-groups", json={"title": "А", "type": "code"})
        second = await teacher.ok("POST", "/api/task-groups", json={"title": "Б", "type": "code"})
        assert first["slug"] == f"group-{first['id']}"
        assert (first["x"], first["y"]) != (second["x"], second["y"])

    async def test_unknown_group_types_are_refused(self, teacher):
        assert (await teacher.post("/api/task-groups", json={"title": "x", "type": "purple"})).status_code == 400

    async def test_moving_a_card_renumbers_both_groups(self, db, teacher):
        await teacher.ok("POST", "/api/task-groups/tasks/1/move", json={"group_id": 2, "position": 1})
        positions = [tuple(r) for r in await db.fetch("SELECT task_id, position FROM task_cards WHERE group_id = 2 ORDER BY position")]
        assert positions[0] == ("1", 1)
        assert [p for _, p in positions] == list(range(1, len(positions) + 1))
        group_one = [r["position"] for r in await db.fetch("SELECT position FROM task_cards WHERE group_id = 1 ORDER BY position")]
        assert group_one == list(range(1, len(group_one) + 1))


class TestConditionFiles:
    async def upload(self, teacher, attempt_id: int, name: str, data: bytes = b"1 2 3"):
        return await teacher.post(f"/api/problems/variations/{attempt_id}/content-file",
                                  data={"solution_type": "condition"}, files={"file": (name, data)})

    async def attach(self, teacher, db, attempt_id: int, filenames: list[str]):
        content = await db.fetchval("SELECT content FROM problem_variations WHERE id = $1", attempt_id)
        await teacher.ok("PUT", f"/api/problems/variations/{attempt_id}/content",
                         json={**content, "files": filenames})
        await publish_all(teacher, db)

    async def test_an_uploaded_file_resolves_by_its_coordinate_name(self, db, content, teacher, student):
        variation = await content.variation()
        attempt = variation.problem(1, 2).attempts[0]
        uploaded = (await self.upload(teacher, attempt, "data.txt")).json()
        assert uploaded["base"] == "17.а.1.2.1"
        await self.attach(teacher, db, attempt, [uploaded["filename"]])

        names = (await student.ok("GET", "/api/problems/condition-files"))["names"]
        assert names == ["17.а.1.2.1.txt"]
        resolved = await student.ok("POST", "/api/problems/condition-files/resolve",
                                    json={"names": ["17.а.1.2.1.txt", "17.a.1.2.1", "17.а.1.2.9.txt"]})
        assert [f["filename"] for f in resolved["files"]] == [uploaded["filename"]] * 2
        assert [m["requested"] for m in resolved["missing"]] == ["17.а.1.2.9.txt"]
        download = await student.get(f"/uploads/problem-files/{uploaded['filename']}", params={"name": "17.а.1.2.1.txt"})
        assert download.content == b"1 2 3"

    async def test_moving_a_problem_renames_its_files(self, db, content, teacher, student):
        variation = await content.variation(levels=((2, 0), (1, 0), (1, 0)))
        attempt = variation.problem(1, 2).attempts[0]
        uploaded = (await self.upload(teacher, attempt, "data.txt")).json()
        await self.attach(teacher, db, attempt, [uploaded["filename"]])
        await teacher.ok("POST", f"/tasks/nodes/{variation.problem(1, 2).id}/move", params={"direction": "up"})
        await publish_all(teacher, db)
        assert (await student.ok("GET", "/api/problems/condition-files"))["names"] == ["17.а.1.1.1.txt"]

    @pytest.mark.parametrize("name", ["virus.exe", "run.sh", "page.html", "page.htm", "script.js"])
    async def test_dangerous_types_are_refused(self, content, teacher, name):
        attempt = (await content.variation()).problem(1, 1).attempts[0]
        assert (await self.upload(teacher, attempt, name)).status_code == 400

    async def test_the_stored_name_is_opaque(self, content, teacher):
        attempt = (await content.variation()).problem(1, 1).attempts[0]
        uploaded = (await self.upload(teacher, attempt, "../../evil.txt")).json()
        assert "/" not in uploaded["filename"] and ".." not in uploaded["filename"]


async def test_creating_a_topic_reuses_an_existing_title(teacher):
    created = await teacher.ok("POST", "/tasks/topics", json={"title": "  Перебор  "})
    assert created["title"] == "Перебор" and created["existing"] is False
    again = await teacher.ok("POST", "/tasks/topics", json={"title": "перебор"})
    assert again == {"id": created["id"], "title": "Перебор", "existing": True}
    assert (await teacher.post("/tasks/topics", json={"title": "   "})).status_code == 400


async def test_topics_are_grouped_by_level_and_marked_with_their_variations(db, content, teacher):
    first = await content.variation(task=17)
    second = await content.variation(task=17)
    hidden = await content.variation(task=17, hidden=True)
    other = await content.variation(task=5)
    ids = {}
    for name in ("level", "variation", "task", "other", "orphan"):
        ids[name] = (await teacher.ok("POST", "/tasks/topics", json={"title": name}))["id"]
    links = [
        ("level", first.problem(1, 2)), ("level", first.problem(1, 3)), ("variation", first.problem(2, 1)),
        ("task", second.problem(1, 1)), ("task", hidden.problem(1, 1)), ("other", other.problem(1, 1)),
    ]
    for name, problem in links:
        await db.execute("INSERT INTO topics_has_task_tree (topic_id, task_tree_id) VALUES ($1, $2)", ids[name], problem.id)

    groups = await teacher.ok("GET", f"/tasks/17/variations/{first.position}/levels/1/topics")
    found = {topic["title"]: (key, topic["places"]) for key, topics in groups.items() for topic in topics}
    assert found["level"] == ("current_level", ["17.а"])
    assert found["variation"] == ("same_variation", ["17.а"])
    assert found["task"] == ("same_task", ["17.б", "17.скр"])
    assert found["other"] == ("other", ["5.а"])
    assert found["orphan"] == ("orphaned", [])
    counts = {topic["title"]: (topic["problems"], topic["controls"]) for topics in groups.values() for topic in topics}
    assert counts == {"level": (1, 1), "variation": (1, 0), "task": (1, 0), "other": (1, 0), "orphan": (0, 0)}

    await db.execute("UPDATE task_tree SET is_hidden = true WHERE id = $1", first.problem(1, 3).id)
    groups = await teacher.ok("GET", f"/tasks/17/variations/{first.position}/levels/1/topics")
    level = next(t for t in groups["current_level"] if t["title"] == "level")
    assert (level["problems"], level["controls"]) == (1, 0)

    level_two = await teacher.ok("GET", f"/tasks/17/variations/{first.position}/levels/2/topics")
    assert [t["title"] for t in level_two["current_level"]] == ["variation"]


async def test_renaming_a_topic_refuses_an_empty_or_taken_title(teacher):
    first = await teacher.ok("POST", "/tasks/topics", json={"title": "Графы"})
    second = await teacher.ok("POST", "/tasks/topics", json={"title": "Деревья"})
    renamed = await teacher.ok("PATCH", f"/tasks/topics/{first['id']}", json={"title": " Графы и пути "})
    assert renamed == {"id": first["id"], "title": "Графы и пути"}
    assert (await teacher.patch(f"/tasks/topics/{second['id']}", json={"title": "графы и пути"})).status_code == 409
    assert (await teacher.patch(f"/tasks/topics/{second['id']}", json={"title": "  "})).status_code == 400
    assert (await teacher.patch("/tasks/topics/999999", json={"title": "Нет"})).status_code == 404
    assert (await teacher.ok("PATCH", f"/tasks/topics/{second['id']}", json={"title": "деревья"}))["title"] == "деревья"
