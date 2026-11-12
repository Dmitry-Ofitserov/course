import base64 as _b64
import asyncio as _aio

from app import staging as _staging
from app.database import connection as _connection
from app.routes.tasks import _marker_titles, _problem_segments, _stage_problem_order, _variation_problems

SPEC = json.loads(_b64.b64decode(SPEC_B64).decode())
TEACHER = sql("SELECT id FROM users WHERE role = 'teacher' ORDER BY id LIMIT 1")[0]["id"]
result = {}


def stored(aid):
    c = sql("SELECT content FROM problem_variations WHERE id = $1", aid)[0]["content"]
    return json.loads(c) if isinstance(c, str) else c


def reorder(vid, order):
    async def go():
        async with _connection() as conn:
            async with conn.transaction():
                _t, _v, nodes, _i, parent = await _variation_problems(conn, order[0][0])
                by_id = {n["id"]: n for n in nodes}
                assert set(by_id) == {pid for pid, _, _ in order}, (sorted(by_id), sorted(p for p, _, _ in order))
                desired = [by_id[pid] for pid, _, _ in order]
                titles = _marker_titles(_problem_segments(nodes), [(lvl, bool(ctrl)) for _, lvl, ctrl in order])
                await _stage_problem_order(conn, parent, desired, titles, TEACHER)
                await _staging.bump_version(conn)
                return titles
    return _aio.run(go())


for key in ("a", "b"):
    var = SPEC[key]
    vid = var["id"]
    out = {"variation": vid, "problems": []}

    for topic in topics(vid)["topics"]:
        call("DELETE", f"/api/topics/{topic['id']}")
    print(key, "старые темы удалены")
    rename_variation(vid, var["title"])

    last = sql("SELECT id FROM task_tree WHERE parent_id = $1 ORDER BY position DESC, id DESC LIMIT 1", vid)[0]["id"]
    for p in var["problems"]:
        if p["pid"] is None:
            p["pid"] = insert_problem(last)
            last = p["pid"]

    for p in var["problems"]:
        have = attempts(p["pid"])
        ids = []
        for i, att in enumerate(p["attempts"]):
            aid = have[i] if i < len(have) else add_attempt(p["pid"])
            ids.append(aid)
            if att.get("keep"):
                old = stored(aid)
                body = att.get("text") or old.get("text") or ""
                if att.get("head"):
                    head = "подаётся натуральное число N" + att["head"] + "."
                    if head not in body:
                        assert "подаётся натуральное число N." in body, aid
                        body = body.replace("подаётся натуральное число N.", head, 1)
                set_content(aid, body, att["answer"])
                if "code" in att:
                    set_solutions(aid, code=att["code"])
                elif "alt" in att:
                    current = [c for c in (old.get("solutions") or {}).get("code") or [] if c.strip()]
                    set_solutions(aid, code=current[:1] + [att["alt"]])
            else:
                set_content(aid, att["text"], att["answer"])
                if att.get("code"):
                    set_solutions(aid, code=att["code"])
        out["problems"].append({"pid": p["pid"], "level": p["level"], "control": p["control"], "attempts": ids,
                                "answers": [a["answer"][0] for a in p["attempts"]], "tags": p["tags"]})
        print(key, "задача", p["pid"], "попытки", ids)

    titles = reorder(vid, [(p["pid"], p["level"], p["control"]) for p in var["problems"]])
    print(key, "порядок записан, маркеры:", [t for t in titles if t])

    tag_ids = {}
    out["topics"] = {}
    for topic, tags in var["structure"].items():
        tid = create_topic(vid, topic)
        out["topics"][topic] = tid
        for t in tags:
            tag_ids[t] = create_tag(tid, t)
    for p in var["problems"]:
        mark(p["pid"], [tag_ids[t] for t in p["tags"]])
    out["tags"] = tag_ids
    result[key] = out
    print(key, "темы и условия созданы, задачи помечены")

print("RESULT " + json.dumps(result, ensure_ascii=False))
