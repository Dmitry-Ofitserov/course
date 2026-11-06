import base64 as _b64
SPEC = json.loads(_b64.b64decode(SPEC_B64).decode())
TASK = SPEC["task"]
result = {"task": TASK, "variations": []}

for vid in SPEC.get("delete_variations", []):
    print("удаление вариации", vid, call("DELETE", f"/tasks/variations/{vid}"))
for sid in SPEC.get("delete_slides", []):
    print("удаление слайда", sid, call("DELETE", f"/api/theory/slides/{sid}"))

for var in SPEC["variations"]:
    vid = call("POST", f"/tasks/{TASK}/variations", {"title": var["title"], "task_title": SPEC["task_title"]})["id"]
    markers = {int(r["title"][3]): r["id"] for r in sql("SELECT id, title FROM task_tree WHERE parent_id = $1 ORDER BY position", vid)}
    placed = []
    for level in (1, 2, 3):
        prev = None
        for pr in [x for x in var["problems"] if x["level"] == level]:
            pid = markers[level] if prev is None else insert_problem(prev)
            prev = pid
            att = attempts(pid)[0]
            set_content(att, pr["text"], pr["answer"])
            set_solutions(att, code=[pr["code"]], analytical=[{"html": pr["page"]}])
            placed.append((pr, pid, att))
    for level in (1, 2, 3):
        for pr, pid, att in reversed([x for x in placed if x[0]["level"] == level and x[0]["control"]]):
            move(pid, "down")
    used = {t for pr, _, _ in placed for t in pr["tags"]}
    tag_ids, topic_ids = {}, {}
    for topic, tags in var["structure"].items():
        tags = [t for t in tags if t in used]
        if not tags:
            continue
        tid = create_topic(vid, topic)
        topic_ids[topic] = tid
        for t in tags:
            tag_ids[t] = create_tag(tid, t)
    for pr, pid, att in placed:
        mark(pid, [tag_ids[t] for t in pr["tags"]])
    result["variations"].append({"id": vid, "title": var["title"], "topics": topic_ids, "tags": tag_ids,
                                 "problems": [{"level": pr["level"], "control": pr["control"], "id": pid, "attempt": att,
                                               "answer": pr["answer"], "tags": pr["tags"]} for pr, pid, att in placed]})
    print("вариация", vid, var["title"], "задач", len(placed))

for i, html_ in enumerate(SPEC.get("slides", [])):
    sid = new_slide(TASK)
    set_slide(sid, html_)
    result.setdefault("slides", []).append(sid)

print("RESULT " + json.dumps(result, ensure_ascii=False))
