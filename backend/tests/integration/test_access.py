import re

import pytest
from fastapi.routing import APIRoute

from app.auth.backend import current_active_user, current_teacher
from app.main import app

PUBLIC = {("POST", "/auth/login"), ("POST", "/auth/logout"), ("GET", "/"), ("POST", "/api/impersonate/stop/return")}


def _calls(dependant) -> set:
    found = {dependant.call}
    for sub in dependant.dependencies:
        found |= _calls(sub)
    return found


def api_routes(routes=None, prefix: str = ""):
    for route in app.routes if routes is None else routes:
        if hasattr(route, "original_router"):
            yield from api_routes(route.original_router.routes, prefix + route.include_context.prefix)
        elif isinstance(route, APIRoute):
            yield prefix + route.path, route


def _routes(dependency) -> list[tuple[str, str]]:
    result = []
    for path, route in api_routes():
        if dependency not in _calls(route.dependant):
            continue
        for method in sorted(route.methods - {"HEAD", "OPTIONS"}):
            result.append((method, path))
    return sorted(set(result))


TEACHER_ONLY = _routes(current_teacher)
SIGNED_IN = [r for r in _routes(current_active_user) if r not in PUBLIC]


def concrete(path: str) -> str:
    return re.sub(r"\{[^}]+\}", "1", path)


def test_the_matrix_is_not_empty():
    assert len(TEACHER_ONLY) > 60
    assert len(SIGNED_IN) > len(TEACHER_ONLY)


@pytest.mark.parametrize("method, path", TEACHER_ONLY, ids=[f"{m} {p}" for m, p in TEACHER_ONLY])
async def test_teacher_only_routes_refuse_students(student, method, path):
    response = await student.request(method, concrete(path), json={})
    assert response.status_code == 403, response.text


@pytest.mark.parametrize("method, path", SIGNED_IN, ids=[f"{m} {p}" for m, p in SIGNED_IN])
async def test_signed_in_routes_refuse_guests(anonymous, method, path):
    response = await anonymous.request(method, concrete(path), json={})
    assert response.status_code == 401, response.text


async def test_inactive_user_is_refused(users):
    blocked = await users.login_as(await users.create("student", "Заблокирован", is_active=False))
    assert (await blocked.get("/users/me")).status_code == 401


async def test_forged_token_is_refused(users):
    client = users.client(cookies={"course_auth": "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.forged"})
    assert (await client.get("/users/me")).status_code == 401


async def test_wrong_password_is_refused(users, anonymous):
    await users.create("student", "Маша")
    response = await anonymous.post("/auth/login", data={"username": "Маша", "password": "не тот"})
    assert response.status_code == 400
    assert "course_auth" not in response.cookies
