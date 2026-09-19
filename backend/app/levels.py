import asyncpg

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


def pending_controls(controls: list[list[int]], curlvl: int) -> list[dict]:
    pending = []
    for index, solved in enumerate(controls[:curlvl]):
        unsolved = sum(1 for attempt in solved if attempt <= 0)
        if unsolved or not solved:
            pending.append({"level": index + 1, "count": unsolved})
    return pending


async def variation_real_level(conn: asyncpg.Connection, user_id: int, variation_id: int) -> int:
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
    return real_level(walk_controls(rows))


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
