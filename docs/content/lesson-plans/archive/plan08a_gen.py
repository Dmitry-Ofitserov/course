"""План уроков 8а: собирает docs/content/plans/08a.json (уроки с эскизами-анимациями). Запуск из корня: python3 tools/content/lessons/plan08a_gen.py
Обзорные уроки берутся из самого 08a.json. Потом: python3 tools/content/lessons/plan.py docs/content/plans/08a.json <выход.html>"""
import json, math, itertools, random
SRC='docs/content/plans/08a.json'
p=json.load(open(SRC))
old={l['key']:l for l in p['lessons']}

def drum(uid, letters, places, size=78, step=.7):
    """Барабаны: 12 граней, каждая группа букв повторяется; крутятся как список слов."""
    n=len(letters); faces=12 if 12%n==0 else n*2
    ang=360/faces; r=size/2/math.tan(math.pi/faces)
    total=n**places; dur=total*step; css=''; reels=''
    for k in range(places):
        every=n**(places-1-k); kf=[]
        turns=total//every
        for i in range(turns):
            a=100*(i*every)/total; b=100*((i+1)*every-.45)/total; c=100*((i+1)*every-.12)/total
            kf.append(f'{a:.2f}%,{b:.2f}%{{transform:rotateX({i*ang:.0f}deg)}}')
            kf.append(f'{c:.2f}%{{transform:rotateX({(i+1)*ang+3:.0f}deg)}}')
        kf.append(f'100%{{transform:rotateX({turns*ang:.0f}deg)}}')
        css+=f'@keyframes {uid}{k}{{{"".join(kf)}}}'
        f=''.join(f'<i style="transform:rotateX({-j*ang:.0f}deg) translateZ({r:.0f}px)">{letters[j%n]}</i>' for j in range(faces))
        reels+=f'<div class="rl"><div class="cy" style="animation:{uid}{k} {dur:.1f}s infinite">{f}</div></div>'
    base=(f'.{uid}{{display:inline-flex;gap:8px;padding:12px;border-radius:18px;border:2px solid var(--ink);background:linear-gradient(#3a4257,#141a2a 50%,#3a4257);box-shadow:5px 5px 0 var(--blue);position:relative}}'
      f'.{uid} .rl{{width:{size+4}px;height:{int(size*1.9)}px;overflow:hidden;border-radius:12px;background:#fff;position:relative;perspective:520px}}'
      f'.{uid} .rl::after{{content:"";position:absolute;inset:0;background:linear-gradient(rgba(10,14,28,.78),transparent 36%,transparent 64%,rgba(10,14,28,.78));}}'
      f'.{uid} .cy{{position:absolute;left:0;top:50%;width:100%;height:0;transform-style:preserve-3d}}'
      f'.{uid} i{{position:absolute;left:0;width:100%;height:{size}px;top:-{size//2}px;display:grid;place-items:center;font:700 {int(size*.56)}px Unbounded,Arial,sans-serif;background:linear-gradient(#fff8dc,#ffe066);color:var(--ink);border-block:2px solid #e0a800;box-sizing:border-box;backface-visibility:hidden}}'
      f'.{uid}::before,.{uid}::after{{content:"";position:absolute;top:50%;margin-top:-9px;border:9px solid transparent;z-index:2}}'
      f'.{uid}::before{{left:-2px;border-left-color:#ee2b54}}.{uid}::after{{right:-2px;border-right-color:#ee2b54}}'
      f'@media (prefers-reduced-motion:reduce){{.{uid} .cy{{animation:none!important}}}}')
    return f'<style>{css}{base}</style><div class="{uid}">{reels}</div>', dur

def words(letters, places, uid, dur, cols):
    ws=[''.join(t) for t in itertools.product(letters,repeat=places)]
    css=(f'@keyframes {uid}w{{0%,{100/len(ws):.2f}%{{background:#ffe066}}{100/len(ws)+.4:.2f}%,100%{{background:transparent}}}}'
         f'.{uid}w{{columns:{cols};font:600 18px/34px "JetBrains Mono",monospace}}.{uid}w span{{display:block;border-radius:6px;padding:0 6px;animation:{uid}w {dur:.1f}s infinite}}')
    return f'<style>{css}</style><div class="{uid}w">'+''.join(f'<span style="animation-delay:{i*dur/len(ws):.2f}s">{i+1}. {w}</span>' for i,w in enumerate(ws))+'</div>'

def chip(t,bg='#fff',w=46):
    return f'<span style="display:inline-grid;place-items:center;min-width:{w}px;height:46px;padding:0 8px;box-sizing:border-box;border:2px solid var(--ink);border-radius:10px;background:{bg};font:700 22px \'JetBrains Mono\',monospace;margin:2px 6px 2px 0">{t}</span>'
def mono(rows,fs=24): return f'<pre style="all:unset;display:block;white-space:pre;font:600 {fs}px/1.55 \'JetBrains Mono\',monospace;color:var(--ink)">'+'\n'.join(rows)+'</pre>'
SLOT=lambda w=46: f'<span style="display:inline-grid;min-width:{w}px;height:46px;border:2px dashed var(--blue);border-radius:10px;background:#fff;margin:2px 6px 2px 0;vertical-align:middle"></span>'
M=lambda t:f'<span class="m">{t}</span>'
G='<b style="color:var(--green)">✓</b>'; X='<b style="color:var(--red)">✗</b>'
BTN=lambda t:f'<span style="display:inline-block;border:2px solid var(--ink);border-radius:10px;background:var(--blue);color:#fff;font-weight:700;padding:4px 14px;font-size:18px">{t}</span>'


Q1='Под каким номером идёт первое слово, которое начинается с О и заканчивается на Т?'
HL=lambda t:f'<mark>{t}</mark>'
def grip(t): return f'<span style="display:inline;-webkit-box-decoration-break:clone;box-decoration-break:clone;border:2px solid var(--ink);border-radius:8px;background:#ffe066;box-shadow:2px 3px 0 var(--ink);padding:0 6px 0 4px;font-weight:600"><span style="color:#8a6d00">⠿</span> {t}</span>'
def exam(size='трёхбуквенные',let='Т, О, К',order='записаны в алфавитном порядке и пронумерованы',rows=('ККК','ККО','ККТ','КОК','КОО'),q=Q1,fs=17,lh=1.36):
    """Условие целиком, как в задаче: начало списка столбиком, примечание в конце."""
    r='<br>'.join(f'{i}. {w}' for i,w in enumerate(rows,1))
    return (f'<div style="font-size:{fs}px;line-height:{lh}">Все {size} слова, составленные из букв {let}, {order}.<br>Вот начало списка:<br>{r}<br>…<br>{q}'
            f'<br><i>Примечание.</i> Слово - последовательность идущих подряд букв, не обязательно осмысленная.</div>')
def drop(label,w=None,h=40): 
    return f'<div style="margin-bottom:9px"><b style="font-size:17px">{label}</b><div style="height:{h}px;border:2px dashed var(--blue);border-radius:10px;background:#fff;color:#8a93a8;display:grid;place-items:center;font-size:15px">перетащите сюда</div></div>'
def tile(name,says,pic): return f'<div style="text-align:center;margin:-8px -10px 0"><b style="font-size:16.5px;line-height:1.2;display:block">{name}</b><div style="font-size:13.5px;line-height:1.25;height:52px;display:grid;place-items:center">{says}</div><div style="height:40px;display:grid;place-items:center">{pic}</div></div>'
PM=lambda x,fs=21:f'<span class="m" style="font-size:{fs}px">{x}</span>'
def ov_slide(title,ex,side,tiles):
    return dict(kind='overview',title=title,lead=f'Внизу то, чему вы научитесь в этом уроке.',exam='<mark>',
      rows=[dict(h=246,cells=[dict(tab='Типичное условие задачи',show='<div style="margin:-6px -4px 0">'+ex+'</div>',w=6),dict(tab=side[0],show=f'<div style="font-size:16px;line-height:1.36;margin:-4px -4px 0">{side[1]}</div>',w=5,role='warn')]),
            dict(cells=[dict(tab=f'Узнаете · {i}',show=tile(*x)) for i,x in enumerate(tiles,1)])])
def mini_tree(): return '<svg width="130" height="40" viewBox="0 0 130 40">'+''.join(f'<line x1="65" y1="5" x2="{x}" y2="19" stroke="#8a93a8" stroke-width="2"/>'+''.join(f'<line x1="{x}" y1="19" x2="{x+d}" y2="34" stroke="#8a93a8" stroke-width="2"/><circle cx="{x+d}" cy="34" r="5" fill="#bcd4ff" stroke="#141a2a" stroke-width="1.5"/>' for d in(-13,0,13))+f'<circle cx="{x}" cy="19" r="6" fill="#ffe066" stroke="#141a2a" stroke-width="1.5"/>' for x in(20,65,110))+'</svg>'

def tree(letters, depth, hot=None, w=510):
    n=len(letters); leaves=n**depth; step=(w-24)/leaves; ys=[20,78,160,226]; s=''
    X=lambda d,i: 12+step*(n**(depth-d))*(i+.5)
    fills=['','#ffe066','#bcd4ff','#bdeccd']
    for d in range(1,depth+1):
        for i in range(n**d):
            s+=f'<line x1="{X(d-1,i//n):.1f}" y1="{ys[d-1]}" x2="{X(d,i):.1f}" y2="{ys[d]}" stroke="#8a93a8" stroke-width="1.5"/>'
    s+=f'<circle cx="{X(0,0):.0f}" cy="{ys[0]}" r="6" fill="#141a2a"/>'
    for d in range(1,depth+1):
        gap=step*n**(depth-d); r=min(18,gap*.44)
        for i in range(n**d):
            an=f' style="animation:{hot} {n**depth*1.0:.0f}s {i:.0f}s infinite"' if hot and d==depth else ''
            s+=f'<circle cx="{X(d,i):.1f}" cy="{ys[d]}" r="{r:.1f}" fill="{fills[d]}" stroke="#141a2a" stroke-width="{2 if r>9 else 1}"{an}/>'
            if r>6.5: s+=f'<text x="{X(d,i):.1f}" y="{ys[d]+r*.36:.1f}" text-anchor="middle" font-size="{r*1.05:.0f}" font-weight="700">{letters[i%n]}</text>'
    css=f'<style>@keyframes {hot}{{0%,{100/n**depth:.2f}%{{fill:#ff8fa3}}{100/n**depth+.1:.2f}%,100%{{fill:{fills[depth]}}}}}</style>' if hot else ''
    return css+f'<svg viewBox="0 0 {w} {ys[depth]+24}" width="100%" style="display:block">{s}</svg>'

ALL=[''.join(t) for t in itertools.product('КОТ',repeat=3)]
def live_list():
    """Один список: составляется, проверяются все слова, первое подходящее загорается. Рамка текущего шага подсвечена."""
    T=26; css='.ll{display:grid;grid-template-rows:repeat(9,25px);grid-auto-flow:column;grid-auto-columns:1fr;column-gap:14px;font:600 17px/25px "JetBrains Mono",monospace}.ll>div{border-radius:6px;padding:0 6px;display:flex;justify-content:space-between}.ll small{font-size:13px;color:var(--red)}'
    h=''
    for i,w in enumerate(ALL):
        a=1+i*.75; b=24+i*1.9
        ok=w[0]=='О' and w[2]=='Т'; bg='#e3f7ea' if ok else '#fff5f7'
        css+=f'@keyframes la{i}{{0%,{a:.1f}%{{opacity:0;transform:translateX(-14px)}}{a+1:.1f}%,98%{{opacity:1;transform:none}}100%{{opacity:0}}}}'
        fin=(f'77%{{background:{bg};box-shadow:none;transform:none}}80%{{background:#1eb861;box-shadow:0 0 0 3px var(--ink);transform:scale(1.12)}}83%,98%{{background:#1eb861;box-shadow:0 0 0 3px var(--ink)}}' if i==11 else f'77%,98%{{background:{bg}}}')
        css+=f'@keyframes lb{i}{{0%,{b:.1f}%{{background:transparent}}{b+.2:.1f}%,{b+1.5:.1f}%{{background:#ffe066}}{b+1.9:.1f}%{{background:{bg}}}{fin}}}@keyframes lc{i}{{0%,{b+1.2:.1f}%{{opacity:0}}{b+1.9:.1f}%,100%{{opacity:1}}}}'
        why='✓ подходит' if ok else ('✗ не с О' if w[0]!='О' else '✗ не на Т')
        h+=f'<div style="animation:la{i} {T}s infinite,lb{i} {T}s infinite"><span>{i+1}. {w}</span><small style="animation:lc{i} {T}s infinite{";color:var(--green);font-weight:700" if ok else ""}">{why}</small></div>'
    for k,(x,y) in enumerate([(0,22),(23,76),(77,98)],1):
        css+=f'@keyframes st{k}{{0%,{max(0,x-.5)}%{{outline:0 solid #f5bf03;opacity:.45}}{x+.5}%,{y}%{{outline:6px solid #f5bf03;opacity:1}}{y+.6}%,100%{{outline:0 solid #f5bf03;opacity:.45}}}}.pn:has(.stg{k}){{outline-offset:3px;animation:st{k} {T}s infinite}}'
    css+=f'@keyframes an12{{0%,80%{{opacity:0}}83%,98%{{opacity:1}}100%{{opacity:0}}}}.an12{{animation:an12 {T}s infinite}}'
    return f'<style>{css}</style><div class="ll">{h}</div>'
def dseq(uid,ws,size=64,step=.9,letters='КОТ'):
    """Барабаны по заданной последовательности слов (для случайных попыток)."""
    n=len(letters); faces=12; ang=30; r=size/2/math.tan(math.pi/faces); N=len(ws); dur=N*step
    html,_=drum(uid,letters,1,size,step)
    base=html[html.index('.'+uid+'{display'):html.index('</style>')]
    css=''; reels=''
    for k in range(3):
        pos=letters.index(ws[0][k]); kf=''
        for i in range(N):
            kf+=f'{100*i/N:.2f}%,{100*(i+.55)/N:.2f}%{{transform:rotateX({pos*ang}deg)}}'
            pos+=(letters.index(ws[(i+1)%N][k])-pos)%n
        css+=f'@keyframes {uid}{k}{{{kf}100%{{transform:rotateX({pos*ang}deg)}}}}'
        fs=''.join(f'<i style="transform:rotateX({-j*ang}deg) translateZ({r:.0f}px)">{letters[j%n]}</i>' for j in range(faces))
        reels+=f'<div class="rl"><div class="cy" style="animation:{uid}{k} {dur:.1f}s infinite">{fs}</div></div>'
    return f'<style>{css}{base}</style><div class="{uid}">{reels}</div>',dur
def tries(uid,ws,dur,end,hot=None):
    """Попытки ровной таблицей 3 × 9: появляются вместе с барабанами, повторы красные."""
    css=f'.{uid}t{{display:grid;grid-template-rows:repeat(9,28px);grid-auto-flow:column;grid-auto-columns:1fr;gap:3px 8px;font:600 16px/28px "JetBrains Mono",monospace}}.{uid}t div{{border-radius:7px;padding:0 7px;background:#fff;border:1px solid #d5dae6;white-space:nowrap}}.{uid}t .r{{background:#ffe6eb;border-color:#ee2b54;color:#a3123a}}.{uid}t .h{{background:#1eb861;color:#fff;border-color:var(--ink)}}'
    h=''; seen=set()
    for i,w in enumerate(ws):
        a=100*i/len(ws); css+=f'@keyframes {uid}t{i}{{0%,{a:.2f}%{{opacity:.12}}{a+.6:.2f}%,99%{{opacity:1}}}}'
        c='h' if w==hot else 'r' if w in seen else ''; seen.add(w)
        h+=f'<div class="{c}" style="animation:{uid}t{i} {dur:.1f}s infinite">{i+1}. {w}</div>'
    return f'<style>{css}</style><div class="{uid}t">{h}</div><div style="margin-top:10px;font-size:18px;line-height:1.35">{end}</div>'
def grow():
    """Дерево растёт по нажатиям: ряд за рядом, ветка за веткой."""
    T=24; w=510; ys=[20,78,160,226]; s=css=''; n=3
    X=lambda d,i: 12+18*(3**(3-d))*(i+.5)
    fills=['','#ffe066','#bcd4ff','#bdeccd']; start=[0,4,24,56]; per=[0,4,2.6,1.15]
    for d in (3,2,1):
        for i in range(n**d):
            a=start[d]+i*per[d]
            css+=f'@keyframes g{d}x{i}{{0%,{a:.1f}%{{opacity:0}}{a+.8:.1f}%,97%{{opacity:1}}100%{{opacity:0}}}}@keyframes f{d}x{i}{{0%,{a:.1f}%{{fill:#ff8fa3}}{a+per[d]:.1f}%{{fill:#ff8fa3}}{a+per[d]+.5:.1f}%,100%{{fill:{fills[d]}}}}}'
            r={1:18,2:17,3:8}[d]
            s=f'<g style="animation:g{d}x{i} {T}s infinite"><line x1="{X(d-1,i//n):.0f}" y1="{ys[d-1]}" x2="{X(d,i):.0f}" y2="{ys[d]}" stroke="#8a93a8" stroke-width="1.5"/></g>'+s+f'<g style="animation:g{d}x{i} {T}s infinite"><circle cx="{X(d,i):.0f}" cy="{ys[d]}" r="{r}" stroke="#141a2a" stroke-width="{2 if d<3 else 1}" style="animation:f{d}x{i} {T}s infinite"/><text x="{X(d,i):.0f}" y="{ys[d]+r*.36:.0f}" text-anchor="middle" font-size="{r*1.05:.0f}" font-weight="700">{"КОТ"[i%3]}</text></g>'
    s+=f'<circle cx="{X(0,0):.0f}" cy="{ys[0]}" r="6" fill="#141a2a"/>'
    b=''
    for k,(x,y,l) in enumerate([(0,20,'Слова из одной буквы'),(20,52,'Дописать вторую букву'),(52,97,'Дописать третью букву')]):
        css+=f'@keyframes gb{k}{{0%,{x}%{{opacity:{1 if x==0 else 0}}}{x+.2}%,{y}%{{opacity:1}}{y+.2}%,100%{{opacity:0}}}}'
        b+=f'<span style="position:absolute;left:0;top:0;animation:gb{k} {T}s infinite">{BTN("▶ "+l+f" <span style=&quot;background:#fff;color:var(--blue);border-radius:6px;padding:0 6px&quot;>×{3-k}</span>").replace("&quot;",chr(34))}</span>'
    for k,a in enumerate([16,48,88]):
        css+=f'@keyframes gr{k}{{0%,{a}%{{opacity:0;transform:translateX(-12px)}}{a+1.5}%,97%{{opacity:1;transform:none}}100%{{opacity:0}}}}'
    tr=f'<svg viewBox="0 0 {w} 250" width="100%" style="display:block">{s}</svg><div style="position:relative;height:40px;margin-top:8px">{b}</div>'
    rows=''.join(f'<div style="animation:gr{k} {T}s infinite;margin-bottom:14px;font-size:18px;line-height:1.35">{x}</div>' for k,x in enumerate([f'Одна буква: сколько букв в наборе, столько и слов.<br>{PM("3",26)}',f'Две: каждое из 3 слов дало ещё 3.<br>{PM("3 · 3 = 9",26)}',f'Три: каждое из 9 слов дало ещё 3.<br>{PM("3 · 3 · 3 = 27",26)}']))
    return f'<style>{css}</style>'+tr, rows
def pile():
    random.seed(8); css='@keyframes pl{0%,38%{transform:translate(var(--a),var(--b)) rotate(var(--r))}62%,94%{transform:translate(var(--c),var(--d)) rotate(0)}100%{transform:translate(var(--a),var(--b)) rotate(var(--r))}}.pile{position:relative;height:350px}.pile b{position:absolute;left:0;top:0;font:700 21px "JetBrains Mono",monospace;background:#fff;border:2px solid var(--ink);border-radius:8px;padding:1px 10px;animation:pl 9s cubic-bezier(.6,0,.2,1) infinite}'
    h=''; order=list(range(27)); random.shuffle(order)
    for k in order:
        a,b=random.gauss(395,95),random.gauss(155,58); r=random.choice([-1,1])*random.randint(12,85)
        a=max(120,min(690,a)); b=max(20,min(300,b))
        c=130+(k//9)*230; d=4+(k%9)*38
        col=['#fff3c9','#e4ebfd','#e3f7ea'][k//9]
        h+=f'<b style="--a:{a:.0f}px;--b:{b:.0f}px;--r:{r}deg;--c:{c}px;--d:{d}px;background:{col};animation-delay:{(k%9)*.06+(k//9)*.25:.2f}s">{ALL[k]}</b>'
    return f'<style>{css}</style><div class="pile">{h}</div>'
TT=14
def trap_set():
    css=''; h=''
    for i,c in enumerate('СУМГАН'):
        a=46+i*3; bad=c=='У'
        css+=f'@keyframes ts{i}{{0%,{a}%{{background:transparent;color:inherit}}{a+1}%,96%{{background:{"#ee2b54" if bad else "#ffe066"};color:{"#fff" if bad else "inherit"}}}100%{{background:transparent}}}}@keyframes tsn{i}{{0%,{a}%{{opacity:0}}{a+1}%,96%{{opacity:1}}100%{{opacity:0}}}}'
        h+=f'<span style="position:relative;display:inline-block;font-weight:700;border-radius:4px;padding:0 4px;animation:ts{i} {TT}s infinite">{c}<sup style="position:absolute;left:50%;top:-11px;margin-left:-4px;font-size:11px;line-height:1;color:var(--red);animation:tsn{i} {TT}s infinite">{i+1}</sup></span>'+(', ' if i<5 else '')
    return f'<style>{css}</style>{h}'
def trap():
    css=(f'@keyframes tw{{0%,66%{{width:392px}}71%,96%{{width:470px}}100%{{width:392px}}}}@keyframes tn{{0%,69%{{opacity:0;transform:scale(.3)}}73%,96%{{opacity:1;transform:none}}100%{{opacity:0}}}}'
      f'@keyframes tb{{0%,36%{{opacity:0;transform:rotate(-12deg) scale(.4)}}40%{{transform:rotate(-4deg) scale(1.12)}}42%,96%{{opacity:1;transform:rotate(-4deg)}}100%{{opacity:0}}}}@keyframes te{{0%,66%{{opacity:0;transform:translateX(-14px)}}69%,96%{{opacity:1;transform:none}}100%{{opacity:0}}}}'
      f'.tray{{display:flex;gap:6px;padding:8px;box-sizing:border-box;border:2px solid var(--ink);border-radius:14px;background:#fff;overflow:hidden;animation:tw {TT}s infinite}}.tray i{{flex:none;width:70px;height:70px;display:grid;place-items:center;border:2px solid var(--ink);border-radius:10px;background:#ffe066;font:700 32px "JetBrains Mono",monospace;box-sizing:border-box}}.tray i:last-child{{border:3px dashed var(--red);background:#ffe6eb;color:var(--red);font:600 12px/1.1 "Golos Text",Arial;text-align:center;animation:tn {TT}s infinite}}'
      f'.gotcha{{display:inline-block;margin:12px 0 0 20px;padding:4px 16px;border:3px solid var(--ink);border-radius:18px;background:#ffe066;font:700 22px Unbounded,Arial,sans-serif;animation:tb {TT}s infinite}}.why{{}}.texp{{margin-top:16px;padding:8px 14px;border:2px solid var(--ink);border-radius:14px;background:#fff;font-size:17px;line-height:1.35;animation:te {TT}s infinite}}')
    return f'<style>{css}</style><div class="tray">'+''.join(f'<i>{c}</i>' for c in 'АГМНС')+'<i>перета- щите сюда</i></div><div style="margin-top:12px">'+BTN('Отправить ответ')+'</div><div class="gotcha">Ха-ха, попался! 😜</div><div class="texp">В наборе 6 букв, а строк показали только 5. Строки идут по алфавиту, поэтому потерялась самая последняя буква, <b style="color:var(--red)">У</b>. Всегда сверяйте число букв с набором.</div>'

random.seed(21)
RND=[random.choice([w for w in ALL if w!='ТТТ']) for _ in range(27)]
REP=27-len(set(RND))
dR,tR=dseq('drr',RND)
dO,tO=dseq('dro',ALL)
dS,tS=dseq('drs',ALL)
d1,dur1=drum('dra','КОТ',3)
d2,_=drum('drb','КОТ',3,56)
bubble=lambda t,bg='#fff3c9':f'<div style="border:2px solid var(--ink);border-radius:18px;background:{bg};padding:6px 14px;font-size:18px;line-height:1.3;text-align:center;max-width:380px">{t}</div>'
scene=lambda dr,b,under='',who='🦝',bot='🧰':f'<div style="display:grid;justify-items:center;gap:10px;height:348px;align-content:center">{bubble(b)}<div style="display:flex;gap:16px;align-items:center"><span style="font-size:92px;line-height:1">{who}</span><div style="display:grid;justify-items:center;gap:6px">{dr}{under}<span style="font-size:46px;line-height:1">{bot}</span></div></div></div>'
R=lambda t,bg='#fff':f'<div style="border:2px solid var(--ink);border-radius:16px;background:{bg};padding:5px 12px;font-size:17px;margin-bottom:10px">{t}</div>'
card=lambda k,v:f'<span style="display:inline-block;border:2px solid var(--ink);border-radius:9px;background:#ffe066;padding:1px 9px;font-size:16px;margin:0 6px 6px 0"><small>{k}</small> <b>{v}</b></span>'

# ---------------- урок 1: перебор и число слов
L0=dict(key='8a1-words',level=1,before='8.а.1.3 (сколько всего слов) - станет первой задачей уровня',
 title='Сколько слов придётся перебрать?',
 idea='Понять, о чём задание 8: все слова из набора букв, проверка каждого, номер нужного. И посчитать, сколько этих слов.',
 conclusions=[dict(name='Слово',says='Любая последовательность букв из набора. Смысл не нужен, буквы могут повторяться.'),
  dict(name='Перебор',says='Просмотреть все слова по порядку: менять последнюю букву, а когда прошли все - букву левее. Тогда ничего не пропустим и не повторим.'),
  dict(name='Ход решения',says='Составить список всех слов, проверить слова по условию, записать номер подходящего.'),
  dict(name='Число слов',says='Каждое новое место умножает число слов на размер набора: m букв и k мест дают mᵏ слов.')],
 tags=['Перебор букв'],example='набор Т, О, К: 3 слова из одной буквы, 9 из двух, 27 из трёх',
 new=[dict(name='набор букв',says='буквы, из которых разрешено составлять слова'),dict(name='перебор',says='на замке енота Тоши')],
 slides=[
 ov_slide('Сколько слов придётся перебрать?',exam(size=HL('трёхбуквенные'),let=HL('Т, О, К'),fs=13.8,lh=1.27),
  ('О чём эта вариация','Есть несколько букв. Из них составляют <b>все возможные слова</b>, выписывают по алфавиту и нумеруют. Спрашивают номер одного слова, например первого, которое начинается с О.<br><br>Сначала найдём такой номер <b>вручную</b>, потом напишем <b>программу</b>, которая сама перебирает слова, и научим её разным проверкам.'),
  [('Слово','любая цепочка букв из набора, смысл не нужен',chip('Т','#ffe066',30)+chip('К','#ffe066',30)+chip('К','#ffe066',30)),
   ('Перебор','как просмотреть все слова и ничего не пропустить','<span style="font-size:30px;line-height:1">🦝 🔒 → 🔓</span>'),
   ('Ход решения','список слов, проверка каждого, номер',PM('☰ → 🔍 → №',22)),
   ('Число слов','сколько слов получится из данных букв',mini_tree())]),
 dict(kind='watch',title='Как лучше перебирать слова',
  lead='Чтобы найти нужное слово, придётся просмотреть все возможные. Представим кодовый замок: у енота Тоши сундук, на барабанах замка буквы К, О, Т, кода он не знает. Тоша крутит барабаны как попало.',
  rows=[dict(cells=[dict(tab='1 · Енот и сундук',show=scene(dR,'Попробую вот так… А теперь так… Это я уже пробовал?'),w=1),
    dict(tab='2 · Попытки Тоши',show=tries('drr',RND,tR,f'27 попыток, из них <b style="color:var(--red)">{REP} повторов</b>, а сундук закрыт. Должен быть способ лучше!'),w=1)])],
  flow=['Барабаны крутятся вразнобой, каждая попытка встаёт в таблицу под своим номером, замок трясётся и не открывается','Код уже был: обе одинаковые ячейки вспыхивают красным, Тоша хватается за голову, счётчик повторов растёт','В конце появляется подпись под таблицей: повторов много, проверены не все коды. Должен быть способ лучше!'],
  learns='Если перебирать наугад, варианты повторяются, а какие-то остаются непроверенными.'),
 dict(kind='watch',title='План енота Тоши',
  lead='Тоша умный, он придумал план. Теперь он меняет букву только на последнем месте. А когда прошёл там К, О и Т, меняет букву на месте левее и снова крутит последнее.',
  rows=[dict(cells=[dict(tab='1 · Енот и сундук',show=scene(dO,'Сначала кручу последний барабан, потом тот, что левее!','<div style="display:grid;grid-template-columns:repeat(3,76px);text-align:center;font-size:14px;line-height:1.2"><span>в самом конце</span><span>потом</span><b>сначала</b></div>'),w=1),
    dict(tab='2 · Попытки Тоши',show=tries('dro',ALL,tO,'27 попыток, <b style="color:var(--green)">ни одного повтора</b>, и ничего не пропущено. Сундук открыт! 🎉','ТТТ'),w=1)])],
  flow=['Рамки и енот остаются на местах, таблица очищается','Светится крутящийся барабан: ККК, ККО, ККТ - работает только последний. Он дошёл до Т: сбросился на К, шаг сделал средний','Так заполняются ровно три столбца; при смене первой буквы начинается новый столбец','Открылся последний код, ТТТ. Тоша: «Ну конечно, последний! Зато теперь я знаю, что проверил всё»','Вывод: «Просмотреть все варианты по порядку - это и есть перебор»'],
  learns='Как перебирать: меняем последнюю букву, прошли все - букву левее. Ни пропусков, ни повторов.'),
 dict(kind='watch',title='То же самое в задании 8',
  lead='Замок был придуман для примера. В задании 8 всё так же: вместо барабанов набор букв, вместо кода слово, то есть любая цепочка букв из набора, даже бессмысленная. Спрашивают номер одного из слов.',
  rows=[dict(cells=[dict(tab='1 · Набор букв',show=scene(dS,'Набор: <b>Т, О, К</b>. Слово из трёх букв','','🔍','<span style="display:inline-flex">'+''.join(chip(c,'#ffe066',50) for c in 'ТОК')+'</span>'),w=1),
    dict(tab='2 · Список слов',show=tries('drs',ALL,tS,'Под каким номером слово ОКТ? Под номером <b style="color:var(--green)">12</b>','ОКТ'),w=1)])],
  flow=['Рамки на местах. Енот уступает место лупе, замок остаётся, сундук превращается в набор букв Т, О, К','Название второй рамки меняется с «Попытки Тоши» на «Список слов», коды в таблице те же','Лупа едет по столбцам и останавливается на ОКТ: ячейка зеленеет, номер 12 вылетает в подпись'],
  learns='О чём задание: все слова из набора по порядку, у каждого номер, нужен номер одного из них.'),
 dict(kind='dnd',title='Находим это в условии',clicks=3,
  lead='Теперь настоящее условие. В нём спрятаны четыре вещи, без которых не решить. Жёлтые куски текста можно взять мышкой и перетащить в рамку 2.',
  rows=[dict(cells=[dict(tab='1 · Условие',show=exam(size=grip('трёхбуквенные'),let=grip('Т, О, К'),order='записаны '+grip('в алфавитном порядке')+' и пронумерованы',q='Под каким номером идёт '+grip('первое слово, которое начинается с О и заканчивается на Т')+'?',lh=1.47,fs=14.5),w=5),
    dict(tab='2 · Перетащите сюда',show=card('Набор букв','Т, О, К')+'<span style="font-size:24px">👆</span><br>'+drop('Длина слова')+drop('Порядок слов')+drop('Какое слово ищем'),act=True,role='key',w=4)])],
  task='Перетащите каждый жёлтый кусок условия в пустое место, к которому он подходит. Первый уже перетащили за вас.',
  flow=['Сначала рука 👆 сама берёт «Т, О, К» и медленно тащит на место «Набор букв», за ней остаётся пунктирный след','Остальные жёлтые куски приподнимаются и чуть покачиваются, у каждого ручка ⠿; пустые места мигают пунктиром','Взяли кусок: все пустые места увеличиваются и ждут его. 5 секунд без действий - рука показывает ещё раз','Занятое место становится карточкой с подписью'],
  wrong='Кусок возвращается в условие, под местом подсказка: «Здесь нужна длина слова. Найдите в условии, сколько букв в слове».',
  learns='Что дано в условии: набор, длина, порядок, какое слово ищем.'),
 dict(kind='watch',title='Весь ход решения',
  lead='Посмотрим решение целиком. Из первых трёх карточек получается список, четвёртая нужна для проверки, а ответ - номер первого слова, которое её прошло.',
  rows=[dict(h=96,cells=[dict(tab='1 · Составить список',show='<div class="stg1" style="margin-top:-4px">'+card('набор','Т, О, К')+card('длина','3')+card('порядок','алфавитный')+'</div>',w=10),
     dict(tab='2 · Проверить',show='<div class="stg2" style="margin-top:-4px">'+card('ищем','первое О▢Т')+'</div>',w=5,role='warn'),dict(tab='3 · Ответ',show='<span class="m stg3" style="font-size:34px;line-height:1"><span class="an12">12</span></span>',w=3,role='good')]),
   dict(cells=[dict(tab='Список слов по алфавиту',show=live_list(),role='key')])],
  flow=['Карточки, которые ученик собрал на прошлом шаге, въезжают со своих мест: три в рамку 1, «Какое слово ищем» в рамку 2','Рамка текущего шага обведена жёлтым, остальные бледные','Шаг 1: в списке по одному появляются все 27 слов','Шаг 2: проверяются <b>все</b> слова сверху вниз, у каждого ✓ или ✗ с причиной. Подошли три: ОКТ, ООТ, ОТТ','Шаг 3: загорается самое первое из подошедших, ОКТ: «Спрашивали первое, значит, ответ 12», и 12 перелетает в рамку 3','В конце подписи на рамках: 1 - «уроки 1-2, в Python урок 4», 2 - «урок 5», 3 - «уроки 2-3 вручную, 6-7 в Python»'],
  learns='Ход решения: список, проверка, номер. Какой шаг в каком уроке.'),
 dict(kind='steps',title='Как растёт число слов',clicks=3,
  lead='Сколько же слов в списке? Начнём с самых коротких слов, из одной буквы, и будем дописывать буквы. Каждое нажатие кнопки показывает следующую часть.',
  rows=[dict(cells=[dict(tab='1 · Дерево слов',show=grow()[0],w=3),dict(tab='2 · Сколько слов',show=grow()[1],w=2,role='good')])],
  flow=['<b>Слова из одной буквы ×3</b>: из точки вырастают К, О, Т. Подпись: «Одна буква: сколько букв в наборе, столько и слов»','<b>Дописать вторую букву ×2</b>: сначала вопрос «Сколько слов из двух букв?», пауза. Потом загорается путь К → К, за ним К → О, К → Т, так же от О и от Т. 3 · 3 = 9','<b>Дописать третью букву ×1</b>: вопрос «А из трёх?», пауза. Первые три ветки медленно, остальные быстрее, счётчик бежит до 27','Кнопка одна и та же, стоит на месте: на ней название следующей части и сколько нажатий осталось. В конце «Ещё раз»'],
  learns='Каждая новая буква умножает число слов на 3.'),
 dict(kind='toggle',title='А если букв в наборе 2 или 4',clicks=2,
  lead='Три буквы в наборе - это просто наш пример. Поменяем набор и посмотрим, как растёт дерево и сколько слов в каждом ряду.',
  rows=[dict(cells=[dict(tab='1 · Набор и дерево',show=f'<div style="font-size:18px">букв в наборе: {chip("2")}{chip("3")}{chip("4","#ffe066")}</div>'+tree('КОРТ',3),act=True,role='key',w=5),
    dict(tab='2 · Сколько слов',show=mono(['набор │ букв в слове','      │  1    2    3','  2   │  2 →  4 →  8','  3   │  3 →  9 → 27','  4   │  4 → 16 → 64'],18)+'<br><span style="font-size:18px">в строке каждое число больше прошлого<br>в 2, в 3, в 4 раза</span>',w=3)])],
  task='Переключите набор сначала на 2 буквы, потом на 4 и посмотрите, как растёт дерево.',
  flow=['Дерево растёт ряд за рядом, число слов ряда вылетает в таблицу','После каждого ряда над стрелкой появляется множитель: × 2 в строке набора из 2 букв, × 4 - из 4','Когда заполнены все три строки, множители в строке загораются вместе с размером набора: это одно и то же число'],
  wrong='Ошибиться нельзя: переключатель только меняет набор. Дальше пускает, когда просмотрены оба.',
  learns='Каждая новая буква в слове умножает число слов на размер набора.'),
 dict(kind='dnd',title='Считаем без дерева',clicks=4,
  lead='В наборе 5 букв: А, Б, В, Г, Д. Дерево получится огромным, но оно и не нужно: мы знаем, что происходит с числом слов при каждой новой букве.',
  rows=[dict(h=200,cells=[dict(tab='1 · Число слов',show='<div style="display:flex;align-items:center;gap:10px;justify-content:center;font-size:18px;text-align:center;margin-top:14px">'+f'<div>1 буква<br>{chip("5","#ffe066",70)}</div><div>× {SLOT()}→</div><div>2 буквы<br>{SLOT(70)}</div><div>× {SLOT()}→</div><div>3 буквы<br>{SLOT(70)}</div></div>',act=True,role='key')]),
   dict(cells=[dict(tab='2 · Числа',show=''.join(grip(f'<span class="m" style="font-size:22px">{c}</span>')+' &nbsp; ' for c in ['2','5','5','10','15','25','125']),w=3),dict(tab='3 · Правило',show=f'<span class="m" style="font-size:24px">5 · 5 · 5 = 5³ = 125</span><br>m букв, k мест: <b class="m">mᵏ</b> слов',w=2,role='good')])],
  task='Перетащите в цепочку множители и число слов для двух и трёх букв. Три числа лишние.',
  flow=['После верной цепочки из множителей складывается 5 · 5 · 5 = 5³ = 125','Потом числа заменяются буквами: размер набора m, длина слова k, слов mᵏ'],
  wrong='Множитель 2: «Мест два, но на новое место можно поставить любую из пяти букв, поэтому слов станет в 5 раз больше». Число 10: «Это 5 + 5, а каждое из пяти слов дало 5 новых: 5 · 5».',
  learns='Правило mᵏ и что в нём значат m и k.'),
 dict(kind='review',title='Итоги',questions=[
  dict(tile='Слово',q='Набор букв К, О, Т. Что не может быть словом в такой задаче?',opts=['ТТТ','КОД','ОКК'],ok=1,why='буквы Д нет в наборе; смысл и повторы не важны'),
  dict(tile='Перебор',q='Как перебирать слова, чтобы ничего не пропустить и не повторить?',opts=['Составлять слова наугад, пока не надоест','Менять последнюю букву, а когда прошли все, букву левее','Каждый раз менять все буквы сразу'],ok=1,why='так слова идут по порядку, каждое ровно один раз'),
  dict(tile='Ход решения',q='Список всех слов с номерами готов. Что делаем дальше?',opts=['Проверяем слова по условию','Записываем номер последнего слова','Считаем, сколько в списке слов'],ok=0,why='ищем слово, которое подходит под условие, и берём его номер'),
  dict(tile='Число слов',q='В наборе 4 буквы. Слова сделали на одну букву длиннее. Что стало с числом слов?',opts=['Стало на 4 больше','Стало в 4 раза больше','Стало в 2 раза больше'],ok=1,why='к каждому слову можно приписать любую из 4 букв')])])

# ---------------- урок 2: список и номер вручную
ORD=HL('записаны в алфавитном порядке и пронумерованы')
LAST=lambda w,c='#ffe066':f'{w[:-1]}<span style="background:{c};border-radius:3px;padding:0 2px;font-weight:700">{w[-1]}</span>'
d3,_=drum('drc','012',3,60); d4,_=drum('drd','0123456789',2,60,.5)
blocks=''.join(f'<div style="border:2px solid var(--ink);border-radius:10px;padding:4px 10px;background:{bg}">'+'<br>'.join(r)+'</div>' for bg,r in [('#ffe066',['ККК…ККТ','КОК…КОТ','КТК…КТТ','<b>9 слов</b>']),('#ffe066',['ОКК…ОКТ','ООК…ООТ','ОТК…ОТТ','<b>9 слов</b>']),('#bcd4ff',['ТКК…ТКТ','<b>3 слова</b>','<b style="color:var(--green)">ТОК</b>'])])
L2=dict(key='8a1-num',level=1,before='8.а.1.4 (номер слова вручную)',
 title='Как найти номер слова в списке?',
 idea='Список стоит по алфавиту, порядок букв виден в условии. Слово - это число в системе с основанием m, номер на 1 больше.',
 conclusions=[dict(name='Алфавитный порядок',says='Слова стоят как в словаре: сначала по первой букве, потом по второй, потом по третьей. Поэтому последняя буква меняется на каждом шаге.'),
  dict(name='Алфавит задачи',says='Порядок букв набора - последние буквы первых строк списка. Число букв сверяем с набором: строк может не хватить.'),
  dict(name='Слово как число',says='Если заменить буквы по порядку цифрами 0, 1, 2…, слово становится числом. Основание системы счисления равно числу букв в наборе.'),
  dict(name='Номер слова',says='Переводим число в десятичное и прибавляем 1: число говорит, сколько слов стоит перед нашим.')],
 tags=['Перебор букв','Номер конкретного слова в списке'],example='набор Т, О, К -> по порядку К, О, Т; ТОК -> 210 в троичной -> 21 -> номер 22',
 new=[dict(name='алфавит задачи',says='буквы набора по порядку'),dict(name='троичная система',says='счёт, в котором только три цифры: 0, 1, 2'),
      dict(name='основание',says='сколько цифр есть для счёта; здесь оно равно числу букв')],
 slides=[
 ov_slide('Как найти номер слова в списке?',exam(order=ORD,q=HL('Под каким номером идёт слово ТОК?'),fs=13.8,lh=1.27),
  ('Где мы сейчас','Урок 1 ✓ знаем, как перебирают слова и сколько их.<br><br><b>Урок 2, этот:</b> поймём, почему список стоит именно так, и найдём номер любого слова <b>вручную</b>, не выписывая список.<br><br>Урок 3: номер первого подходящего слова. С урока 4 - Python.'),
  [('Алфавитный порядок','почему слова в списке стоят именно так',PM('ККК ККО ККТ',17)),
   ('Алфавит задачи','как быстро узнать порядок букв',PM('КК<mark>К</mark> КК<mark>О</mark> КК<mark>Т</mark>',17)),
   ('Слово как число','буквы превращаются в цифры',PM('ТОК → 210')),
   ('Номер слова','как из числа получить номер',PM('21 + 1 = 22'))]),
 dict(kind='watch',title='В каком порядке стоят слова',
  lead='Пока слова лежат вперемешку, номер не дать никому. Енот Тоша нашёл удобный порядок, а в условии он назван по имени: <mark>в алфавитном порядке</mark>, как в словаре. Расставим слова так.',
  rows=[dict(cells=[dict(tab='1 · Все слова из К, О, Т',show=pile(),role='key')])],
  flow=['27 слов лежат вперемешку, повёрнутые кто как; Тоша с лупой ищет слово ТОК и не находит','Загорается «в алфавитном порядке» из условия','Слова взлетают и расходятся на три столбца по первой букве: К, О, Т','Внутри столбца встают по второй букве, потом по третьей; у каждого появляется номер','Подпись: «Это тот же порядок, в котором крутил барабаны Тоша»'],
  learns='Порядок Тоши и алфавитный порядок из условия - это одно и то же.'),
 dict(kind='watch',title='Весь список по порядку',
  lead='Составим все 27 слов. Раз порядок алфавитный, сначала идут все слова на К, потом на О, потом на Т. Поэтому первая буква меняется реже всех, а последняя - на каждом шаге.',
  rows=[dict(cells=[dict(tab='1 · Барабаны',show=f'<div style="display:grid;place-items:center;height:330px">{d1}</div>',px=390),dict(tab='2 · Список',show=words('КОТ',3,'dra',dur1,3))])],
  flow=['Барабаны объёмные, как в игровом автомате: грани уходят в тень, буква со щелчком встаёт в прорезь и чуть пружинит','Слово из прорези вылетает в список и получает номер','Первые 4 слова медленно, потом быстрее; при переходе на новую первую букву пауза и подсветка: «слова на К закончились»','В конце все 27 слов, три столбца: на К, на О, на Т'],
  learns='Как выглядит весь список и почему последняя буква меняется чаще всех.'),
 dict(kind='watch',title='Порядок букв уже есть в условии',
  lead='Буквы набора даны вперемешку: Т, О, К. Перебирать в уме алфавит не нужно: посмотрим на последнюю букву каждой строки в начале списка.',
  rows=[dict(cells=[dict(tab='1 · Условие',show=exam(rows=(LAST('ККК'),LAST('ККО'),LAST('ККТ'),LAST('КОК','#ffc9d4'),'КОО'),fs=16,lh=1.38),px=408),
    dict(tab='2 · Алфавит задачи',show='<div style="display:grid;gap:10px;justify-items:center;margin-top:8px">'+''.join(chip(c,'#ffe066',64) for c in 'КОТ')+'<small style="font-size:15px;line-height:1.3;text-align:center">в строке 4 снова К:<br>буквы закончились</small></div>',role='key',px=180),
    dict(tab='3 · Список',show=f'<div style="display:grid;gap:14px;justify-items:center">{d2}<span class="m">1. ККК<br>2. ККО<br>3. ККТ<br>4. КОК …</span></div>')])],
  flow=['В условии загорается только кусок «Вот начало списка» со строками, остальной текст бледнеет','В строке 1 загорается последняя буква К, загорается первое место в рамке 2, пауза, К перелетает туда','Так же О из строки 2 и Т из строки 3','В строке 4 последняя буква снова К: она вспыхивает красным, подпись «К уже была, значит, все буквы нашли»','Буквы из рамки 2 садятся на грани барабанов, барабаны выдают список в этом порядке'],
  learns='Алфавит задачи: последние буквы первых строк списка.'),
 dict(kind='dnd',title='Соберите алфавит сами',clicks=7,
  lead='Другая задача, слова четырёхбуквенные. Соберите по порядку все буквы её набора так же: по последним буквам строк.',
  rows=[dict(cells=[dict(tab='1 · Условие',show=exam(size='четырёхбуквенные',let=trap_set(),rows=[f'ААА{grip(c)}' for c in 'АГМНС'],q='Под каким номером идёт первое слово, которое начинается с М и заканчивается на Г?',fs=14.5,lh=1.4),px=370),
    dict(tab='2 · Алфавит задачи',show=trap(),act=True,role='key')])],
  task='Перетащите буквы из условия на пустые места по порядку и нажмите «Отправить ответ».',
  flow=['Мест ровно 5, они занимают рамку целиком, шестому встать негде. Тащить можно любую букву условия, она копируется и в тексте остаётся','Все 5 мест заполнены, ученик нажимает «Отправить ответ»','Экран вздрагивает, выскакивает «Ха-ха, попался! 😜». В условии загорается набор, его буквы пересчитываются по одной: 1, 2, 3, 4, 5, <b>6</b>; У вспыхивает красным','Рамка растягивается, появляется шестое место. Ученик перетаскивает У, рамка зеленеет','Появляется пояснение: «В наборе 6 букв, а строк показали только 5. Строки идут по алфавиту, поэтому потерялась самая последняя буква, У. Всегда сверяйте число букв с набором»'],
  wrong='Неверная буква отскакивает сразу, не дожидаясь кнопки, и загорается нужная строка: «Строка 2 заканчивается на Г». Сама ловушка - не ошибка: в неё попадают все.',
  learns='Умеет собрать алфавит задачи и знает ловушку: строк в начале списка может быть меньше, чем букв.'),
 dict(kind='dnd',title='Заменим буквы цифрами',clicks=3,
  lead='Наш список короткий. А если букв 5 и мест 5, слов будет 3125, столько не выпишешь. Номер можно посчитать: для этого заменим буквы по порядку цифрами 0, 1, 2 и посмотрим, что станет со списком.',
  rows=[dict(cells=[dict(tab='1 · Замена',show=chip('К','#ffe066',60)+chip('О','#ffe066',60)+chip('Т','#ffe066',60)+'<br>'+SLOT(60)*3+'<br><br>цифры: '+chip('2')+chip('0')+chip('1'),act=True,role='key'),
    dict(tab='2 · Список',show=mono(['1. ККК   000','2. ККО   001','3. ККТ   002','4. КОК   010','5. КОО   011','6. КОТ   012','7. КТК   020']))])],
  task='Перетащите цифры под буквы: самой первой букве самую маленькую цифру, и дальше по порядку.',
  flow=['После третьей цифры буквы в списке по столбцам переворачиваются и становятся цифрами'],
  wrong='Цифра возвращается: «К идёт первой, ей достаётся самая маленькая цифра».',
  learns='Любое слово можно записать цифрами.'),
 dict(kind='toggle',title='Получился обычный счёт',clicks=4,
  lead='Мы привыкли к десяти цифрам: после 09 идёт 10, девятка сбрасывается в 0, а слева прибавляется 1. Здесь цифр только три, это <b>троичная система счисления</b>: сбрасывается уже двойка.',
  rows=[dict(cells=[dict(tab='1 · Цифры 0…9',show=f'<div style="display:grid;place-items:center;gap:14px">{d4}{M("09 → 10")}</div>',w=2),
    dict(tab='2 · Цифры 0, 1, 2',show=f'<div style="display:grid;place-items:center;gap:14px">{d3}{M("002 → 010")}{BTN("Проверить")}</div>',act=True,role='key',w=3)])],
  task='Сейчас на барабанах 022. Поверните их так, чтобы получилось следующее число, и нажмите «Проверить».',
  flow=['Сначала оба счётчика показывают сброс: 09 → 10 и 002 → 010','Потом троичные барабаны встают на 022, ученик крутит их сам'],
  wrong='Барабаны возвращаются на 022 и медленно делают шаг: последняя 2 сбрасывается в 0, следующая 2 тоже, слева появляется 1. Получается 100.',
  learns='Список слов - это счёт в системе, где цифр столько же, сколько букв.'),
 dict(kind='dnd',title='Номер на единицу больше',clicks=4,
  lead='Переведём первые слова в обычные числа. Список слов начинается с номера 1, а счёт начинается с 0. Что это значит для номера?',
  rows=[dict(cells=[dict(tab='1 · Список',show=mono(['№   слово   троичное   обычное','1   ККК     000        ▢','2   ККО     001        ▢','3   ККТ     002        ▢','4   КОК     010        ▢'],21),act=True,role='key',w=3),
    dict(tab='2 · Обычные числа',show=chip('3')+chip('0')+chip('4')+'<br>'+chip('1')+chip('2')+'<br><br><small>одно число лишнее</small>',px=220)])],
  task='Перетащите обычные числа в последний столбец. Считайте строки с нуля.',
  flow=['Когда столбец заполнен, между обычным числом и номером в каждой строке появляется «+ 1»','Вывод: «номер = число + 1»'],
  wrong='Число возвращается, рядом с троичным числом идёт счёт: 000 это ноль, 001 это один, 002 это два, 010 это три.',
  learns='Номер слова = его число + 1.'),
 dict(kind='dnd',title='Переводим число 210',clicks=3,
  lead='Слово ТОК - это 210 в троичной системе. Чтобы узнать обычное число, посчитаем, сколько слов стоит в списке перед ТОК.',
  rows=[dict(h=190,cells=[dict(tab='1 · Слова перед ТОК',show=f'<div style="display:flex;gap:18px;font:600 18px/1.45 \'JetBrains Mono\',monospace">{blocks}</div>')]),
    dict(cells=[dict(tab='2 · Расчёт',show=mono([' Т       О       К',' 2       1       0',' 2·▢  +  1·▢  +  0·▢  =  21','номер  21 + 1 = 22'],22),act=True,role='key',w=3),
      dict(tab='3 · Слов в блоке',show=chip('1')+chip('27')+'<br>'+chip('9')+chip('3'),px=200)])],
  task='Перетащите под каждую цифру, по сколько слов в её блоке. Одно число лишнее.',
  flow=['Т = 2: загораются два блока по 9 слов, все слова на К и все слова на О','О = 1: загорается один блок из 3 слов: ТКК, ТКО, ТКТ','К = 0: ничего прибавлять не нужно','Сумма собирается в строке, потом появляется номер 22, и ТОК в списке получает этот номер'],
  wrong='Загорается блок: «Слова с одной и той же первой буквой: 3 · 3 = 9. Перед словами на Т стоят два таких блока».',
  learns='Что значит каждая цифра: сколько целых блоков слов уже прошло.'),
 dict(kind='slider',title='Найдите номер сами',clicks=5,
  lead='Те же буквы Т, О, К, те же трёхбуквенные слова. Под каким номером в списке идёт слово ОТО?',
  rows=[dict(cells=[dict(tab='1 · Расчёт',show=mono([' О       Т       О',' ▢       ▢       ▢',' ▢·9  +  ▢·3  +  ▢·1  =  ?'],26)+'<br>К = 0 &nbsp; О = 1 &nbsp; Т = 2',act=True,role='key',w=3),
    dict(tab='2 · Номер',show=f'ползунок 1…27<br><br>{BTN("Это ответ: 17")}',act=True,w=2)])],
  task='Поставьте цифры под буквами, потом передвиньте ползунок на номер слова и нажмите «Это ответ».',
  flow=['Цифры сразу опускаются в строку расчёта','Верно: 1 · 9 + 2 · 3 + 1 · 1 = 16, номер 17; список проматывается до строки 17, там ОТО'],
  wrong='Ответ 16: список проматывается к строке 16, там ОТК: «16 - это число, а номер на 1 больше». Другой ответ: список показывает, какое слово стоит под этим номером.',
  learns='Весь способ целиком: цифры, перевод, плюс один.'),
 dict(kind='dnd',title='А если букв четыре',clicks=6,
  lead='Буквы Т, Р, О, К, слова трёхбуквенные. По порядку буквы идут так: К, О, Р, Т. Под каким номером идёт слово РОК?',
  rows=[dict(h=150,cells=[dict(tab='1 · Цифры',show=mono(['К = 0   О = 1   Р = 2   Т = 3']),w=3),dict(tab='2 · Слов в блоке',show=chip('9')+chip('16')+chip('3')+chip('4')+chip('1'),w=2)]),
    dict(cells=[dict(tab='3 · Расчёт',show=mono([' Р       О       К',' 2       1       0',' 2·▢  +  1·▢  +  0·▢  =  36','номер  36 + ▢ = 37'],24),act=True,role='key')])],
  task='Перетащите под каждую цифру, по сколько слов в её блоке. Потом допишите, сколько нужно прибавить, чтобы получить номер.',
  flow=['Над расчётом подпись: «букв 4, значит, основание 4: 4 · 4 = 16, 4, 1»'],
  wrong='Для девятки: «Девять было бы для трёх букв: 3 · 3. Теперь на каждом месте 4 варианта, поэтому в блоке 4 · 4 = 16 слов».',
  learns='Основание системы равно числу букв.'),
 dict(kind='review',title='Итоги',questions=[
  dict(tile='Алфавитный порядок',q='Почему последняя буква меняется чаще первой?',opts=['Слова с одной первой буквой стоят подряд, внутри них меняются остальные','Последняя буква важнее','Так получается случайно'],ok=0),
  dict(tile='Алфавит задачи',q='Как узнать порядок букв набора и не ошибиться?',opts=['Взять буквы так, как они перечислены в условии','Взять последние буквы первых строк','Взять последние буквы первых строк и сверить их число с набором'],ok=2,why='строк может быть меньше, чем букв'),
  dict(tile='Слово как число',q='В наборе 5 букв. Что нужно сделать со словом, чтобы получить число?',opts=['Заменить буквы цифрами от 0 до 4, число будет в пятеричной системе','Заменить буквы их местом в русском алфавите','Посчитать буквы в слове'],ok=0),
  dict(tile='Номер слова',q='Почему к числу нужно прибавить 1?',opts=['Число - это сколько слов стоит перед нашим, а наше следующее','Потому что в слове на одну букву больше','Чтобы ответ был нечётным'],ok=0)])])

CONC={
'8a1-hand':[('Наименьшее слово','Первое подходящее слово получится, если на свободные места поставить самую раннюю букву.'),('Номер вручную','Его номер находят как число: перевести из системы с основанием m и прибавить 1.')],
'8a1-for':[('Цикл по строке','for c in "кот" берёт буквы строки по порядку, в котором они записаны.'),('Вложенные циклы','Один цикл на каждое место слова; внутренний проходит все буквы на каждый шаг внешнего.'),('Порядок букв','Буквы в строке пишут в порядке алфавита задачи, иначе список будет другим.')],
'8a1-index':[('Индекс','Номер места буквы в строке; счёт с 0, а -1 - последняя буква.'),('Сравнение','s[0] == "о" даёт True или False; две проверки соединяет and.')],
'8a1-cnt':[('Счётчик','Переменная, которая увеличивается на 1 на каждом слове, поэтому n и есть номер текущего слова.')],
'8a1-first':[('Первое подходящее','Слова идут по порядку, поэтому первое прошедшее проверку и есть ответ.'),('Остановка','exit() завершает программу, чтобы не напечатать остальные номера.')],
'8a2-last':[('Последнее подходящее','max_n = n запоминает номер каждого подходящего слова, новое значение заменяет старое.'),('Вывод после циклов','Ответ печатают, когда список закончился: раньше неизвестно, какое слово последнее.')],
'8a2-set':[('Одна из нескольких букв','s[0] in "кт" истинно, если буква есть в наборе; заменяет несколько сравнений через or.')],
'8a2-in':[('Буква в слове','"т" in s ищет букву на любом месте, "т" not in s - проверяет, что её нет нигде.')],
'8a2-count':[('Количество букв','s.count("к") возвращает, сколько раз буква встретилась; с числом сравнивают ровно (==), не более (<=), не менее (>=).')],
'8a2-even':[('Условие на номер','Номер n - обычное число, его проверяют вместе со словом: n % 2 == 0 - чётный.')],
'8a2-k':[('Два счётчика','n считает все слова и даёт номер, k увеличивается только на подходящих и даёт количество.')],
'8a2-pair':[('Соседние буквы','Две буквы рядом - это кусок "кт" внутри слова; порядок важен, поэтому проверяют и "кт", и "тк".')],
'8a3-diff':[('Первый и последний номер','min_n записывают один раз, пока он 0; max_n - каждый раз. Разность считают после циклов.')],
'8a3-sum':[('Накопитель','sm += n складывает номера подходящих слов; k += 1 считал бы сами слова.')],
'8a3-cmp':[('Сравнение количеств','count даёт число, поэтому два count можно сравнить друг с другом.')],
'8a3-set':[('Различные буквы','set(s) оставляет по одной каждой букве, len(set(s)) - сколько разных букв в слове.')],
'8a3-perm':[('Перестановка','Слова из одних и тех же букв становятся одинаковыми после sorted.')],
'8a3-abc':[('Сравнение букв','Буквы сравнивают знаками < и <= по алфавиту; порядок проверяют для каждой пары соседей.')],
'8a3-alt':[('Вид буквы','replace сводит буквы к двум видам: гласная и согласная.'),('Чередование','Любые две соседние буквы разных видов.')],
}
LOOP=['for a in letters:','    for b in letters:','        for c in letters:']
def nosort(code): return ['letters = "кот"' if l.startswith('letters = sorted') else l for l in code]
def ov(okey,**kw):
    x=dict(old[okey]); x.pop('slides',None); x.update(kw)
    if x.get('code'): x['code']=nosort(x['code'])
    return x
LET=lambda c: c if c[0].startswith('letters') else ['letters = "кот"']+c
hand=dict(key='8a1-hand',level=1,before='8.а.1.5 (первое слово на ВБ)',title='Как вручную найти номер первого подходящего слова?',
 idea='Ставим буквы из условия на их места, на остальные самую раннюю букву. Получилось слово, его номер находим через систему счисления.',tags=['Номер первого подходящего слова'],
 example='первое слово, которое начинается с О и заканчивается на Т: О▢Т -> ОКТ -> 102 -> 11 -> номер 12')
forl=ov('8a1-for',before='8.а.1.1 (тест про for)',title='Как получить список слов в Python?',
 idea='Один for = одно место в слове. Буквы пишем в строку сразу по порядку, который видно в условии (без sorted); в порядке «ток» список получается не тот.',
 example='программа печатает те же 27 слов, от ККК до ТТТ; если написать "ток", первым будет ТТТ',new=[])
idx=ov('8a1-index',before='8.а.1.2 (тест print(w[0], w[-1]))',title='Как в программе проверить одну букву слова?')
idx['code']=LET(idx['code'])
cnt=ov('8a1-cnt',key='8a1-cnt',before='сразу после 8.а.1.2',title='Как в программе узнать номер слова?',
 idea='Счётчик n: номер слова = сколько слов программа уже собрала, считая это. Тот же ответ 22, что и вручную.')
cnt.pop('new',None)
first=ov('8a1-first',before='первой контрольной уровня',title='Как в программе найти номер первого подходящего слова?',
 example='слово начинается с О и заканчивается на Т -> 12, тот же ответ, что и вручную')
new=[L0,L2,hand,forl,idx,cnt,first]
INTRO='Начало урока: типовая задача уровня, её условие по частям, те же три шага (список, проверка, ответ) и какая часть в каком уроке. Потом: '
for k in [l['key'] for l in p['lessons'] if l['level']>1]:
    x=ov(k)
    if k in('8a2-last','8a3-diff') and not x['idea'].startswith(INTRO):
        x['idea']=INTRO+x['idea'][0].lower()+x['idea'][1:]
    new.append(x)
for x in new:
    if x['key'] in CONC: x['conclusions']=[dict(name=a,says=b) for a,b in CONC[x['key']]]
p['lessons']=new
p['date']='24.11.2026'; p['status']='переделано по замечаниям: уроки 1-2 по слайдам, остальные - обзор'
p['questions']=['Порядок задач уровня 1 меняем: сначала решение вручную (8.а.1.3 сколько слов, 8.а.1.4 номер слова, 8.а.1.5 первое слово на ВБ), потом тесты по Python (8.а.1.1, 8.а.1.2). Согласны?',
 'Перед контрольными не останется задачи на Python: 8.а.1.5 уходит к ручному решению. Добавить одну новую (первое подходящее слово, в слове 6 букв)?',
 'Во всех эталонных решениях на сайте стоит sorted. Заменить там тоже на буквы по порядку?']
p['example']=dict(text='Трёхбуквенные слова из букв Т, О, К: ККК, ККО, ККТ, …, ТТТ (27 слов). Порядок букв берём из начала списка в условии, sorted не нужен.',
 code=['letters = "кот"']+LOOP+['            s = a + b + c','            print(s)'])
json.dump(p,open('docs/content/plans/08a.json','w'),ensure_ascii=False,indent=1)
# проверка чисел
W=[''.join(t) for t in itertools.product('кот',repeat=3)]
assert [W.index(w)+1 for w in('ток','ото','окт','отк')]==[22,17,12,16]
W4=[''.join(t) for t in itertools.product('корт',repeat=3)]; assert W4.index('рок')+1==37
assert 1+3*5**4==1876 and sorted('сумган')==list('агмнсу')
import io,contextlib
for l in new:
    c=l.get('code')
    if not c: continue
    o=io.StringIO()
    try:
        with contextlib.redirect_stdout(o): exec('\n'.join(c),{'exit':lambda:(_ for _ in()).throw(SystemExit)})
    except SystemExit: pass
    print(l['key'],o.getvalue().split()[:4],'|',l['example'], '| SORTED' if 'sorted' in ' '.join(c) else '')
