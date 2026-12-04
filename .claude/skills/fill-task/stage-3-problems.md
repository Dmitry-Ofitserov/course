# Stage 3 - задачи

Generate all problems at once, from the stage 1 solution patterns; the tutor checks afterwards. Backups before any server write.

## Checklist

- **Build on top of what exists** (репетитор, 04.12.2026): a problem that still fits the new structure is kept and adapted - moved between levels/topics, retitled, condition tweaked - not deleted and recreated, so a student who already solved it keeps the progress. It's fine if the solution changed and the stored answer is no longer the correct one. Only truly alien old problems are replaced.
- Эталонный код: instantiate the stage 1 pattern per condition, **run it** on every problem; answer uniqueness by brute force where possible (generator + validators like task 2's gen2).
- Conditions: sanitized rich text, `\(\)` → `$`, images/files copied into uploads, never hotlinked.
- Keep the structure's order (stage 2).
- Backup before writes: `pg_dump --data-only` of the touched tables → scp to `/home/dima/server-backups/`.
- Content goes through the site's routes as drafts (`content_ops.py`); publish is stage 5's business.
- See `old/4-problems.md` for the mechanics of writing problems.

## Ошибки

(пока пусто)
