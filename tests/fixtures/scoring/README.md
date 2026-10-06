Общие случаи для `scoring.py` / `levels.py` и `progressCalculator.ts`. Их читают и pytest
(`backend/tests/unit/test_parity.py`), и Vitest (`frontend/tests/unit/parity.test.ts`), поэтому
расхождение двух реализаций валит сборку. Ожидаемые значения посчитаны вручную, а не одной из реализаций.

`scores.json`: уровень — `{"problems": [solvedAttempt…], "controls": [solvedAttempt…]}`.
`levels.json`: `hidden` — индексы скрытых контрольных уровня, `stored` — сохранённый `curlvl`.
