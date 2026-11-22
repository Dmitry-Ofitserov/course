"""Слайды теории к урокам задания 15а уровней 2 и 3: по слайду на урок (11 уроков).

Печатает JSON: [{"key", "group", "title", "lesson", "text", "board"}, …] в порядке показа.
Примеры - из уроков (не задачи курса), ответы проверены перебором ниже.
"""

import json
import math
import re
import sys

sys.path.insert(0, "tools/content")
from boardkit import *

GREEN_FILL, RED_FILL, GREY_FILL = "#7fdca4", "#ffb3c1", "#eef0f4"
SLIDES = []


def slide(key, group, title, lesson):
    b = Board()
    SLIDES.append((key, group, title, lesson, b))
    return b


def lines_of(html, width, size):
    per = max(1, int(width / (size * 0.52)))
    parts = re.split(r"</p>|<br\s*/?>", html)
    plain = [re.sub(r"<[^>]+>", "", p).replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&").strip() for p in parts]
    return sum(max(1, math.ceil(len(t) / per)) for t in plain if t)


def note(b, x, y, w, role, title, html, size=14, h=None):
    count = lines_of(html, w - 32, size)
    height = max(h or 0, round(30 + count * size * 1.5 + 14))
    b.panel(x, y, w, height, role, title)
    b.text(x + 16, y + 22, w - 32, html, size=size, color=BODY, lines=count)
    return y + height


def cells(b, x, y, values, cw=24, ch=22, label=None, numbers=None):
    if label:
        b.text(x - 86, y + 1, 80, f'<p style="text-align:right"><b>{label}</b></p>', size=13, font="mono", color=INK)
    for i, v in enumerate(values):
        fill = {True: GREEN_FILL, False: RED_FILL, None: GREY_FILL}[v]
        b.shape(x + i * cw, y, cw - 3, ch, fill=fill, stroke=INK, strokeWidth=1.5, radius=4)
        if numbers:
            b.text(x + i * cw - 6, y + ch + 2, cw + 9, f'<p style="text-align:center">{numbers[i]}</p>', size=10, font="mono", color=GREY)


def grid(b, x, y, n, fn, cw=20):
    for gx in range(n):
        for gy in range(n):
            b.shape(x + gx * cw, y + (n - 1 - gy) * cw, cw - 3, cw - 3, fill=GREEN_FILL if fn(gx, gy) else RED_FILL, stroke=INK, strokeWidth=1.2, radius=3)
    for i in range(n):
        b.text(x + i * cw - 6, y + n * cw + 1, cw + 9, f'<p style="text-align:center">{i}</p>', size=10, font="mono", color=GREY)
        b.text(x - 22, y + (n - 1 - i) * cw + 1, 16, f'<p style="text-align:right">{i}</p>', size=10, font="mono", color=GREY)
    b.text(x + n * cw + 4, y + n * cw - 6, 20, "<p><b>x</b></p>", size=13, font="mono", color=BLUE)
    b.text(x - 24, y - 22, 20, "<p><b>y</b></p>", size=13, font="mono", color=BLUE)


def table(b, x, y, w, head, rows, cols, size=15):
    """Таблица как HTML в тексте доски (тёмная шапка - стиль досок сайта)."""
    widths = "".join(f'<col style="width:{c}px">' for c in cols)
    body = "<tr>" + "".join(f"<th>{h}</th>" for h in head) + "</tr>" + "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return b.text(x, y, w, f"<table><colgroup>{widths}</colgroup>{body}</table>", size=size, color=BODY, lines=len(rows) * 2 + 2)


R = range
XY = lambda x, y, A: x + y >= 5 or x < A
assert min(A for A in R(0, 100) if all(XY(x, y, A) for x in R(0, 60) for y in R(0, 60))) == 5
assert min(A for A in R(0, 100) if all(XY(x, y, A) for x in R(1, 60) for y in R(1, 60))) == 4
DEL = lambda x, A: not (x % 2 == 0 and x % 3 == 0) or x % A == 0
assert max(A for A in R(1, 100) if all(DEL(x, A) for x in R(1, 1000))) == 6
assert [A for A in R(1, 100) if all(DEL(x, A) for x in R(1, 1000))] == [1, 2, 3, 6]
SEG = lambda x, A: not (5 <= x <= 9) or x + A > 12
assert min(A for A in R(1, 100) if all(SEG(x, A) for x in R(1, 1000))) == 8
BIT = lambda x, A: (x & 5) == 0 or (x & A) != 0
assert min(A for A in R(0, 100) if all(BIT(x, A) for x in R(0, 1000))) == 5
assert min(A for A in R(0, 100) if all(x + y + z > 3 or x < A for x in R(0, 20) for y in R(0, 20) for z in R(0, 20))) == 4
FL = lambda x, A: x > A and x < 10
assert min(A for A in R(0, 100) if all(not FL(x, A) for x in R(1, 1000))) == 9
assert max(A for A in R(0, 100) if any(FL(x, A) for x in R(1, 1000))) == 8
OWN = lambda x, A: not (max(x, 4) < 8) or x < A
assert min(A for A in R(1, 100) if all(OWN(x, A) for x in R(1, 1000))) == 8
BIG = lambda x, A: not (x >= 15) or x > A
assert max(A for A in R(1, 1000) if all(BIG(x, A) for x in R(1, 2000))) == 14

X12 = list(R(1, 13))

# ---------- уровень 2 ----------
b = slide("xy", "code", "Две переменные", "15.а.2.1")
b.title("Две переменные: перебираем пары", "Задание 15 · код")
b.panel(32, 90, 250, 250, "plain", "1 · Сетка пар, A = 4")
grid(b, 76, 124, 7, lambda x, y: XY(x, y, 4), cw=24)
b.panel(306, 90, 382, 126, "key", "2 · Два for в all()")
b.code(322, 112, 350, "all(x + y >= 5 or x < A\n    for x in range(0, 300)\n    for y in range(0, 300))", size=14)
note(b, 306, 240, 382, "plain", "3 · Порядок", "<p>Первый for внешний: при каждом x проходим все y - как во вложенных циклах.</p>", h=100)
note(b, 32, 366, 656, "warn", "4 · Почему до 300",
     "<p>Пар 300 · 300 = 90 000 - столько же проверок, сколько у одной переменной до 10 000. До 10 000 было бы 100 миллионов проверок на каждое A.</p>"
     "<p>Пример (x + y ≥ 5) ∨ (x &lt; A): красная клетка (4, 0) при A = 4, ответ <b>A = 5</b>.</p>", h=140)

b = slide("start", "subtle", "С 0 или с 1?", "15.а.2.2")
b.title("С какого числа начинать перебор", "Задание 15 · тонкости")
b.panel(32, 90, 656, 170, "plain", "1 · Слова условия")
table(b, 48, 118, 624, ["В условии", "Числа", "В коде"],
      [["целые неотрицательные", "0, 1, 2, …", "range(0, 300)"], ["натуральные", "1, 2, 3, …", "range(1, 300)"], ["целые положительные", "1, 2, 3, …", "range(1, 300)"]], [250, 150, 224])
b.panel(32, 284, 320, 228, "bad", "2 · Ноль меняет ответ")
grid(b, 86, 326, 5, lambda x, y: XY(x, y, 4), cw=26)
b.text(230, 350, 110, "<p>с нулём ответ 5,<br>с единицы - 4</p>", size=12, color=BODY, lines=3)
note(b, 376, 284, 312, "warn", "3 · И для A тоже",
     "<p>«Наименьшее натуральное A» - перебор A с 1. Если программа с range(0, …) напечатала 0, а нужно натуральное, ответ не 0.</p>", h=228)

b = slide("del", "code", "ДЕЛ и остаток %", "15.а.2.3")
b.title("ДЕЛ(n, m): делится без остатка", "Задание 15 · код")
b.panel(32, 90, 656, 110, "plain", "1 · Остаток")
for i in range(14):
    g = i // 3
    b.shape(56 + i * 30 + g * 10, 124, 20, 20, kind="ellipse", fill=GREEN_FILL if i < 12 else RED_FILL, stroke=INK, strokeWidth=1.5)
b.text(56, 154, 600, "<p>14 = 3 · 4 + 2: остаток 2, поэтому ДЕЛ(14, 3) - ложь. ДЕЛ истинно, когда остаток 0.</p>", size=13, color=BODY, lines=1)
b.panel(32, 224, 380, 186, "key", "2 · В Python")
table(b, 48, 252, 348, ["Условие", "Python"], [["ДЕЛ(x, 2)", "x % 2 == 0"], ["¬ДЕЛ(x, 5)", "x % 5 != 0"], ["ДЕЛ(36, x)", "36 % x == 0"]], [160, 188])
b.panel(436, 224, 252, 186, "plain", "3 · Функция")
b.code(452, 250, 220, "def d(n, m):\n    return n % m == 0", size=13)
b.text(452, 322, 220, "<p>Тогда d(x, 2) - то же, что x % 2 == 0.</p>", size=13, color=BODY, lines=2)
note(b, 32, 434, 656, "bad", "4 · На ноль делить нельзя",
     "<p>x % 0 - ошибка ZeroDivisionError. Всё, на что делим (A в ДЕЛ(x, A), x в ДЕЛ(36, x)), перебираем с 1.</p>", h=78)

b = slide("seg", "code", "Отрезок B", "15.а.2.4")
b.title("x ∈ B: двойное сравнение", "Задание 15 · код")
b.panel(32, 90, 656, 130, "plain", "1 · B = [5; 9], концы входят")
cells(b, 120, 140, [5 <= x <= 9 for x in X12], cw=44, ch=26, label="x ∈ B", numbers=X12)
b.panel(32, 244, 656, 120, "key", "2 · В Python")
b.code(48, 268, 624, "5 <= x <= 9          # то же, что 5 <= x and x <= 9\nnot (5 <= x <= 9)    # ¬(x ∈ B)", size=14)
note(b, 32, 388, 656, "warn", "3 · В формуле - в скобках",
     "<p><b>(5 &lt;= x &lt;= 9) &lt;= (x + A &gt; 12)</b> - импликация через &lt;=. Без скобок все &lt;= склеятся в одно длинное сравнение.</p>"
     "<p>Для (x ∈ B) → … важны только x из B. Пример: ответ <b>A = 8</b>.</p>", h=124)

b = slide("and", "code", "Поразрядная конъюнкция", "15.а.2.5")
b.title("m &amp; n: поразрядная конъюнкция", "Задание 15 · код")
b.panel(32, 90, 320, 230, "plain", "1 · 13 & 5")
for r, (name, bits) in enumerate([("13", "1101"), ("5", "0101"), ("= 5", "0101")]):
    b.text(48, 124 + r * 58, 60, f'<p style="text-align:right"><b>{name}</b></p>', size=15, font="mono", color=INK)
    for i, d in enumerate(bits):
        fill = (GREEN_FILL if d == "1" else RED_FILL) if r == 2 else ("#dbe5ff" if d == "1" else "#ffffff")
        b.cell(126 + i * 50, 114 + r * 58, d, w=40, h=40, size=18, fill=fill)
b.line([(120, 220), (326, 220)], width=2)
note(b, 376, 90, 312, "key", "2 · Правило", "<p>Сравниваем двоичные записи разряд за разрядом. 1 в ответе только там, где 1 у обоих чисел.</p><p>x &amp; 5 ≠ 0 - у x есть 1 в разряде 4 или 1.</p>", h=230)
note(b, 32, 344, 656, "bad", "3 · Скобки вокруг частей импликации",
     "<p>&lt;= в Python - тоже сравнение, и сравнения подряд склеиваются в цепочку. Каждую часть импликации берём в скобки: <b>((x &amp; 5) != 0) &lt;= ((x &amp; A) != 0)</b>.</p>"
     "<p>Пример (x &amp; 5 ≠ 0) → (x &amp; A ≠ 0): ответ <b>A = 5</b>.</p>", h=168)

# ---------- уровень 3 ----------
b = slide("xyz", "solutions", "Три переменные", "15.а.3.1")
b.title("Три переменные: тройки до 60", "Задание 15 · решение")
b.panel(32, 90, 656, 190, "plain", "Программа")
b.code(48, 112, 624, "for A in range(0, 1000):\n    if all(x + y + z > 3 or x < A\n           for x in range(0, 60)\n           for y in range(0, 60)\n           for z in range(0, 60)):\n        print(A)\n        break", size=14)
b.panel(32, 304, 320, 208, "warn", "Сколько проверок")
table(b, 48, 332, 288, ["Перебор", "На одно A"], [["300 · 300 · 300", "27 000 000 ✗"], ["60 · 60 · 60", "216 000 ✓"]], [150, 138])
note(b, 376, 304, 312, "key", "Проверка", "<p>Хватит ли 60? Запускаем ещё раз до 80: если ответ тот же, всё в порядке. Пример: ответ <b>A = 4</b>.</p>", h=208)

b = slide("false", "solutions", "Тождественно ложно", "15.а.3.2")
b.title("Тождественно ложно: all(not …)", "Задание 15 · решение")
b.panel(32, 90, 656, 128, "plain", "1 · Нужна вся ложь: (x > A) ∧ (x < 10)")
cells(b, 130, 126, [FL(x, 5) for x in X12], cw=40, ch=22, label="A = 5")
cells(b, 130, 164, [FL(x, 9) for x in X12], cw=40, ch=22, label="A = 9")
b.mark(616, 124, "no", size=24)
b.mark(616, 162, "ok", size=24)
b.panel(32, 242, 656, 110, "key", "2 · Программа")
b.code(48, 264, 624, "for A in range(0, 1000):\n    if all(not (x > A and x < 10) for x in range(1, 10000)):\n        print(A); break", size=13)
note(b, 32, 376, 656, "warn", "3 · not - внутри all()",
     "<p><b>all(not f)</b> - f ложно при всех x. А <b>not all(f)</b> - хотя бы при одном x ложно, это другое.</p><p>Ответ примера: <b>A = 9</b>.</p>", h=136)

b = slide("own", "code", "МИН, МАКС, mod", "15.а.3.3")
b.title("Функции из условия в Python", "Задание 15 · код")
b.panel(32, 90, 656, 186, "plain", "1 · Переводим")
table(b, 48, 118, 624, ["В условии", "Что значит", "Python"], [["МАКС(a, b)", "наибольшее из a и b", "max(a, b)"], ["МИН(a, b)", "наименьшее из a и b", "min(a, b)"], ["mod(m, n)", "остаток от деления", "m % n"]], [170, 260, 194])
b.panel(32, 300, 320, 212, "key", "2 · Пример")
b.code(48, 324, 288, "min(x * x, x * y)\n# x = 3, y = 2\nmin(9, 6)  # 6", size=14)
note(b, 376, 300, 312, "warn", "3 · Готовой нет?",
     "<p>Пишем свою через def, как d(n, m) для ДЕЛ. Пример (МАКС(x, 4) &lt; 8) → (x &lt; A): ответ <b>A = 8</b>.</p>", h=212)

b = slide("big", "subtle", "Ответ на границе перебора", "15.а.3.4")
b.title("Ответ совпал с границей перебора", "Задание 15 · тонкости")
b.panel(32, 90, 656, 150, "plain", "1 · (x ≥ 15) → (x > A), наибольшее A")
cells(b, 76, 130, [all(BIG(x, A) for x in R(1, 100)) if A != 10 or True else None for A in R(1, 20)], cw=31, ch=26, numbers=list(R(1, 20)))
b.text(76, 184, 590, "<p>range(10, 0, -1) напечатает 10, но подходят и 11 … 14. Ответ <b>14</b>.</p>", size=13, color=BODY, lines=1)
b.panel(32, 264, 656, 200, "key", "2 · Правило")
table(b, 48, 292, 624, ["Перебор", "Ответ", ""], [["range(10, 0, -1)", "10", "совпал с границей - расширяем"], ["range(100, 0, -1)", "14", "изменился - расширяем ещё"], ["range(1000, 0, -1)", "14", "не изменился ✓"]], [210, 80, 334])
b.text(48, 414, 624, "<p>Для наименьшего A: если программа ничего не напечатала, расширяем перебор.</p>", size=13, color=BODY, lines=2)

b = slide("count", "solutions", "Количество A", "15.а.3.5")
b.title("Сколько существует A: счётчик", "Задание 15 · решение")
b.panel(32, 90, 656, 120, "plain", "1 · (ДЕЛ(x, 2) ∧ ДЕЛ(x, 3)) → ДЕЛ(x, A)")
cells(b, 120, 128, [all(DEL(x, A) for x in R(1, 100)) for A in X12], cw=44, ch=26, label="A", numbers=X12)
b.panel(32, 234, 400, 200, "key", "2 · Программа")
b.code(48, 256, 368, "k = 0\nfor A in range(1, 1000):\n    if all(… for x in range(1, 10000)):\n        k += 1\nprint(k)", size=13, mark_lines=(0, 3, 4))
note(b, 456, 234, 232, "warn", "3 · Без break", "<p>Проходим все A. print(k) - после цикла, без отступа. Подходят 1, 2, 3, 6: ответ <b>4</b>.</p>", h=200)

b = slide("any", "code", "Функция any()", "15.а.3.6")
b.title("any(): хотя бы одно истинно", "Задание 15 · код")
b.panel(32, 90, 656, 124, "plain", "1 · Как or, только для набора")
b.code(48, 112, 400, "False or False or True   # True\nany([False, False, True]) # True", size=15)
b.text(470, 116, 200, "<p>Останавливается на первом True.</p>", size=14, color=BODY, lines=2)
b.panel(32, 238, 656, 140, "key", "2 · Когда что")
table(b, 48, 266, 624, ["В условии", "Python", "Аналог"], [["при любом x", "all(…)", "and"], ["хотя бы при одном x", "any(…)", "or"]], [250, 200, 174])
note(b, 32, 402, 656, "warn", "3 · Пример",
     "<p>(x &gt; A) ∧ (x &lt; 10) истинно хотя бы при одном x: for A in range(1000, -1, -1): if any(…): print(A); break. Ответ <b>A = 8</b>.</p>", h=110)

if __name__ == "__main__":
    out = []
    for key, group, title, lesson, b in SLIDES:
        out.append({"key": key, "group": group, "title": title, "lesson": lesson, **b.payload()})
    json.dump(out, sys.stdout, ensure_ascii=False)
