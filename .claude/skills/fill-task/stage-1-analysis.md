# Stage 1 - анализ Kompege

Scan all kompege tasks of the task; cluster condition modifications; for each think how it solves and what differs in the code. Output: a draft page that mimics the real task page (variations, topics, conditions, levels) plus a **basic solution pattern** per variation, with each condition's tooltip marking which part of the pattern changes.

## Checklist

- Build from `tools/content/task_page_preview.html` - the page looks exactly like the real task page.
- Basic pattern per variation in real Python; more than one solution type (manual / program / product) - show each.
- Condition tooltip = which lines of the pattern change and how; the tutor verifies against it.
- Origin analysis per condition (ЕГЭ / ФИПИ / авторские / без подписи) - shows in the draft.
- Retired tasks are `100 + n`; answers stay strings; verify each claimed answer by brute force before putting it in the draft.
- Conditions sanitized like the real page (sanitizeRichHtml), `\( \)` → `$`.
- The draft's tooltips are for the tutor, not for students - stage 8 makes student ones fresh.
- Proposal shown as the real-looking page (`proposals.md`).

## Ошибки

(пока пусто)
