import math

import pytest

from app.scoring import LEVELS_WEIGHT, _CONVERSION_Y, _convert_score, compute_scores, level_progress, task_weight


def attempts(*solved: int) -> list[dict]:
    return [{"solvedAttempt": value} for value in solved]


def variation(**levels) -> dict:
    return {"levels": {key: {"problems": attempts(*p), "controls": attempts(*c)} for key, (p, c) in levels.items()}}


def test_level_weights_sum_to_one():
    assert math.isclose(sum(LEVELS_WEIGHT.values()), 1.0)
    assert LEVELS_WEIGHT == {"lvl1": 0.4, "lvl2": 0.35, "lvl3": 0.25}


def test_conversion_table_is_monotonic_and_ends_at_100():
    assert len(_CONVERSION_Y) == 30
    assert _CONVERSION_Y[0] == 0 and _CONVERSION_Y[-1] == 100
    assert all(a < b for a, b in zip(_CONVERSION_Y, _CONVERSION_Y[1:]))


@pytest.mark.parametrize("primary, secondary", [
    (-1, 0), (0, 0), (1, 7), (6, 40), (7, 43), (28, 98), (29, 100), (35, 100),
])
def test_convert_score_at_table_points(primary, secondary):
    assert _convert_score(primary) == secondary


def test_convert_score_interpolates_linearly():
    assert math.isclose(_convert_score(0.5), 3.5)
    assert math.isclose(_convert_score(6.25), 40 + 0.25 * 3)
    assert math.isclose(_convert_score(28.5), 99)


def test_level_progress_is_solved_fraction():
    assert level_progress([True, False, False, False], []) == 0.25
    assert level_progress([True, False], [False, True]) == 0.5


def test_level_progress_is_full_when_all_controls_solved():
    assert level_progress([False, False, False], [True]) == 1.0
    assert level_progress([False], [True, True]) == 1.0


def test_level_progress_one_unsolved_control_falls_back_to_fraction():
    assert level_progress([True, True], [True, False]) == 0.75


def test_level_progress_empty_level_is_zero():
    assert level_progress([], []) == 0.0


def test_level_without_controls_is_complete_only_when_every_problem_is():
    assert level_progress([True, True], []) == 1.0
    assert level_progress([True, False], []) == 0.5


@pytest.mark.parametrize("key, weight", [
    ("19", 3), (19, 3), ("26", 2), ("27", 2), ("1", 1), ("25", 1), ("20", 1),
])
def test_task_weight(key, weight):
    assert task_weight(key) == weight


def test_compute_scores_empty():
    assert compute_scores({}) == (0.0, 0.0)


def test_compute_scores_averages_variations_and_applies_weights():
    full = variation(lvl1=([1], []), lvl2=([1], []), lvl3=([1], []))
    empty = variation(lvl1=([0], []), lvl2=([0], []), lvl3=([0], []))
    tasks = {
        "1": {"variations": {"1": full, "2": empty}},
        "19": {"variations": {"1": full}},
        "27": {"variations": {"1": variation(lvl1=([0], [2]))}},
    }
    primary, secondary = compute_scores(tasks)
    assert math.isclose(primary, 0.5 + 3 + 2 * 0.4)
    assert math.isclose(secondary, _convert_score(primary))


def test_compute_scores_ignores_unknown_level_keys():
    tasks = {"5": {"variations": {"1": variation(lvl1=([1], []), bonus=([1], []))}}}
    assert math.isclose(compute_scores(tasks)[0], 0.4)


def test_compute_scores_task_without_variations_counts_zero():
    assert compute_scores({"3": {"variations": {}}}) == (0.0, 0.0)


def test_maximum_score_is_29_primary_and_100_secondary():
    full = variation(lvl1=([1], []), lvl2=([1], []), lvl3=([1], []))
    keys = [str(n) for n in range(1, 28) if n not in (20, 21)]
    tasks = {key: {"variations": {"1": full}} for key in keys}
    primary, secondary = compute_scores(tasks)
    assert math.isclose(primary, 29)
    assert secondary == 100


def test_exam_copies_share_the_task_points():
    from app.routes.tests import score_slots
    slots = [(1, 1, ["a"]), (2, 7, ["x"]), (3, 7, ["y"]), (4, 27, ["1", "2"]), (5, 27, ["3"]), (6, 27, ["4"])]
    score = score_slots(slots, {1: ["A "], 2: ["x"], 3: ["нет"], 4: ["1", "2"], 5: ["3"], 6: [""]})
    assert score["max_primary"] == 1 + 1 + 2
    assert math.isclose(score["points"][2], 0.5) and score["points"][3] == 0
    assert math.isclose(score["max_points"][4], 2 / 3)
    assert math.isclose(score["primary"], 1 + 0.5 + 4 / 3, abs_tol=1e-6)
    assert score["answered"] == 5


def test_every_copy_right_gives_the_whole_task_as_an_integer():
    from app.routes.tests import score_slots
    score = score_slots([(1, 7, ["x"]), (2, 7, ["y"]), (3, 7, ["z"])], {1: ["x"], 2: ["y"], 3: ["z"]})
    assert score["primary"] == 1 and isinstance(score["primary"], int)
