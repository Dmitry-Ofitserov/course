import asyncio
import json
import os
import sys
from itertools import combinations, permutations, product
from pathlib import Path

TASK_POSITION = 2
TASK_TITLE = "Таблица истинности"
STUDENT_LOGIN = "Никита В."
VARIABLES = "xyzw"
OPERATORS = set("¬∧∨→≡()")

NEW_CONTROL = (0, 1, 1)
STUDENT_PLAN = {
    0: {"solved_levels": [1, 2], "partial": {}, "stored_level": 2},
    1: {"solved_levels": [1], "partial": {2: 1}, "stored_level": 1},
}

CELL = "border:1px solid #999;padding:4px 10px"


class Parser:
    def __init__(self, text):
        self.text = text
        self.tokens = []
        for char in text:
            if char.isspace():
                continue
            if char not in OPERATORS and char not in VARIABLES:
                raise ValueError(f"Неизвестный символ {char!r} в выражении {text!r}")
            self.tokens.append(char)
        self.index = 0

    def peek(self):
        return self.tokens[self.index] if self.index < len(self.tokens) else None

    def take(self, expected=None):
        token = self.peek()
        if token is None or (expected is not None and token != expected):
            raise ValueError(f"Ошибка разбора выражения {self.text!r} на позиции {self.index}")
        self.index += 1
        return token

    def parse(self):
        tree = self.equivalence()
        if self.peek() is not None:
            raise ValueError(f"Лишние символы в выражении {self.text!r}")
        return tree

    def binary(self, operator, kind, operand):
        left = operand()
        while self.peek() == operator:
            self.take()
            left = (kind, left, operand())
        return left

    def equivalence(self):
        return self.binary("≡", "eq", self.implication)

    def implication(self):
        return self.binary("→", "imp", self.disjunction)

    def disjunction(self):
        return self.binary("∨", "or", self.conjunction)

    def conjunction(self):
        return self.binary("∧", "and", self.negation)

    def negation(self):
        if self.peek() == "¬":
            self.take()
            return ("not", self.negation())
        return self.atom()

    def atom(self):
        token = self.take()
        if token == "(":
            tree = self.equivalence()
            self.take(")")
            return tree
        if token in VARIABLES:
            return ("var", token)
        raise ValueError(f"Ожидалась переменная в выражении {self.text!r}")


def evaluate(tree, env):
    kind = tree[0]
    if kind == "var":
        return bool(env[tree[1]])
    if kind == "not":
        return not evaluate(tree[1], env)
    left, right = evaluate(tree[1], env), evaluate(tree[2], env)
    return {"and": left and right, "or": left or right, "imp": (not left) or right, "eq": left == right}[kind]


def to_python(tree):
    kind = tree[0]
    if kind == "var":
        return tree[1]
    if kind == "not":
        return f"not {wrap(tree[1])}"
    left, right = wrap(tree[1]), wrap(tree[2])
    return {"and": f"{left} and {right}", "or": f"{left} or {right}",
            "imp": f"(not {left}) or {right}", "eq": f"{left} == {right}"}[kind]


def wrap(tree):
    return tree[1] if tree[0] == "var" else f"({to_python(tree)})"


def used_variables(tree):
    if tree[0] == "var":
        return {tree[1]}
    return set().union(*(used_variables(child) for child in tree[1:]))


class Expr:
    def __init__(self, text, variables=None):
        self.text = text
        self.tree = Parser(text).parse()
        used = used_variables(self.tree)
        self.variables = variables or "".join(v for v in VARIABLES if v in used)
        if not used <= set(self.variables) or len(self.variables) < 2:
            raise ValueError(f"Неверный набор переменных для {text!r}")
        self.python = to_python(self.tree)

    def value(self, env):
        return int(evaluate(self.tree, env))

    def rows(self):
        for bits in product((0, 1), repeat=len(self.variables)):
            yield dict(zip(self.variables, bits))


def names(variables):
    return ", ".join(variables)


def problem(label, text, answer, code):
    return {
        "label": label,
        "content": {
            "text": text,
            "answer": [answer],
            "solutions": {"analytical": [], "spreadsheet": [], "code": [code]},
        },
    }


def count_problem(text, target):
    expr = Expr(text)
    answer = sum(1 for env in expr.rows() if expr.value(env) == target)
    body = (
        f"<p>Логическая функция F задаётся выражением <b>{text}</b>.</p>"
        f"<p>Сколько существует различных наборов значений переменных {names(expr.variables)}, "
        f"при которых F = {target}?</p>"
    )
    code = (
        "from itertools import product\n\n"
        "count = 0\n"
        f"for {names(expr.variables)} in product((0, 1), repeat={len(expr.variables)}):\n"
        f"    if int(bool({expr.python})) == {target}:\n"
        "        count += 1\n"
        "print(count)\n"
    )
    return problem(f"F={target}: {text}", body, answer, code)


def diff_problem(text_a, text_b):
    variables = "".join(
        v for v in VARIABLES if v in used_variables(Parser(text_a).parse()) | used_variables(Parser(text_b).parse())
    )
    a, b = Expr(text_a, variables), Expr(text_b, variables)
    answer = sum(1 for env in a.rows() if a.value(env) != b.value(env))
    body = (
        f"<p>Даны два логических выражения: A = <b>{text_a}</b> и B = <b>{text_b}</b>.</p>"
        f"<p>Для скольких различных наборов значений переменных {names(variables)} "
        "выражения A и B принимают разные значения?</p>"
    )
    code = (
        "from itertools import product\n\n"
        "count = 0\n"
        f"for {names(variables)} in product((0, 1), repeat={len(variables)}):\n"
        f"    a = int(bool({a.python}))\n"
        f"    b = int(bool({b.python}))\n"
        "    if a != b:\n"
        "        count += 1\n"
        "print(count)\n"
    )
    return problem(f"A≠B: {text_a} | {text_b}", body, answer, code)


def fragment_table(rows, target):
    header = "".join(f'<td style="{CELL}"><b>Перем. {i + 1}</b></td>' for i in range(len(rows[0])))
    lines = [f'<tr>{header}<td style="{CELL}"><b>F</b></td></tr>']
    for row in rows:
        cells = "".join(f'<td style="{CELL}">{value}</td>' for value in row)
        lines.append(f'<tr>{cells}<td style="{CELL}">{target}</td></tr>')
    return '<table style="border-collapse:collapse;margin:8px 0;text-align:center">' + "".join(lines) + "</table>"


def match_problem(text, target, column_order):
    expr = Expr(text)
    variables = expr.variables
    if sorted(column_order) != sorted(variables):
        raise ValueError(f"Порядок столбцов {column_order!r} не совпадает с переменными {variables!r}")
    matching = [env for env in expr.rows() if expr.value(env) == target]
    for size in range(2, min(len(matching), 6) + 1):
        for combo in combinations(matching, size):
            rows = [tuple(env[v] for v in column_order) for env in combo]
            valid = [
                order for order in permutations(variables)
                if all(expr.value(dict(zip(order, row))) == target for row in rows)
            ]
            if len(valid) != 1:
                continue
            if "".join(valid[0]) != column_order:
                raise AssertionError(f"Найден неверный ответ для {text!r}")
            body = (
                f"<p>Логическая функция F задаётся выражением <b>{text}</b>. "
                "Ниже приведён фрагмент таблицы истинности функции F, содержащий неповторяющиеся строки.</p>"
                + fragment_table(rows, target)
                + f"<p>Определите, какому столбцу таблицы соответствует каждая из переменных {names(variables)}. "
                "В ответе напишите буквы переменных в том порядке, в котором идут соответствующие им столбцы.</p>"
            )
            row_list = ", ".join(str(row) for row in rows)
            code = (
                "from itertools import permutations\n\n"
                f"rows = [{row_list}]\n"
                f"for order in permutations('{variables}'):\n"
                "    fits = True\n"
                "    for row in rows:\n"
                f"        {names(variables)} = (row[order.index(name)] for name in '{variables}')\n"
                f"        if int(bool({expr.python})) != {target}:\n"
                "            fits = False\n"
                "    if fits:\n"
                "        print(''.join(order))\n"
            )
            return problem(f"столбцы F={target}: {text} -> {column_order} ({size} стр.)", body, column_order, code)
    raise ValueError(f"Не удалось подобрать однозначный фрагмент для {text!r}")


def build_variations():
    return [
        {
            "title": "Подсчёт наборов",
            "levels": [
                {
                    "problems": [count_problem("x ∧ y ∨ z", 1), count_problem("(x → y) ∨ z", 0)],
                    "controls": [count_problem("(x ∨ y) ∧ ¬z", 1)],
                    "topics": ["Подсчёт единиц функции", "Подсчёт нулей функции"],
                },
                {
                    "problems": [count_problem("(x → y) ∧ (y → z)", 1), count_problem("(x ≡ y) ∨ z", 0)],
                    "controls": [count_problem("¬(x ∧ y) ∧ (z ∨ w)", 1), count_problem("(x → z) ∧ (y ≡ ¬w)", 0)],
                    "topics": ["Цепочки импликаций", "Функции от четырёх переменных"],
                },
                {
                    "problems": [count_problem("(x ∨ ¬y) → (z ∧ w)", 1)],
                    "controls": [count_problem("((x → y) ≡ (z → w)) ∨ (x ∧ ¬w)", 0)],
                    "topics": ["Сложные выражения", "Эквивалентность импликаций"],
                },
            ],
        },
        {
            "title": "Фрагмент таблицы",
            "levels": [
                {
                    "problems": [match_problem("(x ∨ ¬y) ∧ z", 1, "zxy"), match_problem("x → (y ∧ ¬z)", 0, "yzx")],
                    "controls": [match_problem("(x ≡ ¬y) ∧ (y ∨ z)", 1, "yxz")],
                    "topics": ["Сопоставление столбцов", "Фрагмент с нулями функции"],
                },
                {
                    "problems": [match_problem("(x ∧ ¬y) ∨ (z → w)", 0, "wzxy"), match_problem("(x → y) ∧ (z ∨ ¬w) ∧ (x ∨ z)", 1, "ywxz")],
                    "controls": [match_problem("(x ∧ ¬y) ∨ ((y ≡ z) ∧ w)", 1, "zwyx")],
                    "topics": ["Четыре переменные", "Перебор перестановок"],
                },
                {
                    "problems": [match_problem("((x → y) ∧ (y → w)) ∨ (z ∧ ¬x)", 0, "xwzy")],
                    "controls": [match_problem("(x ∨ y) ∧ ¬(y ≡ z) ∧ ¬w", 1, "wyzx")],
                    "topics": ["Сложные фрагменты", "Отрицания в выражении"],
                },
            ],
        },
        {
            "title": "Равносильные выражения",
            "levels": [
                {
                    "problems": [diff_problem("x → y", "¬x ∨ y"), diff_problem("x ∧ (y ∨ z)", "(x ∧ y) ∨ z")],
                    "controls": [diff_problem("¬(x ∨ y)", "¬x ∨ ¬y")],
                    "topics": ["Законы де Моргана", "Дистрибутивность"],
                },
                {
                    "problems": [diff_problem("(x → y) ∧ (y → z)", "x → z"), diff_problem("x ≡ y", "(x → y) ∧ (y → x)")],
                    "controls": [diff_problem("(x ∨ y) → z", "(x → z) ∧ (y → z)")],
                    "topics": ["Транзитивность импликации", "Эквивалентность"],
                },
                {
                    "problems": [diff_problem("(x ∧ y) ∨ (z ∧ w)", "(x ∨ z) ∧ (y ∨ w)")],
                    "controls": [diff_problem("(x → y) ≡ (z → w)", "(x ∧ ¬y) ≡ (z ∧ ¬w)")],
                    "topics": ["Раскрытие скобок", "Сравнение сложных выражений"],
                },
            ],
        },
    ]


def node_plan(variation_index, level_index, level):
    items = [(item, False) for item in level["problems"]] + [(item, True) for item in level["controls"]]
    if not level["problems"] or not level["controls"]:
        raise ValueError("В каждом уровне должны быть и задачи, и контрольные")
    plan = []
    first_control = True
    for index, (item, is_control) in enumerate(items):
        if index == 0:
            title = f"lvl{level_index + 1}"
        elif is_control and first_control:
            title = "control"
        else:
            title = ""
        if is_control:
            first_control = False
        control_index = index - len(level["problems"])
        is_new = is_control and (variation_index, level_index, control_index) == NEW_CONTROL
        plan.append((title, item, is_control, is_new, index))
    return plan


def is_solved(variation_index, level_index, index, is_new):
    student = STUDENT_PLAN.get(variation_index)
    if student is None or is_new:
        return False
    level_num = level_index + 1
    return level_num in student["solved_levels"] or index < student["partial"].get(level_num, 0)


def print_plan(variations):
    total = 0
    for v_index, variation in enumerate(variations):
        print(f"\n2{'абв'[v_index]}) {variation['title']}")
        for l_index, level in enumerate(variation["levels"]):
            print(f"  уровень {l_index + 1}  темы: {', '.join(level['topics'])}")
            for title, item, is_control, is_new, index in node_plan(v_index, l_index, level):
                total += 1
                kind = "контрольная" if is_control else "задача"
                flags = []
                if is_new:
                    flags.append("НОВАЯ (не решена Никитой)")
                if is_solved(v_index, l_index, index, is_new):
                    flags.append("решена Никитой")
                marker = f"[{title}]" if title else ""
                print(f"    {kind:11s} {marker:9s} {item['label']}  ответ: {item['content']['answer'][0]}  {' | '.join(flags)}")
    print(f"\nвсего задач: {total}")


async def reset_seq(conn, table):
    await conn.execute(
        f"SELECT setval(pg_get_serial_sequence('{table}','id'), (SELECT COALESCE(MAX(id),1) FROM {table}))"
    )


async def seed(variations):
    import asyncpg
    from dotenv import load_dotenv

    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
    conn = await asyncpg.connect(
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        database=os.getenv("DB_NAME", "course"),
        host=os.getenv("DB_HOST", "localhost"),
    )
    await conn.set_type_codec("jsonb", encoder=json.dumps, decoder=json.loads, schema="pg_catalog")
    try:
        task = await conn.fetchrow(
            "SELECT id FROM task_tree WHERE parent_id IS NULL AND position = $1", TASK_POSITION
        )
        if task and await conn.fetchval("SELECT COUNT(*) FROM task_tree WHERE parent_id = $1", task["id"]):
            print("Задание 2 уже заполнено — ничего не меняю.")
            return
        student_id = await conn.fetchval("SELECT id FROM users WHERE login = $1", STUDENT_LOGIN)

        async with conn.transaction():
            for table in ("task_tree", "problem_variations", "topics"):
                await reset_seq(conn, table)
            task_id = task["id"] if task else await conn.fetchval(
                "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES (NULL, $1, $2, false) RETURNING id",
                TASK_TITLE, TASK_POSITION,
            )
            progress = []
            for v_index, variation in enumerate(variations):
                var_id = await conn.fetchval(
                    "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES ($1, $2, $3, false) RETURNING id",
                    task_id, variation["title"], v_index + 1,
                )
                if v_index in STUDENT_PLAN:
                    progress.append((var_id, STUDENT_PLAN[v_index]["stored_level"], 0))
                position = 0
                for l_index, level in enumerate(variation["levels"]):
                    node_ids = []
                    for title, item, is_control, is_new, index in node_plan(v_index, l_index, level):
                        position += 1
                        node_id = await conn.fetchval(
                            "INSERT INTO task_tree (parent_id, title, position, is_hidden) VALUES ($1, $2, $3, false) RETURNING id",
                            var_id, title, position,
                        )
                        await conn.execute(
                            "INSERT INTO problem_variations (task_tree_id, position, content, is_hidden) VALUES ($1, 1, $2, false)",
                            node_id, item["content"],
                        )
                        node_ids.append(node_id)
                        if is_solved(v_index, l_index, index, is_new):
                            progress.append((node_id, 2, 1))
                    for topic_title, group in zip(level["topics"], [node_ids[:1], node_ids[1:]]):
                        topic_id = await conn.fetchval("INSERT INTO topics (title) VALUES ($1) RETURNING id", topic_title)
                        for node_id in group:
                            await conn.execute(
                                "INSERT INTO topics_has_task_tree (topic_id, task_tree_id) VALUES ($1, $2)",
                                topic_id, node_id,
                            )

            if student_id is None:
                print(f"Ученик «{STUDENT_LOGIN}» не найден — прогресс не добавлен.")
            else:
                for node_id, value, solved_attempt in progress:
                    await conn.execute(
                        """
                        INSERT INTO user_progress (user_id, task_tree_id, progress, solved_attempt, last_attempts)
                        VALUES ($1, $2, $3, $4, 0)
                        ON CONFLICT (user_id, task_tree_id) DO NOTHING
                        """,
                        student_id, node_id, value, solved_attempt,
                    )

        node_count = await conn.fetchval(
            "SELECT COUNT(*) FROM task_tree WHERE parent_id IN (SELECT id FROM task_tree WHERE parent_id = $1)", task_id
        )
        print(f"task_id={task_id} variations={len(variations)} problem_nodes={node_count} student_rows={len(progress) if student_id else 0}")
    finally:
        await conn.close()


def main():
    variations = build_variations()
    if "--dry-run" in sys.argv:
        print_plan(variations)
        return
    asyncio.run(seed(variations))


main()
