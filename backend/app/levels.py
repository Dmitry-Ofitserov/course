import asyncpg
from fastapi import HTTPException

LEVEL_COUNT = 3


def walk_controls(rows) -> list[list[int]]:
    controls: list[list[int]] = [[] for _ in range(LEVEL_COUNT)]
    current_level = 1
    is_control = False
    for row in rows:
        title = row["title"]
        if title:
            if title.startswith("lvl"):
                current_level = int(title[3])
                is_control = False
            elif title == "control":
                is_control = True
        if is_control and not row["is_hidden"]:
            controls[current_level - 1].append(row["solved_attempt"] or 0)
    return controls


def real_level(controls: list[list[int]]) -> int:
    level = 0
    for solved in controls:
        if not solved or any(attempt <= 0 for attempt in solved):
            break
        level += 1
    return level


def earned_level(controls: list[list[int]]) -> int:
    earned = 0
    for index, solved in enumerate(controls):
        if not solved:
            break
        if all(attempt > 0 for attempt in solved):
            earned = index + 1
    return earned


def medal_level(controls: list[list[int]], stored: int) -> int:
    return max(stored, earned_level(controls))


def pending_controls(controls: list[list[int]], curlvl: int) -> list[dict]:
    pending = []
    for index, solved in enumerate(controls[:curlvl]):
        unsolved = sum(1 for attempt in solved if attempt <= 0)
        if unsolved or not solved:
            pending.append({"level": index + 1, "count": unsolved})
    return pending


async def variation_earned_level(conn: asyncpg.Connection, user_id: int, variation_id: int) -> int:
    rows = await conn.fetch(
        """
        SELECT t.title, t.is_hidden, up.solved_attempt
        FROM task_tree t
        LEFT JOIN user_progress up ON up.task_tree_id = t.id AND up.user_id = $2
        WHERE t.parent_id = $1
        ORDER BY t.position, t.id
        """,
        variation_id, user_id,
    )
    return earned_level(walk_controls(rows))


async def raise_variation_level(conn: asyncpg.Connection, user_id: int, variation_id: int, level: int):
    await conn.execute(
        """
        INSERT INTO user_progress (user_id, task_tree_id, progress, solved_attempt, last_attempts)
        VALUES ($1, $2, $3, 0, 0)
        ON CONFLICT (user_id, task_tree_id)
        DO UPDATE SET progress = GREATEST(user_progress.progress, EXCLUDED.progress)
        """,
        user_id, variation_id, level,
    )


async def set_variation_level(conn: asyncpg.Connection, user_id: int, variation_id: int, level: int):
    await conn.execute(
        """
        INSERT INTO user_progress (user_id, task_tree_id, progress, solved_attempt, last_attempts)
        VALUES ($1, $2, $3, 0, 0)
        ON CONFLICT (user_id, task_tree_id)
        DO UPDATE SET progress = EXCLUDED.progress
        """,
        user_id, variation_id, level,
    )


def open_level(controls: list[list[int]], stored: int, touched: list[int]) -> int:
    level = 1
    for solved in controls[:-1]:
        if solved and any(attempt <= 0 for attempt in solved):
            break
        level += 1
    return min(LEVEL_COUNT, max([level, stored + 1, *touched]))


def row_levels(rows) -> list[int]:
    levels = []
    current_level = 1
    for row in rows:
        title = row["title"]
        if title and title.startswith("lvl"):
            current_level = int(title[3])
        levels.append(current_level)
    return levels


async def require_level_open(conn: asyncpg.Connection, user, target_id: int, problem_id: int) -> None:
    if user.role == "teacher":
        return
    variation_id = await conn.fetchval("SELECT parent_id FROM task_tree WHERE id = $1", problem_id)
    if variation_id is None:
        return
    rows = await conn.fetch(
        """
        SELECT t.id, t.title, t.is_hidden, up.solved_attempt,
               COALESCE(up.progress, 1) > 1 OR COALESCE(up.solved_attempt, 0) > 0
                   OR COALESCE(up.last_attempts, 0) > 0 AS touched
        FROM task_tree t
        LEFT JOIN user_progress up ON up.task_tree_id = t.id AND up.user_id = $2
        WHERE t.parent_id = $1
        ORDER BY t.position, t.id
        """,
        variation_id, target_id,
    )
    levels = row_levels(rows)
    level = next((lvl for row, lvl in zip(rows, levels) if row["id"] == problem_id), None)
    stored = await conn.fetchval(
        "SELECT progress FROM user_progress WHERE user_id = $1 AND task_tree_id = $2",
        target_id, variation_id,
    )
    touched = [lvl for row, lvl in zip(rows, levels) if row["touched"]]
    highest = open_level(walk_controls(rows), int(stored or 0), touched)
    if level is not None and level > highest:
        raise HTTPException(
            status_code=403,
            detail=f"Уровень {level} ещё не открыт. Сначала решите контрольные уровня {highest}",
        )
