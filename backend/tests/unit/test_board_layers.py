from app.routes.board import _move_before


def _ids(objects):
    return "".join(o["id"] for o in objects)


def test_move_before_keeps_the_moved_objects_order():
    objects = [{"id": i} for i in "abcd"]
    assert _ids(_move_before(objects, ["a", "c"], None)) == "bdac"
    assert _ids(_move_before(objects, ["c", "d"], "a")) == "cdab"


def test_a_missing_anchor_means_the_top_and_unknown_ids_are_ignored():
    objects = [{"id": i} for i in "abc"]
    assert _ids(_move_before(objects, ["a", "z"], "gone")) == "bca"
