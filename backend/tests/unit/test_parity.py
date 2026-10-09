import json
import math

import pytest

from app.levels import medal_level, pending_controls, real_level, walk_controls
from app.scoring import compute_scores
from tests.conftest import FIXTURES_DIR


def load(name: str) -> list[dict]:
    return json.loads((FIXTURES_DIR / "scoring" / name).read_text(encoding="utf-8"))


def as_tree(tasks: dict) -> dict:
    return {
        task: {"variations": {
            variation: {"levels": {
                key: {
                    "problems": [{"solvedAttempt": s} for s in level["problems"]],
                    "controls": [{"solvedAttempt": s} for s in level["controls"]],
                }
                for key, level in levels.items()
            }}
            for variation, levels in variations.items()
        }}
        for task, variations in tasks.items()
    }


def as_rows(levels: dict) -> list[dict]:
    rows = []
    for key in ("lvl1", "lvl2", "lvl3"):
        level = levels.get(key, {"controls": []})
        hidden = set(level.get("hidden", []))
        rows.append({"title": key, "is_hidden": False, "solved_attempt": 0})
        for index, solved in enumerate(level["controls"]):
            rows.append({
                "title": "control" if index == 0 else "",
                "is_hidden": index in hidden,
                "solved_attempt": solved,
            })
    return rows


@pytest.mark.parametrize("case", load("scores.json"), ids=lambda case: case["name"])
def test_scores(case):
    primary, secondary = compute_scores(as_tree(case["tasks"]))
    assert math.isclose(primary, case["primary"], abs_tol=1e-9)
    assert math.isclose(secondary, case["secondary"], abs_tol=1e-9)
    for task, expected in case["taskProgress"].items():
        alone, _ = compute_scores(as_tree({task: case["tasks"][task]}))
        weight = 3 if task == "19" else 2 if task in ("26", "27") else 1
        assert math.isclose(alone / weight, expected, abs_tol=1e-9)


@pytest.mark.parametrize("case", load("levels.json"), ids=lambda case: case["name"])
def test_levels(case):
    controls = walk_controls(as_rows(case["levels"]))
    real = real_level(controls)
    curlvl = medal_level(controls, case["stored"])
    assert real == case["realLevel"]
    assert curlvl == case["curlvl"]
    assert pending_controls(controls, curlvl) == case["pendingControls"]
