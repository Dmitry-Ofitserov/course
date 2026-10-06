import json

from app.routes.deploy_status import read_status


def test_failed_update_is_read_with_its_message(tmp_path):
    path = tmp_path / "status.json"
    path.write_text(json.dumps({
        "state": "failed", "at": "2026-10-07T04:36:00+03:00", "release": "abc1234",
        "subject": "Новые слайды", "step": "Тесты", "message": "Интеграционные тесты не прошли",
        "tail": "FAILED test_staging.py::test_x", "log": "deploy/state/logs/x.log", "extra": "лишнее",
    }), encoding="utf-8")
    status = read_status(path)
    assert status["state"] == "failed"
    assert status["message"] == "Интеграционные тесты не прошли"
    assert "extra" not in status


def test_missing_broken_or_unknown_status_reads_as_none(tmp_path):
    assert read_status(tmp_path / "missing.json") is None
    broken = tmp_path / "broken.json"
    broken.write_text("{не json", encoding="utf-8")
    assert read_status(broken) is None
    unknown = tmp_path / "unknown.json"
    unknown.write_text(json.dumps({"state": "maybe"}), encoding="utf-8")
    assert read_status(unknown) is None
    listed = tmp_path / "list.json"
    listed.write_text("[]", encoding="utf-8")
    assert read_status(listed) is None
