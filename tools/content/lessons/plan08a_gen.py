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
def tile(name,pic,fs=26): return f'<div style="text-align:center;font-size:17px;line-height:1.4;margin:-6px -8px 0"><b>{name}</b><br><span class="m" style="font-size:{fs}px">{pic}</span></div>'
def ov_slide(title,ex,tiles,fs=15.5):
    return dict(kind='overview',title=title,exam='<mark>',rows=[dict(h=272,cells=[dict(tab='Условие ЕГЭ',show=ex)]),dict(cells=[dict(tab=str(i),show=tile(*x)) for i,x in enumerate(tiles,1)])])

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
    """Один список: составляется, потом слова по одному проверяются, первое подходящее загорается."""
    T=16; css='.ll{columns:3;column-gap:14px;font:600 17px/25px "JetBrains Mono",monospace}.ll>div{border-radius:6px;padding:0 6px;display:flex;justify-content:space-between;break-inside:avoid}.ll small{font-size:13px;color:var(--red)}'
    h=''
    for i,w in enumerate(ALL):
        a=2+i*1.25
        ok=w[0]=='О' and w[2]=='Т'
        css+=f'@keyframes la{i}{{0%,{a:.1f}%{{opacity:0;transform:translateX(-14px)}}{a+1:.1f}%,98%{{opacity:1;transform:none}}100%{{opacity:0}}}}'
        an=f'la{i} {T}s infinite'; note=''
        if i<12:
            b=42+i*3.2; bg='#bdeccd' if ok else '#ffe6eb'
            css+=f'@keyframes lb{i}{{0%,{b:.1f}%{{background:transparent}}{b+.3:.1f}%,{b+2.4:.1f}%{{background:#ffe066}}{b+3:.1f}%,100%{{background:{bg}}}}}@keyframes lc{i}{{0%,{b+2:.1f}%{{opacity:0}}{b+3:.1f}%,100%{{opacity:1}}}}'
            an+=f',lb{i} {T}s infinite'
            why='✓ подходит' if ok else ('✗ не с О' if w[0]!='О' else '✗ не на Т')
            note=f'<small style="animation:lc{i} {T}s infinite{";color:var(--green);font-weight:700" if ok else ""}">{why}</small>'
        h+=f'<div style="animation:{an}"><span>{i+1}. {w}</span>{note}</div>'
    return f'<style>{css}</style><div class="ll">{h}</div>'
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
def trap():
    T=9; css=(f'@keyframes tw{{0%,45%{{width:392px}}55%,96%{{width:470px}}100%{{width:392px}}}}@keyframes tn{{0%,50%{{opacity:0;transform:scale(.3)}}58%,96%{{opacity:1;transform:none}}100%{{opacity:0}}}}'
      f'@keyframes tb{{0%,38%{{opacity:0;transform:rotate(-12deg) scale(.4)}}44%{{transform:rotate(-4deg) scale(1.12)}}47%,96%{{opacity:1;transform:rotate(-4deg)}}100%{{opacity:0}}}}'
      f'.tray{{display:flex;gap:6px;padding:8px;box-sizing:border-box;border:2px solid var(--ink);border-radius:14px;background:#fff;overflow:hidden;animation:tw {T}s infinite}}.tray i{{flex:none;width:70px;height:70px;display:grid;place-items:center;border:2px solid var(--ink);border-radius:10px;background:#ffe066;font:700 32px "JetBrains Mono",monospace;box-sizing:border-box}}.tray i:last-child{{border:3px dashed var(--red);background:#ffe6eb;color:var(--red);animation:tn {T}s infinite}}'
      f'.gotcha{{display:inline-block;margin:16px 0 0 20px;padding:6px 18px;border:3px solid var(--ink);border-radius:18px;background:#ffe066;font:700 24px Unbounded,Arial,sans-serif;animation:tb {T}s infinite}}')
    return f'<style>{css}</style><div class="tray">'+''.join(f'<i>{c}</i>' for c in 'АГМНС')+'<i>?</i></div><div style="margin-top:14px">'+BTN('Отправить ответ')+'</div><div class="gotcha">Ха-ха, попался! 😜</div>'

d0,_=drum('drl','КОТ',3,64,.55)
d1,dur1=drum('dra','КОТ',3)
d2,_=drum('drb','КОТ',3,56)
R=lambda t,bg='#fff':f'<div style="border:2px solid var(--ink);border-radius:16px;background:{bg};padding:5px 12px;font-size:17px;margin-bottom:10px">{t}</div>'
card=lambda k,v:f'<span style="display:inline-block;border:2px solid var(--ink);border-radius:9px;background:#ffe066;padding:1px 9px;font-size:16px;margin:0 6px 6px 0"><small>{k}</small> <b>{v}</b></span>'

# ---------------- урок 1: перебор и число слов
L0=dict(key='8a1-words',level=1,before='8.а.1.3 (сколько всего слов) - станет первой задачей уровня',
 title='Сколько слов придётся перебрать?',
 idea='Понять, о чём задание 8: все слова из набора букв, проверка каждого, номер нужного. И посчитать, сколько этих слов.',
 conclusions=[dict(name='Слово',says='Любая последовательность букв из набора. Смысл не нужен, буквы могут повторяться.'),
  dict(name='Перебор',says='Просмотреть все варианты до одного, ничего не пропустив и не повторив.'),
  dict(name='Ход решения',says='Составить список всех слов, проверить слова по условию, записать номер подходящего.'),
  dict(name='Число слов',says='Каждое новое место умножает число слов на размер набора: m букв и k мест дают mᵏ слов.')],
 tags=['Перебор букв'],example='набор Т, О, К: 3 слова из одной буквы, 9 из двух, 27 из трёх',
 new=[dict(name='набор букв',says='буквы, из которых разрешено составлять слова'),dict(name='перебор',says='на замке енота Тоши')],
 slides=[
 ov_slide('Сколько слов придётся перебрать?',exam(size=HL('трёхбуквенные'),let=HL('Т, О, К'),fs=15.5,lh=1.4),
  [('Слово','ТКК'),('Перебор','🔒 → 🔓'),('Ход решения','☰ → ✓ → №'),('Число слов','3 · 3 · 3')]),
 dict(kind='watch',title='Что значит перебрать',
  lead='Задание 8 - про перебор, а перебор проще всего понять на кодовом замке. Енот Тоша нашёл сундук. На замке три барабана с буквами К, О, Т, кода Тоша не знает. Как ему наверняка открыть сундук?',
  rows=[dict(cells=[dict(tab='1 · Енот и сундук',show=f'<div style="display:flex;gap:18px;align-items:center;justify-content:center;height:300px"><span style="font-size:110px;line-height:1">🦝</span><div style="display:grid;justify-items:center;gap:10px">{d0}<span style="font-size:64px;line-height:1">🧰</span></div></div>',w=3),
    dict(tab='2 · Попытки Тоши',show=R('КОТ? Не открылся')+R('ОТТ? Не открылся')+R('КОТ? Ой, это уже было','#ffe6eb')+R('Так я что-нибудь пропущу. Попробую <b>все коды подряд</b>','#fff3c9')+R('… ТОК! Открылся 🎉','#e3f7ea'),w=2)])],
  flow=['Тоша крутит барабаны наугад: КОТ, ОТТ, снова КОТ. Замок трясётся и не открывается, Тоша чешет затылок','Тоша догадывается: надо попробовать все коды до одного','Барабаны крутятся подряд, всё быстрее, замок щёлкает, сундук открывается, вылетают монеты','Вывод в рамке: «Просмотреть все варианты до одного - это и есть перебор»'],
  learns='Перебор: просмотреть все варианты, ничего не пропустив и не повторив.'),
 dict(kind='watch',title='При чём тут задание 8',
  lead='В задании 8 всё так же, только вместо кода - слово: любая цепочка букв из набора, даже бессмысленная. Из букв составляют все возможные слова, нумеруют их и спрашивают номер одного из них.',
  rows=[dict(cells=[dict(tab='1 · Набор букв',show=f'<div style="display:grid;place-items:center;height:290px;font-size:20px"><div>{chip("Т","#ffe066",70)}<br><br>{chip("О","#ffe066",70)}<br><br>{chip("К","#ffe066",70)}</div></div>',px=190),
    dict(tab='2 · Все слова',show=f'<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center">'+''.join(f'<span class="m" style="border:2px solid var(--ink);border-radius:8px;padding:0 8px;background:{"#bdeccd" if w=="ОКТ" else "#fff"};font-size:18px">{i}. {w}</span>' for i,w in enumerate(ALL,1))+'</div>',role='key'),
    dict(tab='3 · Что спрашивают',show=f'<div style="text-align:center;font-size:64px;line-height:1.2">🔍</div>номер слова<br>{M("ОКТ")}<br><br><span class="m" style="font-size:40px">12</span>',px=200)])],
  flow=['Сундук и барабаны с прошлой картинки переезжают сюда: буквы с барабанов слетают в рамку 1 и становятся набором','Буквы прыгают из набора на три места, получаются слова и сыплются в рамку 2; номера появляются последними','Лупа едет по словам и останавливается на ОКТ, номер 12 перелетает в рамку 3'],
  learns='О чём задание: все слова из набора, у каждого номер, нужен номер одного из них.'),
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
  rows=[dict(h=96,cells=[dict(tab='1 · Составить список',show='<div style="margin-top:-4px">'+card('набор','Т, О, К')+card('длина','3')+card('порядок','алфавитный')+'</div>',w=10),
     dict(tab='2 · Проверить',show='<div style="margin-top:-4px">'+card('ищем','первое О▢Т')+'</div>',w=5,role='warn'),dict(tab='3 · Ответ',show='<span class="m" style="font-size:34px;line-height:1">12</span>',w=3,role='good')]),
   dict(cells=[dict(tab='Список слов',show=live_list(),role='key')])],
  flow=['Карточки, которые ученик собрал на прошлом шаге, въезжают со своих мест: три в рамку 1, «Какое слово ищем» в рамку 2','Загорается рамка 1: в списке по одному появляются все 27 слов с номерами','Загорается рамка 2: в том же списке слова проверяются сверху вниз, у неподходящих ✗ и причина','ОКТ подошло: загорается зелёным, проверка останавливается, 12 перелетает в рамку 3','На рамках появляются подписи: 1 - «этот урок и урок 2», 2 - «урок 6», 3 - «уроки 3-4 вручную, 7-8 в Python»'],
  learns='Ход решения: список, проверка, номер. Какой шаг в каком уроке.'),
 dict(kind='watch',title='Одна буква в слове',
  lead='Начнём со списка: сколько в нём слов? Возьмём самые короткие слова, из одной буквы. Сколько их можно составить из К, О, Т?',
  rows=[dict(cells=[dict(tab='1 · Дерево',show=tree('КОТ',1),w=3),dict(tab='2 · Слова',show=f'<span class="m" style="font-size:30px;line-height:1.6">К<br>О<br>Т</span><br><br>букв 3, слов тоже <b>3</b>',w=1,role='good')])],
  flow=['Из точки по очереди вырастают три ветки: К, О, Т','Каждая ветка - готовое слово, оно выезжает в рамку 2','Под веткой счётчик: 1, 2, 3'],
  learns='Слов из одной буквы столько же, сколько букв в наборе.'),
 dict(kind='watch',title='Две буквы в слове',
  lead='А сколько слов из двух букв? Ко всякому слову из одной буквы можно приписать любую из трёх букв. Пройдём по всем веткам.',
  rows=[dict(cells=[dict(tab='1 · Дерево',show=tree('КОТ',2,'t2'),w=3),dict(tab='2 · Слова',show=mono(['К:  КК КО КТ','О:  ОК ОО ОТ','Т:  ТК ТО ТТ'],22)+f'<br>3 слова по 3 раза:<br><span class="m" style="font-size:28px">3 · 3 = 9</span>',w=2,role='good')])],
  flow=['От К вырастают три ветки. Загорается путь К → К, слово КК выезжает в рамку 2, потом К → О, К → Т','Так же от О и от Т: в рамке 2 новая строка','Загораются три строки по три слова, собирается 3 · 3 = 9'],
  learns='Каждое слово дало три новых, поэтому слов стало в 3 раза больше.'),
 dict(kind='slider',title='Три буквы в слове',clicks=2,
  lead='Слов из двух букв 9. Допишем третью букву: к каждому из этих девяти слов можно приписать К, О или Т. Сколько получится слов?',
  rows=[dict(cells=[dict(tab='1 · Дерево',show=tree('КОТ',2)+'<div style="text-align:center;color:#8a93a8">третьего ряда пока нет</div>',w=3),dict(tab='2 · Ответ',show=f'слов из трёх букв:<br><br>ползунок 1…40<br><br>{BTN("Это ответ: 27")}',w=2,role='key',act=True)])],
  task='Поставьте ползунок на число слов из трёх букв и нажмите «Это ответ».',
  flow=['Ответ 27: у каждого из девяти кружков вырастают по три ветки, счётчик бежит 3, 6, 9 … 27','Под деревом 3 · 3 · 3 = 27'],
  wrong='Ответ 12 (9 + 3): у первого слова КК вырастают ККК, ККО, ККТ: «Три новых слова дало только КК, а таких слов девять». Ветки растут, пока не закончатся все девять, ползунок остаётся.',
  learns='Ещё одна буква - ещё раз умножить на 3.'),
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
  dict(tile='Перебор',q='Что значит перебрать все слова?',opts=['Просмотреть несколько самых подходящих','Просмотреть все до одного, не пропуская и не повторяя','Посчитать, сколько их'],ok=1),
  dict(tile='Ход решения',q='Список всех слов с номерами готов. Что делаем дальше?',opts=['Проверяем слова по условию','Записываем номер последнего слова','Считаем, сколько в списке слов'],ok=0,why='ищем слово, которое подходит под условие, и берём его номер'),
  dict(tile='Число слов',q='В наборе 4 буквы. Слова сделали на одну букву длиннее. Что стало с числом слов?',opts=['Стало на 4 больше','Стало в 4 раза больше','Стало в 2 раза больше'],ok=1,why='к каждому слову можно приписать любую из 4 букв')])])

# ---------------- урок 2: список
ORD=HL('записаны в алфавитном порядке и пронумерованы')
LAST=lambda w,c='#ffe066':f'{w[:-1]}<span style="background:{c};border-radius:3px;padding:0 2px;font-weight:700">{w[-1]}</span>'
L1=dict(key='8a1-list',level=1,before='сразу после 8.а.1.3',
 title='Как получить нумерованный список слов?',
 idea='Чтобы никого не пропустить, слова ставят по порядку. Условие требует алфавитный: отсюда и вид списка, и порядок букв.',
 conclusions=[dict(name='Алфавитный порядок',says='Слова стоят как в словаре: сначала по первой букве, при равных первых по второй, потом по третьей.'),
  dict(name='Как меняются буквы',says='Последняя буква меняется на каждом шаге, первая - реже всех.'),
  dict(name='Алфавит задачи',says='Порядок букв набора - это последние буквы первых строк списка. Число букв сверяем с набором: строк может не хватить.')],
 tags=['Перебор букв'],example='набор Т, О, К -> К, О, Т по порядку -> 27 слов от ККК до ТТТ',
 new=[dict(name='алфавитный порядок',says='как в словаре, из условия задачи'),dict(name='алфавит задачи',says='буквы набора по порядку')],
 slides=[
 ov_slide('Как получить нумерованный список слов?',exam(order=ORD,fs=15.5,lh=1.4),[('Алфавитный порядок','КОТ &lt; КТК',22),('Как меняются буквы','КК<u>К</u> КК<u>О</u>',22),('Алфавит задачи','К О Т')]),
 dict(kind='watch',title='Как ничего не пропустить',
  lead='Слов 27. Нужно просмотреть все до одного, а в такой куче легко что-нибудь пропустить или посмотреть дважды. Словам нужен порядок, и условие его называет: <mark>в алфавитном порядке</mark>.',
  rows=[dict(cells=[dict(tab='1 · Все слова из К, О, Т',show=pile(),role='key')])],
  flow=['27 слов падают сверху и остаются лежать кучей, повёрнутые кто как; куча ещё и перемешивается','Енот Тоша с лупой: «А слово ОТО тут есть? Где-то было…»','Загорается «в алфавитном порядке» из условия','Слова взлетают и расходятся на три столбца по первой букве: К, О, Т','Внутри столбца встают по второй букве, потом по третьей, как в словаре; у каждого появляется номер'],
  learns='Порядок нужен, чтобы ничего не пропустить, а какой именно - сказано в условии: алфавитный, как в словаре.'),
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
  rows=[dict(cells=[dict(tab='1 · Условие',show=exam(size='четырёхбуквенные',let='С, У, М, Г, А, Н',rows=[f'ААА{grip(c)}' for c in 'АГМНС'],q='Под каким номером идёт первое слово, которое начинается с М и заканчивается на Г?',fs=14.5,lh=1.4),px=370),
    dict(tab='2 · Алфавит задачи',show=trap(),act=True,role='key')])],
  task='Перетащите буквы из условия на пустые места по порядку и нажмите «Отправить ответ».',
  flow=['Мест ровно 5, они занимают рамку целиком, шестому встать негде. Тащить можно любую букву условия, она копируется и в тексте остаётся','Все 5 мест заполнены, ученик нажимает «Отправить ответ»','Экран вздрагивает, выскакивает «Ха-ха, попался! 😜». Буквы набора в условии пересчитываются по одной: 1, 2, 3, 4, 5, <b>6</b>; У вспыхивает красным','Рамка растягивается, появляется шестое место. Ученик перетаскивает У, рамка зеленеет','Подпись: «Строк показали только 5, а букв 6. Строки идут по алфавиту, поэтому потерялась самая последняя буква. Всегда сверяйте число букв с набором»'],
  wrong='Неверная буква отскакивает сразу, не дожидаясь кнопки, и загорается нужная строка: «Строка 2 заканчивается на Г». Сама ловушка - не ошибка: в неё попадают все.',
  learns='Умеет собрать алфавит задачи и знает ловушку: строк в начале списка может быть меньше, чем букв.'),
 dict(kind='review',title='Итоги',questions=[
  dict(tile='Алфавитный порядок',q='Какое слово в списке раньше, КТТ или ОКК, и почему?',opts=['ОКК: в нём две буквы К','КТТ: его первая буква К раньше, чем О','Зависит от длины списка'],ok=1,why='сначала сравнивают первые буквы, до остальных дело не доходит'),
  dict(tile='Как меняются буквы',q='Почему последняя буква меняется чаще первой?',opts=['Слова с одной первой буквой стоят подряд, внутри них меняются остальные','Последняя буква важнее','Так получается случайно'],ok=0),
  dict(tile='Алфавит задачи',q='Как узнать порядок букв набора и не ошибиться?',opts=['Взять буквы так, как они перечислены в условии','Взять последние буквы первых строк','Взять последние буквы первых строк и сверить их число с набором'],ok=2,why='строк может быть меньше, чем букв')])])

# ---------------- урок 2
EXN=exam(q=HL('Под каким номером идёт слово ТОК?'),fs=15.5,lh=1.4)
d3,_=drum('drc','012',3,60); d4,_=drum('drd','0123456789',2,60,.5)
blocks=''.join(f'<div style="border:2px solid var(--ink);border-radius:10px;padding:4px 10px;background:{bg}">'+'<br>'.join(r)+'</div>' for bg,r in [('#ffe066',['ККК…ККТ','КОК…КОТ','КТК…КТТ','<b>9 слов</b>']),('#ffe066',['ОКК…ОКТ','ООК…ООТ','ОТК…ОТТ','<b>9 слов</b>']),('#bcd4ff',['ТКК…ТКТ','<b>3 слова</b>','<b style="color:var(--green)">ТОК</b>'])])
L2=dict(key='8a1-num',level=1,before='8.а.1.4 (номер слова вручную)',
 title='Как найти номер слова, не выписывая весь список?',
 idea='Слово - это число: вместо букв цифры, а основание системы счисления равно числу букв. Переводим в десятичную и прибавляем 1.',
 conclusions=[dict(name='Слово как число',says='Если заменить буквы по порядку цифрами 0, 1, 2…, слово становится числом, а список - обычным счётом.'),
  dict(name='Основание',says='Основание системы счисления равно числу букв в наборе.'),
  dict(name='Разряд',says='Цифра показывает, сколько целых групп слов уже прошло; в группе 1, 3, 9… слов - степени основания.'),
  dict(name='Номер слова',says='Число + 1: число говорит, сколько слов стоит перед нашим.')],
 tags=['Номер конкретного слова в списке'],example='слова из Т, О, К: ТОК -> 210 в троичной -> 21 -> номер 22',
 new=[dict(name='троичная система',says='счёт, в котором только три цифры: 0, 1, 2'),
      dict(name='основание',says='сколько цифр есть для счёта; здесь оно равно числу букв'),
      dict(name='номер',says='число + 1, потому что список начинается с 1, а счёт с 0')],
 slides=[
 ov_slide('Как найти номер слова, не выписывая весь список?',EXN,[('Слово как число','ТОК → 210',22),('Основание','3 буквы → 3',22),('Разряд','2·9 + 1·3',22),('Номер слова','21 + 1 = 22',22)]),
 dict(kind='watch',title='Зачем считать номер',
  lead='Чтобы дойти до слова ТОК, нужно выписать 22 строки. А если букв 5 и в слове 5 мест, слов уже 5 · 5 · 5 · 5 · 5 = 3125. Столько не выпишешь, нужен расчёт.',
  rows=[dict(cells=[dict(tab='1 · Слова из Т, О, К',show='1. ККК<br>2. ККО<br>3. ККТ<br>…<br><b>22. ТОК</b>'),dict(tab='2 · Слова из А, Б, В, Г, Д',show='1. ААААА<br>2. ААААБ<br>…<br><b>1876. ГАААА</b><br>…<br>3125. ДДДДД',role='bad')])],
  flow=['Левый список спокойно прокручивается до ТОК','Правый разгоняется и мелькает, счётчик строк бежит до 3125'],
  learns='Зачем нужен способ найти номер без списка.'),
 dict(kind='dnd',title='Заменим буквы цифрами',clicks=3,
  lead='Буквы идут по порядку: К, О, Т. Цифры тоже идут по порядку: 0, 1, 2. Заменим каждую букву цифрой и посмотрим, что станет со списком.',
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
  dict(tile='Слово как число',q='Буквы по порядку К, О, Т. Что нужно сделать со словом, чтобы оно стало числом?',opts=['Посчитать в нём буквы','Заменить буквы цифрами 0, 1, 2 по порядку','Заменить буквы их местом в русском алфавите'],ok=1),
  dict(tile='Основание',q='В наборе 5 букв. В какой системе счисления записано слово-число?',opts=['в десятичной','в пятеричной','зависит от длины слова'],ok=1,why='букв 5, значит, и цифр 5: от 0 до 4'),
  dict(tile='Разряд',q='Набор К, О, Т. Слово начинается с Т. Какие слова точно стоят перед ним?',opts=['Все слова на К и все слова на О','Только слова на О','Две штуки: ККК и ООО'],ok=0,why='первая цифра 2 - это две целые группы слов'),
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
new=[L0,L1,L2,hand,forl,idx,cnt,first]
INTRO='Начало урока: типовая задача уровня, её условие по частям, те же три шага (список, проверка, ответ) и какая часть в каком уроке. Потом: '
for k in [l['key'] for l in p['lessons'] if l['level']>1]:
    x=ov(k)
    if k in('8a2-last','8a3-diff') and not x['idea'].startswith(INTRO):
        x['idea']=INTRO+x['idea'][0].lower()+x['idea'][1:]
    new.append(x)
for x in new:
    if x['key'] in CONC: x['conclusions']=[dict(name=a,says=b) for a,b in CONC[x['key']]]
p['lessons']=new
p['date']='24.11.2026'; p['status']='переделано по замечаниям: уроки 1-3 по слайдам, остальные - обзор'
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
