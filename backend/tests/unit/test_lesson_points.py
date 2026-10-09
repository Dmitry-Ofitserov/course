import itertools
import math

from app.lesson_points import lesson_gains
from app.scoring import compute_scores

_ids = itertools.count(1000)


def level(problems: int = 0, controls: int = 0) -> dict:
    return {
        "problems": [{"id": next(_ids), "solvedAttempt": 0} for _ in range(problems)],
        "controls": [{"id": next(_ids), "solvedAttempt": 0} for _ in range(controls)],
    }


def tree(spec: dict) -> dict:
    return {task: {"variations": {v: {"levels": levels} for v, levels in variations.items()}}
            for task, variations in spec.items()}


def ids(lvl: dict, kind: str = "problems") -> list:
    return [p["id"] for p in lvl[kind]]


def close(a: float, b: float) -> bool:
    return math.isclose(a, b, abs_tol=1e-9)


def base():
    a1, a2, b1 = level(4), level(2), level(2)
    tasks = tree({90: {1: {"lvl1": a1, "lvl2": a2}, 2: {"lvl1": b1}}, 91: {1: {"lvl1": level(3)}}})
    earned = {1: {ids(a1)[0]}, 2: {ids(a1)[1], ids(a2)[0]}}
    return tasks, a1, a2, b1, earned


def gains(tasks, earned, counts=None, baseline=frozenset()):
    result, _ = lesson_gains(tasks, set(baseline), earned, [1, 2], counts or {})
    return result[1]["gain"], result[2]["gain"]


def test_basic_gains():
    tasks, a1, a2, b1, earned = base()
    first, last = gains(tasks, earned)
    assert close(first, 0.4 * (1 / 4) / 2)
    assert close(last, 0.4 * (1 / 4) / 2 + 0.35 * (1 / 2) / 2)


def test_gains_add_up_to_leaderboard_score():
    tasks, a1, a2, b1, earned = base()
    baseline = {ids(b1)[0]}
    result, _ = lesson_gains(tasks, baseline, earned, [1, 2], {})
    solved = baseline | earned[1] | earned[2]
    for _t, _v, lvl in ((t, v, l) for t in tasks.values() for v in t["variations"].values() for l in v["levels"].values()):
        for p in lvl["problems"] + lvl["controls"]:
            p["solvedAttempt"] = 1 if p["id"] in solved else 0
    total = result[2]["before"] + result[2]["gain"]
    assert close(total, compute_scores(tasks)[0])


def test_problems_added_elsewhere_do_not_touch_last_lesson():
    tasks, a1, a2, b1, earned = base()
    _, reference = gains(tasks, earned)
    b1["problems"].append({"id": next(_ids), "solvedAttempt": 0})
    tasks[91]["variations"][1]["levels"]["lvl1"]["problems"].append({"id": next(_ids), "solvedAttempt": 0})
    tasks[90]["variations"][1]["levels"]["lvl3"] = level(5)
    _, last = gains(tasks, earned)
    assert close(last, reference)


def test_problem_added_to_same_level_deducts():
    tasks, a1, a2, b1, earned = base()
    a1["problems"].append({"id": next(_ids), "solvedAttempt": 0})
    _, last = gains(tasks, earned)
    assert close(last, 0.4 * (1 / 5) / 2 + 0.35 * (1 / 2) / 2)


def test_control_added_to_completed_level_deducts():
    lvl = level(2, 1)
    tasks = tree({90: {1: {"lvl1": lvl}}})
    earned = {1: set(), 2: set(ids(lvl, "controls"))}
    _, last = gains(tasks, earned)
    assert close(last, 0.4)
    lvl["controls"].append({"id": next(_ids), "solvedAttempt": 0})
    _, last = gains(tasks, earned)
    assert close(last, 0.4 * (1 / 4))


def test_reverted_problem_of_last_lesson_deducts_only_itself():
    tasks, a1, a2, b1, earned = base()
    earned[2].discard(ids(a2)[0])
    _, last = gains(tasks, earned)
    assert close(last, 0.4 * (1 / 4) / 2)


def test_reverted_problem_of_past_lesson_does_not_touch_last_lesson():
    tasks, a1, a2, b1, earned = base()
    _, reference = gains(tasks, earned)
    earned[1] = set()
    _, last = gains(tasks, earned)
    assert close(last, reference)


def test_new_variation_in_same_task_does_not_dilute_snapshotted_lesson():
    tasks, a1, a2, b1, earned = base()
    _, reference = gains(tasks, earned)
    tasks[90]["variations"][3] = {"levels": {"lvl1": level(2)}}
    _, diluted = gains(tasks, earned)
    _, kept = gains(tasks, earned, counts={2: {"90": 2}})
    assert diluted < reference
    assert close(kept, reference)



def test_weeks_until_counts_the_deadline_week():
    from datetime import date
    from app.lesson_points import weeks_until
    assert weeks_until(date(2026, 10, 7), date(2026, 10, 5)) == 1
    assert weeks_until(date(2026, 10, 12), date(2026, 9, 21)) == 4


def test_week_target_splits_remaining_points_over_weeks_left():
    from datetime import date
    from app.lesson_points import week_target
    goal = {"target_primary": 20, "deadline": date(2026, 10, 12)}
    assert close(week_target(goal, date(2026, 9, 21), 12), 2)
    assert week_target(goal, date(2026, 9, 21), 25) == 0


def test_the_forecast_adds_what_solving_the_homework_would_bring():
    from app.lesson_points import extra_gain

    tasks, a1, a2, b1, _earned = base()
    solved = {ids(a1)[0]}
    assert close(extra_gain(tasks, solved, {ids(a1)[1], ids(a2)[0]}), 0.4 * (1 / 4) / 2 + 0.35 * (1 / 2) / 2)
    assert close(extra_gain(tasks, solved, {ids(a1)[0]}), 0)
    assert close(extra_gain(tasks, solved, set()), 0)


def test_the_forecast_counts_a_finished_level_in_full():
    from app.lesson_points import extra_gain

    lvl = level(2, 1)
    tasks = tree({90: {1: {"lvl1": lvl}}})
    gain = extra_gain(tasks, set(), {ids(lvl, "controls")[0]})
    assert close(gain, 0.4)
