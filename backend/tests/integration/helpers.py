from .builders import Problem

WRONG = ["неверно"]


async def submit(api, problem: Problem, position: int = 1, answer: list[str] | None = None, student_id: int | None = None) -> dict:
    params = {"student_id": student_id} if student_id is not None else None
    answer = problem.answers[position - 1] if answer is None else answer
    return await api.ok("POST", f"/api/problems/{problem.id}/submit",
                        json={"attempt_position": position, "answer": answer}, params=params)


async def expire_cooldown(db, user_id: int) -> None:
    await db.execute(
        "UPDATE user_solutions SET submission_time = submission_time - interval '61 seconds' WHERE user_id = $1",
        user_id,
    )


async def progress_row(db, user_id: int, node_id: int) -> dict | None:
    row = await db.fetchrow(
        "SELECT progress, solved_attempt, last_attempts FROM user_progress WHERE user_id = $1 AND task_tree_id = $2",
        user_id, node_id,
    )
    return dict(row) if row else None


async def my_variation(api, task: int, position: int, draft: bool = False) -> dict | None:
    tree = (await api.ok("GET", "/users/me/progress", draft=draft))["userProgress"]["tasks"]
    return (tree.get(str(task)) or {}).get("variations", {}).get(str(position))


async def student_variation(api, student_id: int, task: int, position: int, draft: bool = False) -> dict | None:
    tree = (await api.ok("GET", f"/users/{student_id}/progress", draft=draft))["userProgress"]["tasks"]
    return (tree.get(str(task)) or {}).get("variations", {}).get(str(position))


async def batch(api, problem_ids: list[int], user_id: int | None = None, draft: bool = False) -> dict:
    body = {"problem_ids": problem_ids}
    if user_id is not None:
        body["user_id"] = user_id
    return (await api.ok("POST", "/api/problems/batch", json=body, draft=draft))["problems"]


async def publish_all(teacher, db) -> dict:
    ids = [row["id"] for row in await db.fetch("SELECT id FROM content_revisions WHERE state = 'draft'")]
    return await teacher.ok("POST", "/api/staging/publish", json={"revision_ids": ids})
