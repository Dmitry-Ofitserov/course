import pytest

from app.db_upgrades import UpgradeError, upgrade_files


def test_files_are_read_in_number_order(tmp_path):
    (tmp_path / "002_second.sql").write_text("SELECT 2", encoding="utf-8")
    (tmp_path / "001_first.sql").write_text("SELECT 1", encoding="utf-8")
    (tmp_path / "README.md").write_text("notes", encoding="utf-8")
    assert [name for name, _sql in upgrade_files(tmp_path)] == ["001_first.sql", "002_second.sql"]


@pytest.mark.parametrize("name", ["1_short.sql", "001-dash.sql", "001_Upper.sql", "upgrade.sql"])
def test_badly_named_files_are_refused(tmp_path, name):
    (tmp_path / name).write_text("SELECT 1", encoding="utf-8")
    with pytest.raises(UpgradeError):
        upgrade_files(tmp_path)


def test_a_number_cannot_be_used_twice(tmp_path):
    (tmp_path / "001_a.sql").write_text("SELECT 1", encoding="utf-8")
    (tmp_path / "001_b.sql").write_text("SELECT 1", encoding="utf-8")
    with pytest.raises(UpgradeError, match="001"):
        upgrade_files(tmp_path)


def test_a_missing_folder_means_no_upgrades(tmp_path):
    assert upgrade_files(tmp_path / "absent") == []
