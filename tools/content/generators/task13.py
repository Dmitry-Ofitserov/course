import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import save, run_code

ORD = ["Первая", "Вторая", "Третья"]
LETTERS = "ABC"


def apply(cmd, a):
    kind, k = cmd[0], cmd[1] if len(cmd) > 1 else None
    if kind == "+":
        return a + k
    if kind == "*":
        return a * k
    if kind == "-":
        return a - k
    if kind == "//":
        return a // k
    if kind == "sq":
        return a * a
    if kind == "swap":
        t, u = a // 10 % 10, a % 10
        return a - 10 * t - u + 10 * u + t if t < u else None
    if kind == "rep":
        s = str(a)
        return int(s.replace(str(cmd[1]), str(cmd[2]))) if str(cmd[1]) in s else None


def name(cmd):
    kind = cmd[0]
    return {"+": f"Прибавить {cmd[1] if len(cmd) > 1 else ''}", "*": f"Умножить на {cmd[1] if len(cmd) > 1 else ''}",
            "-": f"Вычесть {cmd[1] if len(cmd) > 1 else ''}", "//": f"Найти целую часть от деления на {cmd[1] if len(cmd) > 1 else ''}",
            "sq": "Возвести в квадрат", "swap": "Поменяй местами", "rep": "Измени цифру"}[kind].strip()


def does(cmd, i):
    kind = cmd[0]
    who = ORD[i] + (" команда" if i else " из этих команд")
    if kind == "+":
        return f"{who} увеличивает число на экране на {cmd[1]}"
    if kind == "*":
        return f"{who} умножает число на экране на {cmd[1]}"
    if kind == "-":
        return f"{who} уменьшает число на экране на {cmd[1]}"
    if kind == "//":
        return f"{who} заменяет число на экране на целую часть от деления этого числа на {cmd[1]}"
    if kind == "sq":
        return f"{who} возводит число на экране в квадрат"
    if kind == "swap":
        return (f"{who} применяется только к числу, у которого цифра в разряде десятков по значению меньше цифры, стоящей в разряде единиц, "
                "и действует, заменяя число на экране числом, в котором цифры двух младших разрядов поменялись местами")
    if kind == "rep":
        return (f"{who} применяется только к числу, в записи которого есть хотя бы одна цифра {cmd[1]}, и действует, заменяя число на экране "
                f"числом, в котором каждая цифра {cmd[1]} заменена на цифру {cmd[2]}")


def code_expr(cmd):
    kind = cmd[0]
    return {"+": f"a + {cmd[1] if len(cmd) > 1 else ''}", "*": f"a * {cmd[1] if len(cmd) > 1 else ''}", "-": f"a - {cmd[1] if len(cmd) > 1 else ''}",
            "//": f"a // {cmd[1] if len(cmd) > 1 else ''}", "sq": "a * a", "swap": "swap(a)", "rep": "change(a)"}[kind]


def increasing(cmds):
    return cmds[0][0] in "+*" or cmds[0][0] in ("swap", "rep")


def count_dp(cmds, a, b, must=(), avoid=()):
    """Независимая проверка: динамика по числам в порядке хода с маской пройденных обязательных чисел."""
    up = increasing(cmds)
    must = list(must)
    ways = {(a, 0): 1}
    order = range(a, b + 1) if up else range(a, b - 1, -1)
    full = (1 << len(must)) - 1
    total = 0
    for x in order:
        for mask in range(full + 1):
            w = ways.get((x, mask))
            if not w:
                continue
            if x == b:
                if mask == full:
                    total += w
                continue
            for c in cmds:
                y = apply(c, x)
                if y is None or (up and (y > b or y <= x)) or (not up and (y < b or y >= x)) or y in avoid:
                    continue
                m = mask | (1 << must.index(y) if y in must else 0)
                ways[(y, m)] = ways.get((y, m), 0) + w
    return total


def example(cmds, start, up):
    prog = "".join(LETTERS[i] for i in ([0, len(cmds) - 1, 0] if len(cmds) > 1 else [0, 0, 0]))
    x, out = start, []
    for ch in prog:
        y = apply(cmds[LETTERS.index(ch)], x)
        if y is None:
            return None
        out.append(y)
        x = y
    return prog, out


def make(level, tags, cmds, a, b, must=(), avoid=(), control=False, ex_start=None):
    up = increasing(cmds)
    ans = count_dp(cmds, a, b, must, avoid)
    plain = count_dp(cmds, a, b)
    assert 2 <= ans <= 10 ** 9, (cmds, a, b, ans)
    if must or avoid:
        assert ans != plain
    for x in list(must) + list(avoid):
        assert (a < x < b) if up else (b < x < a)
    lines = "<br>".join(f"{LETTERS[i]}. {name(c)}" for i, c in enumerate(cmds))
    word = {2: "две команды", 3: "три команды"}[len(cmds)]
    text = (f"<p>Исполнитель преобразует число на экране. У исполнителя есть {word}, которые обозначены латинскими буквами:</p><p>{lines}</p>"
            f"<p>{'. '.join(does(c, i) for i, c in enumerate(cmds))}.</p>"
            "<p>Программа для исполнителя — это последовательность команд.</p>")
    cond = []
    if must:
        cond.append("содержит " + (f"число {must[0]}" if len(must) == 1 else f"числа {must[0]} и {must[1]}"))
    if avoid:
        cond.append("не содержит " + (f"числа {avoid[0]}" if len(avoid) == 1 else f"чисел {avoid[0]} и {avoid[1]}"))
    q = f"Сколько существует программ, для которых при исходном числе {a} результатом является число {b}"
    if cond:
        q += ", и при этом траектория вычислений " + " и ".join(cond)
    text += f"<p>{q}?</p>"
    if cond:
        ex = None
        for s in ([ex_start] if ex_start else []) + [x for x in range(3, 60)]:
            ex = example(cmds, s, up) if s else None
            if ex and all(v > 0 for v in ex[1]):
                start = s
                break
        prog, traj = ex
        text += (f"<p>Траектория вычислений программы — это последовательность результатов выполнения всех команд программы. "
                 f"Например, для программы {prog} при исходном числе {start} траектория будет состоять из чисел {', '.join(map(str, traj))}.</p>")

    helpers = ""
    if any(c[0] == "swap" for c in cmds):
        helpers += ("def swap(a):\n    t, u = a // 10 % 10, a % 10\n    if t < u:\n        return a - 10 * t - u + 10 * u + t\n    return None\n\n\n")
    rep = [c for c in cmds if c[0] == "rep"]
    if rep:
        helpers += (f"def change(a):\n    if '{rep[0][1]}' in str(a):\n        return int(str(a).replace('{rep[0][1]}', '{rep[0][2]}'))\n    return None\n\n\n")
    stop = "a > b" if up else "a < b"
    if avoid:
        stop += f" or a in {set(avoid)}" if len(avoid) > 1 else f" or a == {avoid[0]}"
    body = f"def f(a, b):\n    if a == b:\n        return 1\n    if {stop}:\n        return 0\n"
    special = [c for c in cmds if c[0] in ("swap", "rep")]
    if special:
        body += "    count = " + " + ".join(f"f({code_expr(c)}, b)" for c in cmds if c not in special) + "\n"
        for c in special:
            body += f"    x = {code_expr(c)}\n    if x is not None:\n        count += f(x, b)\n"
        body += "    return count\n"
    else:
        body += "    return " + " + ".join(f"f({code_expr(c)}, b)" for c in cmds) + "\n"
    points = [a] + sorted(must, reverse=not up) + [b]
    expr = " * ".join(f"f({points[i]}, {points[i + 1]})" for i in range(len(points) - 1))
    code = helpers + body + f"\n\nprint({expr})"
    out = run_code(code)
    assert out == str(ans), (out, ans, code)

    seg = [count_dp(cmds, points[i], points[i + 1], (), avoid) for i in range(len(points) - 1)]
    page = ["Функция <code>f(a, b)</code> считает программы, переводящие число a в число b: если числа совпали — одна (пустая) программа, "
            f"если {'перескочили через b' if up else 'опустились ниже b'}" + (" или попали в запрещённое число" if avoid else "") +
            " — ни одной, иначе складываем варианты для каждой команды."]
    if any(c[0] in ("swap", "rep") for c in cmds):
        page.append("Команда с условием применима не к каждому числу: если условие не выполняется, эту ветку пропускаем.")
    if must:
        page.append("Обязательные числа делят путь на участки; программы на участках выбираются независимо, поэтому количества перемножаются: "
                    + ", ".join(f"f({points[i]}, {points[i + 1]}) = {seg[i]}" for i in range(len(seg)))
                    + f"; {' · '.join(map(str, seg))} = {ans}.")
    if avoid:
        page.append(f"Запрещённое число {' и '.join(map(str, avoid))} отсекаем прямо в функции: путь через него даёт 0.")
    if cond:
        page.append(f"Для самопроверки: без ограничений на траекторию программ было бы {plain}.")
    page_html = "<h3>Решение</h3>" + "".join(f"<p>{x}</p>" for x in page) + f"<pre>{code.replace('<', '&lt;').replace('>', '&gt;')}</pre><p>Ответ: {ans}.</p>"
    return {"level": level, "control": control, "text": text, "answer": [ans], "code": code, "page": page_html, "tags": tags}


def build_A():
    inc, dec, sq, must1, avoid1, must2 = ("Прибавить и умножить", "Вычесть и разделить нацело", "Возвести в квадрат",
                                          "Обязательное число", "Запрещённое число", "Два обязательных числа")
    P = [
        make(1, [inc], [("+", 1), ("*", 2)], 3, 22),
        make(1, [inc, must1], [("+", 1), ("*", 2)], 1, 22, must=(11,)),
        make(1, [inc, must1], [("+", 1), ("+", 2), ("*", 3)], 2, 21, must=(10,)),
        make(1, [inc, avoid1], [("+", 1), ("*", 2)], 2, 24, avoid=(13,)),
        make(1, [inc, must1], [("+", 2), ("*", 2)], 2, 44, must=(16,), control=True),
        make(1, [inc, avoid1], [("+", 1), ("+", 2), ("*", 2)], 3, 18, avoid=(9,), control=True),
        make(2, [dec, must1], [("-", 1), ("//", 2)], 32, 1, must=(14,)),
        make(2, [inc, must1, avoid1], [("+", 1), ("+", 2), ("*", 2)], 3, 21, must=(8,), avoid=(11,)),
        make(2, [dec, must1], [("-", 2), ("//", 2)], 42, 2, must=(18,)),
        make(2, [inc, must2], [("+", 1), ("*", 2)], 3, 30, must=(9, 14)),
        make(2, [dec, must1], [("-", 1), ("//", 2)], 36, 2, must=(10,), control=True),
        make(2, [inc, must1, avoid1], [("+", 1), ("+", 3), ("*", 2)], 2, 26, must=(14,), avoid=(8,), control=True),
        make(3, [dec, must1, avoid1], [("-", 1), ("-", 4), ("//", 3)], 21, 2, must=(14,), avoid=(8,)),
        make(3, [inc, sq, avoid1], [("+", 1), ("*", 2), ("sq",)], 3, 30, avoid=(12,)),
        make(3, [inc, must2, avoid1], [("+", 1), ("+", 2), ("*", 2)], 5, 44, must=(12, 17), avoid=(33,)),
        make(3, [dec, must1, avoid1], [("-", 1), ("-", 3), ("//", 2)], 22, 3, must=(13,), avoid=(9,), control=True),
        make(3, [inc, sq, must1], [("+", 1), ("*", 2), ("sq",)], 2, 40, must=(16,), control=True),
    ]
    structure = {"Команды": [inc, dec, sq], "Траектория": [must1, avoid1, must2]}
    return {"title": "Арифметические команды", "structure": structure, "problems": P}


def build_B():
    swap, rep, three, big, must1, avoid1 = ("Перестановка цифр", "Замена цифры", "Три команды", "Трёхзначные числа",
                                            "Обязательное число", "Запрещённое число")
    P = [
        make(1, [swap], [("+", 1), ("swap",)], 12, 53),
        make(1, [rep], [("+", 1), ("rep", 1, 3)], 10, 44),
        make(1, [swap], [("+", 1), ("swap",)], 13, 74),
        make(1, [rep], [("+", 1), ("rep", 1, 2)], 11, 45),
        make(1, [swap], [("+", 1), ("swap",)], 14, 77, control=True),
        make(1, [rep], [("+", 1), ("rep", 1, 3)], 12, 84, control=True),
        make(2, [swap, big], [("+", 1), ("swap",)], 100, 143),
        make(2, [rep, big], [("+", 1), ("rep", 1, 3)], 100, 330),
        make(2, [swap, three], [("+", 1), ("+", 2), ("swap",)], 12, 27),
        make(2, [rep, three], [("+", 1), ("+", 3), ("rep", 1, 2)], 10, 26),
        make(2, [swap, big], [("+", 1), ("swap",)], 102, 164, control=True),
        make(2, [rep, three], [("+", 1), ("+", 2), ("rep", 1, 3)], 11, 24, control=True),
        make(3, [swap, must1], [("+", 1), ("swap",)], 12, 65, must=(24,)),
        make(3, [rep, avoid1], [("+", 1), ("rep", 1, 3)], 10, 74, avoid=(33,)),
        make(3, [swap, three, must1, avoid1], [("+", 1), ("+", 2), ("swap",)], 13, 39, must=(25,), avoid=(36,)),
        make(3, [rep, must1], [("+", 1), ("rep", 1, 3)], 10, 84, must=(33,), control=True),
        make(3, [swap, three, avoid1], [("+", 1), ("+", 3), ("swap",)], 12, 33, avoid=(27,), control=True),
    ]
    structure = {"Команды с цифрами": [swap, rep, three], "Числа": [big], "Траектория": [must1, avoid1]}
    return {"title": "Команды с цифрами", "structure": structure, "problems": P}


def generate():
    return {"task": 13, "task_title": "ходы из числа в число", "variations": [build_A(), build_B()]}


if __name__ == "__main__":
    s = generate()
    save(sys.argv[1], s)
    for v in s["variations"]:
        print("==", v["title"])
        for pr in v["problems"]:
            print(pr["level"], "К" if pr["control"] else " ", pr["answer"], pr["tags"])
