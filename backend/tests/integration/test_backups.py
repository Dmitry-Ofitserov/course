import io
import tarfile

from .conftest import UPLOADS_DIR
from .helpers import publish_all, submit


async def backup(teacher, keys=None, title=None) -> dict:
    return await teacher.ok("POST", "/api/backups", json={"keys": keys, "title": title})


async def restore(teacher, backup_id: str, keys: list[str]) -> dict:
    return await teacher.ok("POST", f"/api/backups/{backup_id}/restore", json={"keys": keys})


async def listed(teacher) -> list[dict]:
    return (await teacher.ok("GET", "/api/backups"))["backups"]


async def attempt_text(db, attempt_id: int) -> str | None:
    return await db.fetchval("SELECT content->>'text' FROM problem_variations WHERE id = $1", attempt_id)


async def test_a_task_round_trips(db, content, teacher):
    variation = await content.variation()
    attempt = variation.problem(1, 1).attempts[0]
    copy = await backup(teacher, ["task:17"])
    await db.execute("UPDATE problem_variations SET content = jsonb_set(content, '{text}', '\"испорчено\"') WHERE id = $1", attempt)

    diff = await teacher.ok("GET", f"/api/backups/{copy['id']}/diff")
    assert diff["total"] == {"added": 0, "removed": 0, "changed": 1}

    await restore(teacher, copy["id"], ["task:17"])
    assert await attempt_text(db, attempt) == f"Условие {variation.problem(1, 1).id}.1"
    after = await teacher.ok("GET", f"/api/backups/{copy['id']}/diff")
    assert after["total"] == {"added": 0, "removed": 0, "changed": 0}


async def test_a_deleted_variation_comes_back_with_its_ids(db, content, teacher, student):
    variation = await content.variation()
    copy = await backup(teacher, ["task:17"])
    await teacher.ok("DELETE", f"/tasks/variations/{variation.id}")
    await publish_all(teacher, db)
    assert await db.fetchval("SELECT count(*) FROM task_tree WHERE id = $1", variation.id) == 0

    await restore(teacher, copy["id"], ["task:17"])
    assert await db.fetchval("SELECT count(*) FROM task_tree WHERE id = $1 OR parent_id = $1", variation.id) == 1 + len(variation.problems)
    result = await submit(student, variation.problem(1, 1))
    assert result["isCorrect"] == 1
    new_id = await db.fetchval("INSERT INTO task_tree (parent_id, title, position) VALUES (NULL, 'x', 99) RETURNING id")
    assert new_id > max(p.id for p in variation.problems)


async def test_rows_added_after_the_copy_are_removed(db, content, teacher):
    await content.variation()
    copy = await backup(teacher, ["task:17"])
    extra = await content.variation()
    await restore(teacher, copy["id"], ["task:17"])
    assert await db.fetchval("SELECT count(*) FROM task_tree WHERE id = $1", extra.id) == 0


async def test_every_restore_writes_a_pre_restore_copy_first(db, content, teacher):
    variation = await content.variation()
    attempt = variation.problem(1, 1).attempts[0]
    copy = await backup(teacher, ["task:17"])
    await db.execute("UPDATE problem_variations SET content = jsonb_set(content, '{text}', '\"между\"') WHERE id = $1", attempt)
    await restore(teacher, copy["id"], ["task:17"])
    safety = next(b for b in await listed(teacher) if b["kind"] == "pre_restore")
    assert [item["key"] for item in safety["items"]] == ["task:17"]
    await restore(teacher, safety["id"], ["task:17"])
    assert await attempt_text(db, attempt) == "между"


async def test_restoring_drops_drafts_of_touched_entities(db, content, teacher):
    variation = await content.variation()
    attempt = variation.problem(1, 1).attempts[0]
    copy = await backup(teacher, ["task:17"])
    await teacher.ok("PUT", f"/api/problems/variations/{attempt}/content",
                     json={"text": "черновик", "answer": ["1"], "solutions": {}, "files": []})
    assert (await teacher.ok("GET", "/api/staging/pending"))["count"] == 1
    await restore(teacher, copy["id"], ["task:17"])
    assert (await teacher.ok("GET", "/api/staging/pending"))["count"] == 0


async def test_a_student_round_trips_progress(db, content, teacher, student):
    variation = await content.variation()
    await submit(student, variation.problem(1, 1))
    copy = await backup(teacher, [f"student:{student.id}"])
    await teacher.ok("POST", f"/api/problems/{variation.problem(1, 1).id}/reset",
                     json={"attempt_position": 1, "student_id": student.id})
    await submit(student, variation.problem(1, 2), answer=["неверно"])
    await restore(teacher, copy["id"], [f"student:{student.id}"])
    rows = [tuple(r) for r in await db.fetch("SELECT task_tree_id, solved_attempt FROM user_progress WHERE user_id = $1 AND task_tree_id <> $2 ORDER BY 1", student.id, variation.id)]
    assert rows == [(variation.problem(1, 1).id, 1)]
    assert await db.fetchval("SELECT count(*) FROM submission_log WHERE user_id = $1", student.id) == 1


async def test_a_restore_never_deletes_a_student_and_keeps_their_password(db, users, teacher, student):
    copy = await backup(teacher)
    newcomer = await users.create("student", "Новенький")
    await teacher.ok("PATCH", f"/users/{student.id}/password", json={"new_password": "после-копии"})
    hashed = await db.fetchval("SELECT password FROM users WHERE id = $1", student.id)
    keys = list((await teacher.ok("GET", f"/api/backups/{copy['id']}/diff"))["items"])
    await restore(teacher, copy["id"], keys)
    assert await db.fetchval("SELECT count(*) FROM users WHERE id = $1", newcomer["id"]) == 1
    assert await db.fetchval("SELECT password FROM users WHERE id = $1", student.id) == hashed


async def test_a_login_restored_back_moves_the_solution_folder(db, teacher, student):
    copy = await backup(teacher, [f"student:{student.id}"])
    await teacher.ok("PATCH", f"/users/students/{student.id}", json={"login": "Пётр"})
    folder = UPLOADS_DIR / "user-solutions" / "Пётр"
    folder.mkdir(parents=True)
    (folder / "a.png").write_bytes(b"png")
    await restore(teacher, copy["id"], [f"student:{student.id}"])
    assert await db.fetchval("SELECT login FROM users WHERE id = $1", student.id) == "Петя"
    assert (UPLOADS_DIR / "user-solutions" / "Петя" / "a.png").exists()


async def test_uploaded_files_are_only_added_when_missing(teacher, content):
    theory = UPLOADS_DIR / "theory"
    theory.mkdir(parents=True)
    (theory / "kept.png").write_bytes(b"old")
    (theory / "lost.png").write_bytes(b"lost")
    copy = await backup(teacher, ["task:17"])
    (theory / "kept.png").write_bytes(b"new")
    (theory / "lost.png").unlink()
    (theory / "later.png").write_bytes(b"later")
    await restore(teacher, copy["id"], ["task:17"])
    assert (theory / "kept.png").read_bytes() == b"new"
    assert (theory / "lost.png").read_bytes() == b"lost"
    assert (theory / "later.png").exists()


async def test_the_teacher_account_is_never_in_a_copy(teacher, student):
    copy = await backup(teacher)
    archive = await teacher.get(f"/api/backups/{copy['id']}/download")
    with tarfile.open(fileobj=io.BytesIO(archive.content), mode="r:gz") as tar:
        data = tar.extractfile("data.json").read().decode()
    assert "Петя" in data
    assert '"teacher"' not in data.replace('"role": "student"', "")


async def test_a_downloaded_copy_can_be_uploaded_and_restored(db, content, teacher):
    variation = await content.variation()
    attempt = variation.problem(1, 1).attempts[0]
    copy = await backup(teacher, ["task:17"])
    archive = (await teacher.get(f"/api/backups/{copy['id']}/download")).content
    await teacher.ok("DELETE", f"/api/backups/{copy['id']}")
    uploaded = await teacher.ok("POST", "/api/backups/upload", files={"file": ("copy.tar.gz", archive, "application/gzip")})
    assert uploaded["kind"] == "uploaded"
    await db.execute("UPDATE problem_variations SET content = jsonb_set(content, '{text}', '\"x\"') WHERE id = $1", attempt)
    await restore(teacher, uploaded["id"], ["task:17"])
    assert await attempt_text(db, attempt) == f"Условие {variation.problem(1, 1).id}.1"


async def test_a_junk_upload_is_refused_and_not_kept(teacher):
    response = await teacher.post("/api/backups/upload", files={"file": ("x.tar.gz", b"not an archive", "application/gzip")})
    assert response.status_code == 400
    assert await listed(teacher) == []


async def test_unknown_or_malformed_ids_are_404(teacher):
    for backup_id in ("20260101-000000-manual-abcdef", "../../etc/passwd", "x"):
        assert (await teacher.get(f"/api/backups/{backup_id}/download")).status_code == 404
        assert (await teacher.delete(f"/api/backups/{backup_id}")).status_code == 404


async def test_restoring_an_unknown_key_is_refused(db, content, teacher):
    await content.variation()
    copy = await backup(teacher, ["task:17"])
    assert (await teacher.post(f"/api/backups/{copy['id']}/restore", json={"keys": ["task:5"]})).status_code == 400


async def test_a_theory_task_restores_its_links_without_deleting_shared_slides(db, teacher):
    shared = (await teacher.ok("POST", "/api/theory/slides", json={"task_id": 5}))["id"]
    await teacher.ok("PUT", f"/api/theory/slides/{shared}/tasks", json={"task_ids": [5, 7]})
    await publish_all(teacher, db)
    copy = await backup(teacher, ["theory:7"])
    await teacher.ok("PUT", f"/api/theory/slides/{shared}/tasks", json={"task_ids": [5]})
    later = (await teacher.ok("POST", "/api/theory/slides", json={"task_id": 7}))["id"]

    await restore(teacher, copy["id"], ["theory:7"])
    links = await db.fetch("SELECT slide_id, task_id FROM theory_slide_tasks ORDER BY task_id, slide_id")
    assert [(r["slide_id"], r["task_id"]) for r in links] == [(shared, 5), (shared, 7)]
    assert await db.fetchval("SELECT count(*) FROM theory_slides WHERE id = $1", later) == 1


async def test_an_old_theory_copy_gets_its_links_back(db, teacher):
    from app.backups import _links_from_old_copy
    slide = (await teacher.ok("POST", "/api/theory/slides", json={"task_id": 5}))["id"]
    existing = await db.fetchval("SELECT id FROM theory_slide_tasks WHERE slide_id = $1", slide)
    old = {"theory_slides": [
        {"id": slide, "task_id": 5, "position": 2, "content": {"text": ""}},
        {"id": slide + 100, "task_id": 5, "position": 1, "content": {"text": ""}},
    ]}
    links = (await _links_from_old_copy(db, "theory:5", old))["theory_slide_tasks"]
    assert [(link["slide_id"], link["task_id"], link["position"]) for link in links] == [(slide, 5, 2), (slide + 100, 5, 1)]
    assert links[0]["id"] == existing and links[1]["id"] != existing
    assert await _links_from_old_copy(db, "theory:5", {"theory_slides": [], "theory_slide_tasks": []}) == {"theory_slides": [], "theory_slide_tasks": []}
