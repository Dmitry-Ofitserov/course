# Stage 4 - теория-слайды

Theory slides for the task, written from the stage 2 structure and the stage 1 solution patterns. **Slides explain**: one slide teaches one concept or one step of the solution - what it does, typical mistakes. They are independent of the lessons and go before them; lessons (stage 8) may reference them, not generate them.

## Checklist

- One slide = one idea; group them in `slide_groups` (order, colour), place per task via `PUT /api/theory/slides/{id}/tasks` (`task_id = 0` is «Базовая теория»).
- Built with boardkit like lesson slides; look and wording rules from `2-lessons.md` apply to slide boards too.
- A new slide is created hidden behind its `create` draft, so writing to the site mid-procedure is safe; backup before writes anyway.
- Show the tutor as an artifact (`proposals.md`); apply remarks at once.

## Ошибки

(пока пусто)
