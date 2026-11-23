"""План уроков вариации: JSON -> одна страница для артефакта. Вид у всех планов один и тот же.
Запуск: python3 tools/content/lessons/plan.py docs/content/plans/<NN><буква>.json <выход.html>
Формат - plan-template.json рядом."""
import html, json, sys

KINDS = {'dnd': 'перетащить', 'fixCode': 'исправить код и запустить', 'slider': 'ответ ползунком', 'boundPick': 'выбрать границу',
         'toggle': 'переключить значения', 'click': 'нажать на клетки', 'watch': 'смотреть анимацию', 'quiz': 'выбрать ответ',
         'review': 'итоги', 'overview': 'обзор'}


def e(s):
    return html.escape(str(s or ''))


def code(lines):
    return '<pre>' + e('\n'.join(lines)) + '</pre>' if lines else ''


def lesson(n, x):
    rows = ''.join(
        f'<tr><td class="n">{i}</td><td><b>{e(s["title"])}</b><div>{e(s.get("shows"))}</div>{code(s.get("code"))}</td>'
        f'<td>{e(s.get("does"))}<div class="kind">{e(KINDS.get(s.get("kind"), s.get("kind")))}</div></td></tr>'
        for i, s in enumerate(x['slides'], 1))
    tags = ''.join(f'<span class="tag">{e(t)}</span>' for t in x.get('tags', []))
    return (f'<article><header><span class="num">{n}</span><h3>{e(x["title"])}</h3></header>'
            f'<dl><dt>Идея</dt><dd>{e(x["idea"])}</dd><dt>Перед задачей</dt><dd>{e(x["before"])}</dd>'
            f'<dt>Условия</dt><dd>{tags or "-"}</dd><dt>Пример</dt><dd>{e(x.get("example"))}</dd>'
            f'<dt>Ключ</dt><dd><code>{e(x["key"])}</code></dd></dl>{code(x.get("code"))}'
            f'<table><thead><tr><th>№</th><th>Что на слайде</th><th>Что делает ученик</th></tr></thead><tbody>{rows}</tbody></table></article>')


def render(p):
    qs = ''.join(f'<li>{e(q)}</li>' for q in p.get('questions', []))
    body, n = '', 0
    for lvl in (1, 2, 3):
        ls = [x for x in p['lessons'] if x['level'] == lvl]
        if not ls:
            continue
        body += f'<h2>Уровень {lvl}</h2>'
        for x in ls:
            n += 1
            body += lesson(n, x)
    ex = p.get('example') or {}
    exh = (f'<section class="ex"><h2>Сквозной пример</h2><p>{e(ex.get("text"))}</p>{code(ex.get("code"))}</section>' if ex else '')
    return f'''<title>План уроков {e(p["task"])}{e(p["variation"])}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
:root{{--bg:#f7f6f2;--card:#fff;--fg:#1d1f24;--mut:#5d6470;--line:#e2dfd6;--acc:#2f6fd0;--tag:#fff3c4;--tagfg:#6b5200;--code:#1f1f1f;--codefg:#d4d4d4;--warn:#fdf0e0}}
@media (prefers-color-scheme:dark){{:root:not([data-theme="light"]){{--bg:#16181c;--card:#1f2228;--fg:#e8e8e6;--mut:#a3a9b3;--line:#333842;--acc:#7aa7f0;--tag:#4a3d10;--tagfg:#f5dc8a;--warn:#3a2c18;color-scheme:dark}}}}
:root[data-theme="dark"]{{--bg:#16181c;--card:#1f2228;--fg:#e8e8e6;--mut:#a3a9b3;--line:#333842;--acc:#7aa7f0;--tag:#4a3d10;--tagfg:#f5dc8a;--warn:#3a2c18;color-scheme:dark}}
body{{background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif;padding-block:24px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}}
main{{max-width:1000px;margin:0 auto;display:flex;flex-direction:column;gap:16px}}
h1{{font-size:24px;margin:0;text-wrap:balance}} h2{{font-size:18px;margin:16px 0 0;color:var(--acc)}} h3{{font-size:17px;margin:0;text-wrap:balance}}
.meta{{color:var(--mut)}} .ex h2{{margin:0}} .ex p,ol{{margin:0}} .qs{{background:var(--warn);border-radius:10px;padding:12px 16px}} .qs h2{{margin:0;color:var(--fg)}}
article,.ex{{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:12px;min-width:0}}
article header{{display:flex;gap:12px;align-items:baseline}} .num{{font-weight:700;color:var(--acc);font-size:18px}}
dl{{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0}} dt{{color:var(--mut)}} dd{{margin:0;min-width:0}}
.tag{{background:var(--tag);color:var(--tagfg);border-radius:6px;padding:1px 8px;margin-right:6px;display:inline-block}}
table{{border-collapse:collapse;width:100%}} th,td{{border-top:1px solid var(--line);padding:8px;text-align:left;vertical-align:top}}
th{{color:var(--mut);font-weight:500;font-size:13px}} td.n{{color:var(--mut);width:24px}} td div{{color:var(--mut)}}
.kind{{font-size:12px;text-transform:uppercase;letter-spacing:.04em;margin-top:4px}}
pre{{background:var(--code);color:var(--codefg);border-radius:8px;padding:8px 12px;overflow-x:auto;font-size:13px;margin:6px 0 0}}
@media (max-width:600px){{table,thead,tbody,tr,td,th{{display:block}} thead{{display:none}} td.n{{width:auto}}}}
</style>
<main><h1>Задание {e(p["task"])}, вариация {e(p["variation"])}: план уроков</h1>
<div class="meta">{e(p.get("date"))} · {e(p.get("status"))} · уроков: {len(p["lessons"])}</div>
{f'<section class="qs"><h2>Что решить вам</h2><ol>{qs}</ol></section>' if qs else ''}
{exh}{body}</main>'''


if __name__ == '__main__':
    open(sys.argv[2], 'w').write(render(json.load(open(sys.argv[1]))))
