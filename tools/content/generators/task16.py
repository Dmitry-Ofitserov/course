import sys
from fractions import Fraction

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import save, run_code, fmt


class Missing(Exception):
    pass


def evaluate(funcs, name, n):
    """Независимый расчёт без рекурсии Python: явный стек и словарь значений."""
    memo = {}
    stack = [(name, n)]
    while stack:
        key = stack[-1]
        if key in memo:
            stack.pop()
            continue

        def get(f, m):
            if (f, m) not in memo:
                raise Missing((f, m))
            return memo[(f, m)]
        try:
            memo[key] = funcs[key[0]](key[1], lambda m, f=key[0]: get(f, m), lambda m: get("G", m))
            stack.pop()
        except Missing as need:
            stack.append(need.args[0])
    return lambda f, m: memo[(f, m)] if (f, m) in memo else evaluate(funcs, f, m)(f, m)


def value(funcs, f, m):
    return evaluate(funcs, f, m)(f, m)


def spec(defs, question, answer, code, page, tags, level, control=False, names="F(n)"):
    out = run_code(code)
    assert out == str(answer), (out, answer, code)
    text = (f"<p>Алгоритм вычисления значения функции {names}, где $n$ — {'натуральное' if 'G' not in names else 'целое'} число, "
            "задан следующими соотношениями:</p>" + "".join(f"<p>{d}</p>" for d in defs) + f"<p>{question}</p>")
    return {"level": level, "control": control, "text": text, "answer": [answer], "code": code,
            "page": "<h3>Решение</h3>" + "".join(f"<p>{x}</p>" for x in page) + f"<p>Ответ: {answer}.</p>", "tags": tags}


HEAD = "import sys\nfrom functools import lru_cache\n\nsys.setrecursionlimit(100000)\n\n"
FILL = "\n# заполняем кэш снизу вверх, чтобы не упереться в глубину рекурсии\nfor i in range({lo}, {hi}):\n    {f}(i)\n"


def build_A():
    P = []
    val, diff, down, up, parity, two, deep, rep = ("Значение функции", "Разность значений", "Рекурсия вниз", "Рекурсия вверх",
                                                    "Ветвление по чётности", "Две функции", "Глубокая рекурсия", "Повторные вызовы")

    # ---------- уровень 1 ----------
    f = {"F": lambda n, F, G: 1 if n == 1 else n * n + F(n - 1)}
    ans = value(f, "F", 25)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = n^2 + F(n - 1)$, если $n &gt; 1$."], "Чему равно значение функции $F(25)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n == 1:\n        return 1\n    return n * n + F(n - 1)\n\nprint(F(25))",
                  ["Переписываем определение функции на Python дословно: сначала условие остановки, затем рекуррентная формула.",
                   "Глубина рекурсии здесь всего 25 вызовов, так что программа сразу печатает ответ.",
                   f"Можно проверить вручную: $F(25) = 1^2 + 2^2 + … + 25^2 = {ans}$."], [val, down], 1))

    f = {"F": lambda n, F, G: 3 if n < 3 else 2 * n + 5 + F(n - 2)}
    ans = value(f, "F", 31)
    P.append(spec(["$F(n) = 3$ при $n &lt; 3$;", "$F(n) = 2 \\cdot n + 5 + F(n - 2)$, если $n \\geq 3$."], "Чему равно значение функции $F(31)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n < 3:\n        return 3\n    return 2 * n + 5 + F(n - 2)\n\nprint(F(31))",
                  ["Функция уменьшает аргумент на 2: $F(31)$ вызывает $F(29)$, затем $F(27)$ и так до $F(1) = 3$.",
                   "Переписываем определение на Python и печатаем $F(31)$."], [val, down], 1))

    f = {"F": lambda n, F, G: n if n < 12 else n + F(n - 1)}
    ans = value(f, "F", 2026) - value(f, "F", 2023)
    assert ans == 2026 + 2025 + 2024
    P.append(spec(["$F(n) = n$ при $n &lt; 12$;", "$F(n) = n + F(n - 1)$, если $n \\geq 12$."],
                  "Чему равно значение выражения $F(2026) - F(2023)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n < 12:\n        return n\n    return n + F(n - 1)\n\nprint(F(2026) - F(2023))",
                  ["Глубина рекурсии больше 1000 — без <code>sys.setrecursionlimit</code> Python остановится с ошибкой RecursionError.",
                   f"Вручную: $F(2026) = 2026 + F(2025) = 2026 + 2025 + 2024 + F(2023)$, значит, разность равна $2026 + 2025 + 2024 = {ans}$."],
                  [diff, down, deep], 1))

    f = {"F": lambda n, F, G: n if n >= 2030 else n + 3 + F(n + 3)}
    ans = value(f, "F", 2023) - value(f, "F", 2027)
    assert ans == 2026 + 2029 + 2032 + 2032 - 2 * 2030
    P.append(spec(["$F(n) = n$ при $n \\geq 2030$;", "$F(n) = n + 3 + F(n + 3)$, если $n &lt; 2030$."],
                  "Чему равно значение выражения $F(2023) - F(2027)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n >= 2030:\n        return n\n    return n + 3 + F(n + 3)\n\nprint(F(2023) - F(2027))",
                  ["Здесь аргумент растёт: вызовы идут вверх до $n \\geq 2030$.",
                   "$F(2023) = 2026 + F(2026) = 2026 + 2029 + F(2029) = 2026 + 2029 + 2032 + F(2032)$, а $F(2027) = 2030 + F(2030) = 2030 + 2030$.",
                   f"$F(2023) - F(2027) = 2026 + 2029 + 2032 + 2032 - 4060 = {ans}$."], [diff, up], 1))

    f = {"F": lambda n, F, G: 7 if n < 7 else n + 1 + F(n - 2)}
    ans = value(f, "F", 3024) - value(f, "F", 3020)
    P.append(spec(["$F(n) = 7$ при $n &lt; 7$;", "$F(n) = n + 1 + F(n - 2)$, если $n \\geq 7$."],
                  "Чему равно значение выражения $F(3024) - F(3020)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n < 7:\n        return 7\n    return n + 1 + F(n - 2)\n\nprint(F(3024) - F(3020))",
                  ["$F(3024) = 3025 + F(3022) = 3025 + 3023 + F(3020)$.", f"Разность: $3025 + 3023 = {ans}$.",
                   "Программой: глубина около 1500 вызовов, поэтому нужен <code>sys.setrecursionlimit</code>."], [diff, down, deep], 1, True))

    f = {"F": lambda n, F, G: n if n >= 2025 else 2 * n + F(n + 2)}
    ans = value(f, "F", 2019) - value(f, "F", 2021)
    P.append(spec(["$F(n) = n$ при $n \\geq 2025$;", "$F(n) = 2 \\cdot n + F(n + 2)$, если $n &lt; 2025$."],
                  "Чему равно значение выражения $F(2019) - F(2021)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n >= 2025:\n        return n\n    return 2 * n + F(n + 2)\n\nprint(F(2019) - F(2021))",
                  ["$F(2019) = 4038 + F(2021)$, поэтому разность равна $2 \\cdot 2019 = " + str(ans) + "$."], [diff, up], 1, True))

    # ---------- уровень 2 ----------
    f = {"F": lambda n, F, G: 2 if n < 3 else (F(n - 1) + F(n - 2) - n if n % 2 == 0 else F(n - 2) - F(n - 1) + 2 * n)}
    ans = value(f, "F", 28)
    P.append(spec(["$F(n) = 2$ при $n &lt; 3$;", "$F(n) = F(n - 1) + F(n - 2) - n$, если $n &gt; 2$ и при этом $n$ чётно;",
                   "$F(n) = F(n - 2) - F(n - 1) + 2 \\cdot n$, если $n &gt; 2$ и при этом $n$ нечётно."],
                  "Чему равно значение функции $F(28)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n < 3:\n        return 2\n    if n % 2 == 0:\n        return F(n - 1) + F(n - 2) - n\n"
                  "    return F(n - 2) - F(n - 1) + 2 * n\n\nprint(F(28))",
                  ["Три строки определения — три ветки <code>if</code>; чётность проверяем через <code>n % 2 == 0</code>.",
                   "Каждый вызов порождает два новых, без <code>@lru_cache</code> число вызовов растёт как числа Фибоначчи. Для $n = 28$ это ещё терпимо, но кэш делает расчёт мгновенным."],
                  [val, parity, rep], 2))

    f = {"F": lambda n, F, G: 1 if n < 3 else (F(n - 1) + n - 1 if n % 2 == 0 else F(n - 2) + 2 * n - 2)}
    ans = value(f, "F", 36)
    P.append(spec(["$F(n) = 1$ при $n &lt; 3$;", "$F(n) = F(n - 1) + n - 1$, если $n &gt; 2$ и при этом $n$ чётно;",
                   "$F(n) = F(n - 2) + 2 \\cdot n - 2$, если $n &gt; 2$ и при этом $n$ нечётно."],
                  "Чему равно значение функции $F(36)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n < 3:\n        return 1\n    if n % 2 == 0:\n        return F(n - 1) + n - 1\n"
                  "    return F(n - 2) + 2 * n - 2\n\nprint(F(36))",
                  ["Ветка зависит от чётности $n$: для чётных функция обращается к $F(n - 1)$, для нечётных — к $F(n - 2)$.",
                   "Переписываем все три случая и печатаем $F(36)$."], [val, parity], 2))

    funcs = {"F": lambda n, F, G: 2 * (G(n - 3) + 8), "G": lambda n, G, _: 2 * n if n < 10 else G(n - 2) + 1}
    ans = value(funcs, "F", 15552)
    P.append(spec(["$F(n) = 2 \\cdot (G(n - 3) + 8)$;", "$G(n) = 2 \\cdot n$, если $n &lt; 10$;", "$G(n) = G(n - 2) + 1$, если $n \\geq 10$."],
                  "Чему равно значение выражения $F(15552)$?", ans,
                  HEAD + "@lru_cache(None)\ndef G(n):\n    if n < 10:\n        return 2 * n\n    return G(n - 2) + 1\n\n\ndef F(n):\n    return 2 * (G(n - 3) + 8)\n"
                  + FILL.format(lo=0, hi=15550, f="G") + "\nprint(F(15552))",
                  ["$F$ нужна один раз, вся работа — в $G$. $G(15545)$ спускается на 2 до $n &lt; 10$: это около 7770 вызовов.",
                   "Вручную: $G(15549) = G(9) + (15549 - 9) / 2 = 18 + 7770 = 7788$, значит, $F(15552) = 2 \\cdot (7788 + 8) = " + str(ans) + "$.",
                   "Программой: цикл заполняет кэш $G$ снизу вверх, и глубина рекурсии не растёт."], [val, two, deep], 2))
    assert value(funcs, "G", 15545) == 7786

    f = {"F": lambda n, F, G: 1 if n < 3 else (F(n - 1) + n if n % 2 == 0 else F(n - 2) + 2 * n)}
    ans = value(f, "F", 25) - value(f, "F", 23)
    P.append(spec(["$F(n) = 1$ при $n &lt; 3$;", "$F(n) = F(n - 1) + n$, если $n &gt; 2$ и при этом $n$ чётно;",
                   "$F(n) = F(n - 2) + 2 \\cdot n$, если $n &gt; 2$ и при этом $n$ нечётно."],
                  "Чему равно значение выражения $F(25) - F(23)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n < 3:\n        return 1\n    if n % 2 == 0:\n        return F(n - 1) + n\n    return F(n - 2) + 2 * n\n\nprint(F(25) - F(23))",
                  ["25 нечётно: $F(25) = F(23) + 2 \\cdot 25$, поэтому разность равна $50$ без всяких вычислений."], [diff, parity], 2))

    f = {"F": lambda n, F, G: 2 if n < 3 else (2 * F(n - 2) - F(n - 1) + 2 if n % 2 == 0 else 2 * F(n - 1) - F(n - 2) - 2)}
    ans = value(f, "F", 25)
    P.append(spec(["$F(n) = 2$ при $n &lt; 3$;", "$F(n) = 2 \\cdot F(n - 2) - F(n - 1) + 2$, если $n &gt; 2$ и при этом $n$ чётно;",
                   "$F(n) = 2 \\cdot F(n - 1) - F(n - 2) - 2$, если $n &gt; 2$ и при этом $n$ нечётно."],
                  "Чему равно значение функции $F(25)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n < 3:\n        return 2\n    if n % 2 == 0:\n        return 2 * F(n - 2) - F(n - 1) + 2\n"
                  "    return 2 * F(n - 1) - F(n - 2) - 2\n\nprint(F(25))",
                  ["Два рекурсивных вызова в каждой ветке — без кэша вызовы повторяются много раз.", "Переписываем определение и печатаем $F(25)$."],
                  [val, parity, rep], 2, True))

    funcs = {"F": lambda n, F, G: G(n - 1), "G": lambda n, G, _: 3 * n if n <= 9 else G(n - 2) + 1}
    ans = value(funcs, "F", 37995)
    P.append(spec(["$F(n) = G(n - 1)$;", "$G(n) = 3 \\cdot n$, если $n \\leq 9$;", "$G(n) = G(n - 2) + 1$, если $n &gt; 9$."],
                  "Чему равно значение выражения $F(37995)$?", ans,
                  HEAD + "@lru_cache(None)\ndef G(n):\n    if n <= 9:\n        return 3 * n\n    return G(n - 2) + 1\n\n\ndef F(n):\n    return G(n - 1)\n"
                  + FILL.format(lo=0, hi=37994, f="G") + "\nprint(F(37995))",
                  ["$F(37995) = G(37994)$. Аргумент чётный и уменьшается на 2 до $G(8) = 24$: это $(37994 - 8) / 2 = 18993$ шага.",
                   f"$G(37994) = 24 + 18993 = {ans}$."], [val, two, deep], 2, True))

    # ---------- уровень 3 ----------
    funcs = {"F": lambda n, F, G: G(n - 1) + G(n - 3), "G": lambda n, G, _: 3 * n if n <= 9 else G(n - 4) + 2}
    ans = value(funcs, "F", 42995)
    P.append(spec(["$F(n) = G(n - 1) + G(n - 3)$;", "$G(n) = 3 \\cdot n$, если $n \\leq 9$;", "$G(n) = G(n - 4) + 2$, если $n &gt; 9$."],
                  "Чему равно значение выражения $F(42995)$?", ans,
                  HEAD + "@lru_cache(None)\ndef G(n):\n    if n <= 9:\n        return 3 * n\n    return G(n - 4) + 2\n\n\ndef F(n):\n    return G(n - 1) + G(n - 3)\n"
                  + FILL.format(lo=0, hi=42995, f="G") + "\nprint(F(42995))",
                  ["Нужны $G(42994)$ и $G(42992)$. Шаг 4 сохраняет остаток от деления на 4, поэтому две цепочки заканчиваются в разных базовых значениях.",
                   f"$G(42994)$: 42994 даёт остаток 2, спуск до $G(6) = 18$ за $(42994 - 6) / 4 = 10747$ шагов: $18 + 2 \\cdot 10747 = {value(funcs, 'G', 42994)}$.",
                   f"$G(42992)$: остаток 0, спуск до $G(8) = 24$ за $10746$ шагов: $24 + 2 \\cdot 10746 = {value(funcs, 'G', 42992)}$.",
                   f"Сумма: ${ans}$."], [val, two, deep], 3))
    assert value(funcs, "G", 42994) == 18 + 2 * 10747 and value(funcs, "G", 42992) == 24 + 2 * 10746

    f = {"F": lambda n, F, G: 2 if n < 3 else (2 * F(n - 2) - F(n - 1) + 2 if n % 2 == 0 else 2 * F(n - 1) + F(n - 2) - 2)}
    ans = value(f, "F", 160)
    P.append(spec(["$F(n) = 2$ при $n &lt; 3$;", "$F(n) = 2 \\cdot F(n - 2) - F(n - 1) + 2$, если $n &gt; 2$ и при этом $n$ чётно;",
                   "$F(n) = 2 \\cdot F(n - 1) + F(n - 2) - 2$, если $n &gt; 2$ и при этом $n$ нечётно."],
                  "Чему равно значение функции $F(160)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n < 3:\n        return 2\n    if n % 2 == 0:\n        return 2 * F(n - 2) - F(n - 1) + 2\n"
                  "    return 2 * F(n - 1) + F(n - 2) - 2\n\nprint(F(160))",
                  ["Без кэша число вызовов для $n = 160$ астрономическое — программа не закончится до конца экзамена.",
                   "С <code>@lru_cache</code> каждое значение считается один раз, всего 160 вызовов."], [val, parity, rep], 3))

    f = {"F": lambda n, F, G: n if n >= 2025 else 2 * n + F(n + 2)}
    ans = value(f, "F", 84) - value(f, "F", 83)
    P.append(spec(["$F(n) = n$ при $n \\geq 2025$;", "$F(n) = 2 \\cdot n + F(n + 2)$, если $n &lt; 2025$."],
                  "Чему равно значение выражения $F(84) - F(83)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n >= 2025:\n        return n\n    return 2 * n + F(n + 2)\n\nprint(F(84) - F(83))",
                  ["Ловушка: 84 и 83 разной чётности, их цепочки вызовов не пересекаются, и разность не сокращается в одно слагаемое.",
                   "$F(84) = 2 \\cdot (84 + 86 + … + 2024) + F(2026)$, $F(83) = 2 \\cdot (83 + 85 + … + 2023) + F(2025)$.",
                   f"В каждой сумме по 971 слагаемому, попарная разность 1: $2 \\cdot 971 + 2026 - 2025 = {ans}$."], [diff, up, deep], 3))
    assert ans == 2 * 971 + 1

    funcs = {"F": lambda n, F, G: 3 * G(n - 3) + 7, "G": lambda n, G, _: n + 2 if n <= 20 else G(n - 3) + 1}
    ans = value(funcs, "F", 37814)
    P.append(spec(["$F(n) = 3 \\cdot G(n - 3) + 7$;", "$G(n) = n + 2$, если $n \\leq 20$;", "$G(n) = G(n - 3) + 1$, если $n &gt; 20$."],
                  "Чему равно значение выражения $F(37814)$?", ans,
                  HEAD + "@lru_cache(None)\ndef G(n):\n    if n <= 20:\n        return n + 2\n    return G(n - 3) + 1\n\n\ndef F(n):\n    return 3 * G(n - 3) + 7\n"
                  + FILL.format(lo=0, hi=37812, f="G") + "\nprint(F(37814))",
                  [f"$G(37811)$ спускается на 3 до первого $n \\leq 20$; программа с заполнением кэша считает это сразу: $G(37811) = {value(funcs, 'G', 37811)}$.",
                   f"$F(37814) = 3 \\cdot {value(funcs, 'G', 37811)} + 7 = {ans}$."], [val, two, deep], 3, True))

    f = {"F": lambda n, F, G: 2 if n < 3 else (F(n - 1) + F(n - 2) - n if n % 2 == 0 else F(n - 2) - F(n - 1) + 2 * n)}
    ans = value(f, "F", 61) - value(f, "F", 58)
    P.append(spec(["$F(n) = 2$ при $n &lt; 3$;", "$F(n) = F(n - 1) + F(n - 2) - n$, если $n &gt; 2$ и при этом $n$ чётно;",
                   "$F(n) = F(n - 2) - F(n - 1) + 2 \\cdot n$, если $n &gt; 2$ и при этом $n$ нечётно."],
                  "Чему равно значение выражения $F(61) - F(58)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n < 3:\n        return 2\n    if n % 2 == 0:\n        return F(n - 1) + F(n - 2) - n\n"
                  "    return F(n - 2) - F(n - 1) + 2 * n\n\nprint(F(61) - F(58))",
                  ["Без кэша $F(61)$ потребует миллиарды вызовов. С <code>@lru_cache</code> — 61 вызов."], [diff, parity, rep], 3, True))

    structure = {"Вид рекурсии": [down, up, parity, two], "Вопрос": [val, diff], "Скорость программы": [deep, rep]}
    return {"title": "Значение и разность", "structure": structure, "problems": P}


def build_B():
    P = []
    fact, shift, step, up, ratio, sumnum, fracnum, intpart, huge = (
        "Факториал", "Сдвинутый множитель", "Шаг больше 1", "Рекурсия вверх", "Отношение двух значений", "Сумма в числителе",
        "Деление в числителе", "Целая часть", "Огромные числа")

    def ratio_code(base_cond, base_val, rec, expr, lo, hi, base_txt=None):
        return (HEAD + f"@lru_cache(None)\ndef F(n):\n    if {base_cond}:\n        return {base_val}\n    return {rec}\n"
                + FILL.format(lo=lo, hi=hi, f="F") + f"\nprint({expr})")

    def check(funcs, expr_fn, ans):
        assert expr_fn(lambda m: value(funcs, "F", m)) == ans

    # ---------- уровень 1 ----------
    f = {"F": lambda n, F, G: 1 if n == 1 else n * F(n - 1)}
    ans = 2026 * 2025 * 2024
    check(f, lambda F: F(2026) // F(2023), ans)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = n \\cdot F(n - 1)$, если $n &gt; 1$."], "Чему равно значение выражения $F(2026) / F(2023)$?", ans,
                  ratio_code("n == 1", "1", "n * F(n - 1)", "F(2026) // F(2023)", 1, 2026),
                  ["$F(n) = n!$ — факториал. $F(2026) = 2026 \\cdot 2025 \\cdot 2024 \\cdot F(2023)$, значит, отношение равно $2026 \\cdot 2025 \\cdot 2024 = " + str(ans) + "$.",
                   "Программой: Python работает с целыми числами любой длины. Делим через <code>//</code>: обычное <code>/</code> переводит огромные числа в float и падает с OverflowError."],
                  [fact, ratio], 1))

    f = {"F": lambda n, F, G: 1 if n == 1 else (n + 1) * F(n - 1)}
    ans = 2028 * 2027 * 2026
    check(f, lambda F: F(2027) // F(2024), ans)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = (n + 1) \\cdot F(n - 1)$, если $n &gt; 1$."], "Чему равно значение выражения $F(2027) / F(2024)$?", ans,
                  ratio_code("n == 1", "1", "(n + 1) * F(n - 1)", "F(2027) // F(2024)", 1, 2027),
                  ["Множитель на шаге $n$ — это $n + 1$, а не $n$: $F(2027) = 2028 \\cdot F(2026) = 2028 \\cdot 2027 \\cdot 2026 \\cdot F(2024)$.",
                   f"Отношение: $2028 \\cdot 2027 \\cdot 2026 = {ans}$."], [shift, ratio], 1))

    ans = 2024 * 2023 + 2 * 2023
    check({"F": lambda n, F, G: 1 if n == 1 else n * F(n - 1)}, lambda F: (F(2024) + 2 * F(2023)) // F(2022), ans)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = n \\cdot F(n - 1)$, если $n &gt; 1$."],
                  "Чему равно значение выражения $(F(2024) + 2 \\cdot F(2023)) / F(2022)$?", ans,
                  ratio_code("n == 1", "1", "n * F(n - 1)", "(F(2024) + 2 * F(2023)) // F(2022)", 1, 2024),
                  ["Каждое слагаемое числителя делим на $F(2022)$ отдельно:", "$F(2024) / F(2022) = 2024 \\cdot 2023$, $F(2023) / F(2022) = 2023$.",
                   f"Итого: $2024 \\cdot 2023 + 2 \\cdot 2023 = 2023 \\cdot 2026 = {ans}$."], [fact, sumnum], 1))

    ans = 2026 * 2025 - 3 * 2025
    check({"F": lambda n, F, G: 1 if n == 1 else (n + 1) * F(n - 1)}, lambda F: (F(2025) - 3 * F(2024)) // F(2023), ans)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = (n + 1) \\cdot F(n - 1)$, если $n &gt; 1$."],
                  "Чему равно значение выражения $(F(2025) - 3 \\cdot F(2024)) / F(2023)$?", ans,
                  ratio_code("n == 1", "1", "(n + 1) * F(n - 1)", "(F(2025) - 3 * F(2024)) // F(2023)", 1, 2025),
                  ["$F(2025) / F(2023) = 2026 \\cdot 2025$, $F(2024) / F(2023) = 2025$.", f"$2026 \\cdot 2025 - 3 \\cdot 2025 = 2025 \\cdot 2023 = {ans}$."],
                  [shift, sumnum], 1))

    ans = 2 * 3038 * 3037 + 3037
    check({"F": lambda n, F, G: 1 if n == 1 else n * F(n - 1)}, lambda F: (2 * F(3038) + F(3037)) // F(3036), ans)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = n \\cdot F(n - 1)$, если $n &gt; 1$."],
                  "Чему равно значение выражения $(2 \\cdot F(3038) + F(3037)) / F(3036)$?", ans,
                  ratio_code("n == 1", "1", "n * F(n - 1)", "(2 * F(3038) + F(3037)) // F(3036)", 1, 3038),
                  [f"$2 \\cdot 3038 \\cdot 3037 + 3037 = 3037 \\cdot 6077 = {ans}$."], [fact, sumnum], 1, True))

    ans = 2023 * 2022 + 4 * 2022
    check({"F": lambda n, F, G: 1 if n == 1 else (n - 1) * F(n - 1)}, lambda F: (F(2024) + 4 * F(2023)) // F(2022), ans)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = (n - 1) \\cdot F(n - 1)$, если $n &gt; 1$."],
                  "Чему равно значение выражения $(F(2024) + 4 \\cdot F(2023)) / F(2022)$?", ans,
                  ratio_code("n == 1", "1", "(n - 1) * F(n - 1)", "(F(2024) + 4 * F(2023)) // F(2022)", 1, 2024),
                  ["$F(2024) = 2023 \\cdot F(2023) = 2023 \\cdot 2022 \\cdot F(2022)$, $F(2023) = 2022 \\cdot F(2022)$.",
                   f"$2023 \\cdot 2022 + 4 \\cdot 2022 = 2022 \\cdot 2027 = {ans}$."], [shift, sumnum], 1, True))

    # ---------- уровень 2 ----------
    ans = 3 * 2028 * 3 * 2026
    check({"F": lambda n, F, G: 2025 if n <= 3 else 3 * (n - 1) * F(n - 2)}, lambda F: F(2029) // F(2025), ans)
    P.append(spec(["$F(n) = 2025$ при $n \\leq 3$;", "$F(n) = 3 \\cdot (n - 1) \\cdot F(n - 2)$, если $n &gt; 3$."],
                  "Чему равно значение выражения $F(2029) / F(2025)$?", ans,
                  ratio_code("n <= 3", "2025", "3 * (n - 1) * F(n - 2)", "F(2029) // F(2025)", 1, 2029),
                  ["Шаг 2: $F(2029) = 3 \\cdot 2028 \\cdot F(2027) = 3 \\cdot 2028 \\cdot 3 \\cdot 2026 \\cdot F(2025)$.",
                   f"Отношение: $9 \\cdot 2028 \\cdot 2026 = {ans}$. Начальное значение 2025 сократилось."], [step, ratio], 2))

    ans = 2021 * 2022
    check({"F": lambda n, F, G: n if n > 2024 else n * F(n + 1)}, lambda F: F(2021) // F(2023), ans)
    P.append(spec(["$F(n) = n$ при $n &gt; 2024$;", "$F(n) = n \\cdot F(n + 1)$, если $n \\leq 2024$."],
                  "Чему равно значение выражения $F(2021) / F(2023)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n > 2024:\n        return n\n    return n * F(n + 1)\n\nprint(F(2021) // F(2023))",
                  ["Аргумент растёт: $F(2021) = 2021 \\cdot F(2022) = 2021 \\cdot 2022 \\cdot F(2023)$.", f"Отношение: $2021 \\cdot 2022 = {ans}$."],
                  [up, ratio], 2))

    f = {"F": lambda n, F, G: 1 if n == 1 else 2 * n * F(n - 1)}
    ans = (Fraction(value(f, "F", 2024), 32) - value(f, "F", 2023)) / value(f, "F", 2022)
    assert ans.denominator == 1
    ans = int(ans)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = 2 \\cdot n \\cdot F(n - 1)$, если $n &gt; 1$."],
                  "Чему равно значение выражения $(F(2024) / 32 - F(2023)) / F(2022)$?", ans,
                  ratio_code("n == 1", "1", "2 * n * F(n - 1)", "(F(2024) // 32 - F(2023)) // F(2022)", 1, 2024),
                  ["$F(2024) / F(2022) = 2 \\cdot 2024 \\cdot 2 \\cdot 2023$, $F(2023) / F(2022) = 2 \\cdot 2023$.",
                   f"$(4 \\cdot 2024 \\cdot 2023) / 32 - 2 \\cdot 2023 = 253 \\cdot 2023 - 4046 = {ans}$.",
                   "В программе делим на 32 тоже через <code>//</code>: $F(2024)$ делится на 32 нацело, так что ничего не теряется."], [shift, fracnum], 2))

    f = {"F": lambda n, F, G: n if n < 10 else 3 * n + F(n - 3)}
    exact = Fraction(value(f, "F", 6253) + 2 * value(f, "F", 6247), value(f, "F", 6241))
    ans = exact.numerator // exact.denominator
    P.append(spec(["$F(n) = n$ при $n &lt; 10$;", "$F(n) = 3 \\cdot n + F(n - 3)$, если $n \\geq 10$."],
                  "Чему равно значение выражения $(F(6253) + 2 \\cdot F(6247)) / F(6241)$? В ответе запишите целую часть полученного числа.", ans,
                  ratio_code("n < 10", "n", "3 * n + F(n - 3)", "(F(6253) + 2 * F(6247)) // F(6241)", 0, 6253),
                  ["Здесь функция — сумма, а не произведение, поэтому значения не сокращаются: считаем программой.",
                   f"Все значения положительны, поэтому целая часть — это <code>//</code>. Точное значение ≈ {float(exact):.4f}, целая часть {ans}."],
                  [ratio, intpart], 2))

    ans = 3 * 2030 * 3 * 2028
    check({"F": lambda n, F, G: 2024 if n <= 3 else 3 * n * F(n - 2)}, lambda F: F(2030) // F(2026), ans)
    P.append(spec(["$F(n) = 2024$ при $n \\leq 3$;", "$F(n) = 3 \\cdot n \\cdot F(n - 2)$, если $n &gt; 3$."],
                  "Чему равно значение выражения $F(2030) / F(2026)$?", ans,
                  ratio_code("n <= 3", "2024", "3 * n * F(n - 2)", "F(2030) // F(2026)", 1, 2030),
                  [f"$F(2030) = 3 \\cdot 2030 \\cdot 3 \\cdot 2028 \\cdot F(2026)$, отношение ${ans}$."], [step, ratio], 2, True))

    f = {"F": lambda n, F, G: 1 if n == 1 else (n - 1) * F(n - 1)}
    ans = (Fraction(value(f, "F", 2024), 17) - value(f, "F", 2023)) / value(f, "F", 2022)
    assert ans.denominator == 1
    ans = int(ans)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = (n - 1) \\cdot F(n - 1)$, если $n &gt; 1$."],
                  "Чему равно значение выражения $(F(2024) / 17 - F(2023)) / F(2022)$?", ans,
                  ratio_code("n == 1", "1", "(n - 1) * F(n - 1)", "(F(2024) // 17 - F(2023)) // F(2022)", 1, 2024),
                  ["$F(2024) / F(2022) = 2023 \\cdot 2022$, $F(2023) / F(2022) = 2022$.", f"$2023 \\cdot 2022 / 17 - 2022 = 119 \\cdot 2022 - 2022 = {ans}$."],
                  [shift, fracnum], 2, True))

    # ---------- уровень 3 ----------
    def chain(a, b, s, mult):
        out = 1
        while a > b:
            out *= mult(a)
            a -= s
        assert a == b
        return out

    m = lambda n: n + 4
    a, b, c = 257492, 257482, 257477
    exact = (Fraction(chain(a, c, 5, m), 683) + 67 * chain(b, c, 5, m))
    ans = exact.numerator // exact.denominator
    P.append(spec(["$F(n) = 3$ при $n &lt; 10$;", "$F(n) = (n + 4) \\cdot F(n - 5)$, если $n \\geq 10$."],
                  f"Чему равно значение выражения $(F({a}) / 683 + 67 \\cdot F({b})) / F({c})$? В ответе запишите целую часть полученного числа.", ans,
                  "def ratio(a, b):\n    # F(a) / F(b) — произведение множителей (n + 4) от a вниз до b, не включая b\n    p = 1\n    while a > b:\n        p *= a + 4\n        a -= 5\n    return p\n\n"
                  f"from fractions import Fraction\n\nx = Fraction(ratio({a}, {c}), 683) + 67 * ratio({b}, {c})\nprint(x.numerator // x.denominator)",
                  ["Значения $F$ здесь имеют сотни тысяч цифр — считать их целиком долго. Сокращаем вручную.",
                   f"$F({a}) / F({c}) = {a + 4} \\cdot {a - 1} \\cdot {a - 6}$, $F({b}) / F({c}) = {b + 4}$.",
                   f"$({a + 4} \\cdot {a - 1} \\cdot {a - 6}) / 683 + 67 \\cdot {b + 4} ≈ {float(exact):.2f}$, целая часть — {ans}."],
                  [step, fracnum, intpart, huge], 3))
    assert chain(a, c, 5, m) == (a + 4) * (a - 1) * (a - 6) and b + 4 == a - 6

    a = 42048
    ans = (a + 1) * a + 3 * a
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = (n + 1) \\cdot F(n - 1)$, если $n &gt; 1$."],
                  f"Чему равно значение выражения $(F({a}) + 3 \\cdot F({a - 1})) / F({a - 2})$?", ans,
                  f"# F({a}) / F({a - 2}) = {a + 1} * {a}, F({a - 1}) / F({a - 2}) = {a}\nprint({a + 1} * {a} + 3 * {a})",
                  [f"В $F({a})$ больше 180 тысяч цифр. Не считаем, а сокращаем: $F({a}) = {a + 1} \\cdot {a} \\cdot F({a - 2})$, $F({a - 1}) = {a} \\cdot F({a - 2})$.",
                   f"${a + 1} \\cdot {a} + 3 \\cdot {a} = {a} \\cdot {a + 4} = {ans}$."], [shift, sumnum, huge], 3))
    small = {"F": lambda n, F, G: 1 if n == 1 else (n + 1) * F(n - 1)}
    check(small, lambda F: (F(2038) + 3 * F(2037)) // F(2036), 2039 * 2038 + 3 * 2038)

    f = {"F": lambda n, F, G: n if n > 3000 else (2 * n + 4) * F(n + 2)}
    ans = (2 * 20 + 4) * (2 * 22 + 4) * (2 * 24 + 4) * (2 * 26 + 4)
    check(f, lambda F: F(20) // F(28), ans)
    P.append(spec(["$F(n) = n$ при $n &gt; 3000$;", "$F(n) = (2 \\cdot n + 4) \\cdot F(n + 2)$, если $n \\leq 3000$."],
                  "Чему равно значение выражения $F(20) / F(28)$?", ans,
                  HEAD + "@lru_cache(None)\ndef F(n):\n    if n > 3000:\n        return n\n    return (2 * n + 4) * F(n + 2)\n\n"
                  "# заполняем кэш сверху вниз\nfor i in range(3001, 19, -1):\n    F(i)\n\nprint(F(20) // F(28))",
                  ["Рекурсия вверх с шагом 2: $F(20) = 44 \\cdot F(22) = 44 \\cdot 48 \\cdot F(24) = … = 44 \\cdot 48 \\cdot 52 \\cdot 56 \\cdot F(28)$.",
                   f"Отношение: $44 \\cdot 48 \\cdot 52 \\cdot 56 = {ans}$."], [up, step, ratio], 3))

    m = lambda n: n + 3
    a, b, c = 247566, 247563, 247560
    exact = Fraction(chain(a, c, 3, m), 519) - 477 * chain(b, c, 3, m)
    ans = exact.numerator // exact.denominator
    assert exact > 0 and chain(a, c, 3, m) == (a + 3) * a
    P.append(spec(["$F(n) = 1$ при $n &lt; 10$;", "$F(n) = (n + 3) \\cdot F(n - 3)$, если $n \\geq 10$."],
                  f"Чему равно значение выражения $(F({a}) / 519 - 477 \\cdot F({b})) / F({c})$? В ответе запишите целую часть полученного числа.", ans,
                  f"from fractions import Fraction\n\n# F({a}) / F({c}) = {a + 3} * {a}, F({b}) / F({c}) = {b + 3}\n"
                  f"x = Fraction({a + 3} * {a}, 519) - 477 * {b + 3}\nprint(x.numerator // x.denominator)",
                  [f"$F({a}) / F({c}) = {a + 3} \\cdot {a}$, $F({b}) / F({c}) = {b + 3}$.",
                   f"${a + 3} \\cdot {a} / 519 - 477 \\cdot {b + 3} ≈ {float(exact):.3f}$, целая часть — {ans}."],
                  [step, fracnum, intpart, huge], 3, True))

    a = 32038
    ans = 3 * (a - 1) * (a - 2) - (a - 2)
    P.append(spec(["$F(n) = 1$ при $n = 1$;", "$F(n) = (n - 1) \\cdot F(n - 1)$, если $n &gt; 1$."],
                  f"Чему равно значение выражения $(3 \\cdot F({a}) - F({a - 1})) / F({a - 2})$?", ans,
                  f"# F({a}) / F({a - 2}) = {a - 1} * {a - 2}, F({a - 1}) / F({a - 2}) = {a - 2}\nprint(3 * {a - 1} * {a - 2} - {a - 2})",
                  [f"$F({a}) = {a - 1} \\cdot {a - 2} \\cdot F({a - 2})$, $F({a - 1}) = {a - 2} \\cdot F({a - 2})$.",
                   f"$3 \\cdot {a - 1} \\cdot {a - 2} - {a - 2} = {a - 2} \\cdot {3 * (a - 1) - 1} = {ans}$."], [shift, sumnum, huge], 3, True))
    check({"F": lambda n, F, G: 1 if n == 1 else (n - 1) * F(n - 1)}, lambda F: (3 * F(2028) - F(2027)) // F(2026), 3 * 2027 * 2026 - 2026)

    structure = {"Вид функции": [fact, shift, step, up], "Выражение": [ratio, sumnum, fracnum, intpart], "Размер чисел": [huge]}
    return {"title": "Отношение значений", "structure": structure, "problems": P}


def generate():
    return {"task": 16, "task_title": "Переписывание функции", "variations": [build_A(), build_B()]}


if __name__ == "__main__":
    s = generate()
    save(sys.argv[1], s)
    for v in s["variations"]:
        print("==", v["title"])
        for pr in v["problems"]:
            print(pr["level"], "К" if pr["control"] else " ", pr["answer"], pr["tags"])
