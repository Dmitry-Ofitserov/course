"""Слайды теории к заданию 8. Печатает JSON: [{"key", "group", "group_label", "title", "text", "board"}, ...].

Одна нить на весь набор: слова из букв к, о, т (27 слов, по алфавиту). Основной код - вложенные
циклы как в эталонных решениях сайта; product - вторым решением. Все числа примеров проверены
перебором прямо здесь (блок ПРОВЕРКА внизу падает при расхождении).

Координаты выверены по renderBoardHtml (slideBoard.ts): фигуры стоят на своём y, у текста <p>
сдвигает глифы на ~1em вниз (глифы: y+size .. y+size+lines*1.5*size), у <pre> глифы почти от y.
Заголовок (22px) занимает глифами y42..75 - контент ниже y=92.
"""

import itertools
import json
import math
import re
import sys

sys.path.insert(0, "tools/content")
from boardkit import *

SLIDES = []


def slide(key, group, label, title):
    b = Board()
    SLIDES.append((key, group, label, title, b))
    return b


def lines_of(html, width, size):
    per = max(1, int(width / (size * 0.60)))
    parts = re.split(r"</p>|<br\s*/?>", html)
    plain = [re.sub(r"<[^>]+>", "", part).replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ").strip() for part in parts]
    return sum(max(1, math.ceil(len(t) / per)) for t in plain if t)


BOTTOM = {}


def note(b, x, y, w, role, title, html, size=13):
    """Панель с заголовком: глифы текста от y+25, высота по числу строк. y = -1: под предыдущей."""
    if y == -1:
        y = BOTTOM[(id(b), x)] + 14
    count = lines_of(html, w - 32, size)
    height = round(count * size * 1.5 + 47)
    b.panel(x, y, w, height, role, title)
    b.text(x + 16, y + 12, w - 32, html, size=size, color=BODY, lines=count)
    BOTTOM[(id(b), x)] = y + height
    return height


def ptext(b, x, y_glyph, w, html, size, lines, color=None):
    """Текст: y_glyph - где должны начаться глифы (минус сдвиг <p>)."""
    return b.text(x, round(y_glyph - size * 1.04), w, html, size=size, color=color, lines=lines)


def pcode(b, x, y_glyph, w, src, mark_lines=(), size=13):
    return b.code(x, y_glyph, w, src, mark_lines=mark_lines, size=size)


def word_cells(b, x, y, word, size=40, gap=6, hi=(), bad=()):
    """Клетки букв слова; возвращает ширину блока. Клетки: y..y+size+4."""
    for i, ch in enumerate(word):
        role = "key" if i in hi else ("bad" if i in bad else "plain")
        b.cell(x + i * (size + gap), y, ch, w=size, h=size + 4, role=role, size=round(size * 0.55))
    return len(word) * (size + gap) - gap


def idx_labels(b, x, y, word, size=40, gap=6):
    """Подписи индексов над (глифы y-8..y+11) и под клетками (глифы y+size+11..y+size+30)."""
    for i in range(len(word)):
        cx = x + i * (size + gap) + size / 2
        ptext(b, cx - 22, y - 26, 44, f"<p style='text-align:center'><b>s[{i}]</b></p>", 12, 1, color=BLUE)
        ptext(b, cx - 22, y + size + 11, 44, f"<p style='text-align:center'><b>s[{i - len(word)}]</b></p>", 12, 1, color=GREY)


def numlist(b, x, y, items, hi=(), w=120, size=14, step=25):
    """Столбик «№ слово»; маркер встаёт на глифы строки. Глифы строки j: y+j*step+size .. +1.5*size."""
    for j, (no, wd) in enumerate(items):
        if no in hi:
            b.marker(x - 6, y + j * step + size - 4, w + 12, round(size * 1.5) + 6)
        b.text(x, y + j * step, w, f"<p><b>{no}.</b>&nbsp;&nbsp;<span style='font-family:JetBrains Mono,monospace'>{wd}</span></p>",
               size=size, color=BODY, lines=1)
    return len(items)


def badge(b, x, y, label, role="good", w=None):
    r = ROLES[role]
    w = w or max(56, round(len(label) * 12 + 28))
    return b.shape(x, y, w, 40, fill=r["fill"], stroke=INK, strokeWidth=2.5, radius=20, shadow=5, shadowColor=r["shadow"],
                   text=label, textColor=r["chip"], bold=True, fontSize=19)


# ============ ПРОВЕРКА: каждое число на слайдах подтверждено перебором ============
W = ["".join(t) for t in itertools.product("кот", repeat=3)]  # product по sorted - алфавитный порядок
POS = {w: i + 1 for i, w in enumerate(W)}
assert len(W) == 27 and POS["кот"] == 6
assert W[:6] == ["ккк", "кко", "ккт", "кок", "коо", "кот"]
FIRST_O = next(w for w in W if w[-1] == "о"); assert FIRST_O == "кко" and POS[FIRST_O] == 2
LAST_K = [w for w in W if w[0] == "к"][-1]; assert LAST_K == "ктт" and POS[LAST_K] == 9
FIRST_T = next(w for w in W if "т" in w); assert FIRST_T == "ккт" and POS[FIRST_T] == 3
assert sum(1 for w in W if w[0] == "к") == 9
assert sum(1 for w in W if "о" not in w) == 8
assert sum(1 for w in W if w.count("к") == 1) == 12
assert sum(1 for w in W if w.count("к") + w.count("о") == 1) == 6
assert sum(1 for w in W if "ко" in w) == 6 and sorted(w for w in W if "ко" in w) == ["кко", "кок", "коо", "кот", "око", "тко"]
assert sum(1 for w in W if "ок" in w) == 6
assert sum(1 for w in W if w[-1] == "т") == 9
assert sum(1 for w in W if w[0] in "ко") == 18
assert sum(1 for w in W if "о" in w) == 19
MIN_O = min(POS[w] for w in W if "о" in w); MAX_O = max(POS[w] for w in W if "о" in w)
assert MIN_O == 2 and W[MIN_O - 1] == "кко" and MAX_O == 26 and W[MAX_O - 1] == "тто" and MAX_O - MIN_O == 24
assert POS["ккк"] + POS["кок"] + POS["ктк"] == 1 + 4 + 7 == 12
assert sum(1 for w in W if len(set(w)) == len(w)) == 6
assert sum(1 for w in W if len(set(w)) == 2) == 18
assert sum(1 for w in W if w.count("к") > w.count("о")) == 10
assert sum(1 for w in W if sorted(w) == sorted("ток")) == 6
ALPHA = [w for w in W if all(w[i] <= w[i + 1] for i in range(2))]
assert len(ALPHA) == 10 and "кот" in ALPHA and ALPHA == ["ккк", "кко", "ккт", "коо", "кот", "ктт", "ооо", "оот", "отт", "ттт"]
assert int("543", 6) == 207 and 207 % 3 == 0 and sum(int(c, 6) for c in "543") == 12
assert int("a", 16) == 10 and int("c", 16) == 12
assert sum(1 for t in itertools.product("01", repeat=4)) == 16
assert sum(1 for t in itertools.product("01", repeat=4) if t[0] == "1") == 8
N_END_7 = sum(1 for i in range(1332, 5433) if str(i)[-1] == "7")
assert N_END_7 == 410, N_END_7

# ============ ОСНОВЫ ============

b = slide("plan", "basics", "Основы", "Из чего состоит решение")
b.title("Из чего состоит решение", "Задание 8 · основы")
ptext(b, 32, 71, 656, "<p>Любая задача задания 8 - это одна и та же программа из трёх частей. Соберём карту: что делает каждая часть и где она живёт в коде.</p>", 13, 2, color=BODY)

parts = [
    (32, "good", "1 · Перебор", ['for a in letters:', '  for b in letters:', '    for c in letters:', '      s = a+b+c'], "Программа сама составляет все слова по одному."),
    (272, "plain", "2 · Проверка", ['if s[0] == "к":'], "Условие из задачи - одна новая строка if."),
    (484, "key", "3 · Ответ", ['    k += 1', 'print(k)'], "Считаем то, о чём спрашивают, и печатаем."),
]
for x, role, head, code, sub in parts:
    b.panel(x, 118, 204, 178, role, head)
    b.code(x + 14, 152, 176, "\n".join(code), size=11)
    ptext(b, x + 12, 236, 180, f"<p>{sub}</p>", 12, 3, color=BODY)
b.arrow((238, 207), (270, 207), width=4)
b.arrow((478, 207), (482, 207), width=4)
note(b, 32, 312, 656, "key", "Главное",
     "<p>Первые две части одинаковы почти всегда. От задачи к задаче меняется <b>строка if</b> - и то, что печатаем в ответе.</p>"
     "<p>Дальше: как слова попадают в список и почему по алфавиту, шаблон целиком, а потом все проверки и все вопросы ответа.</p>", size=13)

b = slide("order", "basics", "Основы", "Слова идут по алфавиту")
b.title("Слова идут по алфавиту", "Задание 8 · основы")
ptext(b, 32, 71, 300, "<p>В условии слова составлены из букв слова <b>КОТ</b> и записаны по алфавиту:</p>", 13, 2, color=BODY)
b.panel(32, 118, 220, 200, "plain", "Начало списка")
numlist(b, 48, 150, list(enumerate(W[:6], 1)), hi=(6,))
b.text(170, 290, 60, "<p>…</p>", size=14, color=BODY, lines=1)
ptext(b, 32, 338, 300, "<p>Первыми идут слова на <b>к</b>, потом на <b>о</b>, последними на <b>т</b> - как в словаре.</p>", 13, 2, color=BODY)
pcode(b, 372, 100, 316, 'letters = sorted("кот")', mark_lines=(0,), size=13)
note(b, 372, 136, 316, "key", "Зачем sorted",
     "<p>Счётчик должен считать слова в том же порядке, что список из условия. <b>sorted</b> расставляет буквы по алфавиту - и перебор идёт как в списке.</p>", size=13)
note(b, 372, -1, 316, "bad", "Ловушка",
     "<p>Без sorted слово <b>кот</b> перебралось бы первым и получило бы №1. А в алфавитном списке оно шестое. Номер - это место в списке из условия.</p>", size=13)

b = slide("words", "basics", "Основы", "Сколько всего слов")
b.title("Сколько всего слов", "Задание 8 · основы")
ptext(b, 32, 71, 300, "<p>Каждая позиция слова - свой выбор из трёх букв:</p>", 13, 1, color=BODY)
for head, x in [("1-я", 32), ("2-я", 112), ("3-я", 192)]:
    b.panel(x, 96, 68, 132, "plain", head)
    for j, ch in enumerate("кот"):
        b.cell(x + 14, 130 + j * 30, ch, w=40, h=26, size=15)
    if x < 192:
        b.arrow((x + 74, 162), (x + 80, 162), width=3.5)
ptext(b, 32, 256, 250, "<p style='text-align:center'><b>3 × 3 × 3 = 27</b></p>", 17, 1)
ptext(b, 32, 296, 300, "<p>На каждом шаге 3 варианта, поэтому 27. Программа честно составит и проверит все слова - даже бессмысленные.</p>", 13, 3, color=BODY)
note(b, 32, 368, 300, "key", "Правило",
     "<p>Букв <b>m</b>, длина слова <b>k</b> - всего слов m<sup>k</sup>.</p><p>К, О, Т длины 3: 3<sup>3</sup> = 27. Длины 4: 3<sup>4</sup> = 81.</p>", size=13)
note(b, 372, 96, 316, "plain", "Слова длиннее",
     "<p>Длина растёт - количество растёт быстро:</p>"
     "<p>К, О, Т длины 5: 3<sup>5</sup> = 243. Семь букв длины 5: 7<sup>5</sup> = 16 807.</p>"
     "<p>Компьютеру такие количества не страшны.</p>", size=13)

b = slide("template", "basics", "Основы", "Шаблон программы")
b.title("Шаблон программы", "Задание 8 · основы")
code = 'letters = sorted("кот")\nn = 0\nfor a in letters:\n    for b in letters:\n        for c in letters:\n            n += 1\n            s = a + b + c\n            if s[0] == "к":\n                print(n)'
b.panel(32, 96, 350, 210, "plain", "Всё решение целиком")
pcode(b, 48, 116, 320, code, mark_lines=(7,), size=13)
note(b, 404, 96, 284, "plain", "Что тут что",
     "<p>Три цикла собирают все 27 слов по одному.</p>"
     "<p><b>n</b> считает номер слова, <b>s</b> - само слово.</p>", size=13)
note(b, 404, -1, 284, "key", "Меняется одна строка",
     "<p>Жёлтая строка <b>if</b> - условие задачи. Всё остальное в решениях задания 8 выглядит так же.</p>", size=13)
note(b, 404, -1, 284, "warn", "А печать?",
     "<p>Что печатать и когда - зависит от вопроса задачи. Это отдельная тема: слайды группы «Ответ».</p>", size=13)

b = slide("product", "subtle", "Тонкости", "Тот же перебор короче: product")
b.title("Тот же перебор короче: product", "Задание 8 · тонкости")
code = 'from itertools import product\n\nn = 0\nfor t in product(sorted("кот"), repeat=3):\n    n += 1\n    s = "".join(t)'
b.panel(32, 96, 350, 156, "plain", "Вторая запись")
pcode(b, 48, 116, 320, code, mark_lines=(3,), size=13)
note(b, 404, 96, 284, "key", "Что изменилось",
     "<p>Один цикл вместо трёх. <b>t</b> - кортеж букв, например (\"к\", \"о\", \"т\"). Из него склеиваем слово: s = \"\".join(t).</p>", size=13)
note(b, 404, -1, 284, "plain", "Слов столько же",
     "<p>Тот же порядок, те же 27 слов, те же номера. Проверка и ответ не меняются.</p>", size=13)
note(b, 32, 370, 656, "warn", "Когда какой записью пользоваться",
     "<p>Основное решение - <b>вложенными циклами</b>: по одной строке на каждую букву слова. product - короткая запись того же перебора: она выручает, когда букв много и циклов было бы пять-шесть.</p>", size=13)

# ============ ОТВЕТ ============

b = slide("num", "solutions", "Ответ", "Номер слова - это счётчик")
b.title("Номер слова - это счётчик", "Задание 8 · ответ")
ptext(b, 32, 71, 300, "<p>Какой номер у слова <b>КОТ</b>? Счётчик <b>n</b> пробегает все слова - и в этот момент равен ответу:</p>", 13, 3, color=BODY)
b.panel(32, 138, 220, 200, "plain", "Список")
numlist(b, 48, 168, list(enumerate(W[:6], 1)), hi=(6,))
badge(b, 166, 292, "6", role="good", w=56)
code = 'n = 0\nfor a in letters:\n    for b in letters:\n        for c in letters:\n            n += 1\n            s = a + b + c\n            if s == "кот":\n                print(n)'
b.panel(372, 96, 316, 200, "key", "Решение")
pcode(b, 388, 116, 286, code, mark_lines=(4, 6), size=12)
note(b, 32, 352, 316, "key", "Как это работает",
     "<p><b>n += 1</b> стоит до if: номер считается для <b>каждого</b> слова, а if лишь ловит момент, когда s - нужное слово.</p>", size=13)
note(b, 372, 310, 316, "bad", "Ловушка",
     "<p>Если спрятать <b>n += 1</b> внутрь if, счёт будут получать только подходящие слова - и все номера сломаются.</p>", size=13)

b = slide("first", "solutions", "Ответ", "Первое подходящее: break")
b.title("Первое подходящее: break", "Задание 8 · ответ")
ptext(b, 32, 71, 300, "<p>Номер <b>первого</b> слова с последней буквой <b>О</b>:</p>", 13, 2, color=BODY)
b.panel(32, 118, 220, 200, "plain", "Список")
numlist(b, 48, 150, list(enumerate(W[:6], 1)), hi=(2,))
badge(b, 166, 194, "2", role="good", w=56)
ptext(b, 32, 338, 300, "<p>Подошло слово <b>кко</b> - печатаем его номер и <b>break</b>: дальше перебирать незачем.</p>", 13, 3, color=BODY)
code = 'n = 0\nfor a in letters:\n    for b in letters:\n        for c in letters:\n            n += 1\n            s = a + b + c\n            if s[-1] == "о":\n                print(n)\n                break'
b.panel(372, 96, 316, 208, "key", "Решение")
pcode(b, 388, 116, 286, code, mark_lines=(6, 8), size=12)
note(b, 32, 396, 316, "key", "Почему break",
     "<p>Первое подходящее слово уже найдено - всё, что перебирается после, ответ не изменит. break экономит перебор.</p>", size=13)
note(b, 372, 318, 316, "warn", "Куда он выходит",
     "<p>break стоит внутри всех трёх циклов - и выходит из <b>всех сразу</b>: перебор заканчивается совсем.</p>", size=13)

b = slide("last", "solutions", "Ответ", "Последнее подходящее")
b.title("Последнее подходящее", "Задание 8 · ответ")
ptext(b, 32, 71, 300, "<p>Номер <b>последнего</b> слова с первой буквой <b>К</b> - это весь блок «к…», до №9:</p>", 13, 2, color=BODY)
b.panel(32, 118, 220, 250, "plain", "Блок на «к»")
numlist(b, 48, 148, list(enumerate(W[:9], 1)), hi=(9,), size=13, step=22)
badge(b, 166, 330, "9", role="good", w=56)
code = 'n = 0\nmax_n = 0\nfor a in letters:\n    for b in letters:\n        for c in letters:\n            n += 1\n            s = a + b + c\n            if s[0] == "к":\n                max_n = n\nprint(max_n)'
b.panel(372, 96, 316, 216, "key", "Решение")
pcode(b, 388, 116, 286, code, mark_lines=(8, 9), size=12)
note(b, 32, 382, 316, "key", "Останется последний",
     "<p>Перебор не останавливаем: каждый подходящий перезаписывает <b>max_n</b>. Когда слова кончатся, в max_n - последний.</p>", size=13)
note(b, 372, 326, 316, "bad", "Ловушка",
     "<p><b>print</b> - после циклов. Внутри if он напечатал бы 1, 2, 3… - все девять номеров по очереди, а не итог.</p>", size=13)

b = slide("parity", "solutions", "Ответ", "Чётный или нечётный номер")
b.title("Чётный или нечётный номер", "Задание 8 · ответ")
ptext(b, 32, 71, 656, "<p>Условие про номер слова - это проверка остатка <b>n % 2</b>. Остаток от деления на 2 у чётных чисел 0, у нечётных 1:</p>", 13, 2, color=BODY)
b.chip(88, 118, "нечётные", role="bad", w=86)
b.chip(330, 118, "чётные", role="good", w=76)
for j, ch in enumerate("13579"):
    b.cell(64 + j * 46, 148, ch, w=36, h=36, role="bad", size=17)
    ptext(b, 64 + j * 46, 192, 36, "<p style='text-align:center'>1</p>", 12, 1, color=BODY)
for j, ch in enumerate("2468"):
    b.cell(64 + j * 46 + 230, 148, ch, w=36, h=36, role="good", size=17)
    ptext(b, 64 + j * 46 + 230, 192, 36, "<p style='text-align:center'>0</p>", 12, 1, color=BODY)
pcode(b, 32, 232, 316, 'if n % 2 == 0:   # номер чётный\nif n % 2 == 1:   # номер нечётный\nif n % 2 != 0:   # то же, что == 1', size=13)
note(b, 372, 232, 316, "key", "Пример",
     "<p>Слово <b>КОТ</b> - №6. 6 % 2 = 0 - чётный номер. Соседнее <b>ККТ</b> - №3, 3 % 2 = 1 - нечётный.</p>", size=13)
note(b, 32, 316, 316, "bad", "Ловушка",
     "<p>Чётность проверяем у <b>номера n</b>, а не у букв слова. n % 2 - про место слова в списке, буквы тут ни при чём.</p>", size=13)
note(b, 372, 356, 316, "plain", "Где это в решении",
     "<p>Строка if собирает условия через <b>and</b>:</p><p><code>if n % 2 == 0 and s[-1] == \"о\":</code></p>", size=13)

b = slide("k", "solutions", "Ответ", "Сколько подходящих: счётчик k")
b.title("Сколько подходящих: счётчик k", "Задание 8 · ответ")
ptext(b, 32, 71, 300, "<p>Сколько слов начинается с буквы <b>К</b>? Весь блок «к…», номера 1-9:</p>", 13, 2, color=BODY)
b.panel(32, 118, 220, 250, "plain", "Блок на «к»")
numlist(b, 48, 148, list(enumerate(W[:9], 1)), hi=tuple(range(1, 10)), size=13, step=22)
badge(b, 166, 330, "9", role="good", w=56)
code = 'n = 0\nk = 0\nfor a in letters:\n    for b in letters:\n        for c in letters:\n            n += 1\n            s = a + b + c\n            if s[0] == "к":\n                k += 1\nprint(k)'
b.panel(372, 96, 316, 216, "key", "Решение")
pcode(b, 388, 116, 286, code, mark_lines=(1, 8), size=12)
note(b, 32, 382, 316, "key", "Два счётчика",
     "<p><b>n</b> - номер текущего слова (считает все), <b>k</b> - счётчик ответа: прибавляет 1 только когда if пропустил слово.</p>", size=13)
note(b, 372, 326, 316, "bad", "Ловушка",
     "<p><b>print(k)</b> - после циклов. Внутри он печатал бы 1, 2, 3… 9 - каждое нарастающее значение, а не одно итоговое.</p>", size=13)

b = slide("minmax", "solutions", "Ответ", "Первое и последнее: min_n и max_n")
b.title("Первое и последнее: min_n и max_n", "Задание 8 · ответ")
ptext(b, 32, 71, 300, "<p>Разность номеров последнего и первого слов, где есть буква <b>О</b>. Таких слов 19 - от №2 до №26:</p>", 13, 3, color=BODY)
b.panel(32, 136, 220, 96, "plain", "Первое")
numlist(b, 48, 168, [(2, "кко"), (3, "ккт")], hi=(2,), size=13, step=22)
b.panel(32, 246, 220, 96, "plain", "Последнее")
numlist(b, 48, 278, [(25, "тто"), (26, "ттт")], hi=(25,), size=13, step=22)
badge(b, 268, 224, "26 - 2 = 24", role="good", w=110)
code = 'n = 0\nmin_n = 0\nmax_n = 0\nfor a in letters:\n    for b in letters:\n        for c in letters:\n            n += 1\n            s = a + b + c\n            if "о" in s:\n                if min_n == 0:\n                    min_n = n\n                max_n = n\nprint(max_n - min_n)'
b.panel(372, 96, 316, 256, "key", "Решение")
pcode(b, 388, 116, 286, code, mark_lines=(8, 9, 10, 11), size=11)
note(b, 32, 358, 316, "key", "Два запоминателя",
     "<p><b>max_n</b> перезаписывается каждый раз - после циклов там последний. <b>min_n</b> запоминает один раз: пока он 0, первого ещё не было.</p>", size=13)
note(b, 372, 366, 316, "bad", "Ловушка",
     "<p>Здесь break нельзя: остановимся на первом - не узнаем последнее. Досматриваем до конца.</p>", size=13)

b = slide("sum", "solutions", "Ответ", "Сумма номеров: копилка sm")
b.title("Сумма номеров: копилка sm", "Задание 8 · ответ")
ptext(b, 32, 71, 300, "<p>Сумма номеров слов, которые начинаются и заканчиваются на <b>К</b>. Это <b>ккк</b>, <b>кок</b> и <b>ктк</b>:</p>", 13, 3, color=BODY)
words_sum = [("1", "ккк"), ("+4", "кок"), ("+7", "ктк"), ("= 12", "")]
y = 142
for acc, wd in words_sum:
    last = wd == ""
    b.cell(40, y, acc, w=64, h=34, role="key" if last else "plain", size=16)
    if wd:
        b.arrow((110, y + 17), (146, y + 17), width=3)
        b.cell(152, y, wd, w=64, h=34, size=16)
    y += 44
code = 'n = 0\nsm = 0\nfor a in letters:\n    for b in letters:\n        for c in letters:\n            n += 1\n            s = a + b + c\n            if s[0] == "к" and s[-1] == "к":\n                sm += n\nprint(sm)'
b.panel(372, 96, 316, 216, "key", "Решение")
pcode(b, 388, 116, 286, code, mark_lines=(1, 8), size=12)
note(b, 32, 330, 316, "key", "Копилка",
     "<p><b>sm += n</b> - копилка: подходит слово - бросаем его номер. После циклов в sm лежит сумма.</p>", size=13)
note(b, 372, 326, 316, "warn", "Не перепутать",
     "<p><b>k += 1</b> считает, <b>сколько</b> слов подходит. <b>sm += n</b> собирает <b>сумму номеров</b>. Разные вопросы - разные копилки.</p>", size=13)

# ============ ПРОВЕРКИ ============

b = slide("index", "code", "Проверки", "Буква по номеру: s[0] и s[-1]")
b.title("Буква по номеру: s[0] и s[-1]", "Задание 8 · проверки")
ptext(b, 32, 71, 656, "<p>У каждой буквы слова есть номер места. В Python места считаются <b>с нуля</b>, а отрицательные номера ведут с конца:</p>", 13, 2, color=BODY)
word_cells(b, 230, 150, "КОТ")
idx_labels(b, 230, 150, "КОТ")
pcode(b, 32, 246, 316, 'if s[0] == "к":     # первая\nif s[-1] == "т":    # последняя\nif s[1] == "о":     # вторая', size=13)
ptext(b, 32, 330, 316, "<p style='color:#566076'>Например, слов с последней буквой «т» - 9.</p>", 13, 2, color=GREY)
note(b, 372, 246, 316, "bad", "Ловушка",
     "<p>Первое место - <b>s[0]</b>, а не s[1]. А <b>s[3]</b> у слова из трёх букв не существует: программа упадёт с ошибкой.</p>", size=13)
note(b, 372, -1, 316, "key", "Отрицательные места",
     "<p>s[-1] - последняя буква, s[-2] - предпоследняя. Это удобно: не надо знать длину слова.</p>", size=13)

b = slide("in", "code", "Проверки", "Буква и набор: in и not in")
b.title("Буква и набор: in и not in", "Задание 8 · проверки")
ptext(b, 32, 71, 656, "<p>Оператор <b>in</b> проверяет «среди». Два направления - и оба встречаются в задачах:</p>", 13, 1, color=BODY)
pcode(b, 32, 100, 316, 'if s[0] in "ко":   # первая - к или о\nif "о" in s:       # в слове есть о\nif "ж" not in s:   # буквы ж в слове нет', size=12)
ptext(b, 32, 180, 316, "<p style='color:#566076'>Слов с первой «к» или «о» - 18. Слов, где есть «о», - 19.</p>", 12, 2, color=GREY)
word_cells(b, 396, 112, "КОТ", hi=(0,))
b.arrow((444, 132), (480, 132), width=3)
b.chip(486, 120, "ко", role="key", w=48)
pcode(b, 396, 196, 260, '"о" in s', size=14)
ptext(b, 396, 240, 292, "<p style='color:#566076'>проверяет все буквы слова сразу</p>", 12, 1, color=GREY)
note(b, 32, 226, 316, "key", "Как читать",
     "<p><b>s[0] in \"ко\"</b> - первая буква среди набора «ко».</p><p><b>\"о\" in s</b> - буква «о» среди всех букв слова.</p>", size=13)
note(b, 372, 286, 316, "bad", "Ловушка",
     "<p>Не перепутай направление: буква <b>in</b> слове - есть ли она там; слово <b>in</b> набору - из чего начинается слово. Наоборот - бессмыслица.</p>", size=13)

b = slide("count", "code", "Проверки", "Сколько раз встретилась: count")
b.title("Сколько раз встретилась: count", "Задание 8 · проверки")
ptext(b, 32, 71, 340, "<p>s.count(\"к\") говорит, сколько букв «к» в слове. Условие «ровно одна к» ловит 12 слов:</p>", 13, 2, color=BODY)
word_cells(b, 40, 124, "ККО", hi=(0, 1))
ptext(b, 186, 136, 120, "<p>две «к»</p>", 13, 1, color=BODY)
pcode(b, 32, 186, 316, 'if s.count("к") == 1:  # ровно одна к\nif s.count("к") == 2:  # ровно две к\nif s.count("к") >= 2:  # не меньше двух', size=12)
note(b, 32, 266, 316, "key", "Группа букв",
     "<p>«Одна буква к или о» - сумма двух count:</p><p><code>s.count(\"к\") + s.count(\"о\") == 1</code></p><p>Таких слов - 6.</p>", size=13)
note(b, 372, 96, 316, "bad", "Главная ловушка",
     "<p><b>s.count(\"ко\")</b> ищет не буквы по отдельности, а пары «ко» <b>подряд</b>!</p>"
     "<p>Буквы «или к, или о» считает только сумма count. Это самая частая ошибка задания 8.</p>", size=13)

b = slide("neighbors", "code", "Проверки", "Соседние буквы")
b.title("Соседние буквы", "Задание 8 · проверки")
ptext(b, 32, 71, 336, "<p>«Рядом» - значит идут подряд. Пара букв в кавычках проверяется оператором in:</p>", 13, 2, color=BODY)
word_cells(b, 40, 122, "КОТ", hi=(0, 1))
ptext(b, 40, 176, 140, "<p>«ко» подряд</p>", 13, 1, color=BODY)
pcode(b, 32, 212, 316, 'if "ко" in s:      # к и о рядом\nif "тт" not in s:  # двух т подряд нет', size=12)
ptext(b, 32, 268, 316, "<p style='color:#566076'>Слов с парой «ко» - 6. Слов с парой «ок» - 6.</p>", 12, 2, color=GREY)
note(b, 32, 316, 316, "bad", "Порядок важен",
     "<p>«ко» и «ок» - разные пары: к перед о и о перед к. Смотри в условии, какая именно сторона.</p>", size=13)
note(b, 372, 96, 316, "key", "Хитрые условия про соседей",
     "<p>«Согласная не рядом с Б», «буквы чередуются» - такие проверяют по местам: в цикле смотрят пары <b>s[i]</b> и <b>s[i + 1]</b>.</p>"
     "<p>Как это делается - в уроках про соседние буквы.</p>", size=13)
note(b, 372, -1, 316, "plain", "Почему это работает",
     "<p>\"ко\" in s перебирает все места слова и ищет, не начинается ли с этого места пара «ко».</p>", size=13)

b = slide("set", "code", "Проверки", "Все буквы различны: len(set(s))")
b.title("Все буквы различны: len(set(s))", "Задание 8 · проверки")
ptext(b, 32, 71, 336, "<p><b>set(s)</b> собирает из слова разные буквы без повторов. Считаем их через len:</p>", 13, 2, color=BODY)
word_cells(b, 40, 116, "ККО")
b.arrow((132, 138), (172, 138), width=3)
for j, ch in enumerate("КО"):
    b.cell(176 + j * 46, 116, ch, w=40, h=44, role="key", size=22)
ptext(b, 176, 170, 120, "<p>set: 2 буквы</p>", 12, 1, color=BODY)
pcode(b, 32, 200, 316, 'if len(set(s)) == len(s):  # все разные\nif len(set(s)) == 2:       # ровно 2 разные', size=12)
ptext(b, 32, 262, 316, "<p style='color:#566076'>Все буквы разные - у 6 слов. Ровно две разные - у 18.</p>", 12, 2, color=GREY)
note(b, 372, 96, 316, "key", "Две длины",
     "<p><b>len(s)</b> - длина слова, у «кко» это 3.</p><p><b>len(set(s))</b> - сколько <b>разных</b> букв, у «кко» их 2.</p>"
     "<p>Все различны - когда эти два числа равны.</p>", size=13)
note(b, 372, -1, 316, "plain", "Ещё варианты условия",
     "<p>«Ровно k различных» - len(set(s)) == k. «Одна буква повторяется» - len(set(s)) &lt; len(s).</p>", size=13)

b = slide("two_counts", "code", "Проверки", "Каких букв больше: два count")
b.title("Каких букв больше: два count", "Задание 8 · проверки")
ptext(b, 32, 71, 336, "<p>Условие сравнивает два счётчика: считаем каждую букву своим count и сравниваем результаты:</p>", 13, 3, color=BODY)
pcode(b, 32, 140, 316, 'if s.count("к") > s.count("о"):   # «к» больше\nif s.count("к") == s.count("о"):  # поровну', size=12)
ptext(b, 32, 192, 316, "<p style='color:#566076'>Слов, где «к» больше, чем «о», - 10.</p>", 12, 1, color=GREY)
word_cells(b, 40, 226, "ТКК", hi=(1, 2))
ptext(b, 40, 282, 130, "<p>«к» - 2, «о» - 0</p>", 12, 1, color=BODY)
note(b, 32, 324, 316, "bad", "Ловушка",
     "<p>Справа тоже нужен count: писать <b>s.count(\"к\") &gt; \"о\"</b> нельзя - это сравнение числа со строкой.</p>", size=13)
note(b, 372, 96, 316, "key", "Группы букв",
     "<p>«Гласных не меньше, чем согласных» - сравнивают <b>суммы</b> count:</p>"
     "<p><code>s.count(\"а\") + s.count(\"о\") &gt;= s.count(\"к\") + s.count(\"т\")</code></p>"
     "<p>Каждой букве группы - свой счётчик.</p>", size=13)

b = slide("perm", "code", "Проверки", "Одни и те же буквы: sorted")
b.title("Одни и те же буквы: sorted", "Задание 8 · проверки")
ptext(b, 32, 71, 336, "<p>«Слово составлено из букв слова ТОК» - буквы те же, порядок любой. sorted расставляет их по алфавиту:</p>", 13, 3, color=BODY)
b.cell(40, 140, "КОТ", w=90, h=44, size=22)
b.cell(160, 140, "ТОК", w=90, h=44, size=22)
b.arrow((85, 188), (130, 218), width=3)
b.arrow((205, 188), (160, 218), width=3)
b.cell(108, 220, "КОТ", w=94, h=44, role="key", size=22)
ptext(b, 108, 272, 94, "<p style='text-align:center'>sorted одинаков</p>", 11, 1, color=GREY)
pcode(b, 32, 312, 316, 'if sorted(s) == sorted("ток"):  # из букв ТОК', size=12)
ptext(b, 32, 350, 316, "<p style='color:#566076'>Таких слов - 6: все перестановки.</p>", 12, 1, color=GREY)
note(b, 32, 384, 316, "bad", "Ловушка",
     "<p><b>set</b> тут не работает: он теряет повторы. У «кко» и «оок» наборы букв одинаковы, а слова разные - сравнивай sorted.</p>", size=13)
note(b, 372, 96, 316, "key", "Почему это работает",
     "<p>Одни и те же буквы в любом порядке после сортировки дают <b>одну и ту же</b> строку. Строки разошлись - значит, и буквы разные.</p>", size=13)
note(b, 372, -1, 316, "plain", "Где буквы не важны",
     "<p>Важны и повторения: у «оок» три буквы, у «ок» две - sorted это видит, а set нет.</p>", size=13)

b = slide("alphabet", "code", "Проверки", "По алфавиту: сравнение строк")
b.title("По алфавиту: сравнение строк", "Задание 8 · проверки")
ptext(b, 32, 71, 656, "<p>Python умеет сравнивать буквы: «к» &lt; «о» &lt; «т». А если сравнить соседние буквы слова - получится проверка «по алфавиту»:</p>", 13, 2, color=BODY)
pcode(b, 32, 122, 316, 'if s[0] <= s[1] <= s[2]:   # по алфавиту\n\nif "".join(sorted(s)) == s  # то же самое', size=12)
ptext(b, 32, 202, 316, "<p style='color:#566076'>По алфавиту идут 10 слов, среди них - КОТ.</p>", 12, 1, color=GREY)
word_cells(b, 40, 244, "КОТ", hi=(0, 1, 2))
ptext(b, 196, 256, 180, "<p>к ≤ о ≤ т ✓</p>", 14, 1, color=BODY)
note(b, 32, 308, 316, "key", "Цепочка сравнений",
     "<p><b>s[0] &lt;= s[1] &lt;= s[2]</b> - это Python-сокращение для «и первая не больше второй, и вторая не больше третьей».</p>", size=13)
note(b, 372, 122, 316, "plain", "Второй способ",
     "<p>\"\".join(sorted(s)) == s: если сортировка ничего не поменяла, слово уже было по алфавиту. Запись длиннее - смысл тот же.</p>", size=13)

# ============ ЧИСЛА (вариация б) ============

b = slide("numbers", "formulas", "Числа", "Числа перебирают так же")
b.title("Числа перебирают так же", "Задание 8 · числа")
b.panel(32, 96, 316, 156, "plain", "Числа в диапазоне")
pcode(b, 48, 116, 286, 'for i in range(1332, 5433):\n    n += 1\n    s = str(i)\n    if s[-1] == "7":\n        k += 1', size=12)
ptext(b, 48, 222, 286, "<p style='color:#566076'>410 чисел с последней цифрой 7</p>", 11, 1, color=GREY)
b.panel(372, 96, 316, 156, "plain", "Кодовые слова из цифр")
pcode(b, 388, 116, 286, 'for t in product("0123", repeat=4):\n    s = "".join(t)\n    if s[0] == "1":\n        k += 1', size=12)
ptext(b, 388, 222, 286, "<p style='color:#566076'>из 16 слов на «1» начинается 8</p>", 11, 1, color=GREY)
note(b, 32, 266, 316, "key", "Запись числа - это строка",
     "<p><b>str(i)</b> превращает число в запись: 1332 → \"1332\". Дальше всё знакомое: s[-1] - последняя цифра, count, in.</p>", size=13)
note(b, 372, 266, 316, "key", "Кодовые слова - это слова",
     "<p>Слова заданной длины из цифр - тот же шаблон перебора, что у букв. Цифры перебирают в порядке 0, 1, 2…</p>", size=13)
note(b, 32, -1, 316, "bad", "Ловушка",
     "<p>Число само не бывает с нуля впереди - а кодовое слово бывает: «0123». Если условие запрещает, добавь <b>s[0] != \"0\"</b>.</p>", size=13)

b = slide("digits", "formulas", "Числа", "Цифры больше 9: int(c, 16)")
b.title("Цифры больше 9: int(c, 16)", "Задание 8 · числа")
ptext(b, 32, 71, 656, "<p>В шестнадцатеричной системе цифр 16 - после 9 идут буквы. У каждой цифры есть <b>значение</b>:</p>", 13, 2, color=BODY)
hexrow = [("0", "0"), ("1", "1"), ("…", "…"), ("9", "9"), ("a", "10"), ("b", "11"), ("c", "12"), ("d", "13"), ("e", "14"), ("f", "15")]
for j, (ch, val) in enumerate(hexrow):
    x = 40 + j * 64
    hi = j >= 4 and ch != "…"
    b.cell(x, 122, ch, w=52, h=40, role="key" if hi else "plain", size=19)
    ptext(b, x, 172, 52, f"<p style='text-align:center'>{val}</p>", 12, 1, color=BODY)
pcode(b, 32, 212, 316, 'if int(c, 16) % 2 == 0:  # цифра чётная\nsum(int(c, 16) > 9 for c in s)  # цифр > 9', size=12)
ptext(b, 32, 272, 316, "<p style='color:#566076'>Цифра «a» - это 10, она чётная. «c» - это 12.</p>", 12, 2, color=GREY)
note(b, 372, 212, 316, "key", "int переводит запись в значение",
     "<p>int(c, 16) говорит: c - запись цифры в шестнадцатеричной системе, дай её значение. «a» → 10, «c» → 12.</p>", size=13)
note(b, 372, -1, 316, "bad", "Ловушка",
     "<p>Сравнить <b>\"a\" &gt; 9</b> нельзя: слева строка, справа число. Сначала int(c, 16) - потом сравнивай.</p>", size=13)

b = slide("divsum", "formulas", "Числа", "Делимость и сумма цифр")
b.title("Делимость и сумма цифр", "Задание 8 · числа")
ptext(b, 32, 71, 336, "<p>int(s, 6) превращает запись в само число. Дальше - обычная математика:</p>", 13, 2, color=BODY)
pcode(b, 32, 124, 316, 'if int(s, 6) % 3 == 0:          # делится на 3\nif sum(int(c, 6) for c in s) % 3 == 0', size=12)
ptext(b, 32, 186, 316, "<p style='color:#566076'>s - запись, поэтому s % 3 не работает: сначала int.</p>", 12, 2, color=GREY)
b.panel(372, 96, 316, 118, "plain", "Пример: 543 в шестеричной")
ptext(b, 392, 140, 280, "<p>543<sub>6</sub> = 5·36 + 4·6 + 3 = <b>207</b></p>"
                      "<p>207 делится на 3. Сумма цифр 5+4+3 = 12 - тоже.</p>", 13, 3, color=BODY)
note(b, 32, 252, 316, "key", "Остаток - это делимость",
     "<p>x % 3 == 0 значит «делится на 3 без остатка». Так проверяют делимость на любое число: % k == 0.</p>", size=13)
note(b, 372, 228, 316, "warn", "Куда это в решении",
     "<p>Строка if у перебора чисел: <code>if int(s, 6) % 3 == 0:</code> - и дальше счётчик k, как обычно.</p>", size=13)

# ============ ВЫВОД ============
out = []
for key, group, label, title, b in SLIDES:
    payload = b.payload()
    out.append({"key": key, "group": group, "group_label": label, "title": title, **payload})
json.dump(out, sys.stdout, ensure_ascii=False)
