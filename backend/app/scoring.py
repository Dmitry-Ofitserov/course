LEVELS_WEIGHT = {"lvl1": 0.4, "lvl2": 0.35, "lvl3": 0.25}

_CONVERSION_Y = [
    0, 7, 14, 20, 27, 34, 40, 43, 46, 48, 51, 54, 56, 59, 62, 64, 67, 70, 72,
    75, 78, 80, 83, 85, 88, 90, 93, 95, 98, 100,
]


def _convert_score(primary: float) -> float:
    if primary <= 0:
        return 0.0
    if primary >= 29:
        return 100.0
    lower = int(primary)
    diff = primary - lower
    return _CONVERSION_Y[lower] + diff * (_CONVERSION_Y[lower + 1] - _CONVERSION_Y[lower])


def level_progress(problems: list, controls: list) -> float:
    if controls and all(controls):
        return 1.0
    flags = problems + controls
    return sum(1 for f in flags if f) / len(flags) if flags else 0.0


def task_weight(task_key) -> int:
    key = str(task_key)
    if key == "19":
        return 3
    if key in ("26", "27"):
        return 2
    return 1


def _variation_progress(variation: dict) -> float:
    total = 0.0
    for level_key, level in variation["levels"].items():
        level_value = level_progress(
            [p["solvedAttempt"] > 0 for p in level["problems"]],
            [c["solvedAttempt"] > 0 for c in level["controls"]],
        )
        total += LEVELS_WEIGHT.get(level_key, 0) * level_value
    return total


def compute_scores(tasks: dict) -> tuple[float, float]:
    primary = 0.0
    for task_key, task in tasks.items():
        variation_values = [_variation_progress(v) for v in task["variations"].values()]
        task_progress = (
            sum(variation_values) / len(variation_values) if variation_values else 0.0
        )
        primary += task_progress * task_weight(task_key)
    return primary, _convert_score(primary)
