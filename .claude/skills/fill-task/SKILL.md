---
name: fill-task
description: Fill one ЕГЭ task end to end through 8 stages — kompege analysis, task plan, lesson skeleton, lesson plan, lesson text plans, lessons and slides, problems, tooltips. Use when the tutor asks to work on a task's content, e.g. "/fill-task 2 - 1" or "let's continue task 7".
---

# Filling a task with content

**Eight stages. The tutor plans and judges; Claude analyses, builds and assembles.** The prompt `/fill-task NN - S` names the task and the stage (variation in brackets if needed: `/fill-task 2 - 5 (вариация а)`). Nothing is deployed to the server until every stage is done - then one push, and everything publishes.

| # | Stage | Claude does | Ends with | Stage file |
|---|---|---|---|---|
| 1 | Анализ Kompege | scan all tasks, cluster condition modifications by origin, think how each solves and what differs in the code | draft task page (mimics the real one) + basic solution pattern per variation, each condition's tooltip marks what changes in the code | `stage-1-analysis.md` |
| 2 | План задачи | tutor's feedback round on the draft page | final draft: variations, topics, conditions, order | `stage-2-task-plan.md` |
| 3 | Каркас уроков | boxes on the draft page: condition ↔ lesson; list per variation: name, skill, conclusions + infographics, rough panel count | first draft of the lessons plan | `stage-3-lessons-skeleton.md` |
| 4 | Правки каркаса | tutor's feedback round | approved lessons plan | (same file) |
| 5 | Текст-планы | one md per variation in `docs/content/lesson-plans/`, filled level by level: slide tables (№⚡, слайд, учит, панели, ученик, при ошибке) | finished md for the whole task | `stage-5-text-plans.md` |
| 6 | Сборка уроков и слайдов | code the lessons from the text plans + theory slides, level by level, checker between batches | lessons and slides ready (local, not deployed) | `stage-6-build.md` |
| 7 | Задачи | generate all problems at once from the solution patterns, validators + brute force, эталонный код runs | problems as drafts on the site | `stage-7-problems.md` |
| 8 | Подсказки | student tooltips for conditions/topics/variations/task, instructions not explanations; shown as in the app | tooltips drafts; then the one push | `stage-8-tooltips.md` |

Old flow (structure → lessons → outline → problems → slides): files in `old/`, kept for reference. A half-done task resumes at its stage; existing content is a reference, adjusted as needed.

## Talking to the tutor

- **Talk little.** Short messages, no essays. Don't ask what to do; decide like a trusted adult and ask only direct, simple questions about facts or taste - one or two at a time.
- **Never write to the tutor in Russian** - chat replies are always in English. Russian appears only in content meant for the site (draft pages, lesson texts, tooltips) and in quotes from the tutor.
- If their message is cut off, wait for the rest before acting.

## 0. Catch up (every session)

1. Read `docs/content/tutor-rules.md` (inbox) and the stage file of the named stage (or the stage from `task-NN.md` status if not named).
2. Task number = ЕГЭ number (card `19-21` stored at 19). Read `docs/content/task-NN.md`; if missing, copy `docs/content/TEMPLATE.md`. Settled decisions are not re-proposed.
3. Read the task's live state on the server (read-only, always safe):
   ```bash
   printf 'show(NN)\n' > $SCRATCH/step.py
   cat tools/content/content_ops.py $SCRATCH/step.py | timeout 300 ssh -o BatchMode=yes -o ConnectTimeout=30 \
       course@46.8.220.95 'cd ~/course && docker compose exec -T backend python -'
   ```
   (retry if the banner exchange times out). If the server differs from the log, the server wins: update the log and say so.
4. Tell the tutor in one or two lines where we are and what's next.

## Where things live

- `docs/content/task-NN.md` - decisions, ids, status of this task.
- `docs/content/lesson-plans/<NN><буква>.md` - the lessons plan (stages 3-5), see its README.
- `docs/content/tutor-rules.md` - inbox of remarks that apply to every task.
- Intermediate work stays in the repo and local git; lessons are previewed by standalone files (`tools/content/lessons/preview.sh`), never deployed mid-procedure.

## Keeping the rules alive and small

Every remark from the tutor is saved - never rely on remembering it.

1. **New remark → `tutor-rules.md` at once**: one line, date, why. Contradicts an older line - replace it, never keep both.
2. **Task-specific decisions → `task-NN.md`**, not the rules.
3. **Each stage has its own file** (`stage-N-*.md`): a short checklist + a dated «ошибки» log. A remark about lessons-in-general goes to the stage it belongs to; the inbox only holds remarks with no stage yet.
4. **Promotion at the end of each task**: sweep the inbox and the error logs - recurring fixes merge into the stage checklist as one-line rules, dated entries get deleted. Files stay small: this file ≤ 80 lines, a stage file ≤ 60.
5. **Golden examples beat rules**: when the tutor praises something, save it under «Эталоны» in that stage file with one line why.
6. Rules are one line each; a reason is a short «- because …» clause, never a paragraph.
