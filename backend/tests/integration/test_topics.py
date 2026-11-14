from .helpers import WRONG, my_variation, publish_all, submit


async def topic(teacher, variation, title: str) -> int:
    return (await teacher.ok("POST", f"/api/topics/variations/{variation.id}", json={"title": title}))["id"]


async def tag(teacher, topic_id: int, title: str) -> int:
    return (await teacher.ok("POST", f"/api/topics/{topic_id}/tags", json={"title": title}))["id"]


async def mark(teacher, problem, topic_ids=(), tag_ids=()) -> dict:
    return await teacher.ok(
        "PUT", f"/api/topics/problems/{problem.id}", json={"topic_ids": list(topic_ids), "tag_ids": list(tag_ids)},
    )


async def teacher_topics(teacher, variation) -> list[dict]:
    return (await teacher.ok("GET", f"/api/topics/variations/{variation.id}"))["topics"]


class TestEditing:
    async def test_titles_are_unique_within_a_variation_only(self, content, teacher):
        first = await content.variation(task=5)
        second = await content.variation(task=5)
        await topic(teacher, first, "  Работа с разрядами ")
        clash = await teacher.post(f"/api/topics/variations/{first.id}", json={"title": "работа с разрядами"})
        assert clash.status_code == 409
        assert (await teacher.post(f"/api/topics/variations/{first.id}", json={"title": "  "})).status_code == 400
        await topic(teacher, second, "Работа с разрядами")
        assert [t["title"] for t in await teacher_topics(teacher, first)] == ["Работа с разрядами"]

    async def test_a_topic_can_be_marked_as_basic_theory(self, content, teacher):
        variation = await content.variation(task=5)
        basics = await topic(teacher, variation, "Базовая теория")
        assert (await teacher_topics(teacher, variation))[0]["basic"] is False
        changed = await teacher.ok("PATCH", f"/api/topics/{basics}", json={"is_basic": True})
        assert changed == {"id": basics, "title": "Базовая теория", "basic": True}
        await teacher.ok("PATCH", f"/api/topics/{basics}", json={"title": "Азы"})
        assert [(t["title"], t["basic"]) for t in await teacher_topics(teacher, variation)] == [("Азы", True)]
        assert (await my_variation(teacher, 5, variation.position))["topics"][0]["basic"] is True

    async def test_tags_are_unique_across_the_variations_topics(self, content, teacher):
        variation = await content.variation(task=5)
        digits = await topic(teacher, variation, "Разряды")
        found = await topic(teacher, variation, "Что найти")
        await tag(teacher, digits, "Мин N")
        assert (await teacher.post(f"/api/topics/{found}/tags", json={"title": "мин n"})).status_code == 409

    async def test_topics_and_tags_keep_the_order_they_are_moved_into(self, content, teacher):
        variation = await content.variation(task=5)
        a, b, c = [await topic(teacher, variation, name) for name in "ABC"]
        await teacher.ok("POST", f"/api/topics/{c}/move", params={"direction": "up"})
        await teacher.ok("POST", f"/api/topics/{c}/move", params={"direction": "up"})
        assert [t["id"] for t in await teacher_topics(teacher, variation)] == [c, a, b]
        assert (await teacher.post(f"/api/topics/{c}/move", params={"direction": "up"})).status_code == 400
        x, y = await tag(teacher, a, "x"), await tag(teacher, a, "y")
        await teacher.ok("POST", f"/api/topics/tags/{x}/move", params={"direction": "down"})
        tags = next(t for t in await teacher_topics(teacher, variation) if t["id"] == a)["tags"]
        assert [g["id"] for g in tags] == [y, x]

    async def test_a_tag_brings_its_topic_onto_the_problem(self, content, teacher):
        variation = await content.variation(task=5)
        digits = await topic(teacher, variation, "Разряды")
        swap = await tag(teacher, digits, "Перестановка")
        marks = await mark(teacher, variation.problem(1, 1), tag_ids=[swap])
        assert marks == {"topicIds": [digits], "tagIds": [swap]}

    async def test_marks_from_another_variation_are_refused(self, content, teacher):
        first = await content.variation(task=5)
        second = await content.variation(task=5)
        foreign = await tag(teacher, await topic(teacher, second, "Чужая"), "Чужой тег")
        response = await teacher.put(
            f"/api/topics/problems/{first.problem(1, 1).id}", json={"topic_ids": [], "tag_ids": [foreign]},
        )
        assert response.status_code == 400

    async def test_moving_a_tag_to_another_topic_marks_its_problems_with_that_topic(self, content, teacher):
        variation = await content.variation(task=5)
        old, new = await topic(teacher, variation, "Старая"), await topic(teacher, variation, "Новая")
        moved = await tag(teacher, old, "Тег")
        await mark(teacher, variation.problem(1, 1), tag_ids=[moved])
        await teacher.ok("PATCH", f"/api/topics/tags/{moved}", json={"topic_id": new})
        listed = {t["id"]: t for t in await teacher_topics(teacher, variation)}
        assert listed[new]["tags"][0]["id"] == moved and listed[old]["tags"] == []
        assert variation.problem(1, 1).id in listed[new]["problems"]

    async def test_deleting_a_topic_takes_its_tags_links_and_tooltips(self, db, content, teacher):
        variation = await content.variation(task=5)
        digits = await topic(teacher, variation, "Разряды")
        swap = await tag(teacher, digits, "Перестановка")
        await mark(teacher, variation.problem(1, 1), tag_ids=[swap])
        for subject_type, key in (("topic", digits), ("tag", swap)):
            await teacher.ok("PUT", "/api/tooltips", json={
                "subject_type": subject_type, "subject_key": str(key), "blocks": [{"title": "Как", "body": "текст"}],
            })
        await teacher.ok("DELETE", f"/api/topics/{digits}")
        assert await db.fetchval("SELECT count(*) FROM tags") == 0
        assert await db.fetchval("SELECT count(*) FROM tags_has_task_tree") == 0
        assert await db.fetchval("SELECT count(*) FROM topics_has_task_tree") == 0
        assert await db.fetchval("SELECT count(*) FROM info_tooltips") == 0

    async def test_a_deleted_problem_drops_its_tag_links(self, db, content, teacher):
        variation = await content.variation(task=5, levels=((3, 0), (1, 0), (1, 0)))
        swap = await tag(teacher, await topic(teacher, variation, "Разряды"), "Перестановка")
        await mark(teacher, variation.problem(1, 3), tag_ids=[swap])
        await teacher.ok("DELETE", f"/tasks/nodes/{variation.problem(1, 3).id}")
        await publish_all(teacher, db)
        assert await db.fetchval("SELECT count(*) FROM tags_has_task_tree") == 0


class TestWhatStudentsSee:
    async def test_a_tag_lives_on_the_lowest_level_it_is_used_on(self, content, teacher, student):
        variation = await content.variation(task=5)
        digits = await topic(teacher, variation, "Разряды")
        swap = await tag(teacher, digits, "Перестановка")
        await tag(teacher, digits, "Не используется")
        await mark(teacher, variation.problem(3, 1), tag_ids=[swap])
        await mark(teacher, variation.problem(2, 1), tag_ids=[swap])
        topics = (await my_variation(student, 5, variation.position))["topics"]
        assert [(g["title"], g["level"], g["total"]) for g in topics[0]["tags"]] == [("Перестановка", 2, 2)]

    async def test_which_problems_carry_a_tag_stays_secret_until_the_problem_is_closed(self, content, teacher, student):
        variation = await content.variation(task=5, attempts=2)
        swap = await tag(teacher, await topic(teacher, variation, "Разряды"), "Перестановка")
        problem = variation.problem(1, 1)
        await mark(teacher, problem, tag_ids=[swap])
        hidden = (await my_variation(student, 5, variation.position))["topics"][0]
        assert hidden["tags"][0]["problems"] == [] and hidden["problems"] == []
        result = await submit(student, problem, 1, WRONG)
        assert result["isCorrect"] == 0 and result["tagIds"] == [swap]
        shown = (await my_variation(student, 5, variation.position))["topics"][0]
        assert shown["tags"][0]["problems"] == [problem.id]

    async def test_retry_mode_reveals_nothing(self, content, teacher, student):
        variation = await content.variation(task=5)
        swap = await tag(teacher, await topic(teacher, variation, "Разряды"), "Перестановка")
        await mark(teacher, variation.problem(1, 1), tag_ids=[swap])
        result = await submit(student, variation.problem(1, 1), 1, WRONG)
        assert result["isCorrect"] == 2 and "tagIds" not in result
        assert (await my_variation(student, 5, variation.position))["topics"][0]["tags"][0]["problems"] == []

    async def test_teachers_see_every_mark_and_unused_tags(self, content, teacher):
        variation = await content.variation(task=5)
        digits = await topic(teacher, variation, "Разряды")
        swap = await tag(teacher, digits, "Перестановка")
        await tag(teacher, digits, "Не используется")
        await mark(teacher, variation.problem(1, 1), tag_ids=[swap])
        topics = (await my_variation(teacher, 5, variation.position))["topics"]
        assert [(g["title"], g["problems"]) for g in topics[0]["tags"]] == [
            ("Перестановка", [variation.problem(1, 1).id]), ("Не используется", []),
        ]

    async def test_a_tagless_topic_counts_its_problems(self, content, teacher, student):
        variation = await content.variation(task=5)
        basics = await topic(teacher, variation, "Основы Python")
        await mark(teacher, variation.problem(1, 1), topic_ids=[basics])
        await mark(teacher, variation.problem(1, 2), topic_ids=[basics])
        await topic(teacher, variation, "Пустая")
        topics = (await my_variation(student, 5, variation.position))["topics"]
        assert [(t["title"], t["level"], t["total"], t["tags"]) for t in topics] == [("Основы Python", 1, 2, [])]


class TestHomeLevelWarning:
    async def test_a_move_that_changes_a_tags_level_asks_first(self, content, teacher):
        variation = await content.variation(task=5, levels=((2, 1), (2, 0), (1, 0)))
        swap = await tag(teacher, await topic(teacher, variation, "Разряды"), "Перестановка")
        moved = variation.problem(2, 1)
        await mark(teacher, moved, tag_ids=[swap])
        asked = await teacher.post(f"/tasks/nodes/{moved.id}/move", params={"direction": "up"})
        assert asked.status_code == 409 and "«Перестановка»: уровень 2 → 1" in asked.json()["detail"]
        done = await teacher.ok("POST", f"/tasks/nodes/{moved.id}/move", params={"direction": "up", "confirm": "true"})
        assert done["level"] == 1

    async def test_a_move_inside_a_level_just_happens(self, content, teacher):
        variation = await content.variation(task=5, levels=((3, 0), (1, 0), (1, 0)))
        swap = await tag(teacher, await topic(teacher, variation, "Разряды"), "Перестановка")
        await mark(teacher, variation.problem(1, 2), tag_ids=[swap])
        await teacher.ok("POST", f"/tasks/nodes/{variation.problem(1, 2).id}/move", params={"direction": "up"})


class TestLockedTooltipSections:
    async def save(self, teacher, subject_type: str, key: int):
        await teacher.ok("PUT", "/api/tooltips", json={
            "subject_type": subject_type,
            "subject_key": str(key),
            "blocks": [
                {"title": "Что это", "body": "<p>открыто</p>", "format": "html"},
                {"title": "Как решать", "body": "<p>секрет</p>", "format": "html", "locked": True},
                {"title": "Рисунок", "body": "<div>доска</div>", "format": "board", "board": {"objects": []}},
            ],
        })

    async def student_blocks(self, student, subject_type: str, key: int) -> list[dict]:
        records = (await student.ok("GET", "/api/tooltips"))["tooltips"]
        return next(r for r in records if r["subject_type"] == subject_type and r["subject_key"] == str(key))["blocks"]

    async def test_a_locked_section_opens_once_a_problem_with_the_tag_is_closed(self, db, content, teacher, student):
        variation = await content.variation(task=5)
        digits = await topic(teacher, variation, "Разряды")
        swap = await tag(teacher, digits, "Перестановка")
        await mark(teacher, variation.problem(1, 1), tag_ids=[swap])
        await self.save(teacher, "tag", swap)
        await self.save(teacher, "topic", digits)
        await publish_all(teacher, db)

        sealed = await self.student_blocks(student, "tag", swap)
        assert sealed[1] == {"title": "", "body": "", "format": "html", "locked": True, "sealed": True}
        assert "board" not in sealed[2] and sealed[2]["body"] == "<div>доска</div>"
        assert (await self.student_blocks(student, "topic", digits))[1]["body"] == ""

        await submit(student, variation.problem(1, 1))
        assert (await self.student_blocks(student, "tag", swap))[1]["body"] == "<p>секрет</p>"
        assert (await self.student_blocks(student, "topic", digits))[1]["body"] == "<p>секрет</p>"

    async def test_teachers_always_get_the_whole_tooltip(self, db, content, teacher):
        variation = await content.variation(task=5)
        swap = await tag(teacher, await topic(teacher, variation, "Разряды"), "Перестановка")
        await self.save(teacher, "tag", swap)
        records = (await teacher.ok("GET", "/api/tooltips", draft=True))["tooltips"]
        blocks = next(r for r in records if r["subject_type"] == "tag")["blocks"]
        assert blocks[1]["body"] == "<p>секрет</p>" and blocks[1]["locked"] is True
        assert blocks[2]["board"] == {"objects": []}

    async def test_only_topic_and_tag_sections_can_be_locked(self, teacher):
        saved = await teacher.ok("PUT", "/api/tooltips", json={
            "subject_type": "task", "subject_key": "5",
            "blocks": [{"title": "Как решать", "body": "текст", "locked": True}],
        })
        assert saved["blocks"][0]["locked"] is False
