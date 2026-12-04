# Stage 8 - сборка уроков

Build lessons from the text plans, **level by level**, tutor checks each level. Theory slides already exist (stage 4) - lessons may reference them, not build them. The stage ends with the second publish: lessons go live.

## Checklist

- The text plan is the law: if a slide needs something the plan doesn't describe, stop and flag - do not invent.
- Three mandatory slides come from the frame module (aboutSlide / taskSlide / recapSlide) - never rebuilt per lesson.
- Panels only through `grid()`; chips positioned inside their panel rect; one interaction kit (`kit15.js`, the frame's art helpers).
- One lesson = one file `frontend/src/lessons/<task>/<key>.js`, listed in `LESSON_FILES`.
- Before the first batch: element catalog + gallery tests exist (`KIT.md`); new element = function + scoped CSS + gallery test + catalog entry + checker solver, never a one-off inline.
- Between batches: `tools/content/lessons/check.sh <key,key>` - plays locked, reports overflow/overlaps/stuck; also check chips against panel tabs (the checker misses them). Fix every finding before showing.
- Show: `preview.sh <key,key>` as an artifact; all remarks at once, one fix pass, re-check, republish.
- After the tutor approves everything: the second publish (push + deploy) - lessons go live; everything else is already out since stage 5.
- Craft (checklists of wording, interactions, look): `2-lessons.md`.

## Ошибки

- 24.11.2026 - фишки overlap вкладок: раскладывать фишки внутри рамок и проверять против вкладок. (репетитор, урок 1 задания 2)
- 02.12.2026 - НЕ отлаживать уроки браузером вручную: один прогон `tools/content/lessons/verify.sh <ключи> [out.html]` на партию правок (sync + сборка + чекер, вердикт одной строкой). Править только по строкам лога из /tmp/lesson-check/verify.log, максимум 3 прогона на урок; чинить партиями, не по одной правке. Ручные playwright-скрипты и повторные прогоны сжигают токены репетитора. (репетитор)
