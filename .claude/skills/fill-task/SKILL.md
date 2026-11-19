---
name: fill-task
description: Fill one ЕГЭ task on the production site — kompege survey → structure (variations, topics, conditions), interactive lessons, problem outline, problems, then theory slides and tooltips. Use when the tutor asks to work on a task's content, e.g. "/fill-task 7" or "let's continue task 7".
---

# Filling a task with content

Every task goes through the same five stages. **Each stage ends with a proposal and waits for the tutor's approval** — never start the next stage or write to the server on your own judgement.

| # | Stage | Read before starting it | Ends with |
|---|---|---|---|
| 1 | Survey kompege → conditions → topics → variations → levels | `1-structure.md` | structure artifact |
| 2 | Interactive lessons (one per «Базовая теория» condition) | `2-lessons.md` | text script → built lesson |
| 3 | Problem outline | `3-outline.md` | outline artifact |
| 4 | Generate and write the problems | `4-problems.md` | drafts on the site |
| 5 | Theory slides (summaries of the lessons) and tooltips | `5-slides-tooltips.md` | drafts on the site |

How to show any proposal: `proposals.md`. Load only the file of the current stage.

## Talking to the tutor

- **Talk little.** Short messages, no essays. Don't ask the tutor what to do: decide like a trusted adult, and ask only direct, simple questions about facts or taste that only they know — one or two at a time.
- Talk in the language they write in; everything that lands on the site is Russian.
- If their message is cut off, wait for the rest before acting.

## 0. Catch up (every session)

1. Read `docs/content/tutor-rules.md` (the inbox of new remarks) and the current stage file.
2. The task number is the ЕГЭ number (card `19-21` is stored at 19 — see CLAUDE.md «Card 19-21»). Read the log `docs/content/task-NN.md`; if missing, copy `docs/content/TEMPLATE.md`. Decisions in the log are settled — don't re-propose them.
3. Read the task's live state on the server (read-only, always safe):
   ```bash
   printf 'show(NN)\n' > $SCRATCH/step.py
   cat tools/content/content_ops.py $SCRATCH/step.py | timeout 300 ssh -o BatchMode=yes -o ConnectTimeout=30 \
       course@46.8.220.95 'cd ~/course && docker compose exec -T backend python -'
   ```
   (`$SCRATCH` = the session's scratchpad; retry if the banner exchange times out.) If the server differs from the log, the server wins: update the log and say so.
4. Tell the tutor in one or two lines where we are and what's next.

## Where things live — keep the work in the repo

The scratchpad is wiped between days. Anything worth keeping goes into the repo at once:
- `docs/content/task-NN.md` — decisions, ids and status **for this task only**;
- `docs/content/tutor-rules.md` — the inbox of the tutor's remarks that apply to **every** task;
- `tools/content/lessons/` — lesson pages (`taskNN-<variation><level>.html`) and shared lesson code;
- `tools/content/generators/` — content generators; `tools/content/boardkit.py` — slide building.

## Keeping the rules alive and small

Every remark from the tutor is saved somewhere — never rely on remembering it.

1. **New remark → `tutor-rules.md` immediately**: one line, date, and why (if they said). If it contradicts an older line anywhere, replace that line; never keep both.
2. **Task-specific decisions** go into `task-NN.md`, not into the rules.
3. **Promotion**: once a remark has held for one finished task (or the tutor confirms it), move it into the matching stage file as a general principle, and delete it from the inbox. The inbox stays short — **at most ~30 lines**.
4. **Size limits**: this file ≤ 80 lines; each stage file ≤ 150 lines. When a file goes over, merge similar rules into one general principle, cut examples down to the best one, and delete anything outdated. Rules are one line each; reasons go in a short «— because …» clause, never paragraphs.
5. **Golden examples beat rules**: when the tutor praises something, save it (repo path or artifact URL) under «Эталоны» in the stage file with one line on why it's good.
6. At the end of every working session, sweep the inbox: dedupe, promote, delete.
