import asyncio
import json
import os
from pathlib import Path

import asyncpg
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

DEMO_STUDENT_ID = 1

TABLE_HTML = (
    '<table style="border-collapse:collapse;margin:8px 0;text-align:center">'
    '<tr><td style="border:1px solid #999;padding:4px 8px"></td>'
    '<td style="border:1px solid #999;padding:4px 8px"><b>П1</b></td>'
    '<td style="border:1px solid #999;padding:4px 8px"><b>П2</b></td>'
    '<td style="border:1px solid #999;padding:4px 8px"><b>П3</b></td>'
    '<td style="border:1px solid #999;padding:4px 8px"><b>П4</b></td>'
    '<td style="border:1px solid #999;padding:4px 8px"><b>П5</b></td>'
    '<td style="border:1px solid #999;padding:4px 8px"><b>П6</b></td></tr>'
    '<tr><td style="border:1px solid #999;padding:4px 8px"><b>П1</b></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px">3</td><td style="border:1px solid #999;padding:4px 8px">5</td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td></tr>'
    '<tr><td style="border:1px solid #999;padding:4px 8px"><b>П2</b></td><td style="border:1px solid #999;padding:4px 8px">3</td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px">4</td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td></tr>'
    '<tr><td style="border:1px solid #999;padding:4px 8px"><b>П3</b></td><td style="border:1px solid #999;padding:4px 8px">5</td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px">2</td><td style="border:1px solid #999;padding:4px 8px">7</td><td style="border:1px solid #999;padding:4px 8px"></td></tr>'
    '<tr><td style="border:1px solid #999;padding:4px 8px"><b>П4</b></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px">4</td><td style="border:1px solid #999;padding:4px 8px">2</td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px">6</td></tr>'
    '<tr><td style="border:1px solid #999;padding:4px 8px"><b>П5</b></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px">7</td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px">1</td></tr>'
    '<tr><td style="border:1px solid #999;padding:4px 8px"><b>П6</b></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px"></td><td style="border:1px solid #999;padding:4px 8px">6</td><td style="border:1px solid #999;padding:4px 8px">1</td><td style="border:1px solid #999;padding:4px 8px"></td></tr>'
    '</table>'
)

INTRO = (
    "<p>На схеме дорог N-ского района показаны дороги между пунктами П1–П6. "
    "В таблице длины дорог (в км) между пунктами указаны на пересечении соответствующих строки и столбца; "
    "пустая ячейка означает, что прямой дороги нет.</p>" + TABLE_HTML
)


def prob(question, answer):
    return {"text": INTRO + f"<p>{question}</p>", "answer": answer}


VARIATIONS = [
    {
        "title": "Длины дорог",
        "levels": [
            {
                "problems": [
                    prob("Определите длину дороги между пунктами П1 и П2.", [3]),
                    prob("Определите длину дороги между пунктами П3 и П4.", [2]),
                ],
                "control": prob("Определите длину дороги между пунктами П4 и П6.", [6]),
                "topics": ["Чтение длины по таблице", "Смежные пункты"],
            },
            {
                "problems": [
                    prob("Определите длину дороги между пунктами П3 и П5.", [7]),
                    prob("Определите длину дороги между пунктами П5 и П6.", [1]),
                ],
                "control": prob("Определите длину дороги между пунктами П1 и П3.", [5]),
                "topics": ["Длинные дороги", "Сопоставление таблицы и схемы"],
            },
            {
                "problems": [
                    prob("Определите длину дороги между пунктами П2 и П4.", [4]),
                ],
                "control": prob("Найдите сумму длин всех дорог, выходящих из пункта П3.", [14]),
                "topics": ["Сумма смежных дорог", "Анализ строки таблицы"],
            },
        ],
    },
    {
        "title": "Пути и маршруты",
        "levels": [
            {
                "problems": [
                    prob("Турист проехал по маршруту П1 → П2 → П4. Какова длина пройденного пути?", [7]),
                    prob("Какова длина маршрута П3 → П4 → П6?", [8]),
                ],
                "control": prob("Какова длина маршрута П1 → П3 → П5?", [12]),
                "topics": ["Длина заданного маршрута", "Сложение длин дорог"],
            },
            {
                "problems": [
                    prob("Определите длину кратчайшего пути из пункта П1 в пункт П6.", [13]),
                    prob("Определите длину кратчайшего пути из пункта П1 в пункт П5.", [12]),
                ],
                "control": prob("Определите длину кратчайшего пути из пункта П2 в пункт П5.", [11]),
                "topics": ["Кратчайший путь", "Перебор маршрутов"],
            },
            {
                "problems": [
                    prob("Определите длину кратчайшего пути из пункта П2 в пункт П6.", [10]),
                ],
                "control": prob("Найдите сумму длин всех дорог района.", [28]),
                "topics": ["Оптимальные маршруты", "Сумма всех дорог"],
            },
        ],
    },
    {
        "title": "Свойства графа",
        "levels": [
            {
                "problems": [
                    prob("Сколько дорог выходит из пункта П4 (степень вершины П4)?", [3]),
                    prob("Сколько дорог выходит из пункта П3 (степень вершины П3)?", [3]),
                ],
                "control": prob("Сколько дорог выходит из пункта П1 (степень вершины П1)?", [2]),
                "topics": ["Степень вершины", "Подсчёт смежных дорог"],
            },
            {
                "problems": [
                    prob("Сколько всего дорог (рёбер) в схеме района?", [7]),
                    prob("Сколько пунктов имеют ровно две выходящие дороги?", [4]),
                ],
                "control": prob("Чему равна сумма степеней всех вершин графа?", [14]),
                "topics": ["Подсчёт рёбер", "Сумма степеней"],
            },
            {
                "problems": [
                    prob("Чему равна степень вершины П5?", [2]),
                ],
                "control": prob("Сколько пунктов имеют степень, равную трём?", [2]),
                "topics": ["Свойства вершин", "Классификация по степени"],
            },
        ],
    },
]

EMPTY_SOLUTIONS = {"analytical": [], "spreadsheet": [], "code": []}

VARIATION_CURLVL = [3, 2, 1]


async def reset_seq(conn, table):
    await conn.execute(
        f"SELECT setval(pg_get_serial_sequence('{table}','id'), (SELECT COALESCE(MAX(id),1) FROM {table}))"
    )


async def main():
    conn = await asyncpg.connect(
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        database=os.getenv("DB_NAME", "course"),
        host=os.getenv("DB_HOST", "localhost"),
    )
    await conn.set_type_codec(
        "jsonb", encoder=json.dumps, decoder=json.loads, schema="pg_catalog"
    )
    try:
        task = await conn.fetchrow(
            "SELECT id FROM task_tree WHERE parent_id IS NULL AND position = 1"
        )
        task_id = task["id"]

        old_vars = await conn.fetch("SELECT id FROM task_tree WHERE parent_id = $1", task_id)
        old_var_ids = [r["id"] for r in old_vars]
        old_problem_ids = []
        if old_var_ids:
            rows = await conn.fetch(
                "SELECT id FROM task_tree WHERE parent_id = ANY($1::int[])", old_var_ids
            )
            old_problem_ids = [r["id"] for r in rows]

        all_old = old_var_ids + old_problem_ids
        if old_problem_ids:
            old_attempts = await conn.fetch(
                "SELECT id FROM problem_variations WHERE task_tree_id = ANY($1::int[])", old_problem_ids
            )
            old_attempt_ids = [r["id"] for r in old_attempts]
            if old_attempt_ids:
                await conn.execute(
                    "DELETE FROM user_solutions WHERE attempt_id = ANY($1::int[])", old_attempt_ids
                )
            await conn.execute(
                "DELETE FROM problem_variations WHERE task_tree_id = ANY($1::int[])", old_problem_ids
            )
        if all_old:
            await conn.execute("DELETE FROM user_progress WHERE task_tree_id = ANY($1::int[])", all_old)
            await conn.execute("DELETE FROM topics_has_task_tree WHERE task_tree_id = ANY($1::int[])", all_old)
        await conn.execute("DELETE FROM topics_has_task_tree")
        await conn.execute("DELETE FROM topics")
        if old_problem_ids:
            await conn.execute("DELETE FROM task_tree WHERE id = ANY($1::int[])", old_problem_ids)
        if old_var_ids:
            await conn.execute("DELETE FROM task_tree WHERE id = ANY($1::int[])", old_var_ids)

        await reset_seq(conn, "task_tree")
        await reset_seq(conn, "problem_variations")
        await reset_seq(conn, "topics")

        progress_rows = []

        for v_index, variation in enumerate(VARIATIONS):
            v_pos = v_index + 1
            var_id = await conn.fetchval(
                "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES ($1, $2, $3, false) RETURNING id",
                task_id, variation["title"], v_pos,
            )
            curlvl = VARIATION_CURLVL[v_index]
            progress_rows.append((var_id, curlvl, None))

            child_pos = 0
            for l_index, level in enumerate(variation["levels"]):
                level_num = l_index + 1
                node_titles = []
                count = len(level["problems"]) + 1
                for i in range(count):
                    if i == 0:
                        node_titles.append(f"lvl{level_num}")
                    elif i == count - 1:
                        node_titles.append("control")
                    else:
                        node_titles.append("")

                level_node_ids = []
                payloads = level["problems"] + [level["control"]]
                for title, payload in zip(node_titles, payloads):
                    child_pos += 1
                    node_id = await conn.fetchval(
                        "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES ($1, $2, $3, false) RETURNING id",
                        var_id, title, child_pos,
                    )
                    await conn.execute(
                        "INSERT INTO problem_variations (task_tree_id, position, content, is_hidden) VALUES ($1, 1, $2, false)",
                        node_id,
                        {"text": payload["text"], "answer": payload["answer"], "solutions": EMPTY_SOLUTIONS},
                    )
                    level_node_ids.append(node_id)

                    if level_num <= curlvl:
                        solved = True
                    elif level_num == curlvl + 1 and title.startswith("lvl"):
                        solved = True
                    else:
                        solved = False
                    progress_rows.append((node_id, 2 if solved else 1, 1 if solved else 0))

                topic_titles = level["topics"]
                groups = [level_node_ids[:1], level_node_ids[1:]]
                for t_title, group in zip(topic_titles, groups):
                    if not group:
                        continue
                    topic_id = await conn.fetchval(
                        "INSERT INTO topics (title) VALUES ($1) RETURNING id", t_title
                    )
                    for nid in group:
                        await conn.execute(
                            "INSERT INTO topics_has_task_tree (topic_id, task_tree_id) VALUES ($1, $2)",
                            topic_id, nid,
                        )

        for node_id, progress, solved_attempt in progress_rows:
            await conn.execute(
                """
                INSERT INTO user_progress (user_id, task_tree_id, progress, solved_attempt, last_attempts)
                VALUES ($1, $2, $3, $4, $5)
                ON CONFLICT (user_id, task_tree_id) DO UPDATE
                SET progress = EXCLUDED.progress, solved_attempt = EXCLUDED.solved_attempt, last_attempts = EXCLUDED.last_attempts
                """,
                DEMO_STUDENT_ID, node_id, progress, solved_attempt, solved_attempt if solved_attempt else 0,
            )

        var_count = len(VARIATIONS)
        node_count = await conn.fetchval(
            "SELECT COUNT(*) FROM task_tree WHERE parent_id IN (SELECT id FROM task_tree WHERE parent_id = $1)",
            task_id,
        )
        topic_count = await conn.fetchval("SELECT COUNT(*) FROM topics")
        print(f"task_id={task_id} variations={var_count} problem_nodes={node_count} topics={topic_count}")
    finally:
        await conn.close()


asyncio.run(main())
