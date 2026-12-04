# Stage 6 - каркас уроков и правки

Draw lesson boxes on the draft task page (condition ↔ lesson), below each variation list the lessons. Feedback rounds until the tutor says good.

## Checklist

- **Lessons fill the gaps** (репетитор, 04.12.2026): stages 3-5 built problems, theory slides and tooltips - map what they already teach per topic/condition first; lessons cover only what's left.
- **Default: one lesson = one cell of the topics × levels table** (a topic's conditions of that level). Exceptions with concrete reasoning only; merging cells across levels is justified when the idea is the same (example: task 2 «скобки» - not (уровень 2) and and/or (уровень 3) - both about broken operator order).
- Per lesson only: proposed name (a question), what skill it teaches, conclusions the student draws, rough panel estimate. **Nothing about panel layout or slides.**
- Skills of the whole variation are listed first; every condition must be solvable with the planned skills - Claude checks this against every condition and reports gaps.
- Order: conditions in the order they stand on the task page; each condition is first learned in a lesson, then practiced on a problem.
- Boxes and the list go on the draft page itself, not in chat text.
- Covered cells get an orange outline with a label on top: just the lesson's number - no «Урок», no title. (30.11.2026)
- Conclusions per lesson: at most 4, exactly the tiles the lesson shows on its first («Научитесь») and last («Научились») slides. (30.11.2026)

## Ошибки

- 30.11.2026 - планирование от условий раздувает число уроков; планировать от навыков, урок = ячейка таблицы. (репетитор, план задания 2)
- 30.11.2026 - рамка урока внутри ячейки сжала фишки до четверти ширины (syllable wrap): рамка обязана занимать всю ячейку (grid-column: 1 / -1), ширину фишек не менять. Смотреть на отрисованную страницу, а не только на код. (репетитор)
