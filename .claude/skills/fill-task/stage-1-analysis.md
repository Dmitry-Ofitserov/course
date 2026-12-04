# Stage 1 - анализ Kompege

Scan all kompege tasks of the task; cluster condition modifications; for each think how it solves and what differs in the code. Output: a draft page that mimics the real task page (variations, topics, conditions, levels) plus a **basic solution pattern** per variation, with each condition's tooltip marking which part of the pattern changes.

## Checklist

- Build from `tools/content/task_page_preview.html` - the page looks exactly like the real task page.
- Basic pattern per variation in real Python; more than one solution type (manual / program / product) - show each.
- Condition tooltip = which lines of the pattern change and how; the tutor verifies against it.
- Origin analysis per condition (ЕГЭ / ФИПИ / авторские / без подписи) - shows in the draft.
- Retired tasks are `100 + n`; answers stay strings; verify each claimed answer by brute force before putting it in the draft.
- Conditions sanitized like the real page (sanitizeRichHtml), `\( \)` → `$`.
- The draft's tooltips are for the tutor, not for students - stage 5 makes student ones fresh.
- Proposal shown as the real-looking page (`proposals.md`).

## Ошибки

- 30.11.2026 - двойная вставка карточки «Шаблон решения» и блока «Что меняется в решении»: сплайсить в шаблон только данные (VARS + шапка); карточку, CSS и chg-блок править в самом `task_page_preview.html`, не в генераторе.
- 30.11.2026 - итерация по черновику = только данные + перегенерация, без пересканирования банка, серверных запросов и смоук-тестов; ответ в 2-3 строки. Долгие проверки - один раз при первой сборке. (репетитор)
- 02.12.2026 - в правилах кластеров «сжат» ловит и «сжатие не производилось»: отрицания («без сжатия», «сжатие не применялось») вырезать из текста до поиска; проверять таблицу тегов глазами на подозрительные равные числа (37 = 37 выдало ошибку).
- 02.12.2026 - классы источников в `kompege_survey.py`: ЕГКР - это реальный ЕГЭ, «Открытый вариант» - ФИПИ; иначе реальные задачи помечаются «в реальных не встречалось».
- 02.12.2026 - правила тегов должны смотреть только вопрос (от последнего «определите»): в шапке условия ловятся «первая половина августа», «районов города» - счётчики мусорные.
- 02.12.2026 - короткие regex'ы ловят части слов («летн» в «туалетной», «март» в «мармелада») - слова-исключения только с \b или точные.
- 02.12.2026 - ключи kompege бывают неверными (задание 11: 17931, 24040, 7699 и ещё ~9, список в `docs/content/task-11.md`) - чужой ответ в черновик брать только после проверки перебором или вручную.
- 02.12.2026 - «ответы подтверждены перебором» возможно не для всех заданий: у задания 1 условия в банке - картинки, API отдаёт только текст истории и ответ; проверять перебором можно лишь задачи, сгенерированные самим (этап 3). В черновик этапа 1 ответы не попадают - только формулировки вопросов и статистика.
