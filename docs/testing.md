# What the tests check

Every rule the automated tests enforce, grouped by feature, with the edge cases each one covers. Read each line as a statement. If it does not say what you intended, it is either a test to fix or a bug.

- **[ ]** marks a rule checked by a passing test. Tick it once you agree it is the intended behaviour.
- **⚠ Known bug** marks a rule the code currently breaks. The test for it is marked "expected to fail" (`xfail`), so the run stays green; once the bug is fixed, that test starts passing and fails the run on purpose until the marker is removed.
- **Not covered** lists behaviour no automated test checks. It is only as safe as the last time someone clicked through it.

Numbers in brackets are the test files: `[S]` `test_submissions.py`, `[ST]` `test_staging.py`, `[L]` `test_lessons.py`, `[U]` `test_users.py`, `[E]` `test_exams.py`, `[C]` `test_content.py`, `[B]` `test_backups.py`, `[A]` `test_access.py`, `[D]` `test_database.py`, `[SEC]` `test_security.py` (all in `backend/tests/integration/`); unit files are named in full.

---

## 0. How the tests run

| Layer | Where | Count | When it runs | What it touches |
|---|---|---|---|---|
| Backend unit | `backend/tests/unit/` | 279 | Inside `docker compose build backend` — a failure fails the build | Pure functions, no database, no files |
| Frontend unit | `frontend/tests/unit/` | 209 | Inside `docker compose build frontend` | Pure functions, `richText` in a fake browser (jsdom) |
| Integration | `backend/tests/integration/` | 659 (658 pass + 1 known bug) | `./test.sh` | The real FastAPI app in-process, against a throwaway Postgres |
| Browser | `e2e/tests/` | 40 | `./e2e.sh` | The real site (frontend, backend, Caddy) in Chromium, against a seeded throwaway database |

- `./start.sh` runs `./test.sh` first. If anything fails, nothing is deployed and the old containers keep running. `./start.sh --skip-tests` bypasses this for emergencies.
- Integration tests run in a separate compose project (`course-test`). Its database lives in RAM, the source code is mounted read-only, and `uploads/` and `backups/` are RAM folders. `conftest.py` refuses to start unless `COURSE_TEST_SANDBOX=1` is set and the database name ends in `_test`. It also refuses if `uploads/` or `backups/` is not empty, so it cannot touch real data.
- The database is built once from `schema.sql`, then **cloned fresh for every test**, so no test sees another's leftovers. `test_smoke.py` verifies the clone is empty (no users, no revisions).
- The schema itself is therefore tested: if `schema.sql` is broken, every integration test fails.
- The background loops (scheduled publish, daily backup) do not run in tests; the scheduled publish is triggered by calling `_publish_due` directly.
- Test content is created by `builders.Content.variation()` — by default task 17, levels (2 problems + 1 control, 1 problem, 1 problem), one attempt each; the correct answer of an attempt is `"<problem id>-<attempt number>"`.

---

## 0a. Database upgrades (`test_db_upgrades.py`, `test_db_upgrade_files.py`)

- [ ] A fresh database built by the startup path matches `schema.sql` exactly.
- [ ] `schema_baseline.sql` plus every file in `backend/upgrades/` equals `schema.sql` (fails when the schema changes without an upgrade file).
- [ ] An upgrade runs once and is recorded; a second start applies nothing.
- [ ] A failing upgrade rolls back completely and is not recorded.
- [ ] A dry run reports what would be applied and leaves the database untouched.
- [ ] A structure that differs from `schema.sql` is refused, both in a dry run and on a real start.
- [ ] A database from before the mechanism gets the bookkeeping table on its first start.
- [ ] Column order and unvalidated (`NOT VALID`) foreign keys are not treated as differences.
- [ ] Upgrade files must be named `NNN_name.sql`, are read in number order, and a number cannot repeat.

## 0b. Browser tests (`e2e/`, `./e2e.sh`)

Login (`auth.spec.ts`)
- [ ] The login page matches its screenshot.
- [ ] An unknown login shows an error and stays on the page; a real one lands on the home page.

Home (`home.spec.ts`)
- [ ] The student home page matches its screenshot (date-dependent panels masked).
- [ ] Coming back to the home page draws the board at its final size from the very first frame (recorded per frame).

Solving (`solve.spec.ts`)
- [ ] A solved problem's page matches its screenshot.
- [ ] A wrong answer shakes the answer table; no bar turns gold, no glow appears.
- [ ] A locked level shows the red notice, has no answer field and a disabled «Уровень закрыт» button.
- [ ] Reaching exactly 100%: during the hold only the gold glow shows (green fill, plain number); fill and number turn gold together on the first frame the fill moves; both numbers end on «100%» and «99.9%» is only passed through (under 120 ms).

Teacher (`teacher.spec.ts`)
- [ ] Saving the condition and the solutions without changes sends no request and leaves no draft.
- [ ] «Решения» and «Условие» open only their own sections.
- [ ] A real edit is staged and switches the view to «Черновик».
- [ ] The topics menu matches its screenshot.

Theory (`theory.spec.ts`)
- [ ] A student sees «Базовая теория» first, then tasks 1 and 2, with the shared slide under both; the page matches its screenshot.
- [ ] The task picker shows the slide's tasks (screenshot) and adding task 3 places it there.

## 1. Scoring and levels (pure maths)

Files: `test_scoring.py`, `test_levels.py`, `test_lesson_points.py` (backend), `progressCalculator.test.ts`, `level.test.ts` (frontend), and the **shared** cases in `tests/fixtures/scoring/` which both sides must agree on (`test_parity.py`, `parity.test.ts`).

### 1.1 Level progress
- [ ] Level weights are exactly lvl1 = 0.4, lvl2 = 0.35, lvl3 = 0.25 and sum to 1.
- [ ] A level's progress is the solved fraction of problems + controls: 1 of 4 → 0.25; 1 of 2 problems and 1 of 2 controls → 0.5.
- [ ] **All controls solved ⇒ level is 100 %**, even if no ordinary problem is solved (`[0,0,0]` problems + `[1]` control → 1.0).
- [ ] One unsolved control ⇒ falls back to the fraction (2/2 problems + 1/2 controls → 0.75).
- [ ] An empty level (no problems, no controls) counts 0.
- [ ] A level without controls is complete only when every problem is solved.
- [ ] A solve on a later attempt counts the same as on the first (`solvedAttempt = 3` is solved).
- [ ] A level with controls but no ordinary problems works (two solved controls in lvl3 → 0.25).
- [ ] Unknown level keys (e.g. `bonus`) are ignored.

### 1.2 Task and total score
- [ ] A task's progress is the **average over its variations** (one full + one empty → 0.5).
- [ ] Task weights: **19-21 (stored as 19) ×3, 26 and 27 ×2, everything else ×1** — including 20 and 21 as keys (weight 1).
- [ ] A task with no variations counts 0, and an empty tree scores (0, 0).
- [ ] Maximum: all 25 cards fully solved = **29 primary = 100 secondary**.

### 1.3 Primary → secondary conversion
- [ ] The table has 30 points (0…29), starts at 0, ends at 100, and strictly increases.
- [ ] Exact points: 0→0, 1→7, 6→40, 7→43, 28→98, 29→100.
- [ ] Between points it is linear: 0.5→3.5, 6.25→40.75, 28.5→99.
- [ ] Below 0 → 0; above 29 → 100 (e.g. 35 or 40 → 100).
- [ ] Frontend `primaryForSecondary` is the exact inverse (checked for 0.5, 3, 6.25, 12.8, 20, 28.9); 0 → 0, 150 → 29 (clamped).
- [ ] The table is **editable** (`score_conversion`, see §5.5); the defaults above are the seeded values. Once a changed table is loaded, both sides use it: with 1→10 and 2→15, 1.5 converts to 12.5 and back, and rounds to 13 in exam results (`progressCalculator.test.ts`, `[ST]`). A table of the wrong length is ignored.

### 1.4 Medals (`curlvl`) and `realLevel`
- [ ] `realLevel` = number of **consecutive** levels from 1 whose **visible** controls are all solved. A gap stops the count (lvl1 ✓, lvl2 ✗, lvl3 ✓ → 1).
- [ ] A level with **no visible controls never counts** — this includes a level whose only controls are hidden.
- [ ] A hidden **unsolved** control does not block the level.
- [ ] A hidden first control still opens the control group (a visible problem after it counts as a control).
- [ ] A row with a `NULL` title is a plain problem; missing progress counts as unsolved; the next `lvl*` marker ends the controls.
- [ ] Stored medal is `max(stored, realLevel)`: it only goes up.
- [ ] When controls are added after a medal: the medal stays, `pendingControls` lists `{level, count of unsolved}` for each level ≤ medal that is no longer complete; a level whose controls vanished is listed with `count: 0`. Levels above the medal are ignored.
- [ ] Medal names: 1 bronze, 2 silver, 3 gold. `nextLevel` is `curlvl + 1`, capped at 3, and treats garbage/negative/undefined as 0.
- [ ] `medalTarget` points to the first unsolved problem (problems first, then controls) of the next level; position 1 when the level is empty or missing.

### 1.4a Which levels a student may solve (`open_level` / `openLevel`)
Both sides use the same cases (`test_levels.py`, `progressCalculator.test.ts`). The highest open level is the largest of:
- [ ] the level reached by walking up from level 1 while each level is **passed** (every visible control solved) **or has no visible controls**. Controls unsolved on lvl1 → only 1. lvl1 passed → 2. lvl1 and lvl2 passed → 3. No controls anywhere → 3. No controls on lvl1 but unsolved on lvl2 → 2;
- [ ] the stored medal + 1: a control added to a passed level does not close the next one (lvl1 has 1 of 2 controls solved, medal 1 → 2);
- [ ] any level the student already worked in (a submission, a solve, or a last-attempt try there). So a level they were solving stays open after a control is added below it.
- [ ] Capped at 3.

### 1.5 Backend ↔ frontend parity (shared fixtures)
Both implementations must produce the same numbers for these hand-computed cases; a difference fails **both** image builds.

| Score case | Expected primary / secondary |
|---|---|
| empty | 0 / 0 |
| task without variations | 0 / 0 |
| a quarter of lvl1 | 0.1 / 0.7 |
| all controls solved → level full | 0.4 / 2.8 |
| one control unsolved → fraction | 0.3 / 2.1 |
| empty level → zero | 0.35 / 2.45 |
| full variation | 1 / 7 |
| average over 3 variations | 0.4 / 2.8 |
| task 19 weighs 3 | 1.2 / 8.4 |
| 26 and 27 weigh 2 | 1.15 / 8.05 |
| interpolation (6.2 primary) | 6.2 / 40.6 |
| solve on the last attempt counts | 0.2 / 1.4 |
| controls without problems | 0.25 / 1.75 |
| task 20 weighs 1 | 0.4 / 2.8 |

Level cases: nothing; lvl1 passed; all three; gap stops counting; level without controls not counted; hidden unsolved control doesn't block; all controls hidden → 0; medal stays after controls added (pending 2); medal above real level with an empty lvl2 (pending `count: 0`); stored below real → raised.

### 1.6 Points per lesson (`lesson_points.py`)
- [ ] A lesson's gain is computed **per level** (task weight × level weight × Δ level progress ÷ variation count).
- [ ] Baseline + all lesson gains **equal the leaderboard score exactly**.
- [ ] Problems added to *other* levels, variations or tasks do **not** change the last lesson's gain.
- [ ] A problem added to the *same* level the lesson earned in does lower it (1/4 → 1/5 of the level).
- [ ] A control added to a level the lesson completed lowers it (from full 0.4 to the fraction 0.4 × 1/4).
- [ ] Un-solving one of the last lesson's own problems removes exactly that problem's share.
- [ ] Un-solving a *past* lesson's problem does not touch the last lesson.
- [ ] A new variation dilutes the gain, **unless** the lesson stored a variation-count snapshot — then it keeps its value.
- [ ] Goals: `weeks_until` counts the deadline week itself (a Wednesday deadline in the same week = 1 week). Weekly target = remaining points ÷ weeks left (20 target, 12 now, 4 weeks → 2); already above target → 0.

---

## 2. Tasks, cards, labels (frontend helpers)

File: `tasks.test.ts`, `level.test.ts`, `formatting.test.ts`.

- [ ] `TASK_IDS` has 25 cards covering exam numbers 1–27 exactly once, with 19–21 merged. Every card has a type.
- [ ] `taskIdOf`: 19, 20, 21, "19", "21", "19-21" → `"19-21"`; other numbers map to themselves; unknown input is returned unchanged.
- [ ] `taskNumberOf`: `"19-21"` → 19 (stored position), garbage → 0; `taskNumberOf(taskIdOf(21))` is 19.
- [ ] `adjacentTaskId`: 18 → 19-21 → 22 and back; 20 goes back to 18; `null` at both ends and for unknown ids.
- [ ] `taskAnswersCount`: keyed by exam number; the merged card always uses 6; default 1.
- [ ] Type/title fall back to built-in constants before the group config loads, then follow the configured group; unknown card → type `code`, empty title.
- [ ] `taskRangeOf("7")` → `[7, 7]` (bug fixed during this work: it used to return `NaN` as the end).
- [ ] Attempt labels: visible attempts `1/3, 2/3, 3/3`; hidden ones `x.y/z.w` — e.g. `[visible, hidden, hidden, visible]` → `1/2.2, 1.1/2.2, 1.2/2.2, 2/2.2`; a leading hidden attempt is `0.1`; the hidden counter restarts after each visible attempt.
- [ ] Variation letters: а б в г д е ж и к … (no ё, з, й, о); position 99 falls back to "99". Letters count only **visible** variations, sorted **numerically** (`"10"` after `"2"`). Hidden or missing variation → `null`.
- [ ] Lesson label: «Неделя 11 / 25», or «Неделя 11.2 / 25» when a week holds several lessons.
- [ ] `formatPoints` rounds, drops trailing zeros, never prints `-0`.
- [ ] `mondayOf` works for any weekday, across year ends (1 Jan 2027 → 28 Dec 2026) and on ISO timestamps. Week range «28.09–04.10» spans months.
- [ ] Countdown: «17м», «0м», «21ч 17м», «1д 21ч», «3д 0ч»; the moment itself, the past or garbage → «скоро».
- [ ] Presence route labels: solve page → `17.а.2.3.2`; no attempt or absurd attempt → `17.а.1.4`; `/tasks/20/…` → `19-21.а.1`; plain pages → «Главная», «Теория», «Варианты», «Вариант», «Результаты варианта», «Изменения», «Профиль»; unknown route shown as-is; empty/null → empty.

---

## 3. Rich text, formulas, sanitising

Files: `richText.test.ts` (frontend, jsdom) and `test_kompege.py` (backend sanitizer).

### 3.1 `sanitizeRichHtml` (teacher HTML in tooltips, conditions)
- [ ] Allowed tags stay; **every attribute is stripped** (`class`, `onclick`, `style`).
- [ ] `<script>`, `<style>`, `<iframe>`, `<svg>`, `<form>/<input>/<button>`, `<object>` and comments are removed **together with their content**.
- [ ] Unknown tags are unwrapped, text kept.
- [ ] Images: only `http(s)`; `javascript:`, `data:` and relative URLs are dropped; `onerror` never survives. Width is kept only as pixels, capped at 2000px; every other style is dropped.
- [ ] Links: `https` and `mailto` kept with `target=_blank rel=noreferrer`; `javascript:` loses its href.
- [ ] `<sup>`/`<sub>` survive (`3125<sup>8</sup>` doesn't become `31258`).
- [ ] Tables keep only `colspan`/`rowspan`.
- [ ] Nested dangerous content inside allowed tags is removed too.

### 3.2 Helpers
- [ ] `<pre>` blocks are split out as code (with `<br>` → newline), even when nested in a `<div>`.
- [ ] `escapeHtml` escapes `< > " ' &`. Markdown fallback builds paragraphs and `<br>`, escapes HTML.
- [ ] "Empty" detection: `&nbsp;` and `<br>` count as empty, an image counts as content; old markdown blocks are judged as plain text.

### 3.3 Formulas (`renderMath`)
- [ ] `$…$` renders inline, `$$…$$` as display, surrounding text kept.
- [ ] `$` inside `<pre>`/`<code>` is untouched.
- [ ] Rendering twice changes nothing.
- [ ] A lone `$` («стоит 5$») stays text.

---

## 4. Submitting answers

File: `[S]`.

- [ ] Correct answer on the current attempt → `isCorrect: 1`, progress moves to the next attempt, `solved_attempt` = that attempt, one `submission_log` row.
- [ ] Wrong with attempts left → `isCorrect: 0`, moves to next attempt, not solved.
- [ ] Solved on a later attempt → `solved_attempt` records that attempt (e.g. 2).
- [ ] Wrong on the **last** attempt → `isCorrect: 2`, progress stays, `last_attempts` +1, **no correct answer returned**.
- [ ] Last-attempt **60-second cooldown**: a second submit within 60 s → `status: "timeout"`, `isCorrect: -1`, nothing changes, no log row.
- [ ] After the cooldown the last attempt can be retried, again and again (`last_attempts` counts each), and a correct retry solves it.
- [ ] Submitting for any attempt other than the current one (0, 2, 3 when on 1) → `status: "wrong attempt"`, `isCorrect: -1`, **nothing written**.
- [ ] A solved attempt cannot be resubmitted.
- [ ] Solving again on a later attempt keeps the **first** solved attempt.
- [ ] **Answer comparison**:

  | Stored | Typed | Result |
  |---|---|---|
  | `abc` | ` ABC ` | correct (trimmed, case-insensitive) |
  | `abc` | `abd` | wrong |
  | `7` (number) | `007` | correct |
  | `7` | ` 7 ` | correct |
  | `7` | `7.0` | wrong |
  | `7` | `семь` | wrong |
  | `1, 2` | `1, 2` | correct |
  | `1, 2` | `2, 1` | wrong (order matters) |
  | `1, 2` | `1` | wrong |
  | `"0012"` (string) | `12` | wrong (leading zeros kept) |

- [ ] Hidden attempts are skipped: with visible, hidden, visible attempts, "attempt 2" is the third row.
- [ ] Batch fetch: students never receive hidden attempts; a teacher viewing the student does.
- [ ] Reference answer and solution code are revealed **only after the student has moved past the attempt** (before: empty answer, solution length only). The next attempt stays hidden.
- [ ] A student passing another user's id to the batch gets their own data, not the other's.
- [ ] Hidden problems are not handed out in a level batch.
- [ ] A teacher must name a student to submit (403 otherwise); acting for a student skips the cooldown but still must submit the current attempt; nothing is written on the teacher's own record.
- [ ] Acting for a missing id or for another teacher → 404.
- [ ] A **student** passing `student_id` of someone else only affects themselves.
- [ ] Medal rises once **all** controls of a level are solved (1 of 2 → still 0), and continues to level 2.
- [ ] A control added after the medal: medal stays 1, `realLevel` 0, `pendingControls: [{level 1, count 1}]`.
- [ ] Hidden problems are absent from the student's tree, present in the teacher's view.
- [ ] A student cannot read another student's progress (403).
- [ ] **Level gate** (`TestLevelGate`): a student submitting to, or saving code or files into, a problem above their highest open level gets **403** «Уровень N ещё не открыт…», and nothing is written. Level 3 stays closed while lvl1's control is unsolved; solving it opens level 2 and, since lvl2 has no controls, level 3 too. Level 1 and its controls are always open. A level without controls does not hold back the next one. A level the student already worked in stays open after a control is inserted below it, and so does the next level after a control is added to a passed level. A teacher acting for the student is **not** gated. On the solve page and in the board widget the answer fields, submit button, code editor and uploads are disabled, with a notice saying which level's controls to solve; the problem itself can still be read.

---

## 5. Drafts and publishing (staging)

File: `[ST]`, plus parts of `[C]`, `[E]`.

### 5.1 Edits
- [ ] An edit is a draft: students and the teacher's live view see the old text; draft view sees the new one; the live DB column is unchanged. After publish (`applied: 1`) students see it.
- [ ] Students sending `X-Content-View: draft` still get live content and `hasDraft: false`.
- [ ] The teacher's live view flags `hasDraft: true`; students never get `true`.
- [ ] **Answers are checked against live**, never the draft answer (student typing the draft answer on a 1-attempt problem → wrong).
- [ ] Two edits squash into one draft holding the latest text.
- [ ] Saving content identical to live creates no draft.
- [ ] Saving an *unchanged* old problem creates no draft, even when the client sends `files: []` for a row that has no `files` key.
- [ ] Saving the same draft again changes nothing (`staged: false`, `updated_at` untouched).
- [ ] Publishing a solution saved as pages keeps images whose names contain spaces, brackets, Cyrillic or URL escapes, and still deletes an image the edit dropped.
- [ ] Editing a field back to its live value discards the draft.
- [ ] A partial save (`{text}`, then `{solutions}`) keeps every field it does not send.
- [ ] Saving an unchanged exam task (legacy filename solution, string answer `"012"`, no `files` key) creates no draft.
- [ ] The response to the teacher's own edit carries `X-Pending-Changes: 1`.
- [ ] Publishing bumps `X-Content-Version` by exactly one.
- [ ] Discarding drops the draft and the draft view returns to live.

### 5.2 Structural changes
- [ ] A new variation is invisible to students; it shows as **one** pending row but consists of 7 drafts (variation, 3 levels with a problem each, attempts) sharing `new-variation:<id>`. **Publishing any one of them publishes all seven**; afterwards nothing in it is hidden.
- [ ] The new variation appears in the teacher's draft tree.
- [ ] Deleting a still-unpublished variation deletes it outright: no revisions, no rows, pending count 0.
- [ ] Deleting a live variation is staged: students still see it until publish; after publish the rows and drafts are gone.
- [ ] **Hide is immediate** (and bumps the version); **reveal is staged** until publish.
- [ ] Hiding again cancels a staged reveal, but keeps other drafted keys (e.g. a content edit) of the same row.
- [ ] Hiding an attempt is immediate.
- [ ] Deleting a live problem is staged; the teacher's draft view already drops it; on publish the row goes and the marker titles are rewritten (the next problem becomes `lvl1`), the control stays a control.
- [ ] Deleting the only problem of a level is refused (400) and leaves no draft.
- [ ] Inserting a problem creates a hidden draft; after publish it sits after its anchor. Inserting **before** a level's first problem moves the `lvl2` marker onto the new problem.
- [ ] Deleting an unpublished problem is immediate and leaves no revisions.

### 5.3 Reordering
- [ ] Moving a problem is staged; the live order is untouched; draft view and, after publish, students see the new order. The response reports the new `{level, problem}`.
- [ ] A second move builds on the first (C up twice → C, A, B), and markers follow (C becomes `lvl1`, A becomes plain).
- [ ] Moving the last problem down turns it into the first control of the level.
- [ ] Moving past the level's end crosses into the next level.
- [ ] A move that empties a level → 400, no draft. A level cannot start with a control → 400.
- [ ] Moving up from the very first or down from the very last → 400.
- [ ] Publishing a reorder remaps homework coordinates (`lesson_tasks.problem` 3 → 2), but only on publish.

### 5.4 Attempts
- [ ] A new attempt is a hidden draft at position 2; visible after publish.
- [ ] The last remaining attempt cannot be deleted (400).
- [ ] Deleting an attempt is staged; after publish the remaining one is renumbered to position 1.
- [ ] Moving attempts is staged and swaps order on publish.

### 5.5 Task names and answer counts
- [ ] Renaming a task is staged; after publish **both** the home card and the `task_tree` node carry the new name. For card `19-21` the node at position 19 is renamed.
- [ ] Answer counts are staged (student still sees 28 for task 25, draft view 14, after publish 14). Setting a value back to live discards the draft.
- [ ] Refused counts: 3 (odd and not 1), 0, 102, and task number 28.
- [ ] **Score conversion** (`/staging?tab=conversion`) is staged. After a change of 1→10 and 2→15, students still get the old table and the teacher's draft view gets the new one. Only the changed rows are listed as drafts; after publish students get the new table and the backend score cache is reloaded. All rows of the table share one group, so they publish together. Refused: a value lower than the one before it (1→30 while 2 is 14), below 0, over 100, and row 30. The cache is also reloaded on startup and after a backup restore; the table is part of the backup `settings` item, and rows are kept, never deleted.

### 5.6 Scheduling
- [ ] Scheduling moves drafts out of the pending pool (count 0); the teacher's draft view already shows them, students don't.
- [ ] Students get **only** `{at}` from `/api/staging/upcoming` — `null` when nothing is scheduled, the exact time otherwise, nothing about what changes.
- [ ] Editing the same thing after scheduling creates a **new** draft; the scheduled one stays.
- [ ] Cancelling returns the same drafts; cancelling twice → 404.
- [ ] Scheduling in the past → 400.
- [ ] The scheduler publishes nothing before the time and everything after it; the changeset becomes `published` and `upcoming` returns to `null`.
- [ ] **Leaderboard scoring ignores drafts** (an inserted unpublished problem doesn't dilute the score).

---

## 6. Lessons, homework, activity

File: `[L]`.

### 6.1 Lesson lifecycle
- [ ] A new lesson is listed to the teacher (by `student_id`) and the student. A student cannot list another student's lessons (gets an empty list).
- [ ] Starting a lesson fills its date and ends any other running lesson of that student.
- [ ] Start arms the idle timer, finish cancels it.
- [ ] A lesson started more than 6 hours ago is no longer active.
- [ ] Toggle: 400 «ещё нет уроков» with none; otherwise starts the **last** lesson, then finishes it.
- [ ] Setting a date by hand resets the week shift to 0; **starting** a lesson keeps a shift set earlier.
- [ ] Week numbers: a lesson on 2 Sep 2026 is week 1; two lessons in the same week are 1/2 and 2/2; weeks left counted to the exam's week.
- [ ] Deleting a lesson deletes its homework; deleting again → 404.
- [ ] Creating a lesson for a nonexistent user id or for a teacher → 404.

### 6.2 Which column work lands in
- [ ] Work during a running lesson → bucket `lesson` of that lesson; shows in «урок».
- [ ] Work after a lesson ended → `homework` of that lesson, shown as student's own work below the line (`homeworkExtra`).
- [ ] Work before any lesson → no bucket, appears nowhere.
- [ ] **Buckets are frozen**: restarting/finishing a lesson later does not move recorded work.
- [ ] Assigned homework counts **only work done after it was assigned**: an earlier wrong try stays in `homeworkExtra`, the slot shows unsolved; solving afterwards marks it solved in both the lesson and `/homework`.
- [ ] Homework solved **during** a lesson stays in the дз column; non-homework work in the same lesson goes to урок.
- [ ] Assigning the same problem twice returns the same slot.
- [ ] Assigning needs a lesson (404 without one) and an existing problem (404 for problem 9 of 2).
- [ ] A problem **solved on its last attempt** cannot be assigned (400), but a problem **failed on its last attempt** can (`last_attempts > 0` doesn't block).
- [ ] A problem solved before being assigned shows the attempt the student is on now (`attempt 2`, `extra: true`, unsolved).
- [ ] Unsolved homework carries to the next lesson (`carried: true`); solved homework doesn't.

### 6.3 Moving and removing boxes
- [ ] Removing **solved** work → 400.
- [ ] Removing unsolved work sets its log rows to `removed`, deletes the slot, and it disappears from every column.
- [ ] Removing a **carried** slot from the next lesson keeps it on the previous lesson with `no_carry`, and it stops showing in homework.
- [ ] Moving own work into homework creates a slot that counts as solved.
- [ ] Moving homework into the lesson column drops its slot.
- [ ] An unsolved box cannot leave the homework column (400).
- [ ] Work cannot be moved to another student's lesson (400).
- [ ] A move clears the stored points of the affected lessons so they re-snapshot.

### 6.4 Points and goals
- [ ] Lesson points match the leaderboard: lesson 1 solving half of lvl1 = +0.2, lesson 2 solving lvl2 = +0.35, and `before + gained` of the last lesson = the leaderboard score.
- [ ] **Past lessons never lose points**: resetting a problem solved in lesson 1 after lesson 2 exists keeps lesson 1 at +0.4.
- [ ] Goal: set, read by the student as `targetPrimary`, deleted.
- [ ] One goal per student; a second PUT updates it and keeps the original `start_week`.
- [ ] A deadline in a past week → 400.

### 6.5 Teacher reset of an attempt
- [ ] Resets **only that attempt**: its log rows go, its answer and time are cleared, its **code is kept**; later attempts keep everything. Response gives the new progress and solved attempt.
- [ ] Resetting the solved attempt un-solves the problem, and it can be solved again.
- [ ] Resetting recounts exhausted tries (`last_attempts` → 0).
- [ ] The reference answer is hidden again after a reset.
- [ ] A reset may **lower** the medal (1 → 0).
- [ ] Attempt 0 or a missing attempt → 404; naming a teacher instead of a student → 400.

---

## 7. Accounts, names, privacy, impersonation

Files: `[U]`, `[A]`, `test_smoke.py`.

### 7.1 Access control (generated from the code)
- [ ] **Every** route that requires a teacher returns 403 to a student — 95 routes today. The list is built from the app's dependency graph, so a new teacher route is covered automatically.
- [ ] **Every** route that requires sign-in returns 401 to a guest — 143 routes (every `/uploads/` route included). Exceptions are only login, logout, `/` and the impersonation return route.
- [ ] Inactive users, forged tokens and wrong passwords are refused; a failed login sets no cookie. A correct login returns 204 and sets `course_auth`.

### 7.2 Names and order
- [ ] Teacher renames a student; surrounding spaces are trimmed.
- [ ] Refused names: empty, whitespace, over 64 characters (400); a case-insensitive duplicate («маша», «МАША» vs «Маша») → 409.
- [ ] Teachers can't be renamed via the student route (404).
- [ ] After a rename only the **new** name signs in.
- [ ] The student's solution folder moves to the new name and files are served under it.
- [ ] A student renames themselves and stays signed in; a teacher can't use the self-rename (403).
- [ ] Reordering needs the complete student list (a partial list → 400). An extra non-student id in the list is accepted.

### 7.3 Anonymity and overview
- [ ] A hidden student appears as «Скрытый ученик» to **other students only**; they and the teacher see the real name.
- [ ] Redacted rows keep the score (`redacted: true`, score > 0).
- [ ] The student overview is open to every signed-in user, redacted the same way; a teacher's id → 404; hidden content never appears in it, even for a teacher.
- [ ] A student toggles only their own flag (someone else's `student_id` is folded back onto themselves).
- [ ] A teacher toggles the viewed student; without `student_id` → 400.

### 7.4 Accounts and passwords
- [ ] An account created by the teacher is always a student, even if `role: teacher` is sent; a duplicate login → 400.
- [ ] Changing your own password requires the current one.
- [ ] New passwords (account creation, own change, teacher reset) must be at least 6 characters; existing shorter ones keep working.
- [ ] A teacher resets student passwords only (another teacher → 404).

### 7.5 Impersonation
- [ ] Teacher becomes the student (`/users/me` shows the student; status `{active, actorLogin, targetLogin}`), and returns (back to teacher, impersonator cookie cleared, status inactive).
- [ ] While impersonating, teacher routes → 403 and a second impersonation → 403.
- [ ] Writes made while impersonating land on the student's record.
- [ ] Refused targets: a teacher (400), a missing id (404), an inactive student (404); no cookie is set.
- [ ] Return without the impersonator cookie → 400.
- [ ] A student who copies their own token into the impersonator cookie gets 401 and stays themselves.

### 7.6 Code-save conflicts
- [ ] Saves chain on the returned stamp.
- [ ] A stale window gets 409 **with the current code**.
- [ ] A client without a stamp cannot overwrite an existing save (409).
- [ ] A teacher's edit for the student makes the student's stale window conflict.
- [ ] Submitting an answer does not count as a code edit.

### 7.7 Upload serving
- [ ] Existing files are served to signed-in users; guests get 401.
- [ ] 12 path-traversal variants (`..`, `%2F`, `%5C` across every upload folder) never escape `uploads/`.
- [ ] The `?name=` download name cannot carry a path.

---

## 8. Mock exams and the kompege import

File: `[E]`, `test_kompege.py`.

### 8.1 Exams
- [ ] A new test has 27 tasks and is hidden (404 to students on solve and results) until published.
- [ ] `/solve` reveals correct answers only after submitting.
- [ ] `GET /api/tests/{id}/results` refuses a student (403) until they submit, so the answer key can't be read mid-exam. A teacher always gets it.
- [ ] Blank answers don't count as answered.
- [ ] A submitted test is locked for the student (409) but a teacher can still edit it for them; reopening unlocks it.
- [ ] A teacher cannot submit a test for themselves (403).
- [ ] Scoring: case/space-insensitive; **tasks 26 and 27 give 2 points only when both parts are right**, 1 part right = 0; max primary 29. `my-results` lists the score.
- [ ] **Copies of one exam task** (`score_slots`, `test_scoring.py`): each copy is worth `task points ÷ number of copies`, so the full point needs every copy right. Two copies of 7 with one right = 0.5; three copies of 27 = 2/3 each; max primary still counts each exam number once. A whole score comes back as an integer, a partial one as a fraction. Results give each slot its `examNumber`, `maxPoints` and `points`; screens show copies as «7.1», «7.2» and fractions as «0,5».
- [ ] Scoring uses the **published** answer key, not a draft one (0 before publish, 1 after).
- [ ] The exams board hides unpublished tests from students.

### 8.2 kompege import
- [ ] Downloads only ever reach public internet addresses: `127.0.0.1`, `localhost`, `10.x`, `192.168.x`, `169.254.169.254` (cloud metadata), `[::1]`, `0.0.0.0`, and non-http schemes (`ftp:`, `file:`, `javascript:`) are refused, also after a redirect.
- [ ] Links recognised: `…/variant?kim=N`, `…/variant/kim/N`, a bare number with spaces; numbers too short or text → nothing.
- [ ] Retired tasks (`1xx`, e.g. 110) are dropped before preview.
- [ ] Suggested numbers: each task by its own number, **repeats included**; out-of-range (0, 28, none) left empty.
- [ ] Slot layout (`slot_plan`): one slot per exam number 1–27 in order, copies side by side (two 7s → slots 7 and 8, everything after shifts by one), an empty slot for a number with no task.
- [ ] Answers are strings: `0012` stays `0012`; `"1 2\n3 4"` → four values.
- [ ] File names: path parts stripped (`../../evil/24.txt` → `24.txt`), query strings ignored for the name, entries without URL dropped. `.exe` files are skipped with a warning.
- [ ] Sanitiser: same rules as §3.1 plus: `\( \)` → `$…$`, `\[ \]` → `$$…$$` except inside `<pre>/<code>`; unclosed tags are closed, stray closing tags dropped; images (including `data:` base64) become placeholders in order, `javascript:`/`ftp:` images dropped, width capped at 2000px.
- [ ] Import stores sanitized text with `$x$`, images copied to `uploads/test-files/` under the API base, files copied, empty tasks for unmapped numbers, the test hidden and marked `kompege:<kim>`.
- [ ] A second import of the same variant → 409.
- [ ] Importing with copies: `[1, 27, 27]` makes 28 slots, the last two both exam number 27 with answer fields sized for task 27. One copy right and one wrong = 1 of 2 points.
- [ ] Bad numbering refused and nothing created: all empty, 28 (400); wrong list length (409). Repeated numbers are **allowed**.
- [ ] `api_base` must be a plain http(s) URL (`javascript:` → 400).
- [ ] Import into a new panel creates that panel.

---

## 9. Theory, tooltips, home groups, condition files

File: `[C]`, `test_condition_files.py`.

### 9.1 Slides
- [ ] A new slide is hidden until published.
- [ ] Inserting beside a neighbour (`left`/`right`) splices it in; students keep the old order until publish.
- [ ] Moving is staged and builds on the draft order.
- [ ] Deleting a live slide is staged.
- [ ] Hide is immediate, reveal is staged and flagged `pendingReveal`.
- [ ] Slide groups apply immediately; deleting a group leaves the slide ungrouped.
- [ ] Bad colours (`red`, `#12345`, `#GGGGGG`, `url(x)`) → 400.

### 9.2 Tooltips
- [ ] A new tooltip appears to students only after publish.
- [ ] Saving an empty block list deletes the row and its draft.
- [ ] Hidden tooltips are filtered out for students.
- [ ] Bad subjects refused: unknown type, empty key, key over 200 characters.
- [ ] Deleting a variation (after publish) deletes its tooltip.
- [ ] Tasks, variations and topics also show **progress** in their tooltip, to students too, even with no text written (`tooltipProgress.test.ts`). Tasks and variations show their fraction, and a topic shows «solved of total» over its **visible non-control** problems across every level it appears in (3 problems, one hidden, two solved → «2 из 3» — here the hidden one is not counted). A variation also gets its medal and, per level, «solved/total» for problems and for controls, counted like the task page (a hidden problem the student solved still counts, as there). Groups show none. In the student-overview modal the numbers are that student's.

### 9.3 Home groups
- [ ] A group with cards cannot be deleted (400); an empty group is deleted together with its tooltip.
- [ ] ⚠ **Known bug:** deleting a group whose tooltip still has an unpublished draft leaves a "ghost" draft in `/staging` (`forget_entities` is not called).
- [ ] New groups get slug `group-<id>` and a free slot (two new groups don't overlap).
- [ ] Unknown group type → 400.
- [ ] Moving a card renumbers both groups without gaps.

### 9.4 Condition files
- [ ] An uploaded file is named by coordinates (`17.а.1.2.1.txt`); it resolves by the Cyrillic name, a Latin letter or no extension; unknown names are reported as missing; the download serves the bytes.
- [ ] Moving the problem renames its file (`17.а.1.2.1` → `17.а.1.1.1`).
- [ ] `.exe` and `.sh` are refused.
- [ ] `.html`, `.htm` and `.js` condition files are refused too, like in exams and the kompege import.
- [ ] Stored names are opaque (`../../evil.txt` can't produce a path).
- [ ] Unit rules: letter suffixes `.A`, `.B` only from the second file; hidden variations are skipped when lettering; letters restart per task; attempt numbers are dense over visible attempts, hidden ones get `x.y` (`17.а.1.1.1.1`); hidden problems/variations get no names; attempts without files still get a base; legacy `{filename, name}` entries are read; requested names are trimmed, unquoted and lower-cased; suggestions ignore extension and suffix.

---

## 10. Backups

Files: `[B]`, `test_backups.py` (unit).

- [ ] Every item key (`task:17`, `task:19-21`, `home`, `topics`, `slide_groups`, `theory:5`, `test_panels`, `test:3`, `student:12`, `settings`) is valid and has a section; every table an item owns is known; **every known table is owned by some item** (a new table not wired into backups fails this).
- [ ] Bad keys (`task:abc`, `tasks:1`, `student:`, `../etc`, `home:1`, empty) don't match; unknown kinds raise.
- [ ] Card 19-21 backs up stored position 19; its card row is update-only.
- [ ] Student rows are never deleted by restore.
- [ ] Archive validation: accepts a valid copy; refuses foreign paths, `..`, symlinks, non-archives, missing manifest/data, another format version, empty data, unknown items, unknown or system tables (`users` under a task, `pg_authid`), corrupted rows.
- [ ] Diff counts added/removed/changed; ignores password changes and extra students; update-only rows are never added/removed.
- [ ] "Will be deleted" items are offered only for fully covered sections, never for students.
- [ ] A task round-trips: diff shows 1 change, restore fixes it, diff back to 0.
- [ ] A deleted variation comes back with **the same ids** and is solvable; sequences are raised past restored ids.
- [ ] Rows added after the copy are removed by restore.
- [ ] Every restore first writes a `pre_restore` copy, which itself can undo the restore.
- [ ] Restore drops drafts of touched entities.
- [ ] Student progress round-trips (reset + wrong answer undone).
- [ ] Restore never deletes a student added later and keeps a password changed later.
- [ ] A login restored back moves the solution folder.
- [ ] Uploaded files are **only added when missing** — changed files are not overwritten, extra files not deleted.
- [ ] The teacher account is never in a copy.
- [ ] Download → delete → upload → restore works; junk uploads are refused and not kept.
- [ ] Unknown or malformed backup ids (including `../../etc/passwd`) → 404.
- [ ] Restoring a key the copy doesn't contain → 400.

---

## 11. Calendar and exam dates

File: `test_study_calendar.py`.

- [ ] Week 1 is the week of 1 September before the exam (Monday 31 Aug 2026 for a June 2027 exam).
- [ ] Weeks left = whole weeks to the exam's week (0 in the exam week).
- [ ] A lesson's week comes from its date plus shift (`-1` = previous week; `null` shift = 0); without a date from its creation time **in Moscow** (Sunday 22:30 UTC is already Monday in Moscow).
- [ ] Exam dates are sorted; garbage entries are dropped.
- [ ] The exam date used is the **nearest one not yet passed**, where today still counts; when all have passed, the latest; with a legacy single date and no list, that date; with an empty list, **not** the legacy date but the default; default is the next 15 June (15 June itself counts, the 16th rolls to next year).

---

## 12. Database connections

File: `[D]`.

- [ ] 30 requests open at most one new database connection (the shared pool is reused).
- [ ] After many errors (404s, validation errors) every connection is back in the pool.
- [ ] The app recovers when Postgres kills its connections.
- [ ] Every pooled connection decodes JSON columns.

---

## 12a. Security (`[SEC]`)

- [ ] A student sending `PATCH /users/me {"role": "teacher", "password": …, "login": …}` gets 405; nothing changes, they still can't open teacher routes.
- [ ] The login library's `/users/{id}` routes (GET/PATCH/DELETE) no longer exist; `GET /users/me` still answers.
- [ ] `/docs`, `/openapi.json`, `/redoc` and the old `/tasks/…` routes answer 404/405.
- [ ] A write carrying `Origin: https://evil.example` is refused (403) and changes nothing — including the login form. The site's own origin passes.
- [ ] **Login throttling:** 10 wrong passwords lock that account for 15 minutes (429 «Слишком много…», even with the right password and with different letter case); other accounts are unaffected; a successful login resets the count. 30 failures from one address lock that address.
- [ ] Short passwords are refused on every route that sets one; over HTTPS the backend refuses to start with a short or previously committed `AUTH_SECRET`.
- [ ] Guests get nothing from `/uploads/`.
- [ ] A student's solution files: the student and the teacher yes, another student 404.
- [ ] A reference solution: 404 to the student until they have passed that attempt (a wrong answer on attempt 1 opens it), always open to the teacher, never to another student who hasn't passed it; a hidden attempt's solution stays closed.
- [ ] An image embedded in a condition opens before solving (Cyrillic name with a space included), and closes when the problem is hidden.
- [ ] Exam reference files: condition images open, solutions only after submitting.
- [ ] Whiteboard images: the teacher and that lesson's student yes, another student 404.
- [ ] Any upload is served with `nosniff`, `Cross-Origin-Resource-Policy: same-origin` and `Content-Security-Policy: sandbox…` (so an uploaded `.html` can't act as the site); PDFs are the exception so they still open in the browser.
- [ ] The online-status websocket accepts the site's own origin, refuses another origin and refuses a blocked account.
- [ ] Names that could become folder paths or spoof someone — `..`, `../theory`, `a/b`, `a\b`, a leading dot, tabs, line breaks, invisible or right-to-left characters — are refused on self-rename, teacher rename and account creation; real names like «Никита В.орапрr» and «Игорь Д.» pass. The database itself refuses them, and refuses any role other than student/teacher.
- [ ] Logging out while viewing as a student clears the teacher's saved session too; «return» then fails.
- [ ] A hidden problem, or any problem of a hidden variation, is not handed out by id and cannot be answered, have code saved or files changed by a student (404); the teacher sees it and can still act for the student.
- [ ] Only paths inside the site (`/…`, not `//…`, `/\…`, `https:…`, `javascript:…`, nor with control characters) count as a page address in follow mode — checked on the server and in the browser.
- [ ] Whiteboard objects: own board images and ordinary strokes pass; outside image addresses, `javascript:`, `..` tricks, missing sources and objects over 256 KB are refused.
- Checked by hand in a browser (not automated): Python code in the whiteboard worker finds no `fetch`, XHR, WebSocket, Cache API or nested workers; with that sealing removed, the worker's own policy still blocks the API, the backups and outside sites while allowing `/pyodide/`; ordinary Python (standard library, `lru_cache`) still runs. A faked `X-Forwarded-For` does not reach the backend.
- Checked by hand in a local HTTPS rehearsal (not automated): the cookie is `Secure; HttpOnly; SameSite=Lax`, http redirects to https, HSTS is sent, websockets run over `wss://`, the page stays cross-origin isolated, images load, 60 MB uploads are rejected by Caddy.

---

### Python widget outside lessons (`[SEC]` `TestPythonWidgetOutsideLessons`)
- [ ] With no running lesson, a student's edit to a board Python widget is refused: the server sends back the unchanged code (`code_doc`) and nothing is applied.
- [ ] During a running lesson the same edit is accepted and broadcast (`code_updates`).
- [ ] Not automated, checked in a browser: the student can still **run** the code outside a lesson, the editor is read-only, and copying it puts nothing in the clipboard. Reference solution code is copyable for a student only during their running lesson; teachers are never locked.

### Slides and solution pages (`richPage.test.ts`, `test_solution_pages.py`, `[SEC]`)
- [ ] Two neighbouring images — side by side or each alone on its own line — become one row; a third starts a new row; images separated by text stay apart; an image row inside a text line is lifted out so the text continues below; running the layout twice changes nothing.
- [ ] A page that is exactly one image and no text is recognised (entities in the URL decoded); text or a second image means it is not.
- [ ] A legacy solution filename becomes a one-image page; `{html}` pages are kept as they are.
- [ ] Images inside solution pages count as referenced, so cleanup keeps them, alongside legacy filenames and condition images.
- [ ] An image embedded in a solution page is closed to a student until they pass that attempt, then open.
- [ ] Not automated, checked in a browser: side by side when the widths fit, wrapped when they don't, text below the taller image, a single-image page shown at the image's own size, formulas rendered on slides, and the editor's toolbar.

## 13. Not covered by automated tests

These work as far as manual checks went, but nothing fails the build if they break:

- **All frontend UI**: components, pages, stores, drag-and-drop, the solve-page layout and the exam page's panel collapse buttons, progress-bar animations, hover cards (including the conversion table on the primary score), the «Все уроки» column filling. Only the pure helpers in §2–3 are tested. The build does type-check every component.
- **WebSockets**: the whiteboard (`board.py`: strokes, widgets, collaborative code, lesson-state broadcast), presence (online dots, roster, **follow mode**, the reduced student roster), multi-window `invalidate` messages.
- **Timers and loops**: the 5-minute idle close after the teacher leaves the board, the daily backup at 04:00 (and pruning to 14/10), the scheduler loop itself (only the function it calls is tested).
- **Pyodide** (running Python in the browser), condition-file mounting there, slide image copy/open.
- **Uploads**: solution photo/file uploads and their orphan clean-up, slide and tooltip image uploads, the kompege archive page scraping (only a fake variant endpoint is tested).
- **Exam dates editing** (`PUT /api/exam-dates`), the countdown badge, the upcoming-publish badge.
- **Test (exam) code/file solutions**, test-task condition files, reopening/finishing from the board widget.
- **Backup UI**: partial backup section coverage in the dialog, restore of `home`, `topics`, `settings` specifically.
- The `set_node_hidden` gap noted in CLAUDE.md (hiding a problem shifts later homework coordinates) — known and intentionally left.
- Browser-level end-to-end runs (Playwright) — built, see section 0b.

## 14. Open known bugs (summary)

| # | Where | Severity | What goes wrong |
|---|---|---|---|
| 3 | Delete home group | Low | Leaves a ghost tooltip draft in `/staging` |

Fixed: #1 (answer key before submitting), #2 (lessons for non-students), #4 (`.html`/`.js` condition files), #5 (saving an unchanged problem created a draft) — and the security problems listed in `docs/deploy.md`.
