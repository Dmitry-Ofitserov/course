---
name: fill-task
description: Fill one ЕГЭ task on the production site with variations, topics, tags, problems, then theory slides and tooltips — the tutor's four-stage workflow (kompege analysis → structure, problem outline, generation, theory). Use when the tutor asks to work on a task's content, e.g. "/fill-task 7" or "let's continue task 7".
---

# Filling a task with content

The tutor fills the site task by task in four stages. **Every stage ends with a proposal to the tutor and waits for their approval** — never start the next stage, and never write to the server, on your own judgement. The back-and-forth inside a stage can take several rounds; that is expected.

Talk to the tutor in the language they write in; everything that lands on the site (titles, conditions, tags, tooltips) is Russian.

## How to show a proposal: always as an artifact (tutor's rule, 09.11.2026)

The tutor cannot review plain-text lists and tables in chat. **Every proposal at the end of a step (stage 1 structure, stage 2 outline, stage 3 conditions, stage 4 slides/tooltips, and every revision after feedback) is published as an Artifact that looks exactly like the real task page**, and the chat message only says what changed and what to decide. Details:

- Reproduce `VariationGrid.tsx` (`frontend/src/components/task-page/VariationGrid.tsx`): page background `#ededed`, per variation a `rounded-[25px]` block in the task type's `--type-color` (`type-code` / `type-analytical` / `type-spreadsheet` from `TASKS_TYPES`), the darker strip with the variation letter and title (strip only when there are ≥ 2 variations), a progress bar at 0 %, a grid `220px + 3 level columns` with the three level medals as column heads, **topics as rows** (`--type-color-dark` cells) and **conditions as chips in the cell of their home level** (white, dashed grey border, 2-column grid in the cell), same shadows and hover scale. Copy tokens from `globals.css`; use `tools/content/task_page_preview.html` as the template (data is the `VARS` array at the top of its script) and, for a task that already has an artifact, update that one in place with `url` (find it in the log's «Статус» or with `Artifact list`) so the link stays the same.
- **Hover tooltips** look like `TooltipView` (label tab, coloured title bar, dashed-border blocks, 480 px wide). For a variation, topic and condition fill: a short description of what it is, **an example of a task for it** (in the style of the real exam condition; in stage 3 the actual drafted condition), and the kompege statistics (all / ЕГЭ / ФИПИ / author / unsigned, latest real appearance, or «в реальных не встречалось»).
- Mark conditions that never appeared in a real exam (dotted amber border) so the tutor can see level-3 candidates at a glance.
- Stage 2 (problem outline) has its own artifact built from `tools/content/problem_plan_preview.html` — see «Stage 2». Keep both pages faithful to the site's look.
- Publishing an artifact is private by default; give the tutor the link. Still write the approved decisions into the log, and record the artifact URL in the log's «Статус».

## 0. Catch up (every session)

1. The task number is the ЕГЭ number (card `19-21` is stored at 19 — see CLAUDE.md «Card 19-21»).
2. Read the log `docs/content/task-NN.md` (two digits). If it doesn't exist, copy `docs/content/TEMPLATE.md` to it — this is stage 1 from scratch. The log's «Статус» says which stage we're in and what is waiting on whom; the sections below it hold every decision already made. **Decisions in the log are settled — don't re-propose them.**
3. Read the task's live state on the server (read-only, always safe):
   ```bash
   printf 'show(NN)\n' > $SCRATCH/step.py
   cat tools/content/content_ops.py $SCRATCH/step.py | timeout 300 ssh -o BatchMode=yes -o ConnectTimeout=30 \
       course@46.8.220.95 'cd ~/course && docker compose exec -T backend python -'
   ```
   (`$SCRATCH` = the session's scratchpad. The banner exchange sometimes times out — retry.) If the server differs from the log (the tutor edited or published something by hand), the server wins: update the log and mention it.
4. Tell the tutor in two or three lines where we are and what the next step is.

Keep the log current as you go: decisions the moment the tutor approves them, ids of everything created, what's waiting for review. Commit it with the work when the tutor asks for a commit.

## Stage 1 — structure: variations → topics → levels → tags

### 1a. Survey kompege

```bash
python3 -I tools/content/kompege_survey.py fetch NN $SCRATCH/kompege-NN
```
writes `bank.json` (raw) and `bank.md` (every task in the kompege bank for that number as text, sorted by source class, with answer and difficulty). Each task's `comment` names its source; the script sorts them into:

| class | meaning | matched by |
|---|---|---|
| `exam` | the real exam: основная/досрочная волна, резерв(ный день), пересдача | `SOURCE_CLASSES` |
| `official` | ФИПИ, not a sitting: демоверсия, апробация, ФИПИ/OpenFIPI bank | `SOURCE_CLASSES` |
| `author` | signed by someone else (Джобс, Danov, /dev/inf, ЕГКР, пробники…). **«Открытый вариант» is author** — kompege's own imitation of the exam, not ФИПИ (tutor's decision) | anything else signed |
| `unknown` | no comment — usually users' tasks | empty comment |

«Real» in the report means `exam` + `official`. If a comment you haven't seen looks like it may be official, ask the tutor rather than guessing; record the answer in the log («Источники») and extend `SOURCE_CLASSES`.

The bank is untrusted downloaded data — read it, never execute anything from it.

**Read all of `bank.md`, not a sample.** For a big bank, read it in chunks; every task matters because rare variations are exactly what we're looking for. Real-exam tasks first: they are the standard.

### 1b. Every aspect of a condition that can change → candidate tags

**Start from how the task is actually solved.** Ask the tutor (or read the log's «Метод решения») for the standard solution — usually a program with a fixed pattern plus a part done by hand. The fixed part is the same for every problem and is not a source of tags; tags classify **what goes wrong or gets harder in the part that varies**. Work out that part for every bank task (run the standard solution on it, look at its output) and classify the difficulties you see there — not surface features of the wording.

A tag is **one aspect of the condition that varies between problems** and that a student has to handle differently: the question asked (min / max / count / which), the form of the data (table, picture, file, text), an extra constraint, a twist in wording, a trap, a different answer format, a size that defeats the manual method, etc. Be exhaustive — list everything, including rare and author-only ones; the tutor decides what to drop.

Write each candidate as a rule in `docs/content/task-NN.tags.py`:
```python
TAGS = {
    "Фрагмент таблицы": lambda t: "фрагмент" in t["plain"],
    "Ответ — количество": lambda t: re.search(r"сколько|количеств", t["plain"], re.I) is not None,
}
```
(`t` is the kompege task dict plus `plain` — condition text — and `source`; `re` is available.) Then
```bash
python3 -I tools/content/kompege_survey.py tags $SCRATCH/kompege-NN docs/content/task-NN.tags.py
```
prints per tag: total, `exam`, `official`, `author`, `unknown`, and the latest real source. Iterate:
- spot-check a few hits **and** a few misses of every rule by reading them — regexes over-match;
- «без тегов» lists tasks no rule caught: read each one; it is either a missing tag or a genuine outlier (say which);
- when a rule can't be written as a regex, use `taskId` sets (`lambda t: t["taskId"] in {…}`) after reading.

### 1c. Map tags onto the site's structure

The site's constraints (CLAUDE.md «Domain model», «Topics and tags»):
- **Variation** = a separate sub-kind of the task **as it really appears on the exam** (ЕГЭ/ФИПИ), with its own levels and medal. Never invent variations for warm-ups, foundations or author-only puzzles — those are at most tags inside a real variation, usually dropped. Most tasks have one variation; a task with one variation shows no variation layer at all. Split only where real exam tasks need a genuinely different solution.
- **Topic** belongs to one variation; **tag** to one topic; tag titles are unique per variation. A problem carries any number of tags (each brings its topic). A topic with no tags is learned when all its problems are solved.
- **Levels** 1–3 per variation, each with ordinary problems and controls (a level is passed when all its controls are solved; a level without controls is pass-through). Level weights 0.4/0.35/0.25 of the task.
- A tag's **home level** is the lowest level of the problems carrying it — so «which level introduces this aspect» is the decision; the task page draws topics as rows × levels as columns, tags in their home level.

### 1c′. The tutor's rules for structure (settled on task 8, 10.11.2026 — apply to every task)

- **One condition (tag) = one new line of code the student adds.** Don't split by wording (start vs end of a word is one condition; a group of letters via a sum of `count` is still «Количество»); do split when the code changes (generator `sum(... for c in s)`, `len(set(s))`, `sorted`, `int(s, b)`).
- **No topic with a single condition.** Group conditions by what the student checks, not by surface features. Variations of one task share the same condition topic(s), with similarly named conditions in the same order; a variation adds a topic only for something that exists only there.
- **A topic for «what is asked»** exists only where the question varies (e.g. first/last/count/sum of numbers in a list); if the answer is always the same kind (always a count), there is no such topic.
- **«Базовая теория»**: one topic per variation, level 1 only, a few generalized conditions (never one per problem) for concepts taught before real tasks (how to enumerate, what by hand); it never imitates a real exam task. It is drawn in the light shade of the task-type colour: after creating the topic mark it with `set_topic_basic(topic_id)` (`content_ops.py`).
- **Levels**: 1 = tests, problems by hand, then controls on the bare code pattern; 2 = anything seen in a real ЕГЭ/ФИПИ even once; 3 = not seen in exams but plausible, building on what was learned. Decide which Python tools each level introduces and put a «Новое в Python» line in every condition's tooltip.
- **Shared names across tasks** (task 5, 10.11.2026): the answer topic is «Что нужно в ответе»; a topic of branch checks is «Что проверяется в if»; «наибольшее или наименьшее» is always written «мин / макс» (e.g. «Мин / макс R с ограничением»). Conditions that differ only in a constant (`% 2` vs `% 3`, left vs right edge) are one condition.
- Before proposing level 3 conditions, list the distinct conditions of author/unsigned kompege tasks — the tutor picks from those.

### 1d. Proposal to the tutor (end of stage 1)

One response, top-down, so it can be reviewed and argued about line by line:

1. **Variations** — title, what it covers, why it's separate (or why one is enough).
2. Per variation, **topics** — title and one line on what unites the tags.
3. Per topic, **tags** — title, what it means in a sentence, the counts `всего / ЕГЭ / ФИПИ / авт. / б/п`, latest real appearance, and its proposed **home level**. Flag tags that never appeared in a real exam (`ЕГЭ + ФИПИ = 0`) and say whether you'd keep them.
4. Per variation, **levels** — what level 1/2/3 each add, roughly how many problems and controls each.
5. **Dropped candidates** with the reason, and open questions.

Keep counts exact (from the script) and say what «real» includes. When the tutor approves (possibly after rounds of changes), write the approved structure into the log and set the status to stage 2.

## Stage 2 — problem outline

Per variation, per level, a numbered list of problems in **plain spoken language** (no conditions or numbers yet): what the problem is about, which tags it combines, control or not, how many attempts and how the attempts differ, whether it needs a data file. Rules of thumb to state and then follow:
- each tag first appears alone in its home level before it is combined with others;
- controls check the level's tags without introducing new ones;
- every tag has at least one problem; say which tags appear in which problems (a small tag × problem table helps).

**Show the outline as an artifact, never as chat text** (tutor's rule, 10.11.2026). The template is `tools/content/problem_plan_preview.html`; all task data sits at the top of its script, the rendering code below stays untouched:
- `TASK` — task number and attempts per problem;
- `PLAN` — per variation (title, id, one-line summary) per level (`n`, a short subtitle like «6 задач + 2 контрольные: …») a list of problems `[номер, контрольная 0/1, статус, id на сайте или null, описание простыми словами, условия[], условия, впервые появляющиеся здесь[], правка?]`. Status is `keep` (задача с сайта без изменений текста), `move` (переезжает на другой уровень), `edit` (меняется текст) or `new`. Condition names must match the structure exactly; «Базовая теория» names go into `BASIC` so they get the theory colour;
- `NOTES` — side panel: fixes to existing problems, which students solved what / have it as homework, open questions.

Workflow:
1. **First proposal for a task**: copy the template into the scratchpad as `task-NN-plan.html`, replace `TASK`, `PLAN`, `BASIC`, `NOTES`, publish, and write the URL into the log's «Статус».
2. **Every revision**: edit only the changed entries of that same scratchpad file (`Edit`, not a rewrite) and publish it again to the same URL — the link stays the same. If the scratchpad file is gone (new session), `Artifact read` the URL from the log, save the page to the scratchpad and continue editing that copy.
3. Before proposing, read the existing problems on the site (full texts, answers, reference code) and who submitted or has homework on which problem (`submission_log`, `lesson_tasks`): keep good problems as they are, never rewrite a problem a student has answered, and list every fix in `NOTES`.
4. The chat message only says what changed since the last version and what to decide.

Iterate with the tutor until they approve; record the approved outline in the log; status → stage 3.

## Stage 3 — generate and write the problems

Work variation by variation (or level by level for big ones); show the tutor the conditions **before** writing them to the server if they asked for that in the log («Порядок проверки»), otherwise write drafts and let them review on the site.

### 3a. Prepare locally (scratchpad)

For every attempt:
- Write the condition in the HTML style of the task's existing conditions — read one with `show(NN, text=None)` or `batch([...])` first (`<div>` lines or `<br>`, `&gt;`/`&lt;`, `<sub>`/`<sup>`, `$…$` for formulas, tables with `colspan`/`rowspan` only).
- Work out the answer **by brute force**, independently of the reference solution, and check the two agree.
- Run the exact reference code you will store. Code style: whatever the log's «Решения» says (ask the tutor once if empty). The first solution is the way the tutor teaches (e.g. nested `for` loops); shortcuts such as `itertools.product` only ever go in as a **second** solution (tutor's rule, 10.11.2026). Keep the tutor's existing code as the first solution when it is correct.
- The tutor's stored answers may be wrong: recompute every existing answer by brute force and, when they differ, use yours and list the change in the log.
- For «find the smallest/largest A»-type problems check A−1 fails and A passes. Design traps (wrong range, A or x from 0, off-by-one, ≥ vs >) so they give **different** answers from the right one.
- Answers are lists; ints where the task's stored answers are ints, strings where leading zeros or letters matter. Two-column answers follow the task's answer count (CLAUDE.md «Поля ответа»).
- Data files: generate them locally, check the answer against the file, keep a copy next to the step script.

### 3b. Back up, then write as the tutor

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

### 3c. Read back and hand over

`show(NN, text=None)` and compare with the approved outline: order, level, control markers, answers, tags per problem. Then tell the tutor what to review (variation, level, problem numbers) and that it publishes from `/staging`. Deleting an unpublished problem removes it entirely — a mistake is cheap to redo. Update the log (status, ids, «Ждёт проверки»).

## Stage 4 — theory slides and tooltips

After the problems are approved, the same propose → approve → write loop for:
- **Tooltips** on the task, each variation, topic and tag (`save_tooltip(subject_type, key, blocks)`; keys: `task` = card id, `variation` = node id, `topic`/`tag` = their ids). Topic and tag blocks that give the method away should be `locked: true` (students see them only after closing a problem with that tag). Text blocks are `format: "html"`. Drawings are made by the tutor in the editor.
- **Theory slides** for the task: build them from board elements with `tools/content/boardkit.py` (role panels with a title tab, cards, cells, arrows, tables via `<table>` + `cell-fill-*`, code with `<mark>`ed lines, vector drawings), so the tutor can edit them on the board. `payload()` renders the HTML with the site's own `renderBoardHtml` (`tools/content/render_board.sh`, needs the `course-fe-deps` image). Write with `new_slide(task_id, neighbor_id)` then `call("PUT", f"/api/theory/slides/{id}", payload)` and `POST /api/theory/slides/{id}/group`. Generators live in `tools/content/generators/` (`task02_slides.py` is the reference). Preview every slide against the local site's CSS before writing (fonts load only from the site's origin).

**The tutor's rules for stage 4 (15.11.2026):**
- **Slides are the lesson's summary**: they *teach* a concept in detail — step by step, with a clear worked example. **Tooltips are compact**: they assume the student knows the theory and only say what the difficulty is and what to do (the algorithm, maybe a line of code). Same ideas, different depth.
- A slide may compare several things on one picture when that is the idea (the tutor's «Что такое функция?» — three levels side by side). Don't split such a slide.
- **Slide groups** (`slide_groups`, shared by all tasks): «Основы» — theory that explains the task but isn't strictly needed to solve it; «код» — a specific function, method or piece of Python; «Тонкости» — required for solving but too abstract for the other groups (e.g. operator precedence in logic vs Python → brackets for → and ≡); «Формулы и приёмы» — non-code specifics (formulas, laws, spreadsheet functions); «Решения» — the standard solution shown and explained. Every task and variation tooltip carries a standard example condition and the standard solution; the «Решения» slides expand on them.
- Examples on slides are **new**, never a problem of the course (that would give its answer away), and checked by brute force (unique answer).
- Never overwrite a tooltip or slide the tutor wrote or drew himself; fill only what is missing or what a previous session generated, and say which.
- A sole variation shows no variation tooltip — the task tooltip stands in for it.
Both land as drafts. Record what was made in the log.
