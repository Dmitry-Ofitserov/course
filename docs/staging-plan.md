# Черновики и публикация контента — план работ

Working document. Execution plan for moving teacher content edits from
"immediately live" to "staged, then published as a batch".

## 0. The decisions this plan encodes

Settled in design discussion; do not re-litigate while implementing.

1. **Staging unit is a set of changes, not a global second world.** There is no
   "staging copy of the course". There is one pool of pending changes; at publish
   time the teacher picks which of them ship together.
2. **Existing content columns stay the live state.** `problem_variations.content`,
   `task_tree.title`, `*.is_hidden` etc. keep meaning exactly what they mean
   today: what students see right now. Drafts live in a new side table.
   *Consequence: the student read path does not change at all.* A bug in the
   staging layer can, at worst, hide a teacher's own draft from them. It cannot
   leak an unfinished problem to a student.
3. **One draft per entity — edits squash.** Two edits to the same problem are one
   pending change. A new revision is cut only when a change is committed to a
   bundle (published or scheduled), never on every save. Revision boundaries are
   publication boundaries.
4. **"Unbuilt" and "deliberately withheld" are different states.** Both are
   invisible, but only the first is waiting to be published. Derived, not a new
   column: hidden + a pending draft that reveals = unbuilt; hidden with no such
   draft = withheld.
5. **Withdrawal is never staged.** Hiding something takes effect immediately and
   bypasses the pending pool. Staging exists to prevent publishing too early; it
   must never delay a retraction.
6. **Scheduling freezes what it schedules.** A scheduled bundle captures specific
   revisions. Later edits to the same entity become a new pending draft and do
   not ride along at 4am.
7. **Live view is the default, for teachers too.** A toggle switches to draft
   view; it does not persist across sessions and is forced back to live when a
   lesson starts. Board widgets are always live — their state is shared with a
   student, so a teacher-only view of it is meaningless.
8. **Draft view is read-only.** No write path ever runs against draft content.
   Enforced structurally: the view flag is only honoured on read endpoints.
9. ~~**Structure is not staged.**~~ **Overturned.** Everything a teacher changes
   is staged: create, delete, move, rename, reveal. The only immediate action is
   the explicit hide button. The original reasoning — that staging `position`
   would force every tree walker to become version-aware — turned out to be
   wrong: the walkers already sort by `position` in Python after fetching, so
   overlaying a staged position just works.

## 1. Data model

### Migration `021_content_staging.sql`

```sql
CREATE TABLE IF NOT EXISTS content_changesets (
    id serial PRIMARY KEY,
    status text NOT NULL DEFAULT 'open',      -- open | scheduled | published | discarded
    title text,
    author_id integer,
    scheduled_at timestamptz,
    published_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS content_revisions (
    id serial PRIMARY KEY,
    entity_kind text NOT NULL,   -- tree_node | problem_attempt | slide | test | test_task | tooltip
    entity_id integer NOT NULL,
    op text NOT NULL,            -- edit | create | delete
    payload jsonb,               -- NULL for op = delete
    state text NOT NULL,         -- draft | scheduled | live | superseded
    changeset_id integer REFERENCES content_changesets(id) ON DELETE SET NULL,
    author_id integer,
    created_at timestamptz NOT NULL DEFAULT now(),
    live_from timestamptz,
    live_until timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS content_revisions_one_live
    ON content_revisions (entity_kind, entity_id) WHERE state = 'live';
CREATE UNIQUE INDEX IF NOT EXISTS content_revisions_one_draft
    ON content_revisions (entity_kind, entity_id) WHERE state = 'draft';
CREATE INDEX IF NOT EXISTS content_revisions_entity
    ON content_revisions (entity_kind, entity_id, state);
CREATE INDEX IF NOT EXISTS content_revisions_changeset
    ON content_revisions (changeset_id) WHERE state IN ('draft', 'scheduled');

CREATE TABLE IF NOT EXISTS content_version (
    lock boolean PRIMARY KEY DEFAULT true,
    version bigint NOT NULL DEFAULT 1
);
INSERT INTO content_version (lock, version) VALUES (true, 1) ON CONFLICT DO NOTHING;

ALTER TABLE submission_log ADD COLUMN IF NOT EXISTS content_revision_id integer;
```

`content_revisions_one_draft` is decision 3 enforced by the database, not by
application code. Keep it that way.

Note the migration runner splits on `;` and re-runs everything on each backend
start — all DDL above is idempotent and contains no PL/pgSQL.

### Backfill (same migration)

Every existing row gets a `live` revision so history starts from a known point
and rollback has somewhere to roll back to. `NOT EXISTS` guards make it
re-runnable:

```sql
INSERT INTO content_revisions (entity_kind, entity_id, op, payload, state, live_from)
SELECT 'problem_attempt', pv.id, 'edit',
       jsonb_build_object('content', pv.content, 'hidden', pv.is_hidden),
       'live', now()
FROM problem_variations pv
WHERE NOT EXISTS (SELECT 1 FROM content_revisions r
                  WHERE r.entity_kind = 'problem_attempt' AND r.entity_id = pv.id);
```

Same shape for `tree_node` (`{title, hidden}`), `slide` (`{content, hidden}`),
`test` (`{title, hidden}`), `test_task` (`{content}`), `tooltip`
(`{content, hidden}`).

### Payload shape per kind

| kind | payload | live columns it publishes into |
|---|---|---|
| `tree_node` | `{title, hidden}` | `task_tree.title`, `task_tree.is_hidden` |
| `problem_attempt` | `{content, hidden}` | `problem_variations.content`, `.is_hidden` |
| `slide` | `{content, hidden}` | `theory_slides.content`, `.is_hidden` |
| `test` | `{title, hidden}` | `tests.title`, `tests.is_hidden` |
| `test_task` | `{content}` | `test_tasks.content` |
| `tooltip` | `{content, hidden}` | `info_tooltips.content`, `.is_hidden` |

`parent_id` / `position` are deliberately absent (decision 9). `task_groups` /
`task_cards` are out of scope — home layout is cosmetic and can stay immediate.

## 2. Backend

### New module `backend/app/staging.py`

The single boundary. Everything version-aware lives here; nothing else learns
about revisions.

```python
ContentView = Literal['live', 'draft']

async def open_changeset(conn) -> int
async def stage(conn, kind, entity_id, payload, op, author_id) -> int   # upsert the draft
async def discard_draft(conn, kind, entity_id) -> None
async def pending(conn, kind, ids) -> dict[int, dict]                   # entity_id -> payload
async def overlay(conn, kind, rows, view, fields) -> list[dict]         # swap payload into rows
async def publish(conn, revision_ids, *, author_id) -> int              # returns new content version
async def bump_version(conn) -> int
async def current_version(conn) -> int
async def live_revision_id(conn, kind, entity_id) -> int | None
```

`overlay` takes already-fetched rows and returns copies with draft payloads
merged in. **It must be called immediately after the SELECT and before any tree
walking.** `_compute_user_progress`, `_tree_index`, `_marker_titles` and
`build_index` then need no changes whatsoever — they keep receiving plain rows
and stay unaware that staging exists. This is the property that keeps the change
small; protect it in review.

### View plumbing

- `backend/app/deps.py` (or extend `acting.py`): dependency `content_view` returns
  `'draft'` only when `user.role == 'teacher'` **and** the request carries
  `X-Content-View: draft`. Everyone else, always `'live'`.
- Wire into read endpoints only. Any write handler that accepts it is a bug
  (decision 8).

### Write paths to convert (payload edits — phase 1)

Each currently does `UPDATE ... SET content/title = ...`. Each becomes
`staging.stage(...)`.

| file | handler |
|---|---|
| `routes/problems.py:691` | `update_variation_content` |
| `routes/theory.py:58` | `update_slide` |
| `routes/tests.py:86` | `update_task_content` |
| `routes/tests.py:751` | `rename_test` |
| `routes/tooltips.py:89` | `save_tooltip` |
| `routes/task_groups.py:183` | `rename_task_card` (renames the tree node too) |

**Uploaded files need care.** `update_variation_content` does orphan cleanup
against the *current* content (`_referenced_files`, `_delete_solution_file`).
Under staging, a file dropped from a draft is still referenced by the live
version, so cleanup must compare against **live ∪ all pending drafts** and only
run on publish/discard, never on draft save. Same for
`cleanup_content_files`, `upload_content_file` and the test-task equivalents.
Getting this wrong deletes a file students are still being served — treat it as
the highest-risk item in phase 1.

### Read paths to overlay (phase 1)

| file | handler | kinds |
|---|---|---|
| `routes/problems.py:173` | `get_problems_batch` | `tree_node`, `problem_attempt` |
| `routes/tasks.py:465` | `get_task_level_problems` | `tree_node`, `problem_attempt` |
| `routes/tasks.py:326` | `get_tasks` | `tree_node` |
| `routes/theory.py:26` | `list_slides` | `slide` |
| `routes/tests.py:132` | `get_test_solve` | `test_task` |
| `routes/tests.py:563` | `get_board` | `test` |
| `routes/tooltips.py:66` | `list_tooltips` | `tooltip` |
| `routes/users.py:159` | `_compute_user_progress` | `tree_node` (titles drive level markers) |

`_compute_user_progress` is the subtle one: marker titles (`lvl1`, `control`)
come from `task_tree.title`, so a draft title change alters computed levels. In
draft view that is the correct preview; it must never be written back. Make the
progress writes (`raise_variation_level`, `curlvl`) conditional on
`view == 'live'`.

### New router `backend/app/routes/staging.py`, prefix `/api/staging`

```
GET    /api/staging/pending            -> grouped pending changes + counts
GET    /api/staging/version            -> {version}
POST   /api/staging/publish            {revision_ids: [...]}          -> publish now
POST   /api/staging/schedule           {revision_ids: [...], at}      -> new scheduled changeset
GET    /api/staging/scheduled          -> scheduled bundles + contents
DELETE /api/staging/scheduled/{id}     -> cancel, revisions return to the open pool
POST   /api/staging/discard            {revision_ids: [...]}          -> revert drafts
GET    /api/staging/history            -> published changesets (phase 4)
```

All teacher-only via `current_teacher`.

`GET /pending` should return rows already grouped by task/variation with human
labels, not a flat list — building one new task produces ~15 rows that are
conceptually one change, and a flat chronological feed buries the typo fix you
actually wanted to ship. Each row: kind, entity id, human name + coordinates,
op, `created_at`, and enough to render a diff against live.

### `publish()` — one transaction

1. Lock the changeset row (`SELECT ... FOR UPDATE`).
2. For each revision, in a stable order (`tree_node` before `problem_attempt`):
   - `edit`/`create`: write payload into the live columns; mark the previous
     `live` revision `superseded` + `live_until = now()`; mark this one `live`.
   - `delete`: delete the row (reuse the existing delete handlers' file/tooltip
     cleanup rules — `delete_variation` already shows what must go with it).
3. Run `_remap_lesson_tasks` **once at the end**, not per operation.
4. Run deferred upload-file orphan cleanup for the published entities.
5. `bump_version()`.
6. Mark the changeset published; open a fresh one if it was the open pool.

Step 3 is also where the known `set_node_hidden` / `lesson_tasks` remap gap gets
fixed: reveal and remap finally happen in the same transaction, which is the
only place it is correct to do.

### Scheduling (phase 3)

`scheduled_at` on the changeset plus a poller started in the app lifespan in
`main.py`, every 30–60 s: `status = 'scheduled' AND scheduled_at <= now()`.
Deliberately **not** modelled on `_idle_timers` in `lessons.py` — those are
in-process `asyncio` tasks that die on restart, which is tolerable for a lesson
timeout and not for a scheduled publish. A DB poll is restart-safe and needs no
new infrastructure.

Refuse (or warn loudly on) a schedule that lands inside a running lesson.

## 3. Frontend

### `api.ts` — introduce `apiFetch`

Today every function calls `fetch` directly. Add one wrapper that:

- injects `credentials: 'include'`,
- injects `X-Content-View: draft` from a module-level flag when draft mode is on,
- reads `X-Content-Version` off every response and feeds it to the version store,
- takes an opt-out (`{ view: 'live' }`) used by **all board widget calls**.

This is the only place the view flag and the version counter are handled.

### New store `useStagingStore`

```
view: 'live' | 'draft'          // session only — never persisted
pendingCount: number
pending: PendingGroup[]
scheduled: ScheduledBundle[]
contentVersion: number
setView(), loadPending(), publish(), schedule(), discard()
```

`setView` writes the module-level flag in `api.ts` and triggers a full content
reload. Forced to `'live'` on lesson start and on every fresh session.

### View toggle UI

- Toggle in `Topbar`, teacher-only.
- While draft mode is on: an ambient marker that cannot be missed — a coloured
  strip across the top and/or a tinted page border. Not just a pressed button.
  The cost of the banner is nothing; the cost of not noticing is teaching the
  wrong content.
- Pending count badge next to it, always visible even in live mode. The classic
  failure of staging systems is editing something, walking away, and it silently
  never shipping; the counter is what prevents that.

### Per-item affordances

- Anywhere editable content is shown in live mode and has a pending draft: a
  small marker («есть черновик») that previews the draft on click. This is what
  makes "default live" livable — you never lose track of pending work, you just
  don't get ambushed by it.
- Inline «Опубликовать» on the item. Fixing a typo must not require a trip to the
  changes page; this covers most real publishes.
- Existing unhide buttons become "include in next publish". A separate immediate
  «Скрыть сейчас» is the retraction escape hatch (decision 5).

### New page `/staging` («Изменения»)

Three sections:

1. **Ожидают публикации** — grouped, collapsible, with diff preview, per-row
   revert, checkboxes, and «Опубликовать выбранное» / «Запланировать».
2. **Запланировано** — bundles with fire time, previewable, cancellable.
3. **История** — published bundles (phase 4), the future home of rollback.

Bundles are formed **at publish time from the selection**, not pre-assigned.
No named-branch bookkeeping.

### Live refresh

- `contentVersion` in the store; every content-bearing `useEffect` dependency
  list includes it, so a bump re-runs the page's own fetches. The version *is*
  the cache key; invalidation is then not hand-written code that must be
  extended for every new screen.
- Bump also re-runs the `AppShell` bootstrap loads (progress, homework,
  tooltips, task config) so derived state never disagrees with content.
- Push: a `content_published` broadcast over the existing board socket for
  lesson participants; plus a refresh on tab focus. Without push, clients learn
  on their next request and self-correct — push only shortens the window, it is
  not what makes this correct.
- **Never auto-swap the content the user is currently working on.** For the
  active problem statement, surface it («Условие обновлено», with a control to
  load it) instead of rewriting it under someone mid-answer. Everything else
  swaps silently.
- Preserve all local drafts and UI state across a refresh — typed answers, code,
  open panels. Refresh *data*, never the page.

## 4. Phasing

**Phase 1 — payload staging. DONE (see «Что сделано» below).** Migration + backfill, `staging.py`, the six write
paths, the eight read paths, `/api/staging` publish/discard/pending, `apiFetch`,
`useStagingStore`, the toggle, the pending badge, the `/staging` page without
scheduling. Solves the actual complaint: editing an existing problem attempt no
longer goes live instantly.

**Phase 2 — existence staging.** Creation registers in the pool; delete becomes
a tombstone draft; reveal/hide move to drafts with the immediate-hide escape
hatch; publish applies them and remaps `lesson_tasks` once. Fixes the
`set_node_hidden` remap gap.

**Phase 3 — scheduling + live refresh. DONE except the board broadcast and
stale-submission detection.**

**Phase 4 — history & rollback.** Published-changeset list, diff view, "undo
this publish" by re-promoting superseded revisions.

## 5. Invariants to check on every change

- Students' read path never consults `content_revisions`.
- `overlay()` is called at the SELECT boundary; no tree walker is version-aware.
- No write path accepts a view flag.
- At most one `draft` and one `live` revision per entity (DB-enforced).
- Draft mode never persists across sessions; lesson start forces live.
- Board widget fetches always pass `view: 'live'`.
- Hiding is immediate; revealing is staged.
- Uploaded-file orphan cleanup compares against live ∪ all pending drafts, and
  runs only on publish or discard.
- Publish is one transaction and ends with exactly one `_remap_lesson_tasks` and
  one version bump.

## 6. Verification

No test suite, so per phase:

- `curl` the read endpoints as a student and as a teacher with and without
  `X-Content-View: draft`; the student response must be byte-identical before
  and after an unpublished edit.
- Playwright smoke test per the CLAUDE.md recipe: teacher edits a problem,
  student page unchanged; publish; student page updates without a reload.
- Check `_tree_index` coordinates and homework boxes survive a publish that
  reveals a problem (this is the regression-prone path).
- `docker compose up -d --build backend frontend` after every backend/frontend
  edit — nothing is live until the image is rebuilt.


---

## Что сделано (фаза 1)

Built and verified end to end. Differences from the plan above, and what is left.

### Built

- `migrations/021_content_staging.sql` — `content_changesets`, `content_revisions`
  (partial unique indexes enforcing one `draft` and one `live` per entity),
  `content_version`, `submission_log.content_revision_id`.
- `app/staging.py` — the single boundary: `content_view` dependency, `stage`,
  `resolve`/`overlay`/`mark_drafts`, `publish`, `forget_entities`,
  `bump_version`, `current_version`.
- `app/routes/staging.py` — `/api/staging/pending|version|publish|discard`,
  with human labels built from `_tree_index` («Задание 1, вариация г, уровень 1,
  задача 1, попытка 1») and grouping by task/variation.
- Write paths staged: problem attempt content, theory slide, test task content,
  test title, tooltip content.
- Read paths overlaid: `/api/problems/batch`, `_level_problem_ids`,
  theory slides, test solve, test board, tooltips, `_compute_user_progress`.
- Frontend: `apiFetch` wrapper in `api.ts` (view header + version capture),
  `useStagingStore`, `useContentKey()`, Topbar toggle + pending badge,
  amber draft-mode frame in `AppShell`, `/staging` page, «Есть черновик»
  marker on the solve page.

### Decisions that changed while building

- **Three view values, not two.** `content_view` returns `public` for students,
  `live`/`draft` for teachers. Without the third value `hasDraft` leaked the
  existence of unpublished work to students. `public` and `live` read identical
  content; only `live` carries draft flags.
- **Payloads are partial patches, not full snapshots.** A revision stores only
  the keys the author touched, and `_apply_revision` writes only those columns.
  Storing the full payload meant a draft saved before an immediate «скрыть»
  would silently un-hide the entity on publish.
- **Scoring never sees drafts.** `_compute_primary` and `get_test_results` in
  `tests.py` deliberately do **not** overlay, and `get_board` overlays only
  `test`, never `test_task` — otherwise a draft answer key would change a
  student's computed score in the teacher's preview.
- **Draft view is read-only in practice too**: `raise_variation_level` in
  `_compute_user_progress` is skipped when `view == 'draft'`.
- **The edit button is disabled while an unshown draft exists** (live view,
  `hasDraft`), because editing live content would overwrite the draft on save.
  «Есть черновик» switches to draft view first.
- **File cleanup is deferred**, as planned: a draft save only deletes files
  uploaded in that same editing session and then removed; live→new orphans are
  cleaned in `/api/staging/publish` after the transaction, and
  `_is_referenced_anywhere` now also scans other entities' draft payloads.
- **Every delete path forgets revisions** (`staging.forget_entities`):
  `_delete_attempts`, `delete_problem`, `delete_variation` (attempts, nodes and
  the variation's tooltip), `delete_slide`, `delete_test` (test + its tasks),
  `delete_tooltip`, and the empty-block-list branch of `save_tooltip`.
  Without this a deleted subject left a ghost row in the pending list forever.
- **`tasks.py` `get_tasks` / `get_task_variations` / `get_task_level_problems`
  were left alone** — they query the legacy `tasks` / `variations` / `problems`
  tables, which no longer exist. Dead endpoints, not read paths.
- **Live refresh landed early.** The version counter, `X-Content-Version` on
  every response and `useContentKey()` in the page fetches were cheap once
  `apiFetch` existed, so the toggle and a publish both refresh without a reload.

### Verified

Playwright + curl, against throwaway content that was deleted afterwards:
teacher edit stays out of the live API; teacher sees live by default and the
draft only after toggling; a student sent `X-Content-View: draft` still gets
live; publish applies it and a student reload shows the new text; badge and
subtitle update; the solve page swaps content on toggle without a reload.

### Not built yet

- Phase 2: staged creation/deletion/reveal, the immediate «скрыть сейчас»
  escape hatch, `_remap_lesson_tasks` inside publish.
- Phase 3: `scheduled_at` + poller, board `content_published` broadcast,
  stale-submission detection via `submission_log.content_revision_id` (the
  column exists and is still unused).
- Phase 4: history and rollback.
- Immediate teacher actions (hide/create/delete/move, `rename_task_card`) do
  **not** bump the content version yet, so other open clients only pick those up
  on their next navigation.
- Per-item inline «опубликовать» — publishing goes through `/staging` only.
- Diff preview in the changes list; rows show label, action and time only.


---

## Что сделано (фаза 2)

Built after the phase-1 review, when it became clear that leaving create /
delete / move / rename immediate defeated the point: those are exactly the
changes a teacher does not want students to see mid-edit.

### The rule now

**Everything is staged except the explicit hide button.** `is_hidden = true`
writes straight through and bumps the content version; revealing is staged.
Staging must never delay a retraction, and nothing else is immediate.

### How each operation is staged

- **Create** (variation, problem, attempt, slide, test) — the row is inserted
  `is_hidden = true` as before, plus a `create` draft carrying `{hidden: false}`.
  Students never see it; one publish reveals it. A new variation registers its
  variation node, three level nodes and three attempts under one
  `group_key = new-variation:<id>`, so the changes list shows a single row.
- **Delete** — stages a `delete` op and **leaves the row completely live**. The
  student keeps seeing it until publish; `overlay` drops it from the teacher's
  draft view. Deleting something that is itself an unpublished `create` deletes
  it outright — there is nothing live to protect. The real deletion runs at
  publish through `staging.register_deleter`, which route modules register at
  import; that inversion keeps `staging.py` free of route imports.
- **Move** — stages `position` and the rewritten marker `title` instead of
  writing them. Live order is untouched until publish.
- **Rename a task** — one `task_card` revision; `_apply_revision` writes
  `task_cards.title` and the matching `task_tree` node together, so card and
  tree can never disagree.
- **Reveal** — staged `{hidden: false}`. Hiding drops only the `hidden` key from
  the draft (`drop_keys`), so an unrelated content edit on the same entity
  survives being hidden.

### Atomicity

Revisions that must land together share a `group_key`, and `publish()` expands
any selection to the whole group — a partial reorder would collide positions.
`stage_order` adopts an existing group key when one of the rows already has one,
which is how a reorder inside a freshly created variation stays welded to that
creation. The changes list collapses a group into one row carrying `ids`, and
the frontend sends every id in it.

### Building on staged state

Teacher-side mutation helpers read the **draft-resolved** order, so a second
move builds on the first rather than on what students see:
`_variation_problems`, `_problem_attempt_ids`, `move_slide`, `move_test`.
`staging.draft_tree` resolves and re-sorts in one call.

### Lesson coordinates

`publish()` is followed by `_remap_lesson_tasks` for every `(task, variation)`
present in `lesson_tasks`. Since moves and deletes no longer touch live
positions, publish is the only moment coordinates shift — which is finally the
correct place for that remap.

### Verified

Per operation, against throwaway content deleted afterwards: create a variation
→ student progress still lists 3 variations, teacher draft lists 4 → publish →
student lists 4. Insert a problem, move it (live `task_tree` positions
unchanged, draft shows it as a control). Delete a published problem → student
still sees 1 problem + 1 control, teacher draft sees 1 + 0, row still present
and **not** hidden → publish → student sees 1 + 0 and the row is gone. Rename
task 1 → `task_cards.title` unchanged for students, draft shows the new name →
publish → card and tree node both renamed. Browser: the changes list shows
«Вариация «STG2» — удалено» and «Новая задача (2) — создано» with coloured op
badges, and «Выбрать всё» → «Опубликовать» clears them.

### Still not built

- Scheduling (`scheduled_at` + poller) and the board `content_published`
  broadcast.
- History and rollback.
- Per-item inline publish; publishing goes through `/staging`.
- Diff preview in the changes list.
- `submission_log.content_revision_id` exists but nothing writes or reads it.


---

## Что сделано (фаза 3 и правки интерфейса)

### Scheduling

- `POST /api/staging/schedule {revision_ids, at}` moves the selected drafts
  (group-expanded, same rule as publish) to `state = 'scheduled'` under a
  changeset with `scheduled_at`. `DELETE /api/staging/scheduled/{id}` returns
  them to the open pool. `GET /api/staging/scheduled` lists bundles with their
  collapsed change rows.
- **A scheduled bundle is frozen.** The partial unique index covers only
  `state = 'draft'`, so editing the same entity afterwards creates a new draft
  and does not ride along at the scheduled time — decision 6, enforced by the
  schema rather than by code.
- `scheduler_loop` polls every `SCHEDULER_INTERVAL_SECONDS` (30) and publishes
  what is due, then runs the same `_remap_lesson_tasks` sweep as a manual
  publish. A DB poll, not an in-process timer: `lessons.py`'s idle timers die on
  a restart, which is fine for a lesson and not for a scheduled publish.
- `pending()` resolves `draft` before `scheduled`, so the teacher's draft view
  previews both.
- Verified: scheduled two minutes out, student progress unchanged at every poll
  until the poller fired at ~140 s, then the new variation appeared.

### What students are told

`GET /api/staging/upcoming` is the only staging route students may call and it
returns **only** the next `scheduled_at` — never what is changing.
`UpcomingPublishBadge` renders a muted clock at the bottom of the sidebar,
titled «Материалы курса обновятся завтра в 01:02» (today / tomorrow / date). It
polls every 60 s, which doubles as the trigger that picks up the new content
version once the scheduler fires, so an open student page refreshes itself
without a reload.

### Interface fixes

- **No page-wide draft frame.** The amber full-screen border and the banner are
  gone; the toggle alone carries the state (filled amber + «Черновик» vs
  outlined + «Как ученик»).
- **No layout shift.** The toggle, the badge and their container are
  fixed-width (`w-[124px]`, `w-9`, `w-[190px]`), so switching views no longer
  resizes the progress bar. Keep those widths if the labels change.
- **The badge updates live.** `staging.PENDING_COUNT` is refreshed inside every
  staging write and emitted as `X-Pending-Changes` by the middleware;
  `apiFetch` feeds it to the store. The teacher's own edit updates the badge off
  its own response, with no extra request and no reload. Verified in the
  browser: clicking «Вариация» on `/tasks/1` took the badge 2 → 3 in place.

### Still not built

- Board `content_published` broadcast (clients currently learn on their next
  request, which for students is at worst one 60 s poll).
- History and rollback.
- Per-item inline publish; diff previews in the changes list.
- `submission_log.content_revision_id` exists but nothing writes or reads it.
- No guard against scheduling a publish inside a running lesson.


---

## Правки интерфейса (после ревью)

- **Badge height** — the Topbar staging row is `items-stretch`, so the pending
  badge takes the toggle's height instead of a hardcoded `h-7`.
- **Coordinate naming** — the changes list uses the condition-file system
  (`17.а.1.2.1` for an attempt, `17.а.1.2` for a problem, `17.а` for a
  variation, group heading «17.а — Пути и маршруты») instead of «Задание 17,
  вариация а, уровень 1…». `_draft_coords` rebuilds that index over the
  draft-resolved tree; reusing `_tree_index` would leave every newly created
  (hidden) item nameless.
- **Clickable rows** — each change carries a `target` of raw coordinates and
  `hrefFor()` builds the link on the frontend via `taskIdOf()`, so an attempt
  row opens `/tasks/1/variations/1/levels/1?problem=2&attempt=1` directly. The
  backend stays free of card-id knowledge.
- **Schedule default** — 03:00 Moscow on the earliest future date, converted to
  the browser's own zone so the field reads 03:00 in Moscow and the right local
  equivalent elsewhere. Verified in a UTC container: the field showed
  `2026-09-21T00:00`, the same instant.


---

## Вход под учеником и таймер обновления

- **Impersonation** — `POST /api/impersonate/{id}` swaps `course_auth` for a
  student token and parks the teacher's token in `course_impersonator`;
  `POST /api/impersonate/stop/return` swaps back. Two cookies instead of a
  custom JWT claim, so token issuing and validation are untouched. Started from
  «Войти как ученик» on `/account`; a purple `ImpersonationBar` in `AppShell`
  marks the mode and is the only way out. Teacher-only to start, a teacher can
  never be the target, and while impersonating `current_teacher` fails — so the
  mode cannot be chained. Every start and return is logged.
- **No master password.** Rejected deliberately: one credential for every
  account is phishable, cannot be revoked per student, and destroys any record
  of who actually opened an account.
- **Countdown** — the sidebar badge shows «1д 21ч» / «21ч 17м» / «17м» and a
  portal hover card with the exact time, replacing the native `title`.

### Known behaviour worth remembering

Deleting a problem that is still an unpublished `create` now also **writes** the
sibling renumbering immediately and remaps `lesson_tasks`, instead of staging
it. `insert_problem` shifts live positions immediately, so staging the reverse
left a permanent gap in the live order plus pending drafts nobody asked for.
Insert and its undo have to be symmetric.

- The countdown badge renders for the teacher too, as a link to `/staging` with
  the wording «Запланирована публикация»; students get the non-clickable
  «Скоро обновление материалов».

Confirmed in real use: the teacher's own bundle, scheduled for 03:00 Moscow,
was published by `scheduler_loop` at `00:00:27 UTC` — 27 s after due, matching
the 30 s poll.
