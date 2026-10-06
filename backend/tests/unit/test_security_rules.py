from pathlib import Path

import pytest
from fastapi import HTTPException

from app.routes.board import BOARD_IMAGE_PREFIX, MAX_OBJECT_BYTES, _acceptable
from app.security import app_route, child_dir, validate_login


@pytest.mark.parametrize("login", ["Петя", "Никита В.орапрr", "Игорь Д.", "Александр Гребеников", "  Маша  "])
def test_real_names_pass(login):
    assert validate_login(login) == login.strip()


@pytest.mark.parametrize("login", [
    "", "   ", "я" * 65, "..", ".", "../theory", "a/b", "a\\b", ".скрытый", "tab\tname", "line\nbreak",
    "x\u202Ey", "zero​width", "nul\x00",
])
def test_names_that_could_become_paths_or_spoofs_are_refused(login):
    with pytest.raises(HTTPException) as error:
        validate_login(login)
    assert error.value.status_code == 400


def test_child_dir_stays_inside(tmp_path: Path):
    assert child_dir(tmp_path, "Петя") == (tmp_path / "Петя").resolve()
    for name in ("..", "../x", "a/../../x", ".", "", ".hidden"):
        with pytest.raises(HTTPException):
            child_dir(tmp_path, name)


@pytest.mark.parametrize("route, ok", [
    ("/tasks/17/variations/1/levels/2?problem=3&attempt=2", True),
    ("/", True),
    ("//evil.example/login", False),
    ("/\\evil.example", False),
    ("https://evil.example/login", False),
    ("javascript:alert(1)", False),
    ("/ok\nnext", False),
    ("/" + "a" * 600, False),
    (None, False),
    (42, False),
])
def test_only_in_site_routes_are_relayed(route, ok):
    assert app_route(route) is ok


def test_board_accepts_own_images_and_ordinary_objects():
    assert _acceptable({"id": "1", "type": "image", "src": BOARD_IMAGE_PREFIX + "доска.png"})
    assert _acceptable({"id": "2", "type": "line", "points": [[0, 0], [1, 1]]})


@pytest.mark.parametrize("obj", [
    {"id": "1", "type": "image", "src": "https://evil.example/pixel.png"},
    {"id": "1", "type": "image", "src": "javascript:alert(1)"},
    {"id": "1", "type": "image", "src": BOARD_IMAGE_PREFIX + "../../api/backups"},
    {"id": "1", "type": "image"},
    {"id": "1", "type": "line", "points": "x" * (MAX_OBJECT_BYTES + 1)},
    "not an object",
])
def test_board_refuses_foreign_images_and_huge_objects(obj):
    assert not _acceptable(obj)
