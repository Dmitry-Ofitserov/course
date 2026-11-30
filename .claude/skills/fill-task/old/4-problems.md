# Stage 4 — generate and write the problems

Work variation by variation (or level by level for big ones); show the tutor the conditions **before** writing them to the server if they asked for that in the log («Порядок проверки»), otherwise write drafts and let them review on the site.

## 3a. Prepare locally (scratchpad)

For every attempt:
- Write the condition in the HTML style of the task's existing conditions — read one with `show(NN, text=None)` or `batch([...])` first (`<div>` lines or `<br>`, `&gt;`/`&lt;`, `<sub>`/`<sup>`, `$…$` for formulas, tables with `colspan`/`rowspan` only).
- Work out the answer **by brute force**, independently of the reference solution, and check the two agree.
- The reference code is the approved stage-1 program with the problem's conditions applied — no new solving method here. Run the exact reference code you will store. Code style: whatever the log's «Решения» says (ask the tutor once if empty). The first solution is the way the tutor teaches (e.g. nested `for` loops); shortcuts such as `itertools.product` only ever go in as a **second** solution (tutor's rule, 10.11.2026). Keep the tutor's existing code as the first solution when it is correct.
- The tutor's stored answers may be wrong: recompute every existing answer by brute force and, when they differ, use yours and list the change in the log.
- For «find the smallest/largest A»-type problems check A−1 fails and A passes. Design traps (wrong range, A or x from 0, off-by-one, ≥ vs >) so they give **different** answers from the right one.
- Answers are lists; ints where the task's stored answers are ints, strings where leading zeros or letters matter. Two-column answers follow the task's answer count (CLAUDE.md «Поля ответа»).
- Data files: generate them locally, check the answer against the file, keep a copy next to the step script.

## 3b. Back up, then write as the tutor

```bash
timeout 300 ssh -o BatchMode=yes -o ConnectTimeout=30 course@46.8.220.95 'cd ~/course && docker compose exec -T db pg_dump -U postgres -d course --data-only -t task_tree -t problem_variations -t content_revisions -t content_changesets -t topics -t tags -t topics_has_task_tree -t tags_has_task_tree > pre-deploy/before-taskNN-<what>-$(date +%Y%m%d-%H%M).sql'
scp course@46.8.220.95:'~/course/pre-deploy/before-taskNN-<what>-*.sql' /home/dima/server-backups/
```

Then a step script, piped after `tools/content/content_ops.py` exactly as in step 0. The helper's functions (read its docstrings): `new_variation`, `rename_variation`, `insert_problem(after_id)` (returns the problem id; chain inserts after the previous new one), `move(id, "down")`, `add_attempt`, `attempts(problem_id)`, `set_content(attempt, text, answer, files=None)`, `upload_condition_file(attempt, name, bytes)`, `set_solutions(attempt, code=[...])`, `create_topic`, `create_tag`, `mark(problem_id, tag_ids)`, `delete_problem`, `show`, `topics`, `sql`.

What lands how:
- **Drafts** (the tutor reviews and publishes): new variations/problems/attempts (hidden rows with a `create` revision), positions, markers, conditions and answers.
- **Immediate**: reference solutions (invisible while their attempt is unpublished) and **topics/tags and their links** — they're classification. Students see only tags used on visible problems they have closed, so tagging unpublished problems shows them nothing; retagging a *published* problem does take effect at once — say so to the tutor before doing it.
- A new variation comes with three problems, one per level, each already titled `lvl1`/`lvl2`/`lvl3` (the marker *is* the first problem of the level). Insert the rest after them.
- To make controls: insert them at the end of the level, then `move(id, "down")` on the new controls **last first** — moving past the level's last problem switches it into the control group and writes the `control` marker. A move that changes a tag's home level answers 409 until `confirm=True`; stop and tell the tutor instead of confirming blindly.
- Never touch real content outside the task the tutor named. Make a step script idempotent where you can (look up what exists before creating) and print every id it creates; put the ids in the log.

## 3c. Read back and hand over

`show(NN, text=None)` and compare with the approved outline: order, level, control markers, answers, tags per problem. Then tell the tutor what to review (variation, level, problem numbers) and that it publishes from `/staging`. Deleting an unpublished problem removes it entirely — a mistake is cheap to redo. Update the log (status, ids, «Ждёт проверки»).
