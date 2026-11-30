# Stage 6 - сборка уроков и слайдов

Build lessons + theory slides from the text plans, **level by level**, tutor checks each level. Nothing deploys until the whole task is done.

## Checklist

- The text plan is the law: if a slide needs something the plan doesn't describe, stop and flag - do not invent.
- Three mandatory slides come from the frame module (aboutSlide / taskSlide / recapSlide) - never rebuilt per lesson.
- Panels only through `grid()`; chips positioned inside their panel rect; one interaction kit (`kit15.js`, the frame's art helpers).
- One lesson = one file `frontend/src/lessons/<task>/<key>.js`, listed in `LESSON_FILES`.
- Theory slides: summaries of the lessons, 2-3 per lesson, built with boardkit.
- Before the first batch: element catalog + gallery tests exist (`KIT.md`); new element = function + scoped CSS + gallery test + catalog entry + checker solver, never a one-off inline.
- Between batches: `tools/content/lessons/check.sh <key,key>` - plays locked, reports overflow/overlaps/stuck; also check chips against panel tabs (the checker misses them). Fix every finding before showing.
- Show: `preview.sh <key,key>` as an artifact; all remarks at once, one fix pass, re-check, republish.
- Craft (checklists of wording, interactions, look): `2-lessons.md`.

## Ошибки

- 24.11.2026 - фишки overlap вкладок: раскладывать фишки внутри рамок и проверять против вкладок. (репетитор, урок 1 задания 2)
