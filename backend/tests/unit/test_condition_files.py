import pytest

from app import condition_files
from app.condition_files import _letters, _stored_names, normalize_requested, suggestions_for


class FakeConn:
    def __init__(self, variations: list, attempts: list):
        self.variations = variations
        self.attempts = attempts

    async def fetch(self, query: str, *args):
        if "FROM task_tree v" in query:
            return self.variations
        if "FROM problem_variations" in query:
            return self.attempts
        raise AssertionError(query)


def variation(task: int, position: int) -> dict:
    return {"task_position": task, "variation_position": position}


def attempt(id: int, problem: int, position: int, files: list, hidden: bool = False) -> dict:
    return {"id": id, "task_tree_id": problem, "position": position, "is_hidden": hidden, "content": {"files": files}}


async def index(monkeypatch, coords: dict, variations: list, attempts: list):
    async def fake_tree_index(_conn):
        return coords, {}
    monkeypatch.setattr(condition_files, "_tree_index", fake_tree_index)
    return await condition_files.build_index(FakeConn(variations, attempts))


def names(files_by_attempt: dict, attempt_id: int) -> list[str]:
    return [entry["name"] for entry in files_by_attempt.get(attempt_id, [])]


def test_letters_are_cyrillic_with_latin_alias():
    assert _letters(0) == ["а", "a"]
    assert _letters(7) == ["и", "h"]
    assert _letters(25) == ["z"]
    assert _letters(40) == []


def test_stored_names_accepts_strings_and_legacy_dicts():
    content = {"files": ["x.txt", {"filename": "y.csv", "name": "old"}, {"name": "broken"}, 5]}
    assert _stored_names(content) == ["x.txt", "y.csv"]
    assert _stored_names(None) == []
    assert _stored_names({"files": None}) == []


def test_normalize_requested():
    assert normalize_requested('  "17.А.1.2.1.TXT" ') == "17.а.1.2.1.txt"
    assert normalize_requested("'x.csv'") == "x.csv"


def test_suggestions_for_strips_extension_and_suffix():
    by_base = {"17.а.1.2.1": ["17.а.1.2.1.A.txt", "17.а.1.2.1.B.csv"]}
    assert suggestions_for("17.а.1.2.1.txt", by_base) == by_base["17.а.1.2.1"]
    assert suggestions_for("17.а.1.2.1", by_base) == by_base["17.а.1.2.1"]
    assert suggestions_for("99.а.1.1.1.txt", by_base) == []


async def test_single_file_gets_coordinate_name(monkeypatch):
    files, bases, by_name, _ = await index(
        monkeypatch,
        {10: (17, 1, 1, 2)},
        [variation(17, 1)],
        [attempt(100, 10, 1, ["uuid.txt"])],
    )
    assert names(files, 100) == ["17.а.1.2.1.txt"]
    assert bases[100] == "17.а.1.2.1"
    for alias in ("17.а.1.2.1.txt", "17.а.1.2.1", "17.a.1.2.1.txt", "17.a.1.2.1"):
        assert by_name[alias] == (100, "uuid.txt", "17.а.1.2.1.txt")


async def test_letter_suffix_appears_only_with_several_files(monkeypatch):
    files, _, by_name, names_by_base = await index(
        monkeypatch,
        {10: (17, 1, 1, 2)},
        [variation(17, 1)],
        [attempt(100, 10, 1, ["a.txt", "b.csv"])],
    )
    assert names(files, 100) == ["17.а.1.2.1.A.txt", "17.а.1.2.1.B.csv"]
    assert "17.а.1.2.1.txt" not in by_name
    assert by_name["17.а.1.2.1.b"][1] == "b.csv"
    assert names_by_base["17.а.1.2.1"] == ["17.а.1.2.1.A.txt", "17.а.1.2.1.B.csv"]


async def test_variation_letter_skips_hidden_variations(monkeypatch):
    files, *_ = await index(
        monkeypatch,
        {10: (17, 3, 2, 1)},
        [variation(17, 1), variation(17, 3)],
        [attempt(100, 10, 1, ["f.txt"])],
    )
    assert names(files, 100) == ["17.б.2.1.1.txt"]


async def test_letters_restart_per_task(monkeypatch):
    files, *_ = await index(
        monkeypatch,
        {10: (17, 1, 1, 1), 20: (18, 5, 1, 1)},
        [variation(17, 1), variation(17, 2), variation(18, 5)],
        [attempt(100, 10, 1, ["f.txt"]), attempt(200, 20, 1, ["g.txt"])],
    )
    assert names(files, 200) == ["18.а.1.1.1.txt"]


async def test_attempt_numbers_are_dense_over_visible_and_hidden_get_x_y(monkeypatch):
    files, bases, *_ = await index(
        monkeypatch,
        {10: (17, 1, 1, 1)},
        [variation(17, 1)],
        [
            attempt(101, 10, 1, ["a.txt"]),
            attempt(102, 10, 2, ["b.txt"], hidden=True),
            attempt(103, 10, 3, ["c.txt"], hidden=True),
            attempt(104, 10, 4, ["d.txt"]),
        ],
    )
    assert [bases[i] for i in (101, 102, 103, 104)] == [
        "17.а.1.1.1", "17.а.1.1.1.1", "17.а.1.1.1.2", "17.а.1.1.2",
    ]
    assert names(files, 104) == ["17.а.1.1.2.txt"]


async def test_hidden_problem_or_variation_gets_no_names(monkeypatch):
    files, bases, by_name, _ = await index(
        monkeypatch,
        {10: (17, 2, 1, 1)},
        [variation(17, 1)],
        [attempt(100, 10, 1, ["f.txt"]), attempt(200, 99, 1, ["g.txt"])],
    )
    assert files == {} and bases == {} and by_name == {}


async def test_first_owner_of_a_name_wins(monkeypatch):
    _, _, by_name, _ = await index(
        monkeypatch,
        {10: (17, 1, 1, 1)},
        [variation(17, 1)],
        [attempt(100, 10, 1, ["first.txt"])],
    )
    assert by_name["17.а.1.1.1"][1] == "first.txt"


@pytest.mark.parametrize("content", [None, {}, {"files": []}, "garbage"])
async def test_attempts_without_files_have_base_but_no_entries(monkeypatch, content):
    files, bases, *_ = await index(
        monkeypatch,
        {10: (17, 1, 1, 1)},
        [variation(17, 1)],
        [{"id": 100, "task_tree_id": 10, "position": 1, "is_hidden": False, "content": content}],
    )
    assert files == {}
    assert bases == {100: "17.а.1.1.1"}
