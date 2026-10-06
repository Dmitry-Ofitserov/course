LEVELS_WEIGHT = {"lvl1": 0.4, "lvl2": 0.35, "lvl3": 0.25}

MAX_PRIMARY = 29
MAX_SECONDARY = 100

DEFAULT_CONVERSION = [
    0, 7, 14, 20, 27, 34, 40, 43, 46, 48, 51, 54, 56, 59, 62, 64, 67, 70, 72,
    75, 78, 80, 83, 85, 88, 90, 93, 95, 98, 100,
]
_CONVERSION_Y = list(DEFAULT_CONVERSION)


def conversion_problem(values: list[int]) -> str | None:
    if len(values) != MAX_PRIMARY + 1:
        return f"Нужно {MAX_PRIMARY + 1} значений — от 0 до {MAX_PRIMARY} первичных баллов"
    for primary, secondary in enumerate(values):
        if not 0 <= secondary <= MAX_SECONDARY:
            return f"{primary} п.: тестовый балл должен быть от 0 до {MAX_SECONDARY}"
    for primary in range(1, len(values)):
        if values[primary] < values[primary - 1]:
            return f"{primary} п.: тестовый балл не может быть меньше, чем за {primary - 1} п."
    return None


def set_conversion(values: list[int]) -> None:
    if conversion_problem(values) is None:
        _CONVERSION_Y[:] = values


async def load_conversion(conn) -> None:
    rows = await conn.fetch("SELECT id, secondary FROM score_conversion ORDER BY id")
    set_conversion([row["secondary"] for row in rows])


def _convert_score(primary: float) -> float:
    if primary <= 0:
        return float(_CONVERSION_Y[0])
    if primary >= MAX_PRIMARY:
        return float(_CONVERSION_Y[MAX_PRIMARY])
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
