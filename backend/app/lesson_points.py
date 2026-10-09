from .scoring import LEVELS_WEIGHT, _convert_score, level_progress, task_weight
from .study_calendar import lesson_weeks, monday_of

EPS = 1e-9


def _levels(tasks: dict):
    for task_key, task in tasks.items():
        for variation_key, variation in task["variations"].items():
            for level_key, level in variation["levels"].items():
                yield str(task_key), variation_key, level_key, level


def _level_value(level: dict, solved: set) -> float:
    return level_progress(
        [p["id"] in solved for p in level["problems"]],
        [c["id"] in solved for c in level["controls"]],
    )


def _level_score(task_key: str, level_key: str, level: dict, solved: set) -> float:
    return task_weight(task_key) * LEVELS_WEIGHT.get(level_key, 0) * _level_value(level, solved)


def solved_problems(tasks: dict) -> set:
    return {
        problem["id"]
        for _t, _v, _l, level in _levels(tasks)
        for problem in level["problems"] + level["controls"]
        if problem["solvedAttempt"] > 0
    }


def lesson_gains(tasks: dict, baseline: set, earned: dict, lesson_ids: list, variation_counts: dict):
    counts = {str(task_key): len(task["variations"]) for task_key, task in tasks.items()}
    levels = {}
    level_of = {}
    for task_key, variation_key, level_key, level in _levels(tasks):
        levels[(task_key, variation_key, level_key)] = level
        for problem in level["problems"] + level["controls"]:
            level_of[problem["id"]] = (task_key, variation_key, level_key)

    solved = set(baseline)
    score = sum(
        _level_score(t, l, level, solved) / counts[t] for (t, _v, l), level in levels.items()
    )
    result = {}
    for lesson_id in lesson_ids:
        new = earned.get(lesson_id, set())
        after = solved | new
        before = score
        gain = 0.0
        touched = set()
        for key in {level_of[p] for p in new if p in level_of}:
            task_key, _variation_key, level_key = key
            level = levels[key]
            delta = _level_score(task_key, level_key, level, after) - _level_score(task_key, level_key, level, solved)
            score += delta / counts[task_key]
            gain += delta / variation_counts.get(lesson_id, {}).get(task_key, counts[task_key])
            touched.add(task_key)
        solved = after
        result[lesson_id] = {"before": before, "gain": gain, "tasks": touched}
    return result, counts


def extra_gain(tasks: dict, solved: set, extra: set) -> float:
    counts = {str(task_key): len(task["variations"]) for task_key, task in tasks.items()}
    after = solved | extra
    gain = 0.0
    for task_key, _variation_key, level_key, level in _levels(tasks):
        ids = {p["id"] for p in level["problems"] + level["controls"]}
        if not ids & (extra - solved):
            continue
        delta = _level_score(task_key, level_key, level, after) - _level_score(task_key, level_key, level, solved)
        gain += delta / counts[task_key]
    return gain


async def _live_gains(conn, student_id: int, lessons: list, bucket_for):
    from .routes.users import _compute_user_progress

    progress = await _compute_user_progress(conn, student_id)
    tasks = progress["userProgress"]["tasks"]
    solved_now = solved_problems(tasks)

    first_correct = await conn.fetch(
        """
        SELECT DISTINCT ON (problem_id) problem_id, submitted_at, bucket_lesson_id
        FROM submission_log WHERE user_id = $1 AND is_correct = 1
        ORDER BY problem_id, submitted_at, id
        """,
        student_id,
    )
    earned: dict = {lesson["id"]: set() for lesson in lessons}
    baseline = set(solved_now)
    for row in first_correct:
        problem_id = row["problem_id"]
        if problem_id not in solved_now:
            continue
        lesson_id = row["bucket_lesson_id"]
        if lesson_id is None:
            _kind, lesson_id = bucket_for(row["submitted_at"])
        if lesson_id in earned:
            earned[lesson_id].add(problem_id)
            baseline.discard(problem_id)

    snapshots = {lesson["id"]: lesson["variation_counts"] or {} for lesson in lessons}
    return lesson_gains(tasks, baseline, earned, [lesson["id"] for lesson in lessons], snapshots)


async def settle_points(conn, student_id: int, lessons: list, bucket_for) -> dict:
    if not lessons:
        return {}
    live, counts = await _live_gains(conn, student_id, lessons, bucket_for)
    last_id = lessons[-1]["id"]
    result = {}
    for lesson in lessons:
        lesson_id = lesson["id"]
        row = live[lesson_id]
        if lesson_id == last_id:
            snapshot = dict(lesson["variation_counts"] or {})
            missing = {task: counts[task] for task in row["tasks"] if task not in snapshot}
            if missing:
                await conn.execute(
                    "UPDATE lessons SET variation_counts = $1 WHERE id = $2", {**snapshot, **missing}, lesson_id
                )
            result[lesson_id] = (row["before"], row["before"] + row["gain"], False)
            continue
        before, after = lesson["score_before"], lesson["score_after"]
        if after is None or row["gain"] > after - before + EPS:
            before = row["before"] if after is None else before
            after = before + row["gain"]
            await conn.execute(
                "UPDATE lessons SET score_before = $1, score_after = $2 WHERE id = $3", before, after, lesson_id
            )
        result[lesson_id] = (before, after, True)
    return result


async def student_goal(conn, student_id: int):
    return await conn.fetchrow(
        "SELECT target_primary, deadline, start_week FROM student_goals WHERE student_id = $1",
        student_id,
    )


def weeks_until(deadline, week) -> int:
    return (monday_of(deadline) - week).days // 7 + 1


def week_target(goal, week, score_at_week_start: float) -> float:
    remaining = max(0.0, goal["target_primary"] - score_at_week_start)
    return remaining / weeks_until(goal["deadline"], week)


async def lesson_points(conn, student_id: int, lessons: list, bucket_for, goal) -> dict:
    scores = await settle_points(conn, student_id, lessons, bucket_for)

    weeks = lesson_weeks(lessons)
    per_week: dict = {}
    for lesson in lessons:
        per_week.setdefault(weeks[lesson["id"]], []).append(lesson)

    def stored_or_replayed(lesson):
        return scores[lesson["id"]]

    result = {}
    for week, members in per_week.items():
        week_start_score = stored_or_replayed(members[0])[0]
        active = goal is not None and goal["start_week"] <= week <= monday_of(goal["deadline"])
        target = target_secondary = None
        if active:
            weekly = week_target(goal, week, week_start_score)
            target = weekly / len(members)
            target_secondary = (
                _convert_score(week_start_score + weekly) - _convert_score(week_start_score)
            ) / len(members)
        for index, lesson in enumerate(members, start=1):
            before, after, frozen = stored_or_replayed(lesson)
            result[lesson["id"]] = {
                "week": week,
                "weekIndex": index,
                "weekCount": len(members),
                "points": {
                    "before": before,
                    "after": after,
                    "gained": after - before,
                    "gainedSecondary": _convert_score(after) - _convert_score(before),
                    "target": target,
                    "targetSecondary": target_secondary,
                    "frozen": frozen,
                },
            }
    return result
