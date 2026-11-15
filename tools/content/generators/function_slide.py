import json
import sys

sys.path.insert(0, "tools/content")
from boardkit import *

b = Board()
b.title("Что такое функция? Три уровня", "Функции")


def row(y, h, label, idea, inp, out, word=False):
    b.panel(32, y, 656, h, "plain", label)
    b.text(216, y + 14, 460, f"<p>{idea}</p>", size=14, color=BODY)
    cy = y + 46
    size = 15 if word else 30
    with b.group():
        b.card(48, cy, 76, 62, text=inp, size=size, font=None if word else "mono", shadow=3, radius=10)
        b.arrow((132, cy + 31), (160, cy + 31))
        b.card(170, cy - 3, 168, 68, role="key", radius=12)
        b.arrow((350, cy + 31), (378, cy + 31))
        b.card(388, cy, 76, 62, role="good", text=out, size=size, font=None if word else "mono", shadow=3, radius=10)
    return cy


cy = row(66, 132, "1 · В жизни", "Функция — это <b>действие</b>, полезное для нас", "вода", "кипяток", word=True)
b.kettle(178, cy + 3, 54)
b.text(236, cy + 12, 100, "<p><b>Чайник<br>кипятит</b></p>", size=14, font="display")
b.kettle(480, cy + 4, 50, burnt=True)
b.text(536, cy - 2, 146, '<p>Сгореть без воды — тоже действие, но не полезное. <b><span style="color:#e11d48">Не функция</span></b></p>', size=12, color=BODY, lines=4)

cy = row(212, 132, "2 · В математике", 'Действие превращает <b>входное</b> число в <b>выходное</b> по <b><span style="color:#2f5bd3">уравнению</span></b>', "5", "59")
b.text(170, cy + 21, 168, '<p style="text-align:center">f(x) = 2x² + 3x − 6</p>', size=12, font="mono")
b.text(482, cy + 6, 200, "<p>f(<mark>5</mark>) = 2·<mark>5</mark>² + 3·<mark>5</mark> − 6</p>", size=11.5, font="mono")
b.text(514, cy + 30, 160, '<p>= <span style="color:#147b40;font-size:24px">59</span></p>', size=11.5, font="mono")

cy = row(358, 164, "3 · В информатике", 'Смысл тот же, только правило теперь — <b><span style="color:#2f5bd3">программа</span></b>', "5", "59")
b.text(170, cy + 20, 168, '<p style="text-align:center">Программа</p>', size=15, font="display")
b.code(482, cy - 10, 196, "x = 5\na = 2\nb = 3\nc = -6\ny = a*x**2 + b*x + c\nprint(y)  # 59", mark_lines=(4,), size=11.5)

json.dump(b.payload(), sys.stdout, ensure_ascii=False)
