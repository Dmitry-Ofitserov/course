# Stage 2 — interactive lessons

Lessons stand **mixed in with the problems** (no separator), right before the first problem that needs them: the «Базовая теория» lessons at the start of level 1 (replacing those problems, one per condition), lessons for later tools at the start of their level. Lessons cover everything the approved solutions (stage 1) need that the student hasn't learned yet: every new Python tool gets its lesson before the first problem using it (e.g. `.count` in task 8 level 2 → a lesson animating how it walks a string and counts). A lesson has a title, topics and conditions like a problem; finishing it paints its conditions yellow («урок пройден», between unsolved and solved).

## Workflow (tutor, 22.11.2026: never many lessons at once; the tutor judges lessons by trying them, not by scripts)

1. **Overview for the whole variation** (cheap, once): `docs/content/plans/<NN><letter>.json` from `tools/content/lessons/plan-template.json` with `topics` (the topics × levels table; each lesson's badge appears on its conditions) and every lesson **without `slides`**: key, level, before which problem, title (a full question), idea, conditions, example -> answer, `conclusions` (`[{name, says}]`: the point of the lesson, **written before any slide**; the precise terms and ideas the student leaves with, never a recap of single slides; the review tiles carry the same names). Render `python3 tools/content/lessons/plan.py <json> <out.html>`, publish. The tutor fixes the order and the ideas.
2. **Batches of 2–3 lessons, plan before code** (tutor, 23.11.2026: incremental, short time to feedback): add `slides` to the next 2–3 lessons only, with the **exact** texts - `title`, `lead` (the problem first), `rows` (panels as `grid()` rows; `show`/`code` hold the exact content, `act` marks where the student acts), `task` (the exact instruction), `learns` (one line: what the student learns from the slide; the lesson opens with a summary table of slides, what each teaches, the interaction and the time), `flow`, `wrong` (what a mistake shows), `clicks`, `quiz`/`questions`; overview `exam` with the exact `<mark>` part; lesson `new` (each new name and how it is explained). Re-render to the **same** artifact (one page per variation, the badge shows remarks of the automatic check: dash, memory references, missing problem, task, error feedback, too many actions, quiz). Fix every red remark before publishing. The tutor reviews the sketches; only then build those lessons: each its own file `frontend/src/lessons/<task>/<key>.js` from `tools/content/lessons/lesson-template.js`, listed in `LESSON_FILES` (`lessons/index.js`), following the approved texts word for word. Never hand-write a plan page or invent another layout.
3. **Self-check before showing**: go through the checklist below on the slide texts, then `tools/content/lessons/check.sh <key,key> <dir>` (plays every step locked, reports overflow, overlaps, panels under tabs, stuck tasks, console errors). Fix every finding. Look at the `<key>-sheet.png` sheets; open a full slide only when it is flagged or a sheet looks wrong.
4. **Show the batch**: publish `tools/content/lessons/preview.sh <key,key>` as an artifact. The tutor sends all remarks at once; save each to `docs/content/tutor-rules.md`, fix them in one pass, `check.sh` those keys only, republish the same file.
5. **Deploy once per approved level** (exception to «release without asking»: never between fix rounds): commit, deploy, place the lessons hidden with `PUT /api/interactive-lessons`; the tutor unhides them with the eye.
6. **A new chat per batch**: `task-NN.md` holds the plan, what is approved and the next batch, so the next chat starts from it instead of a long history.

## Keeping it cheap

- **Sync check (several chats work in parallel)**: at the start of a chat run `tools/content/lessons/sync.sh <NN> --mark`; before every `check.sh`, commit and deploy run `tools/content/lessons/sync.sh <NN>`. It prints, for the shared files (`engine.js`, `kit15.js`, `lessons.css`, `index.js`, rules, `task-NN.md`, this skill, checker), only the changed lines (≤ 25 per file) and uncommitted lesson files, then sets a new mark. Nothing printed = nothing to reread. If it shows changes, judge them from that output alone: re-read a file only when a changed line touches what you use; a new kit piece or a rule means adjusting the current slides. Commit only your own files (`git add <paths>`), never `-A`.
- Never read a whole lesson, `engine.js` or `kit15.js`: grep, then read the needed range. A lesson file is ~100–250 lines - read only the slide being fixed.
- Panels only through `grid()` (rows and width shares, no coordinates): no overlap fixes later.
- Edits with Edit, or a patch script written to the scratchpad and run (an inline heredoc with JS is often blocked by the safety check).
- One `check.sh` run per batch, in the background; look at sheets, not at every slide.
- Do not deploy or poll the server while lessons are being fixed.

## Checklist (every slide, before the check script)

Problem and wording
1. The lesson title is a full question («Как понять, когда перебирать x и y с 0, а когда с 1?»); the first step shows it.
2. Each slide first states the problem (what we find out and why), then the solution. Say what stays fixed and what varies.
3. Nothing is assumed from memory: the expression, the values in the case discussed and how they are calculated are on the slide.
4. Every name or variable on the slide is explained (m = размер группы); no invented notions («пара (4, 0)» → «x = 4, y = 0»).
5. Full, natural sentences for a high-school student; no long dash «—», only «-»; no baby talk («на ноль делить нельзя»).
6. The task says exactly what to click or drag; clickable things look clickable.
7. One new idea per slide; a new notion (binary, a new operator) is explained before it is used, on more than one example; new operators come from known ones (& from and).
8. Every Python claim is checked by running it.

Interaction
9. The student acts wherever possible: drag (`dnd`), fix and run code (`fixCode`), answer by slider (`sliderQuiz`), pick from a track (`boundPick`), toggle a few values. A multiple-choice quiz only when nothing else fits.
10. Never tedious: a handful of big targets, never dozens of small cells.
11. Any step needing the student's action is a quiz step (`done` reads the state at call time).
12. A wrong answer is explained and shown on the picture.
13. An error is shown where it happens (animate the calculation up to the failing part).

Picture and text
14. Slide = compact header + 2–4 numbered panels from `grid()`; one running example through the lesson; panels fit their content.
15. Calculation lines are aligned: each part directly under itself in the line above (pad with spaces).
16. Tables (truth tables etc.) are shown whole; the current row is highlighted, not redrawn.
17. Text that appears during an animation stays (`logNote` adds, never replaces); the conclusion comes at the end.
18. Highlight source and target before anything flies; a flying piece lands exactly where its content appears.
19. Two variables, two colours everywhere (A yellow, x blue).
20. Code is built block by block and runs; a new Python tool gets its moving picture of what it does inside, then a strict definition before the review.
21. Brackets around each part of an implication `(…) <= (…)`, always, with the reason (comparison chain).
22. Tile pictures in the overview and review are big, centred and readable.
22a. Fixed slides: overview = exam condition + one tile per conclusion, each with an infographic and one line, tab «Узнаете · N», `lead` saying this is what the lesson teaches; slide 2 of the first lesson of a level = the whole condition in a panel «Типичное условие задачи», the steps and which lesson covers which.
23. The last slide is the review: one question per conclusion (about the idea, not a number from a slide), each right answer fills a tile; then the rating.

Before showing
24. `check.sh` reports «no errors»; the sheets look right.
25. The lesson's conditions (tags) and its place (before which problem) match the plan.

The full list of the tutor's principles with dates and reasons: `docs/content/lesson-principles.md`.

## Building

- `grid(s, rows)` (engine) places panels and play buttons in rows: `[{ h: 120, cells: [{ k: 'calc', tab: '1 · Пример', w: 2 }, { k: 'note', role: 'warn', tab: '2 · Задание' }] }, { cells: [{ k: 'line', tab: '3 · Картинка' }] }]`; rows without `h` share the rest; returns the panels by key.
- Student interactions in `kit15.js`: `dnd` (chips into slots or bins; `fits` explains a wrong drop; `free` keeps exploring), `fixCode` (⟦i⟧ toggles in code + run), `sliderQuiz` (answer = slider position), `boundPick` (pick a limit; tried ones stay as rows), `logNote` (append-only note, also inside a grid panel). Ready slides: `ovw` (overview with the lesson title), `review`, `progRun`, `defSlide`, `calc` (substitution into any template), `rowsG` / `grid2` / `stripG` (cells), `rowsPic`. A new kind of interaction needs a solver in `check/play_all.js`.

## Look

- **Page**: the lesson takes the whole width; step list and prev/next stand vertically at the side; no code panel and no topics table during the lesson — the learned conditions show on the last slide. (22.11.2026)
- **The last slide ends with a rating**: «Оцените, насколько понятен был урок 🤔», 1–5 plus «5+» with emojis and an effect on click matching the mark; an optional comment that stays shown and can be edited. (22.11.2026)

- Theory-board style (`tools/content/boardkit.py`): white slide, ink `#141a2a` 2-px outlines, solid offset shadows in the role colour, mono uppercase title tabs; titles in Unbounded (bigger on the first slide), text in Golos, maths and code in JetBrains Mono **with ligatures off** (they turn `>=` `==` `!=` into single glyphs).
- The slide is 960×540, scaled to fit the lesson area — shrink, never scroll. Text in a box shrinks to fit.
- The lesson's step bar sits right under the card header: wide, clickable steps; prev / next there. The right solution panel is folded by default and can be opened (code in the lesson can open in it).
- Code looks like VS Code Dark Modern (CLAUDE.md «Code looks the same everywhere»).

## Engine notes (frontend/src/lessons — see CLAUDE.md «Интерактивные уроки»)

- Give a box the same `key(el, 'name')` on neighbouring slides and it slides into its new place (`morph`); everything else fades in. Rebuild the previous slide's end state as the next slide's start, so nothing jumps.
- `overview(s, mark, tiles)` / `review(s, state, items)` make the first and last slides; `hd()` compact header; `subst()` the template → substituted → calculated → result box; `rowsView`/`aStrip` the cells for x and A.
- A lesson is one file exporting `lesson` (`lessonOf`), registered in `LESSON_FILES`; level 1 of 15а is still the old set file `task15a1.js` (`SETS`). Each lesson's `state` object is saved and restored; keep it plain JSON. Restoring replaces the nested objects, so a step's `done()` must read the state at call time (`S[k].done`), never a reference captured at load — otherwise a solved quiz never unlocks the next steps (21.11.2026, tutor stuck on 15a2 «Двигаем A»).

## Эталоны

- Task 15а, lesson 1 «Логические неравенства» (`tools/content/lessons/task15-a1.html`, first lesson box; artifact https://claude.ai/artifact/G7bR4YEoqBjw93RAJyU4cA). The tutor's own slide-by-slide script; judged «awesome»: one parabola carried through every slide, each slide adds one thing, a play button animates it.
- Lessons 2–4 (same file), example `(x ≥ 10) ∨ (A > 2x − 2)` → A = 17. 21.11.2026 verdict: slides 4–6 of lesson 3 (code block by block) «generally good»; the rest rushed — fixes in `docs/content/task-15.md`, rebuilt the same day (compact header, `subst()` two-line substitution, no grid, ??? → all(), lesson 4 from and/lists).
- **Counter-example**, the first versions of lessons 2 and 3: judged «too complicated, not smooth» — a new expression on almost every slide, a different control on every slide (cells, flag, slider, bars, steppers), 4–5 boxes and two-line descriptions.
