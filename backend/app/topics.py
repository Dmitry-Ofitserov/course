from dataclasses import dataclass

from . import staging


@dataclass
class ProblemState:
    level: int
    solved: bool
    closed: bool


def problem_closed(progress, solved_attempt, reopened) -> bool:
    if solved_attempt:
        return True
    frontier = round(progress) if progress % 1 >= 0.8 else progress // 1
    return any(position not in (reopened or ()) for position in range(1, int(frontier)))


async def load(conn) -> dict:
    topics = await conn.fetch("SELECT id, title, variation_id, position, is_basic FROM topics ORDER BY position, id")
    tags = await conn.fetch("SELECT id, topic_id, title, position FROM tags ORDER BY position, id")
    topic_links = await conn.fetch("SELECT topic_id, task_tree_id FROM topics_has_task_tree")
    tag_links = await conn.fetch("SELECT tag_id, task_tree_id FROM tags_has_task_tree")
    by_variation: dict[int, list] = {}
    for row in topics:
        by_variation.setdefault(row["variation_id"], []).append(row)
    tags_of: dict[int, list] = {}
    for row in tags:
        tags_of.setdefault(row["topic_id"], []).append(row)
    topic_problems: dict[int, list] = {}
    for row in topic_links:
        topic_problems.setdefault(row["topic_id"], []).append(row["task_tree_id"])
    tag_problems: dict[int, list] = {}
    for row in tag_links:
        tag_problems.setdefault(row["tag_id"], []).append(row["task_tree_id"])
    return {
        "by_variation": by_variation,
        "tags_of": tags_of,
        "topic_problems": topic_problems,
        "tag_problems": tag_problems,
    }


def home_levels(data: dict, variation_id: int, level_of: dict) -> dict:
    found = {}
    for topic in data["by_variation"].get(variation_id, []):
        for tag in data["tags_of"].get(topic["id"], []):
            levels = [level_of[p] for p in data["tag_problems"].get(tag["id"], []) if p in level_of]
            found[tag["id"]] = (tag["title"], min(levels) if levels else None)
    return found


def variation_topics(data: dict, variation_id: int, problems: dict, reveal_all: bool) -> list:
    result = []
    for topic in data["by_variation"].get(variation_id, []):
        tags = []
        for tag in data["tags_of"].get(topic["id"], []):
            members = sorted(p for p in set(data["tag_problems"].get(tag["id"], [])) if p in problems)
            if not members and not reveal_all:
                continue
            tags.append({
                "id": tag["id"],
                "title": tag["title"],
                "level": min(problems[p].level for p in members) if members else None,
                "total": len(members),
                "problems": [p for p in members if reveal_all or problems[p].closed],
            })
        members = sorted(p for p in set(data["topic_problems"].get(topic["id"], [])) if p in problems)
        if not reveal_all and not tags and not members:
            continue
        result.append({
            "id": topic["id"],
            "title": topic["title"] or "",
            "basic": topic["is_basic"],
            "level": min(problems[p].level for p in members) if members else None,
            "total": len(members),
            "problems": [p for p in members if reveal_all or problems[p].closed],
            "tags": tags,
        })
    return result


async def problem_marks(conn, problem_id: int) -> dict:
    topic_ids = [row["topic_id"] for row in await conn.fetch(
        "SELECT topic_id FROM topics_has_task_tree WHERE task_tree_id = $1 ORDER BY topic_id", problem_id,
    )]
    tag_ids = [row["tag_id"] for row in await conn.fetch(
        "SELECT tag_id FROM tags_has_task_tree WHERE task_tree_id = $1 ORDER BY tag_id", problem_id,
    )]
    return {"topicIds": topic_ids, "tagIds": tag_ids}


async def unlocked_subjects(conn, user_id: int) -> set:
    rows = await conn.fetch(
        "SELECT task_tree_id, progress, solved_attempt, reopened FROM user_progress WHERE user_id = $1", user_id,
    )
    closed = [
        row["task_tree_id"] for row in rows
        if problem_closed(row["progress"], row["solved_attempt"], row["reopened"])
    ]
    if not closed:
        return set()
    subjects = set()
    for row in await conn.fetch(
        "SELECT DISTINCT topic_id FROM topics_has_task_tree WHERE task_tree_id = ANY($1::int[])", closed,
    ):
        subjects.add(("topic", str(row["topic_id"])))
    for row in await conn.fetch(
        """
        SELECT DISTINCT l.tag_id, g.topic_id FROM tags_has_task_tree l JOIN tags g ON g.id = l.tag_id
        WHERE l.task_tree_id = ANY($1::int[])
        """,
        closed,
    ):
        subjects.add(("tag", str(row["tag_id"])))
        subjects.add(("topic", str(row["topic_id"])))
    return subjects


async def _drop_tooltips(conn, subject_type: str, ids: list) -> None:
    if not ids:
        return
    tooltip_ids = [row["id"] for row in await conn.fetch(
        "DELETE FROM info_tooltips WHERE subject_type = $1 AND subject_key = ANY($2::text[]) RETURNING id",
        subject_type, [str(i) for i in ids],
    )]
    if tooltip_ids:
        await staging.forget_entities(conn, "tooltip", tooltip_ids)


async def delete_tags(conn, tag_ids: list) -> None:
    if not tag_ids:
        return
    await conn.execute("DELETE FROM tags_has_task_tree WHERE tag_id = ANY($1::int[])", tag_ids)
    await conn.execute("DELETE FROM tags WHERE id = ANY($1::int[])", tag_ids)
    await _drop_tooltips(conn, "tag", tag_ids)


async def delete_topics(conn, topic_ids: list) -> None:
    if not topic_ids:
        return
    await delete_tags(conn, [row["id"] for row in await conn.fetch(
        "SELECT id FROM tags WHERE topic_id = ANY($1::int[])", topic_ids,
    )])
    await conn.execute("DELETE FROM topics_has_task_tree WHERE topic_id = ANY($1::int[])", topic_ids)
    await conn.execute("DELETE FROM topics WHERE id = ANY($1::int[])", topic_ids)
    await _drop_tooltips(conn, "topic", topic_ids)
