from app import database


async def sessions(db) -> int:
    return await db.fetchval("SELECT sessions FROM pg_stat_database WHERE datname = current_database()")


async def test_requests_reuse_pooled_connections(db, content, student):
    variation = await content.variation()
    await student.ok("GET", "/users/me/progress")
    before = await sessions(db)
    for _ in range(30):
        await student.ok("POST", "/api/problems/batch", json={"problem_ids": [variation.problem(1, 1).id]})
    assert await sessions(db) - before <= 1


async def test_connections_return_to_the_pool_after_errors(student):
    for _ in range(3 * database.DB_POOL_SIZE):
        assert (await student.get("/api/tests/999999/solve")).status_code == 404
        assert (await student.post("/api/lessons/homework", json={})).status_code in (403, 422)
    pool = await database.get_pool()
    assert pool.get_idle_size() == pool.get_size()


async def test_the_pool_survives_killed_connections(db, student):
    await student.ok("GET", "/users/me/progress")
    await db.execute(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
        "WHERE datname = current_database() AND pid <> pg_backend_pid()"
    )
    for _ in range(3):
        assert (await student.get("/users/me/progress")).status_code == 200


async def test_every_pooled_connection_decodes_jsonb(db, content, teacher):
    variation = await content.variation()
    for _ in range(database.DB_POOL_SIZE + 2):
        attempts = await teacher.ok("POST", "/api/problems/batch", json={"problem_ids": [variation.problem(1, 1).id]})
        assert attempts["problems"][str(variation.problem(1, 1).id)][0]["content"]["text"].startswith("Условие")
