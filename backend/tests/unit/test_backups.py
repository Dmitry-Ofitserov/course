import io
import json
import tarfile

import pytest

from app.backups import (
    FORMAT, KEY_PATTERN, KNOWN_TABLES, SECTION_OF, BackupError, Schema,
    _safe_rel, _validate_archive, diff_item, entries_for, extra_keys, section_of,
)

ITEM_KEYS = [
    "task:17", "task:19-21", "home", "topics", "slide_groups", "theory:5",
    "test_panels", "test:3", "student:12", "settings",
]


def make_archive(path, members: dict, *, symlink: str | None = None):
    with tarfile.open(path, "w:gz") as tar:
        for name, content in members.items():
            data = content if isinstance(content, bytes) else json.dumps(content).encode()
            info = tarfile.TarInfo(name)
            info.size = len(data)
            tar.addfile(info, io.BytesIO(data))
        if symlink:
            info = tarfile.TarInfo(symlink)
            info.type = tarfile.SYMTYPE
            info.linkname = "/etc/passwd"
            tar.addfile(info)
    return path


def valid_members(items=None) -> dict:
    return {
        "manifest.json": {"format": FORMAT},
        "data.json": {"items": items or {"task:17": {"task_tree": [{"id": 1}]}}},
    }


@pytest.mark.parametrize("key", ITEM_KEYS)
def test_every_item_key_matches_pattern_and_has_a_section(key):
    assert KEY_PATTERN.match(key)
    assert section_of(key) in {"tasks", "home", "topics", "theory", "tests", "students", "settings"}


@pytest.mark.parametrize("key", ITEM_KEYS)
def test_every_table_an_item_owns_is_known(key):
    for entry in entries_for(key):
        assert entry.table in KNOWN_TABLES, entry.table


def test_every_known_table_is_owned_by_some_item():
    owned = {entry.table for key in ITEM_KEYS for entry in entries_for(key)}
    assert owned == KNOWN_TABLES


def test_section_of_covers_every_kind():
    kinds = {key.split(":")[0] for key in ITEM_KEYS}
    assert kinds == set(SECTION_OF)


@pytest.mark.parametrize("key", ["task:abc", "tasks:1", "student:", "../etc", "home:1", ""])
def test_bad_keys_do_not_match(key):
    assert not KEY_PATTERN.match(key)


def test_unknown_item_kind_raises():
    with pytest.raises(BackupError):
        entries_for("nope:1")


def test_merged_card_backs_up_its_stored_position():
    entry = entries_for("task:19-21")[0]
    assert entry.args == (19,)
    cards = next(e for e in entries_for("task:19-21") if e.table == "task_cards")
    assert cards.args == ("19-21",) and cards.update_only


def test_students_are_never_deleted_by_restore():
    users = next(e for e in entries_for("student:4") if e.table == "users")
    assert users.keep and "role = 'student'" in users.where


@pytest.mark.parametrize("rel, ok", [
    ("uploads/theory/a.png", True),
    ("manifest.json", True),
    ("/etc/passwd", False),
    ("uploads/../../x", False),
    ("uploads/./x", False),
    ("uploads//x", False),
    ("uploads\\x", False),
    ("", False),
])
def test_safe_rel(rel, ok):
    assert _safe_rel(rel) is ok


def test_validate_archive_accepts_a_valid_copy(tmp_path):
    path = make_archive(tmp_path / "ok.tar.gz", {**valid_members(), "uploads/theory/a.png": b"png"})
    manifest, data = _validate_archive(path)
    assert manifest["format"] == FORMAT
    assert data["items"]["task:17"]["task_tree"] == [{"id": 1}]


@pytest.mark.parametrize("extra", ["../evil", "other.txt", "uploads/../x", "manifest.json/x"])
def test_validate_archive_rejects_foreign_paths(tmp_path, extra):
    path = make_archive(tmp_path / "bad.tar.gz", {**valid_members(), extra: b"x"})
    with pytest.raises(BackupError, match="Недопустимый файл"):
        _validate_archive(path)


def test_validate_archive_rejects_symlinks(tmp_path):
    path = make_archive(tmp_path / "link.tar.gz", valid_members(), symlink="uploads/link")
    with pytest.raises(BackupError, match="Недопустимый файл"):
        _validate_archive(path)


def test_validate_archive_rejects_non_archive(tmp_path):
    path = tmp_path / "junk.tar.gz"
    path.write_bytes(b"definitely not gzip")
    with pytest.raises(BackupError, match="не является"):
        _validate_archive(path)


def test_validate_archive_requires_manifest_and_data(tmp_path):
    path = make_archive(tmp_path / "half.tar.gz", {"manifest.json": {"format": FORMAT}})
    with pytest.raises(BackupError, match="нет manifest.json или data.json"):
        _validate_archive(path)


def test_validate_archive_rejects_other_format(tmp_path):
    path = make_archive(tmp_path / "v2.tar.gz", {**valid_members(), "manifest.json": {"format": FORMAT + 1}})
    with pytest.raises(BackupError, match="формат"):
        _validate_archive(path)


@pytest.mark.parametrize("items, message", [
    ({}, "нет данных"),
    ({"evil:1": {}}, "Неизвестная часть"),
    ({"task:17": {"users": []}}, "Неизвестная таблица"),
    ({"task:17": {"pg_authid": []}}, "Неизвестная таблица"),
    ({"task:17": {"task_tree": "rows"}}, "Неизвестная таблица"),
    ({"task:17": {"task_tree": [1, 2]}}, "Повреждённые строки"),
])
def test_validate_archive_rejects_bad_items(tmp_path, items, message):
    members = valid_members()
    members["data.json"] = {"items": items}
    path = make_archive(tmp_path / "items.tar.gz", members)
    with pytest.raises(BackupError, match=message):
        _validate_archive(path)


def schema_with(**pk) -> Schema:
    return Schema(columns={}, pk={table: cols for table, cols in pk.items()}, fks=[])


def test_diff_item_counts_added_removed_changed():
    sch = schema_with(slide_groups=["id"])
    stored = {"slide_groups": [{"id": 1, "title": "a"}, {"id": 2, "title": "b"}, {"id": 3, "title": "c"}]}
    current = {"slide_groups": [{"id": 1, "title": "a"}, {"id": 2, "title": "B"}, {"id": 4, "title": "d"}]}
    assert diff_item(sch, "slide_groups", stored, current) == {"added": 1, "removed": 1, "changed": 1}


def test_a_theory_item_never_counts_shared_slides_as_removed():
    sch = schema_with(theory_slides=["id"], theory_slide_tasks=["id"])
    stored = {"theory_slides": [{"id": 1}], "theory_slide_tasks": [{"id": 10, "slide_id": 1}]}
    current = {"theory_slides": [{"id": 1}, {"id": 2}], "theory_slide_tasks": [{"id": 10, "slide_id": 1}, {"id": 11, "slide_id": 2}]}
    assert diff_item(sch, "theory:5", stored, current) == {"added": 0, "removed": 1, "changed": 0}


def test_diff_item_student_rows_are_kept_and_password_ignored():
    sch = schema_with(users=["id"])
    stored = {"users": [{"id": 5, "login": "a", "password": "old"}]}
    current = {"users": [{"id": 5, "login": "a", "password": "new"}, {"id": 6, "login": "b", "password": "x"}]}
    assert diff_item(sch, "student:5", stored, current) == {"added": 0, "removed": 0, "changed": 0}


def test_diff_item_update_only_rows_are_never_added_or_removed():
    sch = schema_with(task_cards=["task_id"])
    stored = {"task_cards": [{"task_id": "17", "title": "old"}, {"task_id": "99", "title": "gone"}]}
    current = {"task_cards": [{"task_id": "17", "title": "new"}]}
    assert diff_item(sch, "task:17", stored, current) == {"added": 0, "removed": 0, "changed": 1}


def test_extra_keys_only_for_fully_covered_sections_and_never_students():
    meta = {"items": [{"key": "theory:1"}], "sections": ["theory", "students"]}
    current = [
        {"key": "theory", "items": [{"key": "theory:1", "title": "1"}, {"key": "theory:2", "title": "2"}]},
        {"key": "tests", "items": [{"key": "test:9", "title": "9"}]},
        {"key": "students", "items": [{"key": "student:3", "title": "s"}]},
    ]
    assert extra_keys(meta, current) == [{"key": "theory:2", "section": "theory", "title": "2"}]
