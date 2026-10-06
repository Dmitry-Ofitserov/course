async def test_student_solves_a_problem(content, student):
    variation = await content.variation()
    problem = variation.problem(1, 1)
    result = await student.ok("POST", f"/api/problems/{problem.id}/submit",
                              json={"attempt_position": 1, "answer": problem.answers[0]})
    assert result["isCorrect"] == 1


async def test_each_test_starts_from_an_empty_database(db):
    assert await db.fetchval("SELECT count(*) FROM users") == 0
    assert await db.fetchval("SELECT count(*) FROM content_revisions") == 0


async def test_login_route_sets_the_cookie(users, anonymous):
    await users.create("student", "Маша")
    response = await anonymous.post("/auth/login", data={"username": "Маша", "password": "секрет-123"})
    assert response.status_code == 204
    assert "course_auth" in response.cookies
    assert (await anonymous.get("/users/me")).json()["login"] == "Маша"
