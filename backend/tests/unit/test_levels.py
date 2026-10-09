import pytest

from app.levels import open_level, pending_controls, real_level, row_levels, walk_controls


def row(title: str, solved: int | None = 0, hidden: bool = False) -> dict:
    return {"title": title, "is_hidden": hidden, "solved_attempt": solved}


def test_walk_controls_splits_by_marker_titles():
    sequence = [
        row("lvl1", 1), row("", 0), row("control", 2), row("", 0),
        row("lvl2", 1), row("control", 1),
        row("lvl3", 0),
    ]
    assert walk_controls(sequence) == [[2, 0], [1], []]


def test_walk_controls_skips_hidden_controls():
    sequence = [row("lvl1", 1), row("control", 1), row("", 0, hidden=True)]
    assert walk_controls(sequence) == [[1], [], []]


def test_walk_controls_hidden_first_control_still_opens_the_group():
    sequence = [row("lvl1", 1), row("control", 0, hidden=True), row("", 1)]
    assert walk_controls(sequence) == [[1], [], []]


def test_walk_controls_treats_missing_progress_as_unsolved():
    sequence = [row("lvl1", None), row("control", None)]
    assert walk_controls(sequence) == [[0], [], []]


def test_walk_controls_null_title_is_a_plain_problem():
    sequence = [row("lvl1", 1), row("control", 1), {"title": None, "is_hidden": False, "solved_attempt": 3}]
    assert walk_controls(sequence) == [[1, 3], [], []]


def test_walk_controls_next_level_marker_ends_controls():
    sequence = [row("lvl1", 1), row("control", 1), row("lvl2", 0), row("", 0)]
    assert walk_controls(sequence) == [[1], [], []]


def test_real_level_counts_consecutive_complete_levels():
    assert real_level([[1, 2], [1], [0]]) == 2
    assert real_level([[1], [1], [1]]) == 3


def test_real_level_stops_at_first_incomplete_level():
    assert real_level([[1], [0], [1]]) == 1
    assert real_level([[0], [1], [1]]) == 0


def test_real_level_level_without_visible_controls_never_counts():
    assert real_level([[], [1], [1]]) == 0
    assert real_level([[1], [], [1]]) == 1


def test_pending_controls_reports_unsolved_controls_below_curlvl():
    controls = [[1, 0, 0], [1], [0]]
    assert pending_controls(controls, 2) == [{"level": 1, "count": 2}]


def test_pending_controls_flags_level_whose_controls_vanished():
    assert pending_controls([[], [1], []], 2) == [{"level": 1, "count": 0}]


def test_pending_controls_ignores_levels_above_curlvl():
    assert pending_controls([[1], [0], [0]], 1) == []


def test_pending_controls_empty_when_medal_matches_reality():
    controls = [[1], [2], [1]]
    assert pending_controls(controls, real_level(controls)) == []


@pytest.mark.parametrize("controls, stored, touched, expected", [
    ([[0], [0], [0]], 0, [], 1),
    ([[1], [0], [0]], 0, [], 2),
    ([[1], [1], [0]], 0, [], 3),
    ([[], [], []], 0, [], 3),
    ([[], [0], []], 0, [], 2),
    ([[1, 0], [0], [0]], 1, [], 2),
    ([[0], [0], [0]], 0, [3], 3),
    ([[0], [0], [0]], 5, [], 3),
])
def test_open_level(controls, stored, touched, expected):
    assert open_level(controls, stored, touched) == expected


def test_row_levels_follow_the_markers():
    sequence = [row("lvl1"), row(""), row("control"), row("lvl2"), row(None), row("lvl3")]
    assert row_levels(sequence) == [1, 1, 1, 2, 2, 3]


def test_a_completed_upper_level_earns_the_medal_over_an_unpassed_lower_one():
    from app.levels import earned_level, medal_level

    assert earned_level([[1], [1, 0], [2]]) == 3
    assert earned_level([[1], [0], []]) == 1
    assert earned_level([[1], [], [1]]) == 1
    assert earned_level([[], [1], [1]]) == 0
    assert medal_level([[1], [0], [1]], 0) == 3
    assert pending_controls([[1], [1, 0], [1]], medal_level([[1], [1, 0], [1]], 1)) == [{"level": 2, "count": 1}]
