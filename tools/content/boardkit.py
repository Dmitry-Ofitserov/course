"""Сборка слайдов из элементов доски: фигуры с тенью и заголовком, стрелки, текст, рисунки.

Слайд хранит доску (её можно править в редакторе) и HTML, который делает тот же renderBoardHtml,
что и редактор: tools/content/render_board.sh. Цвета ролей — как BOARD_ROLES во frontend.
"""

import json
import math
import os
import shlex
import subprocess
import uuid

W, H = 720, 540
INK = "#141a2a"
GREY = "#566076"
BODY = "#2a3142"
ROLES = {
    "plain": {"fill": "#ffffff", "shadow": INK, "chip": INK, "chipText": "#ffffff"},
    "bad": {"fill": "#ffe6eb", "shadow": "#ee2b54", "chip": "#e11d48", "chipText": "#ffffff"},
    "good": {"fill": "#e3f7ea", "shadow": "#1eb861", "chip": "#147b40", "chipText": "#ffffff"},
    "key": {"fill": "#e4ebfd", "shadow": "#2f5bd3", "chip": "#2f5bd3", "chipText": "#ffffff"},
    "warn": {"fill": "#fff3c9", "shadow": "#e0a800", "chip": "#f5bf03", "chipText": INK},
}
RED, GREEN, BLUE, YELLOW = "#e11d48", "#147b40", "#2f5bd3", "#f5bf03"
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

KETTLE = [
    {"d": "M30 30L24 88H76L70 30Z", "fill": "#ffffff", "stroke": INK, "width": 5},
    {"d": "M34 30Q50 16 66 30", "stroke": INK, "width": 5},
    {"d": "M46 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z", "fill": "#ffffff", "stroke": INK, "width": 5},
    {"d": "M71 38C97 38 97 76 75 78", "stroke": INK, "width": 5},
    {"d": "M29 46L11 34L14 29L30 37", "fill": "#ffffff", "stroke": INK, "width": 5},
]
WATER = [{"d": "M33 58q6-6 12 0t12 0t11 0M32 70q6-6 12 0t12 0t12 0", "stroke": BLUE, "width": 5}]
BURNT = [
    {"d": "M30 98q4-9 8 0M46 98q4-11 8 0M62 98q4-9 8 0", "stroke": RED, "width": 5},
    {"d": "M40 52l20 20M60 52L40 72", "stroke": RED, "width": 5},
]


def _id():
    return uuid.uuid4().hex[:12]


class Board:
    def __init__(self):
        self.objects = []
        self._group = None

    def group(self):
        """with board.group(): всё созданное внутри двигается вместе."""
        board = self

        class _G:
            def __enter__(self):
                board._group = _id()

            def __exit__(self, *exc):
                board._group = None

        return _G()

    def _add(self, obj):
        obj["id"] = _id()
        if self._group:
            obj["group"] = self._group
        self.objects.append(obj)
        return obj

    def shape(self, x, y, w, h, kind="rect", **look):
        obj = {"type": "shape", "kind": kind, "x": x, "y": y, "w": w, "h": h}
        obj.update({k: v for k, v in look.items() if v is not None})
        return self._add(obj)

    def card(self, x, y, w, h, role="plain", text=None, title=None, shadow=4, radius=12, font=None, size=None, color=None, bold=None):
        r = ROLES[role]
        return self.shape(
            x, y, w, h, fill=r["fill"], stroke=INK, strokeWidth=2, radius=radius, shadow=shadow, shadowColor=r["shadow"],
            text=text, font=font, fontSize=size, textColor=color, bold=bold,
            title=title, titleFill=r["chip"] if title else None, titleColor=r["chipText"] if title else None,
        )

    def panel(self, x, y, w, h, role, title):
        return self.card(x, y, w, h, role=role, title=title, shadow=6, radius=16)

    def chip(self, x, y, label, role="plain", w=None):
        r = ROLES[role]
        w = w or round(len(label) * 9.1 + 22)
        return self.shape(x, y, w, 24, fill=r["chip"], stroke=INK, strokeWidth=2, radius=8,
                          text=label.upper(), textColor=r["chipText"], font="mono", fontSize=13)

    def cell(self, x, y, label, w=40, h=44, role="plain", size=22, fill=None):
        obj = self.card(x, y, w, h, role=role, text=label, shadow=3, radius=10, font="mono", size=size)
        if fill:
            obj["fill"] = fill
        return obj

    def mark(self, x, y, kind, size=28):
        fill, label, color = {"ok": ("#1eb861", "✓", "#ffffff"), "no": (RED, "✗", "#ffffff"),
                              "ask": (YELLOW, "?", INK), "note": (BLUE, "!", "#ffffff")}[kind]
        return self.shape(x, y, size, size, kind="ellipse", fill=fill, stroke=INK, strokeWidth=2,
                          text=label, textColor=color, fontSize=round(size * 0.55))

    def marker(self, x, y, w, h):
        return self.shape(x, y, w, h, fill=YELLOW, radius=5, opacity=0.45)

    def ring(self, x, y, w, h, color=RED):
        return self.shape(x, y, w, h, kind="ellipse", stroke=color, strokeWidth=2.5)

    def brace(self, x, y, w, h=18, color=BLUE, rotation=0):
        return self.shape(x, y, w, h, kind="brace", stroke=color, strokeWidth=3, rotation=rotation or None)

    def line(self, points, color=INK, width=3, dash=False):
        obj = {"type": "line", "points": [[round(px, 2), round(py, 2)] for px, py in points], "color": color, "width": width}
        if dash:
            obj["dash"] = True
        return self._add(obj)

    def arrow(self, a, b, color=INK, width=3.5, head=None):
        length = math.dist(a, b)
        head = head or min(length * 0.4, max(12, width * 4))
        back = math.atan2(a[1] - b[1], a[0] - b[0])
        wing = lambda turn: (b[0] + head * math.cos(back + turn), b[1] + head * math.sin(back + turn))
        return self.line([a, b, wing(math.pi / 7), b, wing(-math.pi / 7)], color=color, width=width)

    def text(self, x, y, w, html, size=16, font="golos", color=None, lines=1):
        obj = {"type": "text", "x": x, "y": y, "w": w, "h": round(size * 1.5 * lines), "scale": size / 16, "html": html}
        if font:
            obj["font"] = font
        if color:
            obj["color"] = color
        return self._add(obj)

    def title(self, html, tag=None):
        self.text(32, 20, 520, f"<p><b>{html}</b></p>", size=22, font="display", color=INK)
        if tag:
            self.text(470, 27, 218, f'<p style="text-align:right">{tag.upper()}</p>', size=11, font="mono", color=GREY)

    def code(self, x, y, w, src, mark_lines=(), size=13):
        esc = src.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").split("\n")
        body = "\n".join(f"<mark>{line}</mark>" if i in mark_lines else line for i, line in enumerate(esc))
        return self.text(x, y, w, f"<pre>{body}</pre>", size=size, font=None, lines=len(esc) + 1)

    def vector(self, x, y, size, paths, vw=100, vh=100):
        return self._add({"type": "vector", "x": x, "y": y, "w": size, "h": size * vh / vw, "vw": vw, "vh": vh,
                          "paths": [dict(p) for p in paths]})

    def kettle(self, x, y, size, burnt=False):
        return self.vector(x, y, size, KETTLE + (BURNT if burnt else WATER))

    def board(self):
        return {"v": 1, "objects": self.objects, "stage": {"x": 0, "y": 0, "w": W, "h": H}, "free": False}

    def html(self):
        # RENDER_BOARD_CMD: другой запуск того же renderBoardHtml (например, без Docker), иначе render_board.sh
        cmd = shlex.split(os.environ["RENDER_BOARD_CMD"]) if os.environ.get("RENDER_BOARD_CMD") else [os.path.join(ROOT, "tools", "content", "render_board.sh")]
        return subprocess.run(cmd, input=json.dumps(self.board()), capture_output=True, text=True, encoding="utf-8", check=True).stdout

    def payload(self):
        return {"text": self.html(), "board": self.board()}
