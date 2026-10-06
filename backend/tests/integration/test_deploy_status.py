import json

from app.routes import deploy_status


async def test_teacher_sees_the_last_update_result(teacher, student, tmp_path, monkeypatch):
    path = tmp_path / "status.json"
    monkeypatch.setattr(deploy_status, "STATUS_FILE", path)
    assert (await teacher.ok("GET", "/api/deploy/status"))["status"] is None

    path.write_text(json.dumps({"state": "rolled_back", "message": "Сайт не ответил, вернули прежнюю версию"}), encoding="utf-8")
    status = (await teacher.ok("GET", "/api/deploy/status"))["status"]
    assert status["state"] == "rolled_back"
    assert status["message"] == "Сайт не ответил, вернули прежнюю версию"

    assert (await student.get("/api/deploy/status")).status_code == 403
