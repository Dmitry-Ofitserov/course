# Stage 3 — problem outline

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

Iterate with the tutor until they approve; record the approved outline in the log; status → stage 4.
