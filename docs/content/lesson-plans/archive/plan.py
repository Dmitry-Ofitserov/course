"""План уроков вариации: JSON -> одна страница для артефакта. Вид у всех планов один и тот же.
Запуск: python3 tools/content/lessons/plan.py docs/content/plans/<NN><буква>.json <выход.html>
Формат - plan-template.json рядом. Тексты в JSON - точные тексты слайдов (их и проверяет репетитор);
в полях show, exam, lead, task, flow, wrong можно <b>, <mark>, <span class="m"> (моноширинный)."""
import html, json, re, sys

KINDS = {  # значок, подпись, нужен ли отклик на ошибку
    'overview': ('◎', 'обзор', False), 'watch': ('▷', 'смотрит анимацию', False), 'dnd': ('✥', 'перетаскивает', True),
    'fixCode': ('⌨', 'правит код и запускает', True), 'slider': ('⇔', 'ответ ползунком', True), 'boundPick': ('⇥', 'выбирает границу', True),
    'toggle': ('⇄', 'переключает значения', True), 'click': ('☝', 'нажимает на клетки', True), 'quiz': ('?', 'квиз: выбор ответа', True),
    'steps': ('▶', 'нажимает кнопку по частям', False), 'review': ('★', 'итоги', False)}
TYPES = {'code': ('hsl(223 100% 80%)', 'hsl(223 100% 88%)', 'hsl(223 100% 95%)'),
         'spreadsheet': ('hsl(154 40% 65%)', 'hsl(154 40% 75%)', 'hsl(154 40% 85%)'),
         'analytical': ('#DDCDAE', '#F2EAD9', '#FCF9F2')}
LVL = {1: '#CB7640', 2: '#6B8FBF', 3: '#F5BF03'}
MEMORY = re.compile(r'прошл\w* урок|(?<!за)помните|вспомн|как раньше', re.I)


def e(s):
    return html.escape(str(s or ''))


def pre(lines, cls=''):
    return f'<pre class="{cls}">' + e('\n'.join(lines)) + '</pre>' if lines else ''


def texts(x):
    if isinstance(x, dict):
        return ' '.join(texts(v) for v in x.values())
    if isinstance(x, list):
        return ' '.join(texts(v) for v in x)
    return str(x)


def lint_slide(s):
    out, k = [], s.get('kind', 'watch')
    if '—' in texts(s):
        out.append('длинное тире «—»: только «-»')
    if MEMORY.search(texts(s)):
        out.append('отсылка к памяти: всё нужное должно быть на слайде')
    if k not in ('overview', 'review') and not s.get('lead'):
        out.append('нет описания (lead): сначала проблема')
    if KINDS.get(k, ('', '', False))[2]:
        if not s.get('task'):
            out.append('нет точного задания ученику (task)')
        if not s.get('wrong'):
            out.append('не сказано, что будет при ошибке (wrong)')
    if (s.get('clicks') or 0) > 8:
        out.append(f'действий {s["clicks"]}: слишком долго')
    if k == 'quiz':
        out.append('квиз: только если иначе нельзя')
    if k == 'overview' and not s.get('lead'):
        out.append('в обзоре не сказано, что плитки - то, чему научит урок (lead)')
    if k == 'overview' and '<mark>' not in s.get('exam', ''):
        out.append('в обзоре не отмечена часть условия (<mark>)')
    if k not in ('review', 'overview') and not s.get('rows'):
        out.append('нет эскиза рамок (rows)')
    if sum(len(r.get('cells', [])) for r in s.get('rows', [])) > (6 if k == 'overview' else 4):
        out.append('больше 4 рамок')
    if k not in ('overview', 'review') and not s.get('learns'):
        out.append('не сказано, что ученик узнаёт (learns)')
    if k == 'quiz' and not s.get('quiz'):
        out.append('нет вопроса и вариантов (quiz)')
    return out


def lint_lesson(x, tags):
    out = []
    if not x['title'].rstrip().endswith('?'):
        out.append('название - не вопрос')
    for t in x.get('tags', []):
        if tags and t not in tags:
            out.append(f'условия «{t}» нет в таблице тем')
    names = [c['name'] for c in x.get('conclusions', [])]
    if not names:
        out.append('нет выводов (conclusions): их пишут раньше слайдов')
    for s in x.get('slides', []):
        if names and s.get('kind') == 'review' and [q.get('tile') for q in s.get('questions', [])] != names:
            out.append('плитки итогов не совпадают с выводами урока')
    return out


def sketch(s):
    """Эскиз слайда 960×540 по правилам grid(): область y 96..520, зазор 24, x 32..928."""
    rows = s.get('rows') or []
    if not rows and s.get('questions'):
        rows = [{'cells': [{'tab': q.get('tile', ''), 'show': q['q']} for q in s['questions']]}]
    if not rows and s.get('kind') == 'overview' and s.get('exam'):
        rows = [{'cells': [{'tab': 'Условие ЕГЭ', 'show': s['exam']}]}]
    top, bottom, gap = 96 + (36 if len(s.get('lead', '')) > 100 else 0), 520, 24
    fixed = sum(r['h'] for r in rows if r.get('h'))
    free = [r for r in rows if not r.get('h')]
    rest = (bottom - top - gap * (len(rows) - 1) - fixed) / max(1, len(free))
    y, out = top, []
    for r in rows:
        h = r.get('h') or rest
        cells = r.get('cells', [])
        fixw = sum(c['px'] for c in cells if c.get('px'))
        shares = sum(c.get('w', 1) for c in cells if not c.get('px'))
        free_w = 896 - gap * (len(cells) - 1) - fixw
        x = 32
        for c in cells:
            w = c['px'] if c.get('px') else free_w * c.get('w', 1) / shares
            role = c.get('role', '')
            icon = f'<span class="pact">{KINDS.get(s.get("kind"), ("•",))[0]}</span>' if c.get('act') else ''
            body = (f'<div class="ptx">{c.get("show", "")}</div>' if c.get('show') else '') + pre(c.get('code'), 'pcode')
            tab = f'<span class="tab">{e(c.get("tab"))}</span>' if c.get('tab') else ''
            out.append(f'<div class="pn {role}{" act" if c.get("act") else ""}" style="left:{x:.0f}px;top:{y:.0f}px;width:{w:.0f}px;height:{h:.0f}px">'
                       f'{tab}{icon}{body}</div>')
            x += w + gap
        y += h + gap
    return (f'<div class="mock"><div class="slide"><div class="st">{e(s.get("title"))}</div>'
            f'<div class="sl">{s.get("lead", "")}</div>{"".join(out)}</div></div>')


def options(q, head):
    return (f'<div class="quiz"><b>{head}</b>{q["q"]}<ul>' +
            ''.join(f'<li class="{"ok" if i == q["ok"] else ""}">{o}</li>' for i, o in enumerate(q['opts'])) + '</ul>' +
            (f'<div class="why">{q["why"]}</div>' if q.get('why') else '') + '</div>')


def notes(s):
    k = s.get('kind', 'watch')
    ic, label, _ = KINDS.get(k, ('•', k, False))
    h = f'<div class="kind k-{k}"><span>{ic}</span>{e(label)}{f" · действий: {s["clicks"]}" if s.get("clicks") else ""}</div>'
    if s.get('task'):
        h += f'<div class="task"><b>Задание на слайде</b>{s["task"]}</div>'
    if s.get('flow'):
        h += '<div><b class="lbl">Как идёт</b><ol>' + ''.join(f'<li>{f}</li>' for f in s['flow']) + '</ol></div>'
    if s.get('wrong'):
        h += f'<div class="wrong"><b>Если ошибся</b>{s["wrong"]}</div>'
    if s.get('quiz'):
        h += options(s['quiz'], 'Вопрос')
    for r in s.get('questions', []):
        h += options(r, f'Плитка «{e(r.get("tile"))}»')
    lint = lint_slide(s)
    if lint:
        h += '<ul class="lint">' + ''.join(f'<li>{e(l)}</li>' for l in lint) + '</ul>'
    return h, len(lint)


def seconds(s):
    k = s.get('kind', 'watch')
    base = {'overview': 20, 'watch': 40, 'review': 25 * max(1, len(s.get('questions', [])))}.get(k, 30)
    return base + 10 * (s.get('clicks') or 0)


def fmt(sec):
    return f'{sec // 60} мин {sec % 60:02d} с' if sec >= 60 else f'{sec} с'


def lesson(n, x, tags):
    issues = lint_lesson(x, tags)
    slides, cnt = '', len(issues)
    if not x.get('slides'):
        slides = '<div class="later">Слайды распишу в своей партии.</div>'
    summary, total = '', 0
    for i, s in enumerate(x.get('slides', []), 1):
        nh, c = notes(s)
        cnt += c
        sid = f'{x["key"]}-s{i}'
        slides += f'<div class="srow" id="{e(sid)}"><div class="sno">{i}</div>{sketch(s)}<div class="snote">{nh}</div></div>'
        k = s.get('kind', 'watch')
        ic, label, _ = KINDS.get(k, ('•', k, False))
        sec = seconds(s)
        total += sec
        act = f'<span class="kind k-{k}"><span>{ic}</span>{e(label)}</span>' + (f' <span class="mut">{s["clicks"]} действ.</span>' if s.get('clicks') else '')
        summary += (f'<tr><td><a href="#{e(sid)}">{i}</a></td><td><b>{e(s.get("title"))}</b><div class="mut">{s.get("learns", "")}</div></td>'
                    f'<td>{act}</td><td class="mut">{fmt(sec)}</td><td>{f"<span class=issues>{c}</span>" if c else ""}</td></tr>')
    if summary:
        summary = (f'<table class="sum"><thead><tr><th>№</th><th>Слайд и что ученик из него узнаёт</th><th>Что делает</th><th>Время</th><th>Замеч.</th></tr></thead>'
                   f'<tbody>{summary}</tbody><tfoot><tr><td></td><td>Всего слайдов: {len(x["slides"])}</td><td></td><td>≈ {fmt(total)}</td><td></td></tr></tfoot></table>')
    chips = ''.join(f'<span class="chip">{e(t)}</span>' for t in x.get('tags', []))
    new = ''.join(f'<li><span class="m">{e(a["name"])}</span> - {a["says"]}</li>' for a in x.get('new', []))
    prog = f'<details><summary>Программа урока</summary>{pre(x["code"])}</details>' if x.get('code') else ''
    lint = '<ul class="lint">' + ''.join(f'<li>{e(l)}</li>' for l in issues) + '</ul>' if issues else ''
    badge = f'<span class="issues">замечаний: {cnt}</span>' if cnt else '<span class="clean">без замечаний</span>'
    conc = ''.join(f'<li><b>{e(c["name"])}.</b> {c["says"]}</li>' for c in x.get('conclusions', []))
    conc = f'<div class="conc"><b class="lbl">Выводы урока</b><ol>{conc}</ol></div>' if conc else ''
    newh = f'<dt>Новое</dt><dd><ul class="new">{new}</ul></dd>' if new else ''
    return cnt, (f'<article id="{e(x["key"])}"><header><span class="num">{n}</span><span class="dot" style="background:{LVL[x["level"]]}"></span>'
                 f'<h3>{e(x["title"])}</h3>{badge}</header>'
                 f'{conc}<dl><dt>Идея</dt><dd>{x["idea"]}</dd><dt>Перед задачей</dt><dd>{e(x["before"])}</dd>'
                 f'<dt>Условия</dt><dd>{chips or "-"}</dd><dt>Пример</dt><dd>{x.get("example", "")}</dd>{newh}'
                 f'<dt>Ключ</dt><dd><span class="m">{e(x["key"])}</span></dd></dl>{lint}{prog}'
                 f'{summary}<div class="slides">{slides}</div></article>')


def matrix(p, num):
    topics = p.get('topics') or []
    if not topics:
        return ''
    used = {}
    for x in p['lessons']:
        for t in x.get('tags', []):
            used.setdefault(t, []).append(x)
    head = '<div></div>' + ''.join(f'<div class="lh"><span class="dot" style="background:{LVL[l]}"></span>Уровень {l}</div>' for l in (1, 2, 3))
    rows = ''
    for t in topics:
        b = ' basic' if t.get('basic') else ''
        rows += f'<div class="th{b}">{e(t["title"])}</div>'
        for l in (1, 2, 3):
            cells = ''
            for g in [g for g in t['tags'] if g['level'] == l]:
                ls = [x for x in used.get(g['title'], []) if x['level'] == l] or used.get(g['title'], [])
                badge = (f'<a class="lb" href="#{e(ls[0]["key"])}">урок {", ".join(str(num[x["key"]]) for x in ls)}</a>'
                         if ls else '<span class="lb none">нет урока</span>')
                cells += f'<div class="tg"><span>{e(g["title"])}</span>{badge}</div>'
            rows += f'<div class="tc{b}">{cells}</div>'
    return f'<section class="mx"><div class="mxg">{head}{rows}</div></section>'


def render(p):
    dark, mid, light = TYPES[p.get('type', 'code')]
    num = {x['key']: i for i, x in enumerate(p['lessons'], 1)}
    tags = {g['title'] for t in p.get('topics', []) for g in t['tags']}
    body, total = '', 0
    for lvl in (1, 2, 3):
        ls = [x for x in p['lessons'] if x['level'] == lvl]
        if ls:
            body += f'<h2><span class="dot" style="background:{LVL[lvl]}"></span>Уровень {lvl}</h2>'
        for x in ls:
            c, h = lesson(num[x['key']], x, tags)
            total += c
            body += h
    qs = ''.join(f'<li>{q}</li>' for q in p.get('questions', []))
    ex = p.get('example') or {}
    legend = ' '.join(f'<span class="kind k-{k}"><span>{v[0]}</span>{v[1]}</span>' for k, v in KINDS.items())
    qsh = f'<section class="qs"><b>Что решить вам</b><ol>{qs}</ol></section>' if qs else ''
    exh = f'<section class="ex"><h2>Сквозной пример</h2><p>{ex.get("text", "")}</p>{pre(ex.get("code"))}</section>' if ex else ''
    return f'''<title>План уроков {e(p["task"])}{e(p["variation"])}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Golos+Text:wght@400;600;700&family=Unbounded:wght@700&family=JetBrains+Mono:wght@500;700&display=swap">
<style>
:root{{--bg:hsl(0 0% 95%);--card:#fff;--fg:hsl(0 0% 15%);--mut:hsl(0 0% 40%);--line:hsl(0 0% 90%);--td:{dark};--t:{mid};--tl:{light};
--lesson:hsl(50 100% 78%);--lesson-text:hsl(38 90% 30%);--warn:hsl(348 85% 50%);--warnl:hsl(348 85% 95%);--ok:hsl(146 72% 32%);--okl:hsl(146 79% 93%);
--ink:#141a2a;--body:#2a3142;--blue:#2f5bd3;--green:#147b40;--red:#e11d48;--yel:#f5bf03;color-scheme:light}}
body{{background:var(--bg);color:var(--fg);font:15px/1.5 Inter,system-ui,sans-serif;padding-block:24px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}}
main{{max-width:1200px;margin:0 auto;display:flex;flex-direction:column;gap:16px}}
h1{{font-size:24px;margin:0;text-wrap:balance}} h2{{font-size:18px;margin:12px 0 0;display:flex;align-items:center;gap:8px}} h3{{font-size:17px;margin:0;text-wrap:balance;flex:1;min-width:200px}}
.meta{{color:var(--mut)}} .m{{font:600 .92em "JetBrains Mono",monospace}}
.dot{{width:12px;height:12px;border-radius:50%;display:inline-block;flex:none}}
.legend{{display:flex;flex-wrap:wrap;gap:6px}}
.qs{{background:var(--card);border-left:4px solid var(--yel);border-radius:8px;padding:10px 16px}} .qs ol{{margin:4px 0 0}}
.mx{{background:var(--t);border-radius:20px;padding:16px;overflow-x:auto}}
.mxg{{display:grid;grid-template-columns:180px repeat(3,minmax(200px,1fr));gap:8px;min-width:820px}}
.lh{{background:#fff;border-radius:12px;padding:8px 14px;font-weight:600;display:flex;align-items:center;gap:8px}}
.th{{background:var(--td);border-radius:12px;padding:12px 14px;font-weight:600;display:flex;align-items:center}} .th.basic{{background:var(--tl)}}
.tc{{background:var(--tl);border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:6px}} .tc:empty{{background:transparent}}
.tg{{background:#fff;border:1px dashed hsl(0 0% 60%);border-radius:10px;padding:6px 8px;display:flex;justify-content:space-between;gap:8px;align-items:flex-start;font-size:14px}}
.lb{{background:var(--lesson);color:var(--lesson-text);font-weight:700;font-size:12px;border-radius:6px;padding:1px 6px;white-space:nowrap;text-decoration:none}}
.lb.none{{background:var(--warnl);color:var(--warn)}}
.ex,article{{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:12px;min-width:0}}
.ex h2{{margin:0}} .ex p{{margin:0}}
article header{{display:flex;gap:10px;align-items:center;flex-wrap:wrap}} .num{{font-weight:700;font-size:18px;background:var(--t);border-radius:8px;padding:0 8px}}
.issues{{background:var(--warnl);color:var(--warn);font-weight:600;font-size:13px;border-radius:6px;padding:1px 8px}}
.clean{{background:var(--okl);color:var(--ok);font-weight:600;font-size:13px;border-radius:6px;padding:1px 8px}}
dl{{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:0}} dt{{color:var(--mut)}} dd{{margin:0;min-width:0}} .new{{margin:0;padding-left:18px}}
.chip{{background:var(--lesson);color:var(--lesson-text);border-radius:6px;padding:1px 8px;margin-right:6px;display:inline-block;font-weight:600;font-size:14px}}
pre{{background:#1f1f1f;color:#d4d4d4;border-radius:8px;padding:8px 12px;overflow-x:auto;font:13px/1.45 "JetBrains Mono",monospace;margin:6px 0 0}}
summary{{cursor:pointer;color:var(--mut)}}
.slides{{display:flex;flex-direction:column;gap:14px}}
.srow{{display:grid;grid-template-columns:28px minmax(0,640px) minmax(0,1fr);gap:14px;align-items:start;border-top:1px solid var(--line);padding-top:14px}}
.sno{{font-weight:700;color:var(--mut);font-size:18px}}
.mock{{width:100%;aspect-ratio:16/9;position:relative;overflow:hidden;border:1px solid hsl(0 0% 80%);border-radius:10px;background:#fff}}
.slide{{position:absolute;left:0;top:0;width:960px;height:540px;transform-origin:0 0;transform:scale(var(--s,.58));color:var(--ink);font:400 15px/1.5 "Golos Text",Arial,sans-serif}}
.st{{position:absolute;left:32px;top:22px;right:32px;font:700 24px/1.2 Unbounded,Arial,sans-serif}}
.sl{{position:absolute;left:32px;top:62px;width:896px;color:var(--body);font-size:17px;line-height:1.35}}
.pn{{position:absolute;border:2px solid var(--ink);border-radius:16px;background:#fff;box-shadow:6px 6px 0 var(--ink);box-sizing:border-box}}
.pn.key{{background:#e4ebfd;box-shadow:6px 6px 0 var(--blue)}} .pn.good{{background:#e3f7ea;box-shadow:6px 6px 0 #1eb861}}
.pn.bad{{background:#ffe6eb;box-shadow:6px 6px 0 #ee2b54}} .pn.warn{{background:#fff3c9;box-shadow:6px 6px 0 #e0a800}}
.pn.act{{outline:4px dashed var(--blue);outline-offset:5px}}
.pn>.tab{{position:absolute;left:14px;top:-14px;height:24px;padding:0 8px;border:2px solid var(--ink);border-radius:8px;background:var(--ink);color:#fff;font:700 13px/20px "JetBrains Mono",monospace;text-transform:uppercase;white-space:nowrap}}
.pn.key>.tab{{background:var(--blue)}} .pn.good>.tab{{background:var(--green)}} .pn.bad>.tab{{background:var(--red)}} .pn.warn>.tab{{background:var(--yel);color:var(--ink)}}
.pact{{position:absolute;right:-16px;top:-16px;width:36px;height:36px;border-radius:50%;background:var(--blue);color:#fff;display:grid;place-items:center;font-size:20px;font-weight:700}}
.ptx{{padding:20px 16px 8px;font-size:20px;line-height:1.45;color:var(--body)}}
mark{{background:#ffe066;border-radius:3px;padding:0 2px;color:inherit}}
.pcode{{margin:14px 14px 0;font-size:16px;line-height:1.4;padding:8px 12px}}
.snote{{display:flex;flex-direction:column;gap:8px;font-size:14.5px;min-width:0}} .snote ol,.snote ul{{margin:0;padding-left:20px}}
.kind{{display:inline-flex;gap:6px;align-items:center;font-size:12.5px;font-weight:600;background:var(--tl);border-radius:999px;padding:2px 10px 2px 3px;width:fit-content}}
.kind>span{{width:20px;height:20px;border-radius:50%;background:var(--blue);color:#fff;display:grid;place-items:center;font-size:12px}}
.kind.k-quiz>span{{background:var(--warn)}} .kind.k-watch>span,.kind.k-overview>span{{background:hsl(0 0% 55%)}} .kind.k-review>span{{background:var(--yel);color:var(--ink)}}
.task{{background:#e4ebfd;border-radius:8px;padding:6px 10px}} .task b,.wrong b,.quiz b,.lbl{{display:block;font-size:12px;color:var(--mut);text-transform:uppercase;letter-spacing:.04em}}
.wrong{{background:var(--warnl);border-radius:8px;padding:6px 10px}}
.quiz{{background:hsl(0 0% 97%);border-radius:8px;padding:6px 10px}} .quiz li.ok{{color:var(--ok);font-weight:600}} .quiz li.ok::after{{content:" ✓"}} .why{{color:var(--mut);font-size:13.5px}}
.sum{{border-collapse:collapse;width:100%;font-size:14.5px}} .sum th,.sum td{{border-top:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}} .sum th{{color:var(--mut);font-weight:500;font-size:12.5px}} .sum tfoot td{{font-weight:600}} .sum td:nth-child(3),.sum td:nth-child(4){{white-space:nowrap}} .sum a{{color:var(--blue);font-weight:700}} .mut{{color:var(--mut)}} .conc{{background:hsl(50 100% 95%);border-radius:10px;padding:8px 14px}} .conc ol{{margin:4px 0 0;padding-left:22px}} .later{{color:var(--mut);font-style:italic}} .lint{{margin:0;padding:6px 10px 6px 26px;background:var(--warnl);color:var(--warn);border-radius:8px;font-size:13.5px}}
@media (max-width:900px){{.srow{{grid-template-columns:24px minmax(0,1fr)}} .snote{{grid-column:2}}}}
</style>
<main><h1>Задание {e(p["task"])}, вариация {e(p["variation"])}: план уроков</h1>
<div class="meta">{e(p.get("date"))} · {e(p.get("status"))} · уроков: {len(p["lessons"])} · замечаний проверки: {total}</div>
{qsh}{matrix(p, num)}{exh}
<div class="legend">{legend}</div>
{body}</main>
<script>
function fit(){{document.querySelectorAll('.mock').forEach(function(m){{m.firstChild.style.setProperty('--s',m.clientWidth/960)}})}}
fit();addEventListener('resize',fit);if(document.fonts)document.fonts.ready.then(fit);
</script>'''


if __name__ == '__main__':
    open(sys.argv[2], 'w').write(render(json.load(open(sys.argv[1]))))
