"""Задание 5: задачи обеих вариаций (этап 3, 12.11.2026).

Каждая задача — правило (ветка if/else над записью числа) и вопрос. Из них собираются текст условия
(с примером для двух N), эталонный код в стиле репетитора (n2 = bin(n)[2:] / своя функция f) и ответ.
Ответ считается дважды: запуском эталонного кода и независимым перебором по правилу check
на большом диапазоне N (так же проверяется, что диапазон в коде достаточен).
"""

import contextlib
import io
import json
import sys

DIG = "0123456789ABCDEF"
STEM = {2: "двоичн", 3: "троичн", 4: "четверичн", 5: "пятеричн", 6: "шестеричн", 7: "семеричн", 8: "восьмеричн",
        9: "девятеричн", 11: "одиннадцатеричн", 12: "двенадцатеричн", 13: "тринадцатеричн", 15: "пятнадцатеричн",
        16: "шестнадцатеричн"}
OP = {">": "большее", ">=": "не меньшее", "<": "меньшее", "<=": "не большее"}
BIG = 200000


def run(code):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        exec(code, {})
    return out.getvalue().split()


def to_base(n, b):
    s = ""
    while n:
        s = DIG[n % b] + s
        n //= b
    return s


def tb(v, b):
    assert v > 0, "дописывается перевод нуля"
    return to_base(v, b)


def dsum(s, b):
    return sum(int(c, b) for c in s)


def func(base):
    if base == 2:
        return []
    if base > 10:
        return ["def f(n, base):", "    digits = '0123456789ABCDEF'", "    s = ''", "    while n > 0:",
                "        s = digits[n % base] + s", "        n //= base", "    return s", "", ""]
    return ["def f(n, base):", "    s = ''", "    while n > 0:", "        s = str(n % base) + s",
            "        n //= base", "    return s", "", ""]


class Rule:
    """base; pre — строки кода до if (через {s}); branches — [(текст условия, код условия, текст действий, [код действий])];
    check(n, s) -> новая запись (s — запись N в системе base), независимо от кода."""

    def __init__(self, base, branches, check, pre=(), start=1):
        self.base, self.branches, self.check, self.pre, self.start = base, branches, check, list(pre), start
        bad = []
        for n in range(1, base ** 2):
            try:
                int(check(n, to_base(n, base)), base)
            except (IndexError, ValueError):
                bad.append(n)
        if bad:
            self.start = max(self.start, max(bad) + 1)

    def r(self, n):
        return int(self.check(n, to_base(n, self.base)), self.base)

    def body(self, v):
        lines = [x.format(s=v) for x in self.pre]
        (_, c1, _, a1), (_, _, _, a2) = self.branches
        lines.append(f"if {c1.format(s=v)}:")
        lines += ["    " + x.format(s=v) for x in a1]
        lines.append("else:")
        lines += ["    " + x.format(s=v) for x in a2]
        return lines

    def example(self):
        b = self.base
        picks = []
        for want in (0, 1):
            for n in range(max(4, self.start), 300):
                s = to_base(n, b)
                branch = 0 if self._branch(n) else 1
                if branch == want:
                    picks.append(n)
                    break
        parts = []
        for i, n in enumerate(picks):
            s = to_base(n, b)
            out = self.check(n, s)
            src = f"{n}<sub>10</sub> = {s}<sub>{b}</sub>"
            res = f"{out}<sub>{b}</sub> = {int(out, b)}<sub>10</sub>"
            parts.append(f"для исходного числа {src} результатом является число {res}" if i == 0
                         else f"для исходного числа {src} это число {res}")
        return "Например, " + ", а ".join(parts) + "."

    def _branch(self, n):
        v = "s"
        env = {"n": n, "s": to_base(n, self.base), "f": to_base}
        for line in self.pre:
            exec(line.format(s=v), env)
        return eval(self.branches[0][1].format(s=v), env)


def HEAD(rule):
    return f" &gt; {rule.start - 1}" if rule.start > 1 else ""


def text(rule, question):
    st = STEM[rule.base]
    (t1, _, d1, _), (t2, _, d2, _) = rule.branches
    lines = [f"На вход алгоритма подаётся натуральное число N{HEAD(rule)}. Алгоритм строит по нему новое число R следующим образом.",
             f"1. Строится {st}ая запись числа N.",
             "2. Далее эта запись обрабатывается по следующему правилу:",
             f"а) если {t1}, то {d1};", f"б) если {t2}, то {d2}.",
             f"Полученная таким образом запись является {st}ой записью искомого числа R.",
             "3. Результат переводится в десятичную систему и выводится на экран.",
             rule.example(), question]
    return "".join(f"<div>{x}</div>" for x in lines)


# ---------- вопросы: (текст, код (init, loop range, tail, after), перебор) ----------

def q_text(kind, *a):
    tail = " В ответе запишите это число в десятичной системе счисления."
    if kind in ("minN", "maxN"):
        op, x = a
        word = "минимальное" if kind == "minN" else "максимальное"
        return f"Укажите {word} число N, после обработки которого с помощью этого алгоритма получается число R, {OP[op]} {x}." + tail
    if kind in ("minR", "maxR"):
        op, x = a
        word = "минимальное" if kind == "minR" else "максимальное"
        return f"Укажите {word} число R, {OP[op]} {x}, которое может быть получено с помощью описанного алгоритма." + tail
    if kind in ("minR_N", "maxR_N"):
        op, k = a
        word = "минимальное" if kind == "minR_N" else "максимальное"
        cond = {">": "больше", ">=": "не меньше", "<": "меньше", "<=": "не больше"}[op]
        return f"Укажите {word} число R, которое может быть результатом работы данного алгоритма, при условии, что N {cond} {k}." + tail
    if kind == "N_minR":
        op, x = a
        return f"Укажите число N, после обработки которого с помощью этого алгоритма получается наименьшее значение R, {OP[op]} {x}." + tail
    if kind == "N_maxR":
        op, x = a
        return f"Укажите число N, после обработки которого с помощью этого алгоритма получается наибольшее значение R, {OP[op]} {x}." + tail
    if kind in ("N_close_max", "N_close_min"):
        (x,) = a
        word = "максимальное" if kind == "N_close_max" else "минимальное"
        return f"Укажите {word} число N, после обработки которого с помощью этого алгоритма получается число R, ближайшее к {x}." + tail
    if kind == "countN":
        lo, hi = a
        return f"Сколько существует чисел N, для которых результат работы алгоритма принадлежит отрезку [{lo}; {hi}]?"
    if kind == "countR":
        (x,) = a
        return f"Укажите количество различных чисел R, меньших {x}, которые могут быть получены с помощью этого алгоритма."
    if kind == "propN":
        k, m = a
        return f"Укажите наименьшее число N, большее {k}, после обработки которого с помощью этого алгоритма получается число R, кратное {m}." + tail
    raise ValueError(kind)


def cmp(op):
    return {">": lambda r, x: r > x, ">=": lambda r, x: r >= x, "<": lambda r, x: r < x, "<=": lambda r, x: r <= x}[op]


def brute(rule, kind, *a):
    if kind in ("minR_N", "maxR_N"):
        op, k = a
        ns = [n for n in range(rule.start, BIG) if cmp(op)(n, k)]
        assert op in ("<", "<=") or kind == "minR_N", "максимум при ограничении снизу не существует"
        rs = [rule.r(n) for n in ns]
        return (min if kind == "minR_N" else max)(rs)
    if kind == "propN":
        k, m = a
        return next(n for n in range(max(k + 1, rule.start), BIG) if rule.r(n) % m == 0)
    rs = [(n, rule.r(n)) for n in range(rule.start, BIG)]
    if kind == "minN":
        op, x = a
        return next(n for n, r in rs if cmp(op)(r, x))
    if kind == "maxN":
        op, x = a
        return max(n for n, r in rs if cmp(op)(r, x))
    if kind == "minR":
        op, x = a
        return min(r for n, r in rs if cmp(op)(r, x))
    if kind == "maxR":
        op, x = a
        return max(r for n, r in rs if cmp(op)(r, x))
    if kind in ("N_minR", "N_maxR"):
        op, x = a
        good = [(r, n) for n, r in rs if cmp(op)(r, x)]
        best = (min if kind == "N_minR" else max)(r for r, n in good)
        ns = [n for r, n in good if r == best]
        assert len(ns) == 1, ("неоднозначно", ns)
        return ns[0]
    if kind in ("N_close_max", "N_close_min"):
        (x,) = a
        d = min(abs(r - x) for n, r in rs)
        ns = [n for n, r in rs if abs(r - x) == d]
        return max(ns) if kind == "N_close_max" else min(ns)
    if kind == "countN":
        lo, hi = a
        return sum(lo <= r <= hi for n, r in rs)
    if kind == "countR":
        (x,) = a
        return len({r for n, r in rs if r < x})
    raise ValueError(kind)


def code(rule, kind, a, top):
    b = rule.base
    v = f"n{b}"
    conv = f"{v} = bin(n)[2:]" if b == 2 else f"{v} = f(n, {b})"
    st = rule.start
    init, rng, tail, after = [], f"range({st}, {top})", [], []
    if kind in ("minN", "maxN"):
        op, x = a
        if kind == "maxN":
            rng = f"range({top}, {st - 1}, -1)"
        tail = [f"if r {op} {x}:", "    print(n)", "    break"]
    elif kind in ("minR", "maxR"):
        op, x = a
        m = "min" if kind == "minR" else "max"
        init = ["min_r = 10**10"] if m == "min" else ["max_r = 0"]
        tail = [f"if r {op} {x}:", f"    {m}_r = {m}({m}_r, r)"]
        after = [f"print({m}_r)"]
    elif kind in ("minR_N", "maxR_N"):
        op, k = a
        m = "min" if kind == "minR_N" else "max"
        rng = {"<": f"range({st}, {k})", "<=": f"range({st}, {k + 1})", ">": f"range({max(k + 1, st)}, {top})", ">=": f"range({max(k, st)}, {top})"}[op]
        init = ["min_r = 10**10"] if m == "min" else ["max_r = 0"]
        tail = [f"{m}_r = {m}({m}_r, r)"]
        after = [f"print({m}_r)"]
    elif kind in ("N_minR", "N_maxR"):
        op, x = a
        if kind == "N_minR":
            init = ["min_r = 10**10", "best_n = 0"]
            tail = [f"if r {op} {x} and r < min_r:", "    min_r = r", "    best_n = n"]
        else:
            init = ["max_r = 0", "best_n = 0"]
            tail = [f"if r {op} {x} and r > max_r:", "    max_r = r", "    best_n = n"]
        after = ["print(best_n)"]
    elif kind in ("N_close_max", "N_close_min"):
        (x,) = a
        init = ["min_d = 10**10", "best_n = 0"]
        sign = "<=" if kind == "N_close_max" else "<"
        tail = [f"d = abs(r - {x})", f"if d {sign} min_d:", "    min_d = d", "    best_n = n"]
        after = ["print(best_n)"]
    elif kind == "countN":
        lo, hi = a
        init = ["k = 0"]
        tail = [f"if {lo} <= r <= {hi}:", "    k += 1"]
        after = ["print(k)"]
    elif kind == "countR":
        (x,) = a
        init = ["rs = set()"]
        tail = [f"if r < {x}:", "    rs.add(r)"]
        after = ["print(len(rs))"]
    elif kind == "propN":
        k, m = a
        rng = f"range({max(k + 1, st)}, {top})"
        tail = [f"if r % {m} == 0:", "    print(n)", "    break"]
    lines = func(b) + init + [f"for n in {rng}:", "    " + conv]
    lines += ["    " + x for x in rule.body(v)]
    lines += [f"    r = int({v}, {b})"] + ["    " + x for x in tail] + ([""] if after else []) + after
    return "\n".join(lines)


def solve(rule, kind, *a):
    ans = brute(rule, kind, *a)
    for top in (1000, 10000, 100000):
        got = run(code(rule, kind, a, top))
        if got == [str(ans)]:
            return ans, code(rule, kind, a, top)
    raise AssertionError((kind, a, ans, got))


def A(rule, kind, *a, text_=None):
    """Попытка: условие, ответ, код."""
    ans, c = solve(rule, kind, *a)
    return {"text": text_ or text(rule, q_text(kind, *a)), "answer": [ans], "code": [c]}


def T(text_, answer, code_=None):
    return {"text": text_, "answer": [answer], "code": [code_] if code_ else []}


def KEEP(answer, code_=None, text_=None):
    out = {"keep": True, "answer": [answer]}
    if code_ is not None:
        out["code"] = [code_] if code_ else []
    if text_ is not None:
        out["text"] = text_
    return out


def KEEP_A(rule, kind, *a, text_=None):
    """Попытка с сайта: текст репетитора (или исправленный text_), ответ и код пересчитаны."""
    ans, c = solve(rule, kind, *a)
    out = {"keep": True, "answer": [ans], "code": [c]}
    if text_ is not None:
        out["text"] = text_
    if rule.start > 1:
        out["head"] = HEAD(rule)
    return out


def P(level, tags, attempts, pid=None, control=False):
    return {"level": level, "tags": tags, "attempts": attempts, "pid": pid, "control": control}


def br(t, c, d, a):
    return (t, c, d, a if isinstance(a, list) else [a])


# ================= условия =================

BIN_INT, MANUAL, OWN_F = "bin и int", "Перевод чисел вручную", "Своя функция перевода"
REM, SUMD, ONES, LEN = "Остаток от деления N", "Сумма цифр записи", "Единиц больше, чем нулей", "Количество разрядов"
CNT, CMPC, EDGE_D = "Количество цифр", "Сравнить количества цифр", "Первая или последняя цифра записи"
EDGES, DUP, REPL = "Дописать по краям", "Дублировать крайние цифры", "Заменить крайние разряды"
VAL2, VALB = "Дописать значение в двоичной системе", "Дописать значение в недвоичной системе"
MID, MOVE, ALL, TAKE = "Изменить середину записи", "Перенести разряд на другой край", "Заменить цифры во всей записи", "Взять цифру из записи"
QN, QR, QRN, QNR = "Мин / макс N по ограничению R", "Мин / макс R с ограничением", "Мин / макс R по ограничению N", "N при котором мин / макс R"
QCN, QCR, QP = "Количество N с заданным R", "Количество различных R", "R с заданным свойством"
LET1, LET2 = "Цифры-буквы в переводе", "Цифры-буквы в проверках"

ANSWER_T = [QN, QR, QRN, QNR, QCN, QCR, QP]
STRUCTURE = {
    "a": {"Базовая теория": [BIN_INT, MANUAL], "Что проверять в if": [REM, SUMD, ONES, LEN],
          "Что делать с записью": [EDGES, DUP, REPL, VAL2, MID, MOVE], "Что нужно в ответе": ANSWER_T},
    "b": {"Базовая теория": [OWN_F, MANUAL], "Что проверять в if": [REM, SUMD, LEN, CNT, CMPC, EDGE_D],
          "Что делать с записью": [EDGES, DUP, REPL, VALB, MID, MOVE, ALL, TAKE], "Что нужно в ответе": ANSWER_T,
          "Основание больше 10": [LET1, LET2]},
}

EVEN = ("число N чётное", "n % 2 == 0", "число N нечётное")


def even(d1, a1, d2, a2, base=2, pre=(), check=None):
    return Rule(base, [br(EVEN[0], EVEN[1], d1, a1), br(EVEN[2], "", d2, a2)], check, pre)


def div(k, d1, a1, d2, a2, base=2, check=None, pre=()):
    return Rule(base, [br(f"число N делится на {k}", f"n % {k} == 0", d1, a1),
                       br(f"число N на {k} не делится", "", d2, a2)], check, pre)


# ================= ВАРИАЦИЯ а =================

def var_a():
    P_ = []
    # ---------- уровень 1 ----------
    P_.append(P(1, [BIN_INT], [
        KEEP(3),
        T("<b>Тест:</b><br>Что выведет программа?<pre>n = 13\nprint(bin(n), bin(n)[2:])</pre>"
          "1) 1101 1101<br>2) 0b1101 1101<br>3) 0b1101 01<br>4) 1101 0b1101", 2, "n = 13\nprint(bin(n), bin(n)[2:])"),
    ], pid=150))
    P_.append(P(1, [BIN_INT], [
        KEEP(4),
        T("<b>Тест:</b><br>Что выведет программа?<pre>s = '1011'\nprint(int(s, 2), int(s))</pre>"
          "1) 11 11<br>2) 1011 11<br>3) 11 1011<br>4) Ошибка", 3, "s = '1011'\nprint(int(s, 2), int(s))"),
    ], pid=153))
    P_.append(P(1, [BIN_INT], [
        KEEP(3),
        T("<b>Тест:</b><br>Переменная s хранит двоичную запись числа: s = '101'. Какая строка кода допишет к ней справа «01»?<br>"
          "1) s = s + 01<br>2) s = s + '01'<br>3) s = '01' + s<br>4) s = s * '01'", 2, "s = '101'\ns = s + '01'\nprint(s)"),
    ], pid=154))
    P_.append(P(1, [MANUAL], [
        KEEP(1859, "n = 417\nn2 = bin(n)[2:]\nn2 = '1' + n2 + '1'\nr = int(n2, 2)\nprint(r)"),
        T("Алгоритм переводит число 45 в двоичную систему, дописывает к двоичной записи справа 10 и затем переводит "
          "полученную запись обратно в десятичную систему.<br>Чему равен результат работы алгоритма?",
          int(bin(45)[2:] + "10", 2), "n = 45\nn2 = bin(n)[2:]\nn2 = n2 + '10'\nr = int(n2, 2)\nprint(r)"),
    ], pid=155))
    P_.append(P(1, [MANUAL], [
        T("Переведите число 37 в двоичную систему счисления. В ответе запишите двоичную запись числа.", 100101,
          "print(bin(37)[2:])"),
        T("Число 110110<sub>2</sub> записано в двоичной системе счисления. Переведите его в десятичную систему.", 54,
          "print(int('110110', 2))"),
    ]))
    r156 = Rule(2, [br("", "True", "", ["{s} = '1' + {s} + '1'"]), br("", "", "", ["{s} = {s}"])], lambda n, s: "1" + s + "1")
    r156b = Rule(2, [br("", "True", "", ["{s} = '11' + {s}"]), br("", "", "", ["{s} = {s}"])], lambda n, s: "11" + s)
    P_.append(P(1, [EDGES, QN], [
        KEEP(*solve_plain(r156, "minN", ">", 100)),
        T("На вход алгоритма подаётся натуральное число N. Алгоритм строит по нему новое число R следующим образом.<br>"
          "1. Строится двоичная запись числа N.<br>2. К этой записи слева дописывается 11.<br>"
          "3. Результат переводится в десятичную систему и выводится на экран.<br>"
          "Например, для исходного числа 5<sub>10</sub> = 101<sub>2</sub> результатом является число 11101<sub>2</sub> = 29<sub>10</sub>.<br>"
          "Укажите минимальное число N, после обработки которого с помощью этого алгоритма получается число R, большее 200. "
          "В ответе запишите это число в десятичной системе счисления.",
          *solve_plain(r156b, "minN", ">", 200)),
    ], pid=156))
    P_.append(P(1, [REM, EDGES, QN], [
        KEEP_A(even("к двоичной записи числа слева дописывается 11", "{s} = '11' + {s}",
                    "к двоичной записи числа слева дописывается 10", "{s} = '10' + {s}",
                    check=lambda n, s: ("11" if n % 2 == 0 else "10") + s), "minN", ">", 120),
        A(div(3, "к этой записи справа дописывается 11", "{s} = {s} + '11'",
              "к этой записи слева дописывается 1, а справа 0", "{s} = '1' + {s} + '0'",
              check=lambda n, s: s + "11" if n % 3 == 0 else "1" + s + "0"), "minN", ">=", 150),
    ], pid=157))
    P_.append(P(1, [REM, EDGES, QN], [
        A(even("к этой записи справа дописывается 01", "{s} = {s} + '01'",
               "к этой записи слева дописывается 1, а справа 1", "{s} = '1' + {s} + '1'",
               check=lambda n, s: s + "01" if n % 2 == 0 else "1" + s + "1"), "maxN", "<", 90),
        A(div(3, "к этой записи слева дописывается 10", "{s} = '10' + {s}",
              "к этой записи справа дописывается 00", "{s} = {s} + '00'",
              check=lambda n, s: "10" + s if n % 3 == 0 else s + "00"), "maxN", "<=", 150),
    ]))
    P_.append(P(1, [REM, EDGES, QN], [
        KEEP_A(even("к этой записи справа и слева дописывается по две единицы", "{s} = '11' + {s} + '11'",
                    "к этой записи справа дописываются сначала два нуля, затем единица", "{s} = {s} + '001'",
                    check=lambda n, s: "11" + s + "11" if n % 2 == 0 else s + "001"), "maxN", "<=", 100),
        A(even("к этой записи слева дописывается 1, а справа 0", "{s} = '1' + {s} + '0'",
               "к этой записи справа дописывается 11", "{s} = {s} + '11'",
               check=lambda n, s: "1" + s + "0" if n % 2 == 0 else s + "11"), "maxN", "<", 120),
    ], pid=160, control=True))
    P_.append(P(1, [REM, EDGES, QN], [
        A(div(4, "к этой записи слева дописывается 11", "{s} = '11' + {s}",
              "к этой записи слева дописывается 1, а справа 01", "{s} = '1' + {s} + '01'",
              check=lambda n, s: "11" + s if n % 4 == 0 else "1" + s + "01"), "minN", ">", 300),
        A(div(3, "к этой записи справа дописывается 101", "{s} = {s} + '101'",
              "к этой записи слева дописывается 11", "{s} = '11' + {s}",
              check=lambda n, s: s + "101" if n % 3 == 0 else "11" + s), "minN", ">=", 250),
    ], control=True))

    # ---------- уровень 2 ----------
    sum_par = ("сумма цифр в двоичной записи числа чётная", "{s}.count('1') % 2 == 0", "сумма цифр в двоичной записи числа нечётная")

    def by_sum(d1, a1, d2, a2, check, k=2):
        if k == 2:
            return Rule(2, [br(sum_par[0], sum_par[1], d1, a1), br(sum_par[2], "", d2, a2)], check)
        return Rule(2, [br(f"сумма цифр в двоичной записи числа делится на {k}", f"{{s}}.count('1') % {k} == 0", d1, a1),
                        br(f"сумма цифр в двоичной записи числа на {k} не делится", "", d2, a2)], check)

    P_.append(P(2, [SUMD, EDGES, QN], [
        KEEP_A(by_sum("в конец дописываются два нуля, а в начало (слева) дописывается единица", "{s} = '1' + {s} + '00'",
                      "в конец и в начало дописывается единица", "{s} = '1' + {s} + '1'",
                      lambda n, s: "1" + s + ("00" if s.count("1") % 2 == 0 else "1")), "minN", ">=", 100),
        A(by_sum("к этой записи справа дописывается 10", "{s} = {s} + '10'",
                 "к этой записи слева дописывается 11", "{s} = '11' + {s}",
                 lambda n, s: s + "10" if s.count("1") % 2 == 0 else "11" + s), "minN", ">", 170),
    ], pid=158))
    P_.append(P(2, [SUMD, EDGES, QN], [
        KEEP_A(by_sum("в конец дописывается сначала единица, затем ноль, а в начало (слева) дописывается две единицы", "{s} = '11' + {s} + '10'",
                      "в конец дописывается два нуля", "{s} = {s} + '00'",
                      lambda n, s: "11" + s + "10" if s.count("1") % 2 == 0 else s + "00"), "minN", ">=", 100),
        A(by_sum("к этой записи справа дописывается 1", "{s} = {s} + '1'",
                 "к этой записи слева дописывается 10, а справа 0", "{s} = '10' + {s} + '0'",
                 lambda n, s: s + "1" if s.count("1") % 3 == 0 else "10" + s + "0", k=3), "maxN", "<", 140),
    ], pid=159))
    P_.append(P(2, [REM, EDGES, QR], [
        KEEP_A(even("к этой записи справа и слева дописываются по две единицы", "{s} = '11' + {s} + '11'",
                    "в конец двоичной записи (справа) дописывается ноль, а в начало (слева) дописывается единица", "{s} = '1' + {s} + '0'",
                    check=lambda n, s: "11" + s + "11" if n % 2 == 0 else "1" + s + "0"), "minR", ">", 101),
        A(even("к этой записи справа и слева дописываются по две единицы", "{s} = '11' + {s} + '11'",
               "в конец двоичной записи (справа) дописываются два нуля, а в начало (слева) дописывается единица", "{s} = '1' + {s} + '00'",
               check=lambda n, s: "11" + s + "11" if n % 2 == 0 else "1" + s + "00"), "maxR", "<=", 113),
    ], pid=151))
    P_.append(P(2, [SUMD, EDGES, QR], [
        KEEP_A(Rule(2, [br("сумма цифр в двоичной записи числа нечётная", "{s}.count('1') % 2 != 0",
                           "к этой записи слева дописывается 10", "{s} = '10' + {s}"),
                        br("сумма цифр в двоичной записи числа чётная", "", "к этой записи слева дописывается 1, а справа дописывается 00",
                           "{s} = '1' + {s} + '00'")],
                    lambda n, s: "10" + s if s.count("1") % 2 else "1" + s + "00"), "maxR", "<=", 134),
        A(by_sum("к этой записи справа дописывается 11", "{s} = {s} + '11'",
                 "к этой записи слева дописывается 1, а справа 0", "{s} = '1' + {s} + '0'",
                 lambda n, s: s + "11" if s.count("1") % 2 == 0 else "1" + s + "0"), "minR", ">", 75),
    ], pid=161))
    P_.append(P(2, [REM, EDGES, QRN], [
        A(even("к двоичной записи числа слева дописывается 10", "{s} = '10' + {s}",
               "к двоичной записи числа слева дописывается 1 и справа дописывается 01", "{s} = '1' + {s} + '01'",
               check=lambda n, s: "10" + s if n % 2 == 0 else "1" + s + "01"), "maxR_N", "<=", 14),
        A(div(3, "к этой записи справа дописывается 11", "{s} = {s} + '11'",
              "к этой записи слева дописывается 10", "{s} = '10' + {s}",
              check=lambda n, s: s + "11" if n % 3 == 0 else "10" + s), "maxR_N", "<", 20),
    ]))
    P_.append(P(2, [REM, DUP, EDGES, QN], [
        A(even("к этой записи справа дописываются две её последние цифры", "{s} = {s} + {s}[-2:]",
               "к этой записи слева и справа дописывается 1", "{s} = '1' + {s} + '1'",
               check=lambda n, s: s + s[-2:] if n % 2 == 0 else "1" + s + "1"), "minN", ">", 100),
        A(div(3, "к этой записи справа дописываются три её первые цифры", "{s} = {s} + {s}[:3]",
              "к этой записи справа дописывается 01", "{s} = {s} + '01'",
              check=lambda n, s: s + s[:3] if n % 3 == 0 else s + "01"), "minN", ">=", 200),
    ]))
    P_.append(P(2, [REM, VAL2, EDGES, QN], [
        A(div(3, "к этой записи слева дописывается 1, а справа 0", "{s} = '1' + {s} + '0'",
              "остаток от деления на 3 умножается на 3, переводится в двоичную запись и дописывается в конец числа",
              "{s} = {s} + bin(n % 3 * 3)[2:]",
              check=lambda n, s: "1" + s + "0" if n % 3 == 0 else s + tb(n % 3 * 3, 2)), "maxN", "<", 100),
        A(div(4, "к этой записи справа дописывается 11", "{s} = {s} + '11'",
              "остаток от деления на 4 умножается на 2, переводится в двоичную запись и дописывается в конец числа",
              "{s} = {s} + bin(n % 4 * 2)[2:]",
              check=lambda n, s: s + "11" if n % 4 == 0 else s + tb(n % 4 * 2, 2)), "minN", ">", 150),
    ]))
    P_.append(P(2, [REM, REPL, EDGES, QN], [
        KEEP_A(Rule(2, [br("число чётное", "n % 2 == 0", "два левых разряда заменяются на 10, а справа дописывается 0", "{s} = '10' + {s}[2:] + '0'"),
                        br("число нечётное", "", "два правых разряда заменяются на 10, а слева дописывается 1", "{s} = '1' + {s}[:-2] + '10'")],
                    lambda n, s: "10" + s[2:] + "0" if n % 2 == 0 else "1" + s[:-2] + "10"), "maxN", "<", 200),
        A(div(3, "два левых разряда заменяются на 11", "{s} = '11' + {s}[2:]",
              "правый разряд заменяется на 0, а слева дописывается 1", "{s} = '1' + {s}[:-1] + '0'",
              check=lambda n, s: "11" + s[2:] if n % 3 == 0 else "1" + s[:-1] + "0"), "minN", ">=", 300),
    ], pid=162))
    P_.append(P(2, [SUMD, DUP, QR], [
        KEEP_A(by_sum("в этой записи дублируются последние две цифры", "{s} = {s} + {s}[-2:]",
                      "в этой записи дублируются первые две цифры", "{s} = {s}[:2] + {s}",
                      lambda n, s: s + s[-2:] if s.count("1") % 3 == 0 else s[:2] + s, k=3), "minR", ">", 140,
               text_=None),
        A(by_sum("в этой записи дублируется последняя цифра", "{s} = {s} + {s}[-1]",
                 "в этой записи дублируются первые три цифры", "{s} = {s}[:3] + {s}",
                 lambda n, s: s + s[-1] if s.count("1") % 2 == 0 else s[:3] + s), "maxR", "<", 250),
    ], pid=163))
    P_.append(P(2, [SUMD, REPL, EDGES, QNR], [
        A(Rule(2, [br(sum_par[0], sum_par[1], "к этой записи справа дописывается 0, а затем два левых разряда заменяются на 10",
                      ["{s} = {s} + '0'", "{s} = '10' + {s}[2:]"]),
                   br(sum_par[2], "", "к этой записи справа дописывается 1, а затем два левых разряда заменяются на 11",
                      ["{s} = {s} + '1'", "{s} = '11' + {s}[2:]"])],
               lambda n, s: ("10" + (s + "0")[2:]) if s.count("1") % 2 == 0 else ("11" + (s + "1")[2:])), "N_minR", ">", 49),
        A(Rule(2, [br(sum_par[0], sum_par[1], "к этой записи справа дописывается 1, а затем два левых разряда заменяются на 11",
                      ["{s} = {s} + '1'", "{s} = '11' + {s}[2:]"]),
                   br(sum_par[2], "", "к этой записи справа дописывается 0, а затем левый разряд заменяется на 10",
                      ["{s} = {s} + '0'", "{s} = '10' + {s}[1:]"])],
               lambda n, s: ("11" + (s + "1")[2:]) if s.count("1") % 2 == 0 else ("10" + (s + "0")[1:])), "N_minR", ">", 90),
    ]))
    P_.append(P(2, [SUMD, REPL, QR], [
        KEEP_A(Rule(2, [br("сумма цифр нечётная", "{s}.count('1') % 2 != 0", "два левых разряда заменяются на 11, а правый разряд заменяется на 0",
                           "{s} = '11' + {s}[2:-1] + '0'"),
                        br("сумма цифр чётная", "", "два правых разряда заменяются на 01, а слева дописывается 1", "{s} = '1' + {s}[:-2] + '01'")],
                    lambda n, s: "11" + s[2:-1] + "0" if s.count("1") % 2 else "1" + s[:-2] + "01"), "maxR", "<", 210),
        A(Rule(2, [br("сумма цифр чётная", "{s}.count('1') % 2 == 0", "два правых разряда заменяются на 10", "{s} = {s}[:-2] + '10'"),
                   br("сумма цифр нечётная", "", "два левых разряда заменяются на 11, а справа дописывается 0", "{s} = '11' + {s}[2:] + '0'")],
               lambda n, s: s[:-2] + "10" if s.count("1") % 2 == 0 else "11" + s[2:] + "0"), "minR", ">", 300),
    ], pid=165, control=True))
    P_.append(P(2, [SUMD, DUP, VAL2, QNR], [
        KEEP_A(by_sum("к этой записи дописываются три последние двоичные цифры", "{s} = {s} + {s}[-3:]",
                      "остаток от деления суммы цифр на 3 умножается на 3, переводится в двоичную запись и дописывается в конец числа",
                      "{s} = {s} + bin({s}.count('1') % 3 * 3)[2:]",
                      lambda n, s: s + s[-3:] if s.count("1") % 3 == 0 else s + tb(s.count("1") % 3 * 3, 2), k=3),
               "N_close_max", 239),
        A(by_sum("к этой записи дописываются две последние двоичные цифры", "{s} = {s} + {s}[-2:]",
                 "остаток от деления суммы цифр на 3 умножается на 2, переводится в двоичную запись и дописывается в конец числа",
                 "{s} = {s} + bin({s}.count('1') % 3 * 2)[2:]",
                 lambda n, s: s + s[-2:] if s.count("1") % 3 == 0 else s + tb(s.count("1") % 3 * 2, 2), k=3), "N_close_min", 300),
    ], pid=164, control=True))
    P_.append(P(2, [REM, DUP, VAL2, QN], [
        A(div(3, "к этой записи дописываются три последние двоичные цифры", "{s} = {s} + {s}[-3:]",
              "остаток от деления умножается на 3, переводится в двоичную запись и дописывается в конец числа",
              "{s} = {s} + bin(n % 3 * 3)[2:]",
              check=lambda n, s: s + s[-3:] if n % 3 == 0 else s + tb(n % 3 * 3, 2)), "minN", ">=", 210),
        A(div(4, "к этой записи дописываются две последние двоичные цифры", "{s} = {s} + {s}[-2:]",
              "остаток от деления умножается на 5, переводится в двоичную запись и дописывается в конец числа",
              "{s} = {s} + bin(n % 4 * 5)[2:]",
              check=lambda n, s: s + s[-2:] if n % 4 == 0 else s + tb(n % 4 * 5, 2)), "maxN", "<", 260),
    ], control=True))

    # ---------- уровень 3 ----------
    ones = ("в двоичной записи числа единиц больше, чем нулей", "{s}.count('1') > {s}.count('0')",
            "в двоичной записи числа единиц не больше, чем нулей")
    P_.append(P(3, [ONES, EDGES, QN], [
        A(Rule(2, [br(ones[0], ones[1], "к этой записи справа дописывается 0", "{s} = {s} + '0'"),
                   br(ones[2], "", "к этой записи слева дописывается 11", "{s} = '11' + {s}")],
               lambda n, s: s + "0" if s.count("1") > s.count("0") else "11" + s), "minN", ">", 120),
        A(Rule(2, [br(ones[0], ones[1], "к этой записи слева дописывается 1, а справа 00", "{s} = '1' + {s} + '00'"),
                   br(ones[2], "", "к этой записи справа дописывается 11", "{s} = {s} + '11'")],
               lambda n, s: "1" + s + "00" if s.count("1") > s.count("0") else s + "11"), "maxR", "<", 200),
    ]))
    lenodd = ("количество разрядов в двоичной записи числа нечётно", "len({s}) % 2 != 0", "количество разрядов в двоичной записи числа чётно")
    P_.append(P(3, [LEN, MOVE, EDGES, VAL2, QNR], [
        KEEP_A(Rule(2, [br(lenodd[0], lenodd[1], "правый и левый разряд меняются местами, затем справа дописывается 10",
                           ["{s} = {s}[-1] + {s}[1:-1] + {s}[0]", "{s} = {s} + '10'"]),
                        br(lenodd[2], "", "в конец дописывается остаток от деления числа на 4, переведенный в двоичную систему",
                           "{s} = {s} + bin(n % 4)[2:]")],
                    lambda n, s: (s[-1] + s[1:-1] + s[0] + "10") if len(s) % 2 else s + bin(n % 4)[2:]), "N_close_min", 297),
        A(Rule(2, [br(lenodd[0], lenodd[1], "старший разряд дописывается в конец записи, а младший — в начало",
                      "{s} = {s}[-1] + {s} + {s}[0]"),
                   br(lenodd[2], "", "к этой записи справа дописывается 01", "{s} = {s} + '01'")],
               lambda n, s: s[-1] + s + s[0] if len(s) % 2 else s + "01"), "N_close_max", 400),
    ], pid=166))
    P_.append(P(3, [LEN, MID, MOVE, REPL, QNR], [
        KEEP_A(Rule(2, [br(lenodd[0], lenodd[1], "из записи удаляется центральный разряд, затем правый и левый разряд меняются местами",
                           ["l = len({s})", "{s} = {s}[:l // 2] + {s}[l // 2 + 1:]", "{s} = {s}[-1] + {s}[1:-1] + {s}[0]"]),
                        br(lenodd[2], "", "в центр записи дописывается остаток от деления суммы цифр на два, а затем правый разряд заменяется на остаток от деления числа на два",
                           ["l = len({s})", "{s} = {s}[:l // 2] + str({s}.count('1') % 2) + {s}[l // 2:]", "{s} = {s}[:-1] + str(n % 2)"])],
                    _r152), "N_close_min", 320),
        A(Rule(2, [br(lenodd[0], lenodd[1], "из записи удаляется центральный разряд, затем справа дописывается 1",
                      ["l = len({s})", "{s} = {s}[:l // 2] + {s}[l // 2 + 1:] + '1'"]),
                   br(lenodd[2], "", "правый и левый разряд меняются местами, затем в центр записи дописывается 00",
                      ["{s} = {s}[-1] + {s}[1:-1] + {s}[0]", "l = len({s})", "{s} = {s}[:l // 2] + '00' + {s}[l // 2:]"])],
               _r152b), "N_close_min", 500),
    ], pid=152))
    P_.append(P(3, [QCN, REM, EDGES], [
        A(even("к этой записи справа дописывается 1", "{s} = {s} + '1'",
               "к этой записи слева дописывается 10", "{s} = '10' + {s}",
               check=lambda n, s: s + "1" if n % 2 == 0 else "10" + s), "countN", 100, 200),
        A(by_sum("к этой записи слева дописывается 1, а справа 0", "{s} = '1' + {s} + '0'",
                 "к этой записи справа дописывается 11", "{s} = {s} + '11'",
                 lambda n, s: "1" + s + "0" if s.count("1") % 2 == 0 else s + "11"), "countN", 150, 300),
    ]))
    P_.append(P(3, [QCR, SUMD, REPL], [
        A(by_sum("два левых разряда заменяются на 10", "{s} = '10' + {s}[2:]",
                 "два правых разряда заменяются на 11", "{s} = {s}[:-2] + '11'",
                 lambda n, s: "10" + s[2:] if s.count("1") % 2 == 0 else s[:-2] + "11"), "countR", 100),
        A(even("левый разряд заменяется на 11", "{s} = '11' + {s}[1:]",
               "два правых разряда заменяются на 0", "{s} = {s}[:-2] + '0'",
               check=lambda n, s: "11" + s[1:] if n % 2 == 0 else s[:-2] + "0"), "countR", 150),
    ]))
    P_.append(P(3, [QP, REM, VAL2], [
        A(div(3, "к этой записи справа дописывается 1", "{s} = {s} + '1'",
              "остаток от деления на 3 умножается на 2, переводится в двоичную запись и дописывается в конец числа",
              "{s} = {s} + bin(n % 3 * 2)[2:]",
              check=lambda n, s: s + "1" if n % 3 == 0 else s + tb(n % 3 * 2, 2)), "propN", 50, 4),
        A(even("к этой записи слева дописывается 1, а справа 1", "{s} = '1' + {s} + '1'",
               "остаток от деления на 4 умножается на 2, переводится в двоичную запись и дописывается в конец числа",
               "{s} = {s} + bin(n % 4 * 2)[2:]",
               check=lambda n, s: "1" + s + "1" if n % 2 == 0 else s + tb(n % 4 * 2, 2)), "propN", 70, 6),
    ]))
    P_.append(P(3, [LEN, MID, MOVE, REPL, QN], [
        KEEP_A(Rule(2, [br("количество разрядов в двоичной записи числа чётно", "len({s}) % 2 == 0",
                           "в центр записи дописывается 1, затем правый и левый разряд меняются местами",
                           ["l = len({s})", "{s} = {s}[:l // 2] + '1' + {s}[l // 2:]", "{s} = {s}[-1] + {s}[1:-1] + {s}[0]"]),
                        br("количество разрядов в двоичной записи числа нечётно", "",
                           "центральный разряд удаляется, а на его место дописывается 0, затем младший разряд заменяется на 1",
                           ["l = len({s})", "{s} = {s}[:l // 2] + '0' + {s}[l // 2 + 1:]", "{s} = {s}[:-1] + '1'"])],
                    _r167), "minN", ">=", 425,
               text_=_fix(155)),
        A(Rule(2, [br("количество разрядов в двоичной записи числа чётно", "len({s}) % 2 == 0",
                      "в центр записи дописывается 0, затем левый разряд заменяется на 11",
                      ["l = len({s})", "{s} = {s}[:l // 2] + '0' + {s}[l // 2:]", "{s} = '11' + {s}[1:]"]),
                   br("количество разрядов в двоичной записи числа нечётно", "",
                      "центральный разряд удаляется, затем правый и левый разряд меняются местами",
                      ["l = len({s})", "{s} = {s}[:l // 2] + {s}[l // 2 + 1:]", "{s} = {s}[-1] + {s}[1:-1] + {s}[0]"])],
               _r167b), "minN", ">", 300),
    ], pid=167, control=True))
    P_.append(P(3, [LEN, MID, REPL, QRN], [
        KEEP_A(Rule(2, [br(lenodd[0], lenodd[1], "центральный разряд дублируется, затем младший разряд заменяется на 0",
                           ["l = len({s})", "{s} = {s}[:l // 2] + {s}[l // 2] + {s}[l // 2:]", "{s} = {s}[:-1] + '0'"]),
                        br(lenodd[2], "", "два центральных разряда удаляются, затем эти два разряда дописываются слева и справа к записи",
                           ["l = len({s})", "c = {s}[l // 2 - 1:l // 2 + 1]", "{s} = c + {s}[:l // 2 - 1] + {s}[l // 2 + 1:] + c"])],
                    _r184), "minR_N", ">=", 10),
        A(Rule(2, [br(lenodd[0], lenodd[1], "центральный разряд удаляется, затем справа дописывается 10",
                      ["l = len({s})", "{s} = {s}[:l // 2] + {s}[l // 2 + 1:] + '10'"]),
                   br(lenodd[2], "", "в центр записи дописывается 11, затем левый разряд заменяется на 10",
                      ["l = len({s})", "{s} = {s}[:l // 2] + '11' + {s}[l // 2:]", "{s} = '10' + {s}[1:]"])],
               lambda n, s: (s[:len(s) // 2] + s[len(s) // 2 + 1:] + "10") if len(s) % 2 else "10" + (s[:len(s) // 2] + "11" + s[len(s) // 2:])[1:]),
          "maxR_N", "<=", 30),
    ], pid=184, control=True))
    return P_


def solve_plain(rule, kind, *a):
    """Задача без ветвления: ответ и код без if."""
    ans = brute(rule, kind, *a)
    for top in (1000, 10000):
        lines = [f"for n in range(1, {top}):" if kind == "minN" else f"for n in range({top}, 0, -1):",
                 "    n2 = bin(n)[2:]", "    " + rule.branches[0][3][0].format(s="n2"), "    r = int(n2, 2)",
                 f"    if r {a[0]} {a[1]}:", "        print(n)", "        break"]
        c = "\n".join(lines)
        if run(c) == [str(ans)]:
            return ans, c
    raise AssertionError


def _mid(s):
    return len(s) // 2


def _r152(n, s):
    l = len(s)
    if l % 2:
        s = s[:l // 2] + s[l // 2 + 1:]
        return s[-1] + s[1:-1] + s[0]
    s = s[:l // 2] + str(s.count("1") % 2) + s[l // 2:]
    return s[:-1] + str(n % 2)


def _r152b(n, s):
    l = len(s)
    if l % 2:
        return s[:l // 2] + s[l // 2 + 1:] + "1"
    s = s[-1] + s[1:-1] + s[0]
    l = len(s)
    return s[:l // 2] + "00" + s[l // 2:]


def _r167(n, s):
    l = len(s)
    if l % 2 == 0:
        s = s[:l // 2] + "1" + s[l // 2:]
        return s[-1] + s[1:-1] + s[0]
    s = s[:l // 2] + "0" + s[l // 2 + 1:]
    return s[:-1] + "1"


def _r167b(n, s):
    l = len(s)
    if l % 2 == 0:
        s = s[:l // 2] + "0" + s[l // 2:]
        return "11" + s[1:]
    s = s[:l // 2] + s[l // 2 + 1:]
    return s[-1] + s[1:-1] + s[0]


def _r184(n, s):
    l = len(s)
    if l % 2:
        s = s[:l // 2] + s[l // 2] + s[l // 2:]
        return s[:-1] + "0"
    c = s[l // 2 - 1:l // 2 + 1]
    return c + s[:l // 2 - 1] + s[l // 2 + 1:] + c


ORIG = {}


def _fix(aid_or_pid):
    """Исправленный текст репетитора (подставляется из дампа)."""
    return ("FIX", aid_or_pid)


# ================= ВАРИАЦИЯ б =================

def nb(b, t1, c1, d1, a1, t2, d2, a2, check, pre=()):
    return Rule(b, [br(t1, c1, d1, a1), br(t2, "", d2, a2)], check, pre)


def sm_rule(b, k, d1, a1, d2, a2, check):
    st = STEM[b]
    return nb(b, f"сумма цифр в {st}ой записи числа делится на {k}" if k != 2 else f"сумма цифр в {st}ой записи числа чётная",
              f"sm % {k} == 0", d1, a1,
              f"сумма цифр в {st}ой записи числа на {k} не делится" if k != 2 else f"сумма цифр в {st}ой записи числа нечётная",
              d2, a2, check, pre=["sm = sum(int(x) for x in {s})"])


def var_b():
    P_ = []
    # ---------- уровень 1 ----------
    P_.append(P(1, [OWN_F], [
        KEEP(3),
        T("<b>Тест:</b><br>Что выведет программа?<pre>def f(n, base):\n    s = ''\n    while n > 0:\n        s = str(n % base) + s\n"
          "        n //= base\n    return s\n\nprint(f(23, 4))</pre>1) 113<br>2) 311<br>3) 23<br>4) 1011",
          113, "def f(n, base):\n    s = ''\n    while n > 0:\n        s = str(n % base) + s\n        n //= base\n    return s\n\nprint(f(23, 4))"),
    ], pid=169))
    P_.append(P(1, [OWN_F], [
        T("<b>Тест:</b><br>В функции перевода числа n в систему счисления с основанием base пропущена строка:<pre>def f(n, base):\n    s = ''\n"
          "    while n > 0:\n        ...\n        n //= base\n    return s</pre>Какая строка должна стоять на месте пропуска?<br>"
          "1) s = s + str(n % base)<br>2) s = str(n % base) + s<br>3) s = str(n // base) + s<br>4) s = str(n) + s", 2),
        T("<b>Тест:</b><br>Что выведет программа?<pre>def f(n, base):\n    s = ''\n    while n > 0:\n        s = s + str(n % base)\n"
          "        n //= base\n    return s\n\nprint(f(11, 3))</pre>1) 102<br>2) 201<br>3) 11<br>4) 012", 2,
          "def f(n, base):\n    s = ''\n    while n > 0:\n        s = s + str(n % base)\n        n //= base\n    return s\n\nprint(f(11, 3))"),
    ]))
    P_.append(P(1, [MANUAL], [
        KEEP(7435),
        T("Алгоритм переводит число 100 в пятеричную систему, дописывает к пятеричной записи 4 справа и затем переводит "
          "полученную запись обратно в десятичную систему.<br>Чему равен результат работы алгоритма?",
          int(to_base(100, 5) + "4", 5),
          "def f(n, base):\n    s = ''\n    while n > 0:\n        s = str(n % base) + s\n        n //= base\n    return s\n\n"
          "n5 = f(100, 5)\nn5 = n5 + '4'\nprint(int(n5, 5))"),
    ], pid=173))
    P_.append(P(1, [MANUAL], [
        T("Переведите число 47 в троичную систему счисления. В ответе запишите троичную запись числа.", int(to_base(47, 3)),
          "def f(n, base):\n    s = ''\n    while n > 0:\n        s = str(n % base) + s\n        n //= base\n    return s\n\nprint(f(47, 3))"),
        T("Число 1234<sub>5</sub> записано в пятеричной системе счисления. Переведите его в десятичную систему.", int("1234", 5),
          "print(int('1234', 5))"),
    ]))
    P_.append(P(1, [REM, EDGES, QN], [
        KEEP_A(nb(4, "число чётное", "n % 2 == 0", "к четверичной записи числа слева дописывается 31", "{s} = '31' + {s}",
                  "число нечётное", "к четверичной записи числа справа дописывается 20", "{s} = {s} + '20'",
                  lambda n, s: "31" + s if n % 2 == 0 else s + "20"), "minN", ">", 212, text_=_fix(161)),
        A(nb(5, "число N чётное", "n % 2 == 0", "к пятеричной записи числа слева дописывается 4", "{s} = '4' + {s}",
             "число N нечётное", "к пятеричной записи числа справа дописывается 13", "{s} = {s} + '13'",
             lambda n, s: "4" + s if n % 2 == 0 else s + "13"), "minN", ">=", 300),
    ], pid=174))
    P_.append(P(1, [REM, EDGES, QN], [
        KEEP_A(nb(3, "число кратно 4", "n % 4 == 0", "в начало дописывается 2", "{s} = '2' + {s}",
                  "число не кратно 4", "в начало дописывается 1, а в конец дописывается 2", "{s} = '1' + {s} + '2'",
                  lambda n, s: "2" + s if n % 4 == 0 else "1" + s + "2"), "minN", ">=", 219, text_=_fix(163)),
        A(nb(6, "число N делится на 3", "n % 3 == 0", "к этой записи справа дописывается 5", "{s} = {s} + '5'",
             "число N на 3 не делится", "к этой записи слева дописывается 2, а справа 1", "{s} = '2' + {s} + '1'",
             lambda n, s: s + "5" if n % 3 == 0 else "2" + s + "1"), "maxN", "<", 400),
    ], pid=176))
    P_.append(P(1, [REM, EDGES, QN], [
        A(nb(3, "число N делится на 3", "n % 3 == 0", "слева к нему приписывается «1», а справа «02»", "{s} = '1' + {s} + '02'",
             "число N на 3 не делится", "слева к нему приписывается «2», а справа «0»", "{s} = '2' + {s} + '0'",
             lambda n, s: "1" + s + "02" if n % 3 == 0 else "2" + s + "0"), "maxN", "<", 199),
        A(nb(7, "число N чётное", "n % 2 == 0", "к этой записи справа дописывается 66", "{s} = {s} + '66'",
             "число N нечётное", "к этой записи слева дописывается 3", "{s} = '3' + {s}",
             lambda n, s: s + "66" if n % 2 == 0 else "3" + s), "minN", ">", 500),
    ], control=True))
    P_.append(P(1, [REM, EDGES, QN], [
        A(nb(8, "число N делится на 4", "n % 4 == 0", "к этой записи слева дописывается 7", "{s} = '7' + {s}",
             "число N на 4 не делится", "к этой записи справа дописывается 15", "{s} = {s} + '15'",
             lambda n, s: "7" + s if n % 4 == 0 else s + "15"), "minN", ">=", 600),
        A(nb(9, "число N нечётное", "n % 2 != 0", "к этой записи слева дописывается 1, а справа 8", "{s} = '1' + {s} + '8'",
             "число N чётное", "к этой записи справа дописывается 40", "{s} = {s} + '40'",
             lambda n, s: "1" + s + "8" if n % 2 else s + "40"), "maxN", "<=", 700),
    ], control=True))

    # ---------- уровень 2 ----------
    P_.append(P(2, [SUMD], [
        KEEP(23),
        T("<b>Тест:</b><br>Четверичная запись числа сохранена в строке s. Что выведет программа?<pre>s = '1323'\nprint(sum(int(x) for x in s), s.count('3'))</pre>"
          "1) 9 2<br>2) 1323 2<br>3) 9 6<br>4) Ошибка", 1, "s = '1323'\nprint(sum(int(x) for x in s), s.count('3'))"),
    ], pid=172))
    P_.append(P(2, [SUMD, EDGES, QN], [
        KEEP_A(sm_rule(7, 2, "в конец дописывается 4, а в начало (слева) дописывается 5", "{s} = '5' + {s} + '4'",
                       "в конец и в начало дописывается тройка", "{s} = '3' + {s} + '3'",
                       lambda n, s: "5" + s + "4" if dsum(s, 7) % 2 == 0 else "3" + s + "3"), "maxN", "<=", 415, text_=_fix(162)),
        A(sm_rule(5, 3, "к этой записи справа дописывается 2", "{s} = {s} + '2'",
                  "к этой записи слева дописывается 1, а справа 0", "{s} = '1' + {s} + '0'",
                  lambda n, s: s + "2" if dsum(s, 5) % 3 == 0 else "1" + s + "0"), "minN", ">", 250),
    ], pid=175))
    P_.append(P(2, [SUMD, EDGES, QR], [
        KEEP_A(sm_rule(9, 2, "в конец дописывается 8, а в начало (слева) дописывается 2", "{s} = '2' + {s} + '8'",
                       "в конец и в начало дописывается двойка", "{s} = '2' + {s} + '2'",
                       lambda n, s: "2" + s + ("8" if dsum(s, 9) % 2 == 0 else "2")), "minR", ">=", 168, text_=_fix(164)),
        A(sm_rule(3, 2, "к этой записи слева дописывается 1, а справа 2", "{s} = '1' + {s} + '2'",
                  "к этой записи слева дописывается 2, а справа 0", "{s} = '2' + {s} + '0'",
                  lambda n, s: "1" + s + "2" if dsum(s, 3) % 2 == 0 else "2" + s + "0"), "maxR", "<", 150),
    ], pid=177))
    P_.append(P(2, [REM, EDGES, QRN], [
        A(nb(6, "число N чётное", "n % 2 == 0", "к этой записи справа дописывается 5", "{s} = {s} + '5'",
             "число N нечётное", "к этой записи слева дописывается 4, а справа 1", "{s} = '4' + {s} + '1'",
             lambda n, s: s + "5" if n % 2 == 0 else "4" + s + "1"), "maxR_N", "<=", 20),
        A(nb(4, "число N делится на 3", "n % 3 == 0", "к этой записи слева дописывается 3", "{s} = '3' + {s}",
             "число N на 3 не делится", "к этой записи справа дописывается 21", "{s} = {s} + '21'",
             lambda n, s: "3" + s if n % 3 == 0 else s + "21"), "maxR_N", "<", 15),
    ]))
    P_.append(P(2, [REM, DUP, VALB, QR], [
        A(nb(3, "число N делится на 3", "n % 3 == 0", "к этой записи дописываются две последние троичные цифры", "{s} = {s} + {s}[-2:]",
             "число N на 3 не делится", "остаток от деления умножается на 5, переводится в троичную запись и дописывается в конец числа",
             "{s} = {s} + f(n % 3 * 5, 3)", lambda n, s: s + s[-2:] if n % 3 == 0 else s + tb(n % 3 * 5, 3)), "minR", ">", 160),
        A(nb(4, "число N делится на 4", "n % 4 == 0", "к этой записи дописываются две первые четверичные цифры", "{s} = {s} + {s}[:2]",
             "число N на 4 не делится", "остаток от деления умножается на 3, переводится в четверичную запись и дописывается в конец числа",
             "{s} = {s} + f(n % 4 * 3, 4)", lambda n, s: s + s[:2] if n % 4 == 0 else s + tb(n % 4 * 3, 4)), "maxR", "<", 300),
    ]))
    P_.append(P(2, [REM, EDGES, VALB, QR], [
        KEEP_A(nb(8, "число N делится на 3", "n % 3 == 0", "слева к нему приписывается «2», а справа «1»", "{s} = '2' + {s} + '1'",
                  "число N не делится на 3", "остаток от деления на 3 умножается на 10, переводится в восьмеричную систему и дописывается в начало числа",
                  "{s} = f(n % 3 * 10, 8) + {s}",
                  lambda n, s: "2" + s + "1" if n % 3 == 0 else tb(n % 3 * 10, 8) + s), "minR", ">", 210),
        A(nb(5, "число N делится на 3", "n % 3 == 0", "слева к нему приписывается «3»", "{s} = '3' + {s}",
             "число N не делится на 3", "остаток от деления на 3 умножается на 7, переводится в пятеричную систему и дописывается в конец числа",
             "{s} = {s} + f(n % 3 * 7, 5)", lambda n, s: "3" + s if n % 3 == 0 else s + tb(n % 3 * 7, 5)), "minR", ">=", 400),
    ], pid=178))
    P_.append(P(2, [REM, DUP, REPL, QN], [
        KEEP_A(nb(4, "число кратно 4", "n % 4 == 0", "дублируются два старших разряда", "{s} = {s}[:2] + {s}",
                  "число не кратно 4", "в конец числа (справа) дописываются два младших разряда, а старший разряд заменяется на остаток от деления числа на 4",
                  "{s} = str(n % 4) + {s}[1:] + {s}[-2:]",
                  lambda n, s: s[:2] + s if n % 4 == 0 else str(n % 4) + s[1:] + s[-2:]), "minN", ">=", 290, text_=_fix(167)),
        A(nb(6, "число N чётное", "n % 2 == 0", "дублируется старший разряд", "{s} = {s}[0] + {s}",
             "число N нечётное", "два младших разряда заменяются на 50", "{s} = {s}[:-2] + '50'",
             lambda n, s: s[0] + s if n % 2 == 0 else s[:-2] + "50"), "maxN", "<", 500),
    ], pid=180))
    P_.append(P(2, [SUMD, REPL, EDGES, QR], [
        KEEP_A(sm_rule(5, 3, "два левых разряда заменяются на 14, а справа дописывается 3", "{s} = '14' + {s}[2:] + '3'",
                       "два правых разряда заменяются на 42, а слева дописывается 2", "{s} = '2' + {s}[:-2] + '42'",
                       lambda n, s: "14" + s[2:] + "3" if dsum(s, 5) % 3 == 0 else "2" + s[:-2] + "42"), "maxR", "<=", 314,
               text_=_fix(157)),
        A(sm_rule(7, 2, "два левых разряда заменяются на 61", "{s} = '61' + {s}[2:]",
                  "правый разряд заменяется на 0, а слева дописывается 3", "{s} = '3' + {s}[:-1] + '0'",
                  lambda n, s: "61" + s[2:] if dsum(s, 7) % 2 == 0 else "3" + s[:-1] + "0"), "minR", ">", 500),
    ], pid=170))
    P_.append(P(2, [SUMD, REPL, DUP, VALB, QNR], [
        KEEP_A(sm_rule(9, 9, "два левых разряда заменяются на 30, а справа дублируется последняя цифра", "{s} = '30' + {s}[2:] + {s}[-1]",
                       "два правых разряда заменяются остатком от деления суммы цифр на 9, умноженным на 10 и переведённым в девятеричную систему",
                       "{s} = {s}[:-2] + f(sm % 9 * 10, 9)",
                       lambda n, s: "30" + s[2:] + s[-1] if dsum(s, 9) % 9 == 0 else s[:-2] + tb(dsum(s, 9) % 9 * 10, 9)),
               "N_close_max", 274, text_=_fix(166)),
        A(sm_rule(5, 4, "два левых разряда заменяются на 20, а справа дублируется последняя цифра", "{s} = '20' + {s}[2:] + {s}[-1]",
                  "остаток от деления суммы цифр на 4 умножается на 3, переводится в пятеричную систему и дописывается в конец числа",
                  "{s} = {s} + f(sm % 4 * 3, 5)",
                  lambda n, s: "20" + s[2:] + s[-1] if dsum(s, 5) % 4 == 0 else s + tb(dsum(s, 5) % 4 * 3, 5)), "N_close_min", 350),
    ], pid=179, control=True))
    P_.append(P(2, [REM, DUP, REPL, VALB, QNR], [
        KEEP_A(nb(3, "число кратно трем", "n % 3 == 0", "в конец троичной записи (справа) дописывается старший разряд, а затем левый разряд заменяется на 1",
                  "{s} = '1' + {s}[1:] + {s}[0]",
                  "число не кратно трем", "в начало троичной записи (слева) дописывается остаток от деления, а затем последний разряд заменяется на остаток от деления суммы цифр числа на 3",
                  "{s} = str(n % 3) + {s}[:-1] + str(sm % 3)",
                  lambda n, s: "1" + s[1:] + s[0] if n % 3 == 0 else str(n % 3) + s[:-1] + str(dsum(s, 3) % 3),
                  pre=["sm = sum(int(x) for x in {s})"]), "N_close_max", 317),
        A(nb(4, "число N делится на 3", "n % 3 == 0", "в конец записи дублируется старший разряд, а затем левый разряд заменяется на 2",
             "{s} = '2' + {s}[1:] + {s}[0]",
             "число N на 3 не делится", "остаток от деления на 3 умножается на 5, переводится в четверичную запись и дописывается в конец числа",
             "{s} = {s} + f(n % 3 * 5, 4)",
             lambda n, s: "2" + s[1:] + s[0] if n % 3 == 0 else s + tb(n % 3 * 5, 4)), "N_close_min", 230),
    ], pid=182, control=True))
    P_.append(P(2, [SUMD, REPL, VALB, QN], [
        KEEP_A(sm_rule(6, 3, "два правых разряда заменяются на 41, а слева дописывается 5", "{s} = '5' + {s}[:-2] + '41'",
                       "два левых разряда заменяются на 34, а справа дописывается остаток от деления суммы цифр на 3, умноженный на 4 и переведённый в шестеричную систему",
                       "{s} = '34' + {s}[2:] + f(sm % 3 * 4, 6)",
                       lambda n, s: "5" + s[:-2] + "41" if dsum(s, 6) % 3 == 0 else "34" + s[2:] + tb(dsum(s, 6) % 3 * 4, 6)),
               "maxN", "<=", 205, text_=_fix(168)),
        A(sm_rule(8, 3, "два левых разряда заменяются на 7, а справа дописывается 1", "{s} = '7' + {s}[2:] + '1'",
                  "остаток от деления суммы цифр на 3 умножается на 4, переводится в восьмеричную систему и дописывается в конец числа",
                  "{s} = {s} + f(sm % 3 * 4, 8)",
                  lambda n, s: "7" + s[2:] + "1" if dsum(s, 8) % 3 == 0 else s + tb(dsum(s, 8) % 3 * 4, 8)), "minN", ">", 700),
    ], pid=181, control=True))

    # ---------- уровень 3 ----------
    P_.append(P(3, [LEN, MOVE, SUMD, VALB, QNR], [
        KEEP_A(nb(6, "количество разрядов в шестеричной записи числа нечётно", "len({s}) % 2 != 0",
                  "в конец дописывается старший разряд, а в начало младший разряд", "{s} = {s}[-1] + {s} + {s}[0]",
                  "количество разрядов в шестеричной записи числа чётно", "в конец дописывается сумма цифр шестеричной записи, переведенная в шестеричную систему",
                  ["sm = sum(int(x) for x in {s})", "{s} = {s} + f(sm, 6)"],
                  lambda n, s: s[-1] + s + s[0] if len(s) % 2 else s + tb(dsum(s, 6), 6)), "N_close_max", 843, text_=_fix(158)),
        A(nb(16, "количество разрядов в шестнадцатеричной записи числа чётно", "len({s}) % 2 == 0",
             "в конец дописывается старший разряд, а в начало младший разряд", "{s} = {s}[-1] + {s} + {s}[0]",
             "количество разрядов в шестнадцатеричной записи числа нечётно", "в конец дописывается A", "{s} = {s} + 'A'",
             lambda n, s: s[-1] + s + s[0] if len(s) % 2 == 0 else s + "A"), "N_close_min", 3000),
    ], pid=171))
    P_.append(P(3, [CNT, EDGES, QN], [
        A(nb(7, "количество троек в семеричной записи числа чётно", "{s}.count('3') % 2 == 0",
             "к этой записи справа дописывается 6", "{s} = {s} + '6'",
             "количество троек в семеричной записи числа нечётно", "к этой записи слева дописывается 2", "{s} = '2' + {s}",
             lambda n, s: s + "6" if s.count("3") % 2 == 0 else "2" + s), "minN", ">", 400),
        A(nb(9, "суммарное количество цифр 2 и 5 в девятеричной записи числа чётно", "({s}.count('2') + {s}.count('5')) % 2 == 0",
             "к этой записи справа дописывается 1", "{s} = {s} + '1'",
             "суммарное количество цифр 2 и 5 в девятеричной записи числа нечётно", "к этой записи слева дописывается 8, а справа 0",
             "{s} = '8' + {s} + '0'",
             lambda n, s: s + "1" if (s.count("2") + s.count("5")) % 2 == 0 else "8" + s + "0"), "maxN", "<", 900),
    ]))
    P_.append(P(3, [CNT, LET1, LET2, EDGES, QN], [
        A(nb(12, "количество чётных цифр в двенадцатеричной записи числа чётно", "sum(int(x, 12) % 2 == 0 for x in {s}) % 2 == 0",
             "к этой записи справа дописывается B", "{s} = {s} + 'B'",
             "количество чётных цифр в двенадцатеричной записи числа нечётно", "к этой записи слева дописывается A", "{s} = 'A' + {s}",
             lambda n, s: s + "B" if sum(int(c, 12) % 2 == 0 for c in s) % 2 == 0 else "A" + s), "minN", ">", 1500),
        A(nb(16, "количество цифр, кратных 3, в шестнадцатеричной записи числа больше 1", "sum(int(x, 16) % 3 == 0 for x in {s}) > 1",
             "к этой записи справа дописывается F", "{s} = {s} + 'F'",
             "количество цифр, кратных 3, в шестнадцатеричной записи числа не больше 1", "к этой записи слева дописывается C",
             "{s} = 'C' + {s}",
             lambda n, s: s + "F" if sum(int(c, 16) % 3 == 0 for c in s) > 1 else "C" + s), "minN", ">=", 3000),
    ]))
    P_.append(P(3, [CMPC, LET2, EDGES, QR], [
        A(nb(8, "количество чётных цифр в восьмеричной записи числа больше, чем нечётных", "sum(int(x) % 2 == 0 for x in {s}) > sum(int(x) % 2 != 0 for x in {s})",
             "к этой записи справа дописывается 7", "{s} = {s} + '7'",
             "количество чётных цифр не больше, чем нечётных", "к этой записи слева дописывается 4", "{s} = '4' + {s}",
             lambda n, s: s + "7" if sum(int(c) % 2 == 0 for c in s) > sum(int(c) % 2 for c in s) else "4" + s), "minR", ">", 1000),
        A(nb(13, "количество цифр больше 9 в тринадцатеричной записи числа не меньше, чем цифр от 0 до 9", "sum(int(x, 13) > 9 for x in {s}) >= sum(int(x, 13) <= 9 for x in {s})",
             "к этой записи справа дописывается 1", "{s} = {s} + '1'",
             "цифр больше 9 меньше, чем цифр от 0 до 9", "к этой записи слева дописывается C", "{s} = 'C' + {s}",
             lambda n, s: s + "1" if sum(int(c, 13) > 9 for c in s) >= sum(int(c, 13) <= 9 for c in s) else "C" + s), "maxR", "<", 4000),
    ]))
    P_.append(P(3, [EDGE_D, LET1, EDGES, QN], [
        A(nb(16, "шестнадцатеричная запись числа оканчивается чётной цифрой", "int({s}[-1], 16) % 2 == 0",
             "к этой записи слева дописывается E", "{s} = 'E' + {s}",
             "шестнадцатеричная запись числа оканчивается нечётной цифрой", "к этой записи справа дописывается 1D", "{s} = {s} + '1D'",
             lambda n, s: "E" + s if int(s[-1], 16) % 2 == 0 else s + "1D"), "minN", ">", 2000),
        A(nb(11, "одиннадцатеричная запись числа начинается на A", "{s}[0] == 'A'",
             "к этой записи справа дописывается 5", "{s} = {s} + '5'",
             "одиннадцатеричная запись числа начинается не на A", "к этой записи слева дописывается A", "{s} = 'A' + {s}",
             lambda n, s: s + "5" if s[0] == "A" else "A" + s), "maxN", "<", 1500),
    ]))
    P_.append(P(3, [ALL, EDGE_D, REPL, QN], [
        A(nb(5, "пятеричная запись числа оканчивается на 0", "{s}[-1] == '0'",
             "все цифры 2 в записи меняются на 4", "{s} = {s}.replace('2', '4')",
             "пятеричная запись числа оканчивается не на 0", "к записи справа приписывается 3, а первый разряд полученной записи заменяется на 1",
             "{s} = '1' + ({s} + '3')[1:]",
             lambda n, s: s.replace("2", "4") if s[-1] == "0" else "1" + (s + "3")[1:]), "minN", ">", 300),
        A(nb(7, "семеричная запись числа оканчивается на 2", "{s}[-1] == '2'",
             "все тройки в записи меняются на единицы, а все единицы — на тройки",
             ["{s} = {s}.replace('3', 'x')", "{s} = {s}.replace('1', '3')", "{s} = {s}.replace('x', '1')"],
             "семеричная запись числа оканчивается не на 2", "к записи справа приписывается 36, а первый разряд полученной записи заменяется на 1",
             "{s} = '1' + ({s} + '36')[1:]",
             lambda n, s: "".join({"3": "1", "1": "3"}.get(c, c) for c in s) if s[-1] == "2" else "1" + (s + "36")[1:]), "minN", ">", 1000),
    ]))
    P_.append(P(3, [ALL, SUMD, DUP, VALB, QN], [
        KEEP_A(sm_rule(9, 5, "все цифры 1 в записи заменяются на цифру 3, затем справа дописывается младший разряд",
                       ["{s} = {s}.replace('1', '3')", "{s} = {s} + {s}[-1]"],
                       "в конец дописывается остаток от деления суммы цифр на 5, умноженный на 4 и переведённый в девятеричную систему",
                       "{s} = {s} + f(sm % 5 * 4, 9)",
                       lambda n, s: (s.replace("1", "3") + s.replace("1", "3")[-1]) if dsum(s, 9) % 5 == 0 else s + tb(dsum(s, 9) % 5 * 4, 9)),
               "maxN", "<", 999, text_=_fix(173)),
        A(sm_rule(6, 3, "все цифры 2 в записи меняются на 5, а все 5 — на 2",
                  ["{s} = {s}.replace('2', 'x')", "{s} = {s}.replace('5', '2')", "{s} = {s}.replace('x', '5')"],
                  "в конец дописывается остаток от деления суммы цифр на 3, умноженный на 5 и переведённый в шестеричную систему",
                  "{s} = {s} + f(sm % 3 * 5, 6)",
                  lambda n, s: "".join({"2": "5", "5": "2"}.get(c, c) for c in s) if dsum(s, 6) % 3 == 0 else s + tb(dsum(s, 6) % 3 * 5, 6)),
          "maxN", "<", 2000),
    ], pid=186))
    P_.append(P(3, [LEN, MID, TAKE, DUP, QRN], [
        KEEP_A(nb(8, "количество разрядов в восьмеричной записи числа чётно", "len({s}) % 2 == 0",
                  "в центр записи дописывается наибольшая цифра записи, затем младший разряд дублируется",
                  ["l = len({s})", "{s} = {s}[:l // 2] + max({s}) + {s}[l // 2:]", "{s} = {s} + {s}[-1]"],
                  "количество разрядов в восьмеричной записи числа нечётно", "центральный разряд дописывается слева и справа",
                  ["l = len({s})", "{s} = {s}[l // 2] + {s} + {s}[l // 2]"],
                  lambda n, s: ((s[:len(s) // 2] + max(s) + s[len(s) // 2:]) + s[-1]) if len(s) % 2 == 0 else s[len(s) // 2] + s + s[len(s) // 2]),
               "maxR_N", "<", 60),
        A(nb(16, "количество разрядов в шестнадцатеричной записи числа нечётно", "len({s}) % 2 != 0",
             "центральный разряд заменяется на наименьшую цифру записи", ["l = len({s})", "{s} = {s}[:l // 2] + min({s}) + {s}[l // 2 + 1:]"],
             "количество разрядов в шестнадцатеричной записи числа чётно", "в центр записи дописывается наибольшая цифра записи",
             ["l = len({s})", "{s} = {s}[:l // 2] + max({s}) + {s}[l // 2:]"],
             lambda n, s: (s[:len(s) // 2] + min(s) + s[len(s) // 2 + 1:]) if len(s) % 2 else s[:len(s) // 2] + max(s) + s[len(s) // 2:]),
          "maxR_N", "<", 300),
    ], pid=185))
    P_.append(P(3, [QCN, LET1, REM, EDGES], [
        A(nb(16, "число N делится на 3", "n % 3 == 0", "к этой записи справа дописывается F", "{s} = {s} + 'F'",
             "число N на 3 не делится", "к этой записи слева дописывается 1, а справа A", "{s} = '1' + {s} + 'A'",
             lambda n, s: s + "F" if n % 3 == 0 else "1" + s + "A"), "countN", 1000, 3000),
        A(nb(12, "число N чётное", "n % 2 == 0", "к этой записи справа дописывается B", "{s} = {s} + 'B'",
             "число N нечётное", "к этой записи слева дописывается A", "{s} = 'A' + {s}",
             lambda n, s: s + "B" if n % 2 == 0 else "A" + s), "countN", 500, 1500),
    ]))
    P_.append(P(3, [QCR, LET2, SUMD, REPL], [
        A(nb(16, "сумма цифр шестнадцатеричной записи числа чётная", "sum(int(x, 16) for x in {s}) % 2 == 0",
             "два левых разряда заменяются на 1F", "{s} = '1F' + {s}[2:]",
             "сумма цифр шестнадцатеричной записи числа нечётная", "правый разряд заменяется на A", "{s} = {s}[:-1] + 'A'",
             lambda n, s: "1F" + s[2:] if dsum(s, 16) % 2 == 0 else s[:-1] + "A"), "countR", 1000),
        A(nb(12, "сумма цифр двенадцатеричной записи числа делится на 3", "sum(int(x, 12) for x in {s}) % 3 == 0",
             "правый разряд заменяется на B", "{s} = {s}[:-1] + 'B'",
             "сумма цифр двенадцатеричной записи числа на 3 не делится", "левый разряд заменяется на A", "{s} = 'A' + {s}[1:]",
             lambda n, s: s[:-1] + "B" if dsum(s, 12) % 3 == 0 else "A" + s[1:]), "countR", 1200),
    ]))
    P_.append(P(3, [QP, LET1, SUMD, EDGES], [
        A(nb(16, "сумма цифр шестнадцатеричной записи числа чётная", "sum(int(x, 16) for x in {s}) % 2 == 0",
             "к этой записи справа дописывается E", "{s} = {s} + 'E'",
             "сумма цифр нечётная", "к этой записи справа дописывается 9", "{s} = {s} + '9'",
             lambda n, s: s + ("E" if dsum(s, 16) % 2 == 0 else "9")), "propN", 100, 7),
        A(nb(13, "число N делится на 4", "n % 4 == 0", "к этой записи слева дописывается C", "{s} = 'C' + {s}",
             "число N на 4 не делится", "к этой записи справа дописывается 3", "{s} = {s} + '3'",
             lambda n, s: "C" + s if n % 4 == 0 else s + "3"), "propN", 200, 9),
    ]))
    P_.append(P(3, [LEN, MID, TAKE, CNT, SUMD, VALB, QNR], [
        KEEP_A(nb(6, "количество разрядов в шестеричной записи числа чётно", "len({s}) % 2 == 0",
                  "два центральных разряда заменяются на максимальную и минимальную цифру в записи соответственно, затем старший разряд дописывается слева",
                  ["l = len({s})", "{s} = {s}[:l // 2 - 1] + max({s}) + min({s}) + {s}[l // 2 + 1:]", "{s} = {s}[0] + {s}"],
                  "количество разрядов в шестеричной записи числа нечётно",
                  "центральный разряд заменяется на количество цифр, с числовым значением большим 3, содержащихся в записи, переведенное в шестеричную систему, затем в конец дописывается сумма цифр шестеричной записи, переведенная в шестеричную систему",
                  ["l = len({s})", "sm = sum(int(x) for x in {s})", "k = sum(x > '3' for x in {s})",
                   "{s} = {s}[:l // 2] + f(k, 6) + {s}[l // 2 + 1:] + f(sm, 6)"],
                  _r174), "N_close_min", 438, text_=_fix(174)),
        A(nb(16, "количество разрядов в шестнадцатеричной записи числа чётно", "len({s}) % 2 == 0",
             "между двумя центральными разрядами вставляется наибольшая цифра записи, затем справа дописывается 1",
             ["l = len({s})", "{s} = {s}[:l // 2] + max({s}) + {s}[l // 2:] + '1'"],
             "количество разрядов в шестнадцатеричной записи числа нечётно",
             "центральный разряд удаляется, затем в конец дописывается количество цифр, больших 9, переведённое в шестнадцатеричную систему, или 0, если таких цифр нет",
             ["l = len({s})", "k = sum(int(x, 16) > 9 for x in {s})", "{s} = {s}[:l // 2] + {s}[l // 2 + 1:] + (f(k, 16) if k > 0 else '0')"],
             _r174b), "N_close_max", 5000),
    ], pid=187, control=True))
    P_.append(P(3, [LET1, LET2, SUMD, MOVE, QR], [
        A(nb(16, "сумма цифр шестнадцатеричной записи числа делится на 3", "sum(int(x, 16) for x in {s}) % 3 == 0",
             "первая и последняя цифры меняются местами, затем справа дописывается B", "{s} = {s}[-1] + {s}[1:-1] + {s}[0] + 'B'",
             "сумма цифр на 3 не делится", "к этой записи слева дописывается наибольшая цифра записи", "{s} = max({s}) + {s}",
             lambda n, s: (s[-1] + s[1:-1] + s[0] + "B") if dsum(s, 16) % 3 == 0 else max(s, key=lambda c: int(c, 16)) + s), "minR", ">", 5000),
        A(nb(12, "сумма цифр двенадцатеричной записи числа чётная", "sum(int(x, 12) for x in {s}) % 2 == 0",
             "старший разряд дописывается в конец записи", "{s} = {s} + {s}[0]",
             "сумма цифр нечётная", "первая и последняя цифры меняются местами, затем слева дописывается B", "{s} = 'B' + {s}[-1] + {s}[1:-1] + {s}[0]",
             lambda n, s: s + s[0] if dsum(s, 12) % 2 == 0 else "B" + s[-1] + s[1:-1] + s[0]), "maxR", "<", 3000),
    ], control=True))
    return P_


def _r174(n, s):
    l = len(s)
    if l % 2 == 0:
        s = s[:l // 2 - 1] + max(s) + min(s) + s[l // 2 + 1:]
        return s[0] + s
    k = sum(c > "3" for c in s)
    sm = dsum(s, 6)
    return s[:l // 2] + to_base(k, 6) + s[l // 2 + 1:] + to_base(sm, 6)


def _r174b(n, s):
    l = len(s)
    if l % 2 == 0:
        return s[:l // 2] + max(s) + s[l // 2:] + "1"
    k = sum(int(c, 16) > 9 for c in s)
    return s[:l // 2] + s[l // 2 + 1:] + (to_base(k, 16) if k else "0")


def apply_fixes(var, orig, fixes):
    """Подставляет исправленные тексты репетитора: orig — {aid: текст}, fixes — {aid: [(старое, новое)]}."""
    for p in var["problems"]:
        for att in p["attempts"]:
            t = att.get("text")
            if isinstance(t, tuple) and t[0] == "FIX":
                aid = t[1]
                s = orig[aid]
                for old, new in fixes.get(aid, []):
                    assert old in s, (aid, old)
                    s = s.replace(old, new)
                att["text"] = s


FIXES = {
    164: [("является двоичной записью", "является девятеричной записью")],
    155: [("затем младший рязряд", "затем младший разряд")],
    161: [("является двоичной записью", "является четверичной записью")],
    163: [("является двоичной записью", "является троичной записью")],
    162: [("является двоичной записью", "является семеричной записью"), ("в конец дописываются 4", "в конец дописывается 4")],
    167: [("является девятеричной записью", "является четверичной записью")],
    157: [],
    166: [("заменяются остаток от деления суммы цифр на 9, умноженный на 10 и переведенный в девятеричную систему",
           "заменяются остатком от деления суммы цифр на 9, умноженным на 10 и переведённым в девятеричную систему"),
          ("Укажите число R, ближайшее к 274, которое может являться результатом работы данного алгоритма.",
           "Укажите максимальное число N, после обработки которого с помощью этого алгоритма получается число R, ближайшее к 274.")],
    168: [("справа дописывается остаток от деления, умноженный на 4 и переведенный",
           "справа дописывается остаток от деления суммы цифр на 3, умноженный на 4 и переведенный")],
    158: [("в двоичной записи числа нечётно", "в шестиричной записи числа нечётно"),
          ("в двоичной записи числа чётно", "в шестиричной записи числа чётно"),
          ("является двоичной записью", "является шестиричной записью")],
    173: [("является девятеричная записью", "является девятеричной записью")],
    174: [],
}


if __name__ == "__main__":
    dump = json.load(open(sys.argv[1], encoding="utf-8"))
    orig = {r["aid"]: r["content"]["text"] for r in dump["rows"]}
    spec = {"a": {"id": 149, "title": "Двоичная запись", "problems": var_a(), "structure": STRUCTURE["a"]},
            "b": {"id": 168, "title": "Недвоичная запись", "problems": var_b(), "structure": STRUCTURE["b"]}}
    for key, var in spec.items():
        apply_fixes(var, orig, FIXES)
        print("=== вариация", key)
        for p in var["problems"]:
            for tag in p["tags"]:
                assert any(tag in v for v in STRUCTURE[key].values()), tag
            print(f"  ур.{p['level']}{' К' if p['control'] else '  '} p{p['pid'] or 'NEW'}: "
                  + " | ".join(str(a["answer"][0]) for a in p["attempts"]) + "   " + ", ".join(p["tags"]))
    out = sys.argv[2]
    with open(out, "w", encoding="utf-8") as f:
        json.dump(spec, f, ensure_ascii=False)
    print("SPEC →", out)
