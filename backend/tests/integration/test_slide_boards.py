from .conftest import UPLOADS_DIR
from .helpers import WRONG, publish_all, submit
from .test_security import place
from .test_solutions import BASE, live_solutions, shown, solutions_url


def board_with(*srcs: str) -> dict:
    return {
        "v": 1,
        "stage": {"x": 0, "y": 0, "w": 720, "h": 540},
        "free": False,
        "objects": [
            {"id": str(i), "type": "image", "src": src, "x": 2000, "y": 0, "w": 100, "h": 100}
            for i, src in enumerate(srcs)
        ],
    }


async def test_a_page_keeps_its_board_for_the_teacher_but_students_never_get_it(db, content, teacher, student):
    problem = (await content.variation(attempts=2)).problem(1, 1)
    page = {"html": "<div data-board-slide>видно</div>", "board": board_with(f"{BASE}за рамкой.png")}
    await teacher.ok("PUT", solutions_url(problem), json={"analytical": [page, {"html": "<p>старая</p>"}]})
    assert (await live_solutions(db, problem))["analytical"] == [
        {**page, "hidden": False}, {"html": "<p>старая</p>", "hidden": False},
    ]
    await submit(student, problem, 1, WRONG)
    assert (await shown(student, problem))["analytical"] == [
        {"html": "<div data-board-slide>видно</div>", "hidden": False}, {"html": "<p>старая</p>", "hidden": False},
    ]
    assert (await shown(teacher, problem, student.id))["analytical"][0]["board"] == page["board"]


async def test_an_image_left_outside_the_slide_is_kept_on_disk_but_not_served_to_students(db, content, teacher, student):
    folder = UPLOADS_DIR / "correct-solutions" / "analytical"
    place("correct-solutions", "analytical", "за рамкой.png")
    problem = (await content.variation(attempts=2)).problem(1, 1)
    page = {"html": "<div data-board-slide></div>", "board": board_with(f"{BASE}за рамкой.png")}
    await teacher.ok("PUT", solutions_url(problem), json={
        "analytical": [page], "session_uploads": {"analytical": ["за рамкой.png"]},
    })
    assert (folder / "за рамкой.png").exists()
    await submit(student, problem, 1, WRONG)
    assert (await student.get("/uploads/correct-solutions/analytical/за рамкой.png")).status_code == 404

    await teacher.ok("PUT", solutions_url(problem), json={"analytical": []})
    assert not (folder / "за рамкой.png").exists()


async def test_a_theory_slide_saves_its_board_and_students_see_only_the_stage(db, teacher, student):
    slide = (await teacher.ok("POST", "/api/theory/slides", json={"task_id": 5}))["id"]
    board = board_with("http://localhost/backend/uploads/theory/x.png")
    await teacher.ok("PUT", f"/api/theory/slides/{slide}", json={"text": "<div data-board-slide>слайд</div>", "board": board})
    await publish_all(teacher, db)

    def find(slides):
        return next(s for s in slides if s["id"] == slide)

    mine = find((await teacher.ok("GET", "/api/theory/slides"))["slides"])
    assert mine["content"] == {"text": "<div data-board-slide>слайд</div>", "board": board}
    theirs = find((await student.ok("GET", "/api/theory/slides"))["slides"])
    assert theirs["content"] == {"text": "<div data-board-slide>слайд</div>"}

    await teacher.ok("PUT", f"/api/theory/slides/{slide}", json={"text": "<p>без доски</p>"})
    await publish_all(teacher, db)
    assert find((await teacher.ok("GET", "/api/theory/slides"))["slides"])["content"] == {"text": "<p>без доски</p>"}
