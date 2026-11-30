# Stage 7 - задачи

Generate all problems at once, from the stage 1 solution patterns; the tutor checks afterwards. Backups before any server write.

## Checklist

- Эталонный код: instantiate the stage 1 pattern per condition, **run it** on every problem; answer uniqueness by brute force where possible (generator + validators like task 2's gen2).
- Conditions: sanitized rich text, `\(\)` → `$`, images/files copied into uploads, never hotlinked.
- Old rows replaced, not appended; keep the structure's order (stage 2).
- Backup before writes: `pg_dump --data-only` of the touched tables → scp to `/home/dima/server-backups/`.
- Content goes through the site's routes as drafts (`content_ops.py`); publish is stage-9's business, not now.
- See `old/4-problems.md` for the mechanics of writing problems.

## Ошибки

(пока пусто)
