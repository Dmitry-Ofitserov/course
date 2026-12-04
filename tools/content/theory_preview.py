"""Страница предпросмотра слайдов теории: python3 tools/content/theory_preview.py slides.json out.html "Заголовок".

slides.json — вывод генератора слайдов (поле text — HTML от renderBoardHtml). Стили досок берутся из globals.css сайта.
"""

import html
import json
import re
import sys

GROUPS = {"basics": "Основы", "code": "код", "solutions": "Решения", "subtle": "Тонкости", "formulas": "Формулы и приёмы"}


def board_css():
    css = open("frontend/src/app/globals.css", encoding="utf-8").read()
    keep = []
    for block in re.findall(r"[^{}]+\{[^{}]*\}", css):
        sel = block.split("{")[0]
        if any(k in sel for k in (".kege-content", "[data-board-text", "[data-board-shape", ".cell-fill-", ".code-mark")):
            keep.append(block.strip())
    return "\n".join(keep)


def page(slides, title, lessons, lead="По слайду на урок, у урока «all() и генераторы» два."):
    cards = "".join(
        f'<section class="sl"><header><span class="n">{i + 1}</span><b>{html.escape(s["title"])}</b>'
        f'<span class="grp">{html.escape(s.get("group_label") or GROUPS.get(s["group"], s["group"]))}</span><span class="les">{html.escape(lessons.get(s.get("lesson"), ""))}</span></header>'
        f'<div class="fr"><div class="kege-content sc">{s["text"]}</div></div></section>'
        for i, s in enumerate(slides))
    return f"""<title>{html.escape(title)}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&family=Unbounded:wght@500;700&display=swap">
<style>
:root {{ --bg: #ededed; --fg: #141a2a; --mut: #566076; --line: #d6d9e0; --chip: #dbe5ff; --chipfg: #1e3a8a; }}
@media (prefers-color-scheme: dark) {{ :root:not([data-theme="light"]) {{ --bg: #1b1e25; --fg: #eef0f4; --mut: #a3abbb; --line: #3a3f4a; --chip: #24345e; --chipfg: #dbe5ff; color-scheme: dark; }} }}
:root[data-theme="dark"] {{ --bg: #1b1e25; --fg: #eef0f4; --mut: #a3abbb; --line: #3a3f4a; --chip: #24345e; --chipfg: #dbe5ff; color-scheme: dark; }}
body {{ background: var(--bg); color: var(--fg); font: 15px/1.5 "Golos Text", Arial, sans-serif; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); padding-block: 24px; }}
main {{ max-width: 760px; margin: 0 auto; display: flex; flex-direction: column; gap: 28px; }}
h1 {{ font: 700 24px/1.2 Unbounded, Arial, sans-serif; margin: 0; text-wrap: balance; }}
.lead {{ color: var(--mut); margin: 6px 0 0; }}
.sl header {{ display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 8px; }}
.sl .n {{ width: 24px; height: 24px; border-radius: 50%; background: var(--fg); color: var(--bg); display: grid; place-items: center; font: 700 12px "JetBrains Mono", monospace; }}
.grp {{ font: 700 11px "JetBrains Mono", monospace; text-transform: uppercase; padding: 2px 8px; border-radius: 6px; background: var(--chip); color: var(--chipfg); }}
.les {{ color: var(--mut); font-size: 13px; margin-left: auto; }}
.fr {{ background: #fff; border-radius: 14px; border: 1px solid var(--line); overflow: hidden; aspect-ratio: 4 / 3; max-width: 100%; position: relative; }}
.sc {{ position: absolute; left: 0; top: 0; transform-origin: 0 0; }}
{board_css()}
</style>
<main><div><h1>{html.escape(title)}</h1><p class="lead">{html.escape(lead)} Отрисованы тем же renderBoardHtml, что и сайт; на сайте код ещё раскрашивается.</p></div>{cards}</main>
<script>
function fit() {{ document.querySelectorAll('.fr').forEach(function (f) {{ f.querySelector('.sc').style.transform = 'scale(' + (f.clientWidth / 720) + ')'; }}); }}
window.addEventListener('resize', fit); fit();
</script>"""


if __name__ == "__main__":
    src, out, title = sys.argv[1], sys.argv[2], sys.argv[3]
    lessons = {"15.а.1.1": "Урок 1 · Логические неравенства", "15.а.1.3": "Урок 2 · Как подобрать A вручную?",
               "15.а.1.5": "Урок 3 · Как подобрать A кодом?", "15.а.1.6": "Урок 4 · all() и генераторы"}
    slides = json.load(open(src, encoding="utf-8"))
    for s in slides:
        lessons.setdefault(s.get("lesson"), "Урок " + s.get("lesson", "") + " · " + s["title"])
    args = [sys.argv[4]] if len(sys.argv) > 4 else []
    open(out, "w", encoding="utf-8").write(page(slides, title, lessons, *args))
