"""Слайды теории к заданию 15а, уровень 1: по слайду на урок, у урока «all() и генераторы» — два.

Печатает JSON: [{"key", "group", "title", "lesson", "text", "board"}, …] в порядке показа.
Примеры — из уроков (не задачи курса): x² − 6x + 5 + A > 0 → A = 5; (x ≥ 10) ∨ (A > 2x − 2) → A = 17, проверены перебором.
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
    plain = [re.sub(r"<[^>]+>", "", p).replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ").strip() for p in parts]
    return sum(max(1, math.ceil(len(t) / per)) for t in plain if t)


def note(b, x, y, w, role, title, html, size=14, h=None):
    count = lines_of(html, w - 32, size)
    height = max(h or 0, round(30 + count * size * 1.5 + 14))
    b.panel(x, y, w, height, role, title)
    b.text(x + 16, y + 22, w - 32, html, size=size, color=BODY, lines=count)
    return y + height


def numline(b, x, y, w, segs, marks, lo, hi, label="x"):
    """Числовая прямая: segs — [(от, до, истина?)], marks — подписанные точки."""
    X = lambda v: x + (v - lo) / (hi - lo) * w
    for a, c, ok in segs:
        b.shape(X(a), y - 7, X(c) - X(a), 14, fill=GREEN_FILL if ok else RED_FILL, stroke=INK, strokeWidth=1.5, radius=4)
    b.arrow((x - 6, y), (x + w + 16, y), width=2.5, head=10)
    b.text(x + w + 18, y - 14, 20, f"<p>{label}</p>", size=13, font="mono", color=INK)
    for v in marks:
        b.shape(X(v) - 6, y - 6, 12, 12, kind="ellipse", fill="#ffffff", stroke=INK, strokeWidth=2)
        b.text(X(v) - 20, y + 10, 40, f'<p style="text-align:center">{v}</p>', size=12, font="mono", color=GREY)


def cells(b, x, y, values, cw=24, ch=22, label=None, numbers=False):
    if label:
        b.text(x - 76, y + 1, 70, f'<p style="text-align:right"><b>{label}</b></p>', size=13, font="mono", color=INK)
    for i, v in enumerate(values):
        fill = {True: GREEN_FILL, False: RED_FILL, None: GREY_FILL}[v]
        b.shape(x + i * cw, y, cw - 3, ch, fill=fill, stroke=INK, strokeWidth=1.5, radius=4)
        if numbers:
            b.text(x + i * cw - 6, y + ch + 2, cw + 9, f'<p style="text-align:center">{i + 1}</p>', size=10, font="mono", color=GREY)


EX = lambda x, A: x >= 10 or A > 2 * x - 2
assert min(A for A in range(0, 100) if all(EX(x, A) for x in range(1, 100))) == 17
assert min(A for A in range(-10, 100) if all(x * x - 6 * x + 5 + A > 0 for x in [i / 10 for i in range(-200, 200)])) == 5

# ---------- урок 1 ----------
b = slide("logic-ineq", "basics", "Логические неравенства", "15.а.1.1")
b.title("Неравенства и параметр A", "Задание 15 · основы")
b.panel(32, 90, 320, 176, "plain", "1 · Неравенство")
b.text(48, 112, 288, "<p><b>x² − 6x + 5 &gt; 0</b> истинно там, где парабола выше оси x. Зелёное - истина, красное - ложь.</p>", size=14, color=BODY, lines=3)
numline(b, 64, 206, 250, [(-1, 1, True), (1, 5, False), (5, 7, True)], [1, 5], -1, 7)
b.panel(376, 90, 312, 176, "plain", "2 · И и ИЛИ")
b.text(392, 112, 280, "<p><b>И</b> - берём <b>пересечение</b> ответов.<br><b>ИЛИ</b> - берём <b>объединение</b>.</p>", size=14, color=BODY, lines=2)
numline(b, 400, 184, 240, [(0, 20, False), (20, 50, True), (50, 70, False)], [20, 50], 0, 70)
b.text(400, 230, 260, "<p>(x &gt; 20) ∧ (x &lt; 50)</p>", size=12, font="mono", color=GREY)
b.panel(32, 292, 656, 116, "warn", "3 · Параметр A")
b.text(48, 314, 624, "<p>Если прибавить <b>A</b>, парабола сдвигается вверх на A. Ищем A, при котором неравенство истинно <b>при любом x</b>, то есть вся прямая зелёная.</p>"
       "<p>x² − 6x + 5 + A &gt; 0 при любом x, если вершина выше оси: −4 + A &gt; 0, A &gt; 4.</p>", size=14, color=BODY, lines=4)
numline(b, 56, 452, 300, [(-1, 7, True)], [], -1, 7)
b.text(56, 476, 320, "<p>при A = 5 вся прямая зелёная</p>", size=12, font="mono", color=GREY)
note(b, 400, 430, 288, "good", "Ответ", "<p>Наименьшее целое A = <b>5</b>.</p>", size=16, h=80)

# ---------- урок 2 ----------
b = slide("manual-a", "basics", "Подбор A вручную", "15.а.1.3")
b.title("Подбираем A вручную", "Задание 15 · подбор A")
note(b, 32, 90, 656, "plain", "1 · Какие x проверяем",
     "<p>В задании сказано «при любом <b>целом положительном</b> x». Значит, x = 1, 2, 3, … Каждое x проверяем отдельно и рисуем клеткой: зелёная - истина, красная - ложь.</p>", h=84)
note(b, 32, 198, 300, "key", "2 · Подставляем",
     "<p>(x ≥ 10) ∨ (A &gt; 2x − 2)</p><p>A = 8, x = 5:</p><p>(5 ≥ 10) ∨ (8 &gt; 8)</p><p>ложь ∨ ложь = <b>ложь</b></p>", size=14, h=170)
b.panel(356, 198, 332, 170, "plain", "3 · Разные A")
for i, A in enumerate([8, 12, 17]):
    vals = [EX(x, A) for x in range(1, 13)]
    cells(b, 432, 226 + i * 44, vals, cw=19, ch=22, label=f"A = {A}", numbers=(i == 2))
    b.mark(662, 225 + i * 44, "ok" if all(vals) else "no", size=22)
note(b, 32, 392, 656, "good", "Ответ",
     "<p>Чем больше A, тем меньше красных клеток. Поднимаем A, пока не исчезнет последний красный x.</p><p>Наименьшее подходящее A = <b>17</b>.</p>", size=15, h=118)

# ---------- урок 3 ----------
b = slide("code-a", "solutions", "Подбор A программой", "15.а.1.5")
b.title("Подбираем A программой", "Задание 15 · решение")
b.panel(32, 90, 656, 140, "plain", "Программа")
b.code(48, 112, 624, "for A in range(0, 100):\n    if all(x >= 10 or A > 2*x - 2 for x in range(1, 100)):\n        print(A)\n        break", size=17)
note(b, 32, 254, 204, "key", "1 · Снаружи A", "<p>Перебираем A = 0, 1, 2, … по порядку, от меньших к большим.</p>", h=118)
note(b, 258, 254, 204, "key", "2 · Внутри x", "<p>Для каждого A all() проверяет, истинно ли выражение при всех x.</p>", h=118)
note(b, 484, 254, 204, "key", "3 · Первое A", "<p>Первое A, где все True, и есть наименьшее: печатаем и break.</p>", h=118)
b.panel(32, 396, 656, 116, "good", "Как это выглядит")
for a in range(18):
    ok = all(EX(x, a) for x in range(1, 13))
    b.shape(56 + a * 34, 422, 30, 28, fill=GREEN_FILL if ok else RED_FILL, stroke=INK, strokeWidth=1.5, radius=5, text=str(a), font="mono", fontSize=12)
b.text(56, 458, 600, "<p>A = 0 … 16 не подходят: есть x, где выражение ложно. A = 17 - первое, где все x дают True, это ответ.</p>", size=13, color=BODY, lines=2)

# ---------- урок 4: all() ----------
b = slide("all", "code", "Функция all()", "15.а.1.6")
b.title("all(): все ли значения истинны", "Задание 15 · код")
b.panel(32, 90, 656, 124, "plain", "1 · Как and, только для набора")
b.code(48, 112, 360, "True and True and False   # False\nall([True, True, False])  # False", size=16)
b.text(432, 116, 240, "<p>Через and неудобно, когда значений много или мы не знаем, сколько их.</p>", size=14, color=BODY, lines=3)
b.panel(32, 238, 400, 274, "key", "2 · Определение")
b.text(48, 260, 368, "<p><b>Принимает:</b> один набор значений (список или генератор). Значений может быть сколько угодно.</p>"
       "<p><b>Возвращает:</b> True или False.</p>"
       "<p><b>Что делает:</b> проверяет, истинны ли все элементы набора. True, если все истинны, и False, если хотя бы один ложный. Аналог and для целого набора.</p>",
       size=14, color=BODY, lines=11)
b.panel(456, 238, 232, 274, "plain", "3 · Стоп на первом False")
for i, (v, txt) in enumerate([(True, "True"), (True, "True"), (False, "False"), (None, "…"), (None, "…")]):
    b.shape(480, 262 + i * 40, 90, 30, fill={True: GREEN_FILL, False: RED_FILL, None: "#ffffff"}[v], stroke=INK if v is not None else "#a3abbb",
            strokeWidth=1.5, radius=6, text=txt, font="mono", fontSize=13)
b.arrow((582, 358), (604, 358), color=RED, width=3)
b.text(608, 342, 72, "<p>сразу False</p>", size=12, color=RED, lines=2)
b.text(480, 466, 196, "<p>Дальше all() даже не смотрит.</p>", size=12, color=GREY, lines=2)

# ---------- урок 4: генератор ----------
b = slide("generator", "code", "Генератор", "15.а.1.6")
b.title("Генератор: цикл в одну строку", "Задание 15 · код")
b.panel(32, 90, 288, 130, "plain", "1 · Цикл")
b.code(48, 112, 256, "a = []\nfor x in range(1, 6):\n    a = a + [x * 2]", size=16)
b.panel(376, 90, 312, 130, "key", "2 · Генератор")
b.code(392, 112, 280, "a = [x * 2 for x in range(1, 6)]", size=15)
b.arrow((326, 154), (368, 154), width=3)
b.text(392, 164, 284, "<p>сначала <b>что кладём</b> (x * 2), потом <b>для каких x</b></p>", size=13, color=BODY, lines=2)
b.panel(32, 244, 656, 92, "plain", "3 · Результат")
b.text(56, 270, 60, "<p><b>a =</b></p>", size=18, font="mono", color=INK)
for i, v in enumerate([2, 4, 6, 8, 10]):
    b.cell(120 + i * 60, 266, str(v), w=50, h=44, size=20)
note(b, 32, 360, 656, "warn", "4 · Внутри all()",
     "<p><b>all(x &lt; 5 for x in range(1, 13))</b> → <b>False</b></p><p>Квадратные скобки не нужны: генератор отдаёт значения по одному, а all() останавливается на первом False (здесь x = 5).</p>", h=150)

out = []
for key, group, title, lesson, b in SLIDES:
    out.append({"key": key, "group": group, "title": title, "lesson": lesson, **b.payload()})
json.dump(out, sys.stdout, ensure_ascii=False)
