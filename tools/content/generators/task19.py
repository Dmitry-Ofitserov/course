import random
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import save, run_code
from games import Game, answers


def stones(k):
    if k % 10 == 1 and k % 100 != 11:
        return f"{k} камень"
    if k % 10 in (2, 3, 4) and k % 100 not in (12, 13, 14):
        return f"{k} камня"
    return f"{k} камней"


def op_fn(op):
    kind, k = op
    return {"+": lambda x: x + k, "*": lambda x: x * k, "-": lambda x: x - k, "//": lambda x: x // k}[kind]


def op_code(op, v):
    kind, k = op
    return {"+": f"{v} + {k}", "*": f"{v} * {k}", "-": f"{v} - {k}", "//": f"{v} // {k}"}[kind]


def op_text(op, two):
    kind, k = op
    where = "в одну из куч (по своему выбору)" if two else "в кучу"
    where_from = "из одной из куч (по своему выбору)" if two else "из кучи"
    where_in = "в одной из куч (по своему выбору)" if two else "в куче"
    if kind == "+":
        return f"добавить {where} {stones(k)}"
    if kind == "*":
        return f"увеличить количество камней {where_in} в {k} раза"
    if kind == "-":
        return f"убрать {where_from} {stones(k)}"
    return f"уменьшить количество камней {where_in} в {k} раза (количество камней, полученное при делении, округляется до меньшего)"


Q20 = {"two": "найдите два наименьших значения S", "mm": "найдите наименьшее и наибольшее значения S"}


def statement(ops, up, goal, piles, k, lo, hi):
    two = piles == 2
    moves = "".join(f"<br>– {op_text(op, two)};" for op in ops)[:-1] + "."
    fns = [op_fn(op) for op in ops]
    if two:
        a, b = (20, 30) if up else (60, 90)
        res = [(f(a), b) for f in fns] + [(a, f(b)) for f in fns]
        example = (f"Например, пусть в одной куче {a} камней, а в другой {b} камней; такую позицию в игре обозначим ({a}, {b}). "
                   f"Тогда за один ход можно получить любую из {len(res)} позиций: " + ", ".join(f"({x}, {y})" for x, y in res) + ".")
    else:
        a = 10 if up else 40
        res = sorted({f(a) for f in fns})
        example = f"Например, из кучи в {a} камней за один ход можно получить кучу из {', '.join(map(str, res[:-1]))} или {res[-1]} камней."
    head = ("Два игрока, Петя и Ваня, играют в следующую игру. " + ("Перед игроками лежат две кучи камней. " if two else "Перед игроками лежит куча камней. ")
            + "Игроки ходят по очереди, первый ход делает Петя. За один ход игрок может:" + moves + "<br>" + example
            + ("<br>Для того чтобы делать ходы, у каждого игрока есть неограниченное количество камней." if up else ""))
    word = "не менее" if up else "не более"
    more = "или больше" if up else "или меньше"
    if two:
        end = (f"Игра завершается в тот момент, когда суммарное количество камней в двух кучах становится {word} {goal}. Победителем считается игрок, "
               f"сделавший последний ход, то есть первым получивший такую игровую позицию, при которой в двух кучах суммарно {stones(goal)} {more}. "
               f"В начальный момент в первой куче было {stones(k)}, во второй куче — S камней; " + (f"1 ≤ S ≤ {hi}." if up else f"S ≥ {lo}."))
    else:
        end = (f"Игра завершается в тот момент, когда количество камней в куче становится {word} {goal}. Победителем считается игрок, сделавший "
               f"последний ход, то есть первым получивший кучу из {stones(goal)} {more}. В начальный момент в куче было S камней; "
               + (f"1 ≤ S ≤ {hi}." if up else f"S ≥ {lo}."))
    return head, end


def make(level, tags, ops, up, goal, piles=1, k=None, kind20="two", control=False):
    lo, hi = ((1, goal - 1) if piles == 1 else (1, goal - k - 1)) if up else ((goal + 1, 30 * goal) if piles == 1 else (goal - k + 1, 30 * goal))
    game = Game([op_fn(op) for op in ops], goal, up, piles)
    pos = (lambda s: (s,)) if piles == 1 else (lambda s: (k, s))
    res = answers(game, [(s, pos(s)) for s in range(lo, hi + 1)], kind20)
    if res is None:
        return None
    r19, r20, r21 = res["sets"]
    if not up and kind20 == "mm" and max(r20) > hi // 3:
        return None
    a19, a20, a21 = res["19"], res["20"], res["21"]
    if len({a19, a21, *a20}) < 4 or min(a19, a21, *a20) < 3:
        return None
    head, end = statement(ops, up, goal, piles, k, lo, hi)
    strat = "Будем говорить, что игрок имеет выигрышную стратегию, если он может выиграть при любых ходах противника."
    if piles == 1:
        q19 = "Укажите минимальное значение S, при котором Петя не может выиграть за один ход, но при любом ходе Пети Ваня может выиграть своим первым ходом."
    else:
        q19 = "Известно, что Ваня выиграл своим первым ходом после неудачного хода Пети. Укажите минимальное значение S, при котором такая ситуация возможна."
    q20 = (f"Для игры, описанной в задании 19, {Q20[kind20]}, при которых у Пети есть выигрышная стратегия, причём одновременно выполняются два условия:"
           "<br>– Петя не может выиграть за один ход;<br>– Петя может выиграть своим вторым ходом независимо от того, как будет ходить Ваня.<br>"
           "Найденные значения запишите в ответе в порядке возрастания.")
    q21 = ("Для игры, описанной в задании 19, найдите минимальное значение S, при котором одновременно выполняются два условия:"
           "<br>– у Вани есть выигрышная стратегия, позволяющая ему выиграть первым или вторым ходом при любой игре Пети;"
           "<br>– у Вани нет стратегии, которая позволит ему гарантированно выиграть первым ходом.")
    text = (f"<p>{head}</p><p>{end}</p><p>{strat}</p><p><b>Задание 19.</b> {q19}</p><p><b>Задание 20.</b> {q20}</p>"
            f"<p><b>Задание 21.</b> {q21}</p><p>Ответы запишите в таблицу: в первую строку — ответ на задание 19, во вторую — два числа "
            "задания 20, в третью — ответ на задание 21. Вторые клетки первой и третьей строк оставьте пустыми.</p>")

    cmp = ">=" if up else "<="
    span = f"range({lo}, {hi + 1})"
    if piles == 1:
        code = (f"def moves(s):\n    return [{', '.join(op_code(op, 's') for op in ops)}]\n\n\n"
                f"def f(s, m):\n    if s {cmp} {goal}:\n        return m % 2 == 0\n    if m == 0:\n        return False\n"
                "    h = [f(x, m - 1) for x in moves(s)]\n    return any(h) if m % 2 == 1 else all(h)\n\n\n"
                f"r19 = [s for s in {span} if f(s, 2)]\n")
        start = "s"
    else:
        lst = ", ".join(f"({op_code(op, 'a')}, b)" for op in ops) + ", " + ", ".join(f"(a, {op_code(op, 'b')})" for op in ops)
        filt = "" if up else "\n    res = [(x, y) for x, y in res if x >= 0 and y >= 0 and (x, y) != (a, b)]"
        code = (f"def moves(a, b):\n    res = [{lst}]{filt}\n    return res\n\n\n"
                f"def f(a, b, m):\n    if a + b {cmp} {goal}:\n        return m % 2 == 0\n    if m == 0:\n        return False\n"
                "    h = [f(x, y, m - 1) for x, y in moves(a, b)]\n    return any(h) if m % 2 == 1 else all(h)\n\n\n"
                "# 19: есть ход Пети (не завершающий игру), после которого Ваня выигрывает одним ходом\n"
                f"r19 = [s for s in {span} if any(not (x + y {cmp} {goal}) and f(x, y, 1) for x, y in moves({k}, s))]\n")
        start = f"{k}, s"
    code += (f"r20 = [s for s in {span} if not f({start}, 1) and f({start}, 3)]\n"
             f"r21 = [s for s in {span} if not f({start}, 2) and f({start}, 4)]\n"
             + ("print(min(r19), r20[0], r20[1], min(r21))" if kind20 == "two" else "print(min(r19), min(r20), max(r20), min(r21))"))
    out = run_code(code)
    expect = f"{a19} {a20[0]} {a20[1]} {a21}"
    assert out == expect, (out, expect, code)

    page = solution_page(game, pos, a19, a20, a21, piles, kind20, r20)
    return {"level": level, "control": control, "text": text, "answer": [a19, "", a20[0], a20[1], a21], "code": code, "page": page, "tags": tags}


def show(p):
    return f"({p[0]}, {p[1]})" if len(p) == 2 else str(p[0])


def solution_page(game, pos, a19, a20, a21, piles, kind20, r20):
    def kids(p):
        return [c for c in game.moves(p)]

    def finisher(p):
        return next(c for c in kids(p) if game.over(c))

    lines = ["Классифицируем позиции от конца игры: <b>В1</b> — ходящий выигрывает первым ходом (есть ход, завершающий игру); "
             "<b>П1</b> — любой ход ведёт в В1; <b>В2</b> — есть ход в П1, но нет хода, завершающего игру; "
             "<b>П2</b> — все ходы ведут в В1 или В2, и хотя бы один — в В2."]
    p19 = pos(a19)
    if piles == 1:
        lines.append(f"<b>Задание 19.</b> S = {a19} — позиция П1, наименьшая из таких: " + "; ".join(
            f"после хода Пети в {show(c)} Ваня ходит в {show(finisher(c))}" for c in kids(p19)) + ".")
    else:
        bad = next(c for c in kids(p19) if not game.over(c) and game.value(c) == ("W", 1))
        lines.append(f"<b>Задание 19.</b> При S = {a19} Петя может неудачно пойти в {show(bad)}, и Ваня выиграет ходом в {show(finisher(bad))}. "
                     "При меньших S такого хода у Пети нет.")
    for s in a20:
        p = pos(s)
        to = next(c for c in kids(p) if not game.over(c) and game.value(c) == ("L", 1))
        lines.append(f"<b>Задание 20.</b> S = {s}: позиция В2 — Петя ходит в {show(to)}, а это П1: любой ход Вани даёт Пете выигрыш следующим ходом.")
    if kind20 == "mm":
        lines.append(f"Всего значений S с позицией В2: {len(r20)}, наименьшее {min(r20)}, наибольшее {max(r20)}.")
    p = pos(a21)
    lines.append(f"<b>Задание 21.</b> S = {a21} — позиция П2: ходы Пети ведут в " + ", ".join(
        f"{show(c)} ({'В1' if game.value(c) == ('W', 1) else 'В2'})" for c in kids(p)) + ". В В2 Ваня не выигрывает сразу, но выигрывает вторым ходом.")
    lines.append("Программа перебирает те же позиции рекурсивно: <code>f(s, m)</code> истинна, если игра закончится победой нужного игрока не позже, "
                 "чем через m ходов (на ходах выигрывающего достаточно одного хорошего хода — <code>any</code>, на ходах противника — любого, <code>all</code>).")
    return "<h3>Решение</h3>" + "".join(f"<p>{x}</p>" for x in lines) + f"<p>Ответ: 19 — {a19}; 20 — {a20[0]} {a20[1]}; 21 — {a21}.</p>"


def pick(rng, level, tags, ops, up, goals, piles=1, ks=(None,), kind20="two", control=False, used=set()):
    cands = [(g, k) for g in goals for k in ks]
    rng.shuffle(cands)
    for g, k in cands:
        if (tuple(ops), g, k) in used:
            continue
        pr = make(level, tags, ops, up, g, piles, k, kind20, control)
        if pr:
            used.add((tuple(ops), g, k))
            return pr
    raise RuntimeError((ops, goals))


def build_A(rng):
    two_m, three_m, down, two_small, mm = ("Прибавить и умножить", "Три вида хода", "Убрать и разделить", "Два наименьших значения",
                                           "Наименьшее и наибольшее")
    P = [
        pick(rng, 1, [two_m, two_small], [("+", 1), ("*", 2)], True, range(30, 140)),
        pick(rng, 1, [two_m, two_small], [("+", 1), ("*", 3)], True, range(30, 140)),
        pick(rng, 1, [two_m, two_small], [("+", 2), ("*", 2)], True, range(30, 140)),
        pick(rng, 1, [two_m, two_small], [("+", 1), ("*", 4)], True, range(30, 140)),
        pick(rng, 1, [two_m, two_small], [("+", 1), ("*", 2)], True, range(140, 260), control=True),
        pick(rng, 1, [two_m, two_small], [("+", 3), ("*", 2)], True, range(30, 140), control=True),
        pick(rng, 2, [three_m, two_small], [("+", 1), ("+", 4), ("*", 2)], True, range(40, 200)),
        pick(rng, 2, [three_m, two_small], [("+", 1), ("+", 3), ("*", 4)], True, range(40, 200)),
        pick(rng, 2, [three_m, two_small], [("+", 1), ("+", 4), ("*", 3)], True, range(40, 200)),
        pick(rng, 2, [three_m, two_small], [("+", 1), ("+", 2), ("*", 3)], True, range(40, 200)),
        pick(rng, 2, [three_m, two_small], [("+", 1), ("+", 3), ("*", 2)], True, range(40, 200), control=True),
        pick(rng, 2, [three_m, two_small], [("+", 2), ("+", 5), ("*", 2)], True, range(40, 200), control=True),
        pick(rng, 3, [down, two_small], [("-", 3), ("-", 5), ("//", 4)], False, range(10, 40)),
        pick(rng, 3, [down, mm], [("-", 2), ("//", 2)], False, range(10, 90), kind20="mm"),
        pick(rng, 3, [down, two_small], [("-", 3), ("-", 7), ("//", 3)], False, range(10, 40)),
        pick(rng, 3, [down, two_small], [("-", 2), ("-", 5), ("//", 3)], False, range(10, 40), control=True),
        pick(rng, 3, [down, mm], [("-", 3), ("//", 2)], False, range(10, 90), kind20="mm", control=True),
    ]
    return {"title": "Одна куча", "structure": {"Ходы": [two_m, three_m, down], "Задание 20": [two_small, mm]}, "problems": P}


def build_B(rng):
    plus2, other, down, two_small, mm = ("Прибавить один и удвоить", "Другие ходы", "Убрать и разделить", "Два наименьших значения",
                                         "Наименьшее и наибольшее")
    P = [
        pick(rng, 1, [plus2, two_small], [("+", 1), ("*", 2)], True, range(60, 240), 2, range(5, 30)),
        pick(rng, 1, [plus2, two_small], [("+", 1), ("*", 2)], True, range(60, 240), 2, range(5, 30)),
        pick(rng, 1, [plus2, two_small], [("+", 1), ("*", 2)], True, range(60, 240), 2, range(5, 30)),
        pick(rng, 1, [plus2, mm], [("+", 1), ("*", 2)], True, range(60, 240), 2, range(5, 30), kind20="mm"),
        pick(rng, 1, [plus2, two_small], [("+", 1), ("*", 2)], True, range(60, 240), 2, range(5, 30), control=True),
        pick(rng, 1, [plus2, mm], [("+", 1), ("*", 2)], True, range(60, 240), 2, range(5, 30), kind20="mm", control=True),
        pick(rng, 2, [other, two_small], [("+", 1), ("*", 3)], True, range(60, 200), 2, range(5, 25)),
        pick(rng, 2, [other, two_small], [("+", 2), ("*", 3)], True, range(40, 160), 2, range(3, 20)),
        pick(rng, 2, [other, two_small], [("+", 4), ("*", 2)], True, range(80, 200), 2, range(5, 25)),
        pick(rng, 2, [other, mm], [("+", 1), ("*", 3)], True, range(60, 200), 2, range(5, 25), kind20="mm"),
        pick(rng, 2, [other, two_small], [("+", 3), ("*", 2)], True, range(60, 200), 2, range(5, 25), control=True),
        pick(rng, 2, [other, mm], [("+", 2), ("*", 2)], True, range(60, 200), 2, range(5, 25), kind20="mm", control=True),
        pick(rng, 3, [down, mm], [("-", 2), ("//", 3)], False, range(30, 70), 2, range(8, 25), kind20="mm"),
        pick(rng, 3, [down, mm], [("-", 3), ("//", 3)], False, range(30, 70), 2, range(8, 25), kind20="mm"),
        pick(rng, 3, [down, mm], [("-", 1), ("//", 2)], False, range(30, 70), 2, range(8, 25), kind20="mm"),
        pick(rng, 3, [down, mm], [("-", 2), ("//", 2)], False, range(30, 70), 2, range(8, 25), kind20="mm", control=True),
        pick(rng, 3, [down, mm], [("-", 3), ("//", 4)], False, range(30, 70), 2, range(8, 25), kind20="mm", control=True),
    ]
    return {"title": "Две кучи", "structure": {"Ходы": [plus2, other, down], "Задание 20": [two_small, mm]}, "problems": P}


def generate(seed=1921):
    rng = random.Random(seed)
    return {"task": 19, "task_title": "Кучи камней", "variations": [build_A(rng), build_B(rng)]}


if __name__ == "__main__":
    s = generate()
    save(sys.argv[1], s)
    for v in s["variations"]:
        print("==", v["title"])
        for pr in v["problems"]:
            print(pr["level"], "К" if pr["control"] else " ", pr["answer"], pr["tags"])
