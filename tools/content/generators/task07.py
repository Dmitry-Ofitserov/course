import math
import re
import random
import sys
from fractions import Fraction as F

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import p, save, run_code, fmt, bits_for

KB = 1024 * 8
MB = 1024 * 1024 * 8


def DEC(x):
    return re.sub(r'(\d)\.(\d)', r'\1,\2', x)


def floor(x):
    return math.floor(x)


def ceil(x):
    return math.ceil(x)


def spec(text, answer, code, page, tags, level, control=False):
    out = run_code(code)
    assert out == str(answer), (out, answer, code)
    return {"level": level, "control": control, "text": p(*text) if isinstance(text, list) else text,
            "answer": [answer], "code": code, "page": "<h3>Решение</h3>" + "".join(f"<p>{DEC(x)}</p>" for x in page) + f"<p>Ответ: {answer}.</p>",
            "tags": tags}


# ---------------- изображения ----------------

SIZES = [(640, 480), (800, 600), (1024, 768), (1280, 1024), (1920, 1080), (2560, 1440), (1280, 960), (1024, 960),
         (320, 512), (192, 960), (480, 768), (128, 320), (640, 256), (1024, 120), (512, 384), (2048, 1536)]


def depth_line(colors, i):
    return f"Палитра из {fmt(colors)} цветов: 2<sup>{i - 1}</sup> = {fmt(2 ** (i - 1))} &lt; {fmt(colors)} ≤ 2<sup>{i}</sup> = {fmt(2 ** i)}, значит, на пиксель нужно {i} бит."


def img_depth(rng, level, tags, control=False):
    colors = rng.choice([5, 12, 20, 30, 50, 100, 200, 300, 600, 1000, 3000, 5000, 70000, 200000])
    i = bits_for(colors)
    text = [f"Растровое изображение использует палитру из {fmt(colors)} цветов. Цвет каждого пикселя кодируется одинаковым "
            "и минимально возможным количеством бит.", "Сколько бит отводится на один пиксель?"]
    code = f"colors = {colors}\ni = 0\nwhile 2 ** i < colors:\n    i += 1\nprint(i)"
    return spec(text, i, code, [depth_line(colors, i)], tags, level, control)


def img_volume(rng, level, tags, control=False, unit="Кбайт"):
    while True:
        w, h = rng.choice(SIZES)
        colors = rng.choice([16, 64, 200, 256, 1000, 4096, 2 ** 16, 2 ** 24])
        i = bits_for(colors)
        bits = w * h * i
        div = KB if unit == "Кбайт" else MB
        if bits % div == 0:
            break
    ans = bits // div
    text = [f"Растровое изображение размером {w}×{h} пикселей использует палитру из {fmt(colors)} цветов. "
            "Цвет каждого пикселя кодируется одинаковым и минимально возможным количеством бит, коды пикселей записываются "
            "в файл один за другим без промежутков.",
            f"Определите информационный объём изображения в {unit} (без учёта заголовка файла)."]
    code = (f"w, h, colors = {w}, {h}, {colors}\ni = 0\nwhile 2 ** i < colors:\n    i += 1\n"
            f"bits = w * h * i\nprint(bits // ({'8 * 1024' if unit == 'Кбайт' else '8 * 1024 * 1024'}))")
    page = [depth_line(colors, i), f"Объём: {w} · {h} · {i} = {fmt(bits)} бит = {fmt(bits // 8)} байт = {fmt(ans)} {unit}."]
    return spec(text, ans, code, page, tags, level, control)


def img_max_colors(rng, level, tags, control=False, mode="plain"):
    for _ in range(10000):
        w, h = rng.choice(SIZES)
        kb = rng.randint(10, 3000)
        extra = 0
        if mode == "compress":
            pct = rng.choice([15, 20, 25, 35, 40, 55])
            limit_bits = F(kb * KB) / F(100 - pct, 100)
        elif mode == "parity":
            limit_bits = F(kb * KB)
        elif mode == "alpha":
            extra = rng.choice([3, 5, 7, 8])
            limit_bits = F(kb * KB)
        else:
            limit_bits = F(kb * KB)
        per_pixel = limit_bits / (w * h)
        if mode == "parity":
            i = max(i for i in range(1, 33) if (i + ceil(F(i, 2))) <= per_pixel) if per_pixel >= 2 else 0
        else:
            i = floor(per_pixel - extra)
        if not 2 <= i <= 24:
            continue
        if mode == "compress" and (kb * KB * 100) % (100 - pct):
            continue
        brute = max(c for c in range(1, 2 ** min(i + 2, 26))
                    if mode != "x" and check_colors(c, w, h, limit_bits, mode, extra))
        if brute != 2 ** i:
            continue
        break
    ans = 2 ** i
    base = f"Для хранения произвольного растрового изображения размером {w}×{h} пикселей отведено {fmt(kb)} Кбайт памяти без учёта размера заголовка файла."
    if mode == "compress":
        base = (f"Для хранения сжатого произвольного растрового изображения размером {w}×{h} пикселей отведено {fmt(kb)} Кбайт памяти "
                f"без учёта размера заголовка файла. При сжатии объём файла уменьшается на {pct} %.")
    tail = ("Для кодирования цвета каждого пикселя используется одинаковое количество бит, коды пикселей записываются в файл "
            "один за другим без промежутков.")
    if mode == "parity":
        tail = ("При кодировании цвета каждого пикселя используется одинаковое количество бит, при этом для каждых двух бит цвета "
                "(и для последнего неполного) дописывается дополнительный бит контроля чётности. Коды пикселей записываются "
                "в файл один за другим без промежутков.")
    if mode == "alpha":
        tail = (f"При кодировании каждого пикселя используется {extra} бит для определения степени прозрачности и одинаковое "
                "количество бит для указания его цвета. Коды пикселей записываются в файл один за другим без промежутков.")
    q = "Какое максимальное количество цветов можно использовать в изображении?" + (" (Степень прозрачности не учитывайте.)" if mode == "alpha" else "")
    limit = f"{kb} * 8 * 1024" + (f" * 100 // {100 - pct}" if mode == "compress" else "")
    if mode == "parity":
        cond = "i + (i + 1) // 2"
    elif mode == "alpha":
        cond = f"i + {extra}"
    else:
        cond = "i"
    code = (f"w, h = {w}, {h}\nlimit = {limit}  # бит\n"
            f"i = 1\nwhile w * h * ({cond.replace('i', '(i + 1)')}) <= limit:\n    i += 1\nprint(2 ** i)")
    page = []
    if mode == "compress":
        page.append(f"Несжатый файл занимал {fmt(kb)} Кбайт / (1 − {pct}/100) = {fmt(limit_bits / KB)} Кбайт "
                    f"= {fmt(limit_bits)} бит.")
    else:
        page.append(f"Отведено {fmt(kb)} · 1024 · 8 = {fmt(kb * KB)} бит.")
    page.append(f"На пиксель приходится не больше {fmt(limit_bits)} / ({w} · {h}) ≈ {float(per_pixel):.3f} бит.")
    if mode == "parity":
        page.append(f"При i битах цвета добавляется ⌈i/2⌉ бит чётности. Наибольшее i, при котором i + ⌈i/2⌉ ≤ {float(per_pixel):.3f}, — это {i}.")
    elif mode == "alpha":
        page.append(f"Из них {extra} бит уходят на прозрачность, на цвет — не больше {i} бит.")
    else:
        page.append(f"Целое количество бит на пиксель — не больше {i}.")
    page.append(f"Максимальное количество цветов: 2<sup>{i}</sup> = {fmt(ans)}.")
    return spec([base + " " + tail, q], ans, code, page, tags, level, control)


def check_colors(c, w, h, limit_bits, mode, extra):
    i = bits_for(c)
    per = i + (ceil(F(i, 2)) if mode == "parity" else 0) + extra
    return w * h * per <= limit_bits


def img_savings(rng, level, tags, control=False):
    for _ in range(10000):
        w1, h1 = rng.choice([(1920, 1080), (2560, 1440), (3840, 2160), (1024, 768)])
        w2, h2 = rng.choice([(1280, 1024), (1280, 720), (800, 600), (1920, 1080)])
        if w2 * h2 >= w1 * h1:
            continue
        p1 = rng.choice([2 ** k for k in (20, 21, 22, 23, 24, 30, 32)])
        d2 = rng.choice([5, 8, 12, 16, 20, 21, 24, 28])
        n = rng.choice([1, 10, 15, 32, 50, 120])
        diff = n * (w1 * h1 * bits_for(p1) - w2 * h2 * d2)
        if diff > 0 and diff % KB == 0:
            break
    ans = diff // KB
    k1 = int(math.log2(p1))
    text = [f"Виталий делает снимки цифровой камерой смартфона. Каждая фотография — растровое изображение размером {w1}×{h1} "
            f"пикселей с палитрой из 2<sup>{k1}</sup> цветов. Отправляя снимки друзьям, мессенджер для экономии трафика оцифровывает "
            f"их повторно: размер {w2}×{h2} пикселей и глубина цвета {d2} бит.",
            f"Сколько Кбайт трафика экономится при отправке {n} {'фотографии' if n == 1 else 'фотографий'}? В ответе запишите целое число."]
    code = (f"before = {w1} * {h1} * {k1}\nafter = {w2} * {h2} * {d2}\n"
            f"print(({n} * (before - after)) // (8 * 1024))")
    page = [f"Палитра из 2<sup>{k1}</sup> цветов — это {k1} бит на пиксель.",
            f"Одна исходная фотография: {w1} · {h1} · {k1} = {fmt(w1 * h1 * k1)} бит, после пересжатия: {w2} · {h2} · {d2} = {fmt(w2 * h2 * d2)} бит.",
            f"Экономия на {n} снимках: {n} · ({fmt(w1 * h1 * k1)} − {fmt(w2 * h2 * d2)}) = {fmt(diff)} бит = {fmt(ans)} Кбайт."]
    return spec(text, ans, code, page, tags, level, control)


def img_channel(rng, level, tags, control=False, mode="time"):
    for _ in range(20000):
        w, h = rng.choice(SIZES[:8])
        colors = rng.choice([256, 1000, 2048, 4096, 8192, 7026, 2 ** 16])
        i = bits_for(colors)
        speed = rng.choice([1310720, 1474560, 1966080, 2 ** 20, 3 * 2 ** 20, 18349566, 96468992])
        if mode == "time":
            n = rng.choice([16, 32, 64, 148, 256])
            t = F(n * w * h * i, speed)
            ans = floor(t)
            if ans < 3:
                continue
            break
        if mode == "count":
            tmax = rng.choice([60, 100, 140, 180, 300])
            ans = floor(F(tmax * speed, w * h * i))
            if 2 <= ans <= 5000:
                break
        if mode == "colors":
            n = rng.choice([16, 24, 32, 39, 48])
            tmax = rng.choice([100, 140, 200, 280])
            per = floor(F(tmax * speed, n * w * h))
            if 2 <= per <= 24:
                ans = 2 ** per
                break
    if mode == "time":
        text = [f"Прибор автоматической фиксации нарушений правил дорожного движения делает цветные фотографии размером {w}×{h} "
                f"пикселей, используя палитру из {fmt(colors)} цветов. Снимки группируются в пакеты по {n} {plural(n, 'штуке', 'штуки', 'штук')} и передаются "
                f"в центр обработки информации со скоростью {fmt(speed)} бит/с.",
                "Сколько секунд требуется для передачи одного полного пакета фотографий? В ответе запишите только целую часть числа."]
        code = (f"colors = {colors}\ni = 0\nwhile 2 ** i < colors:\n    i += 1\n"
                f"bits = {n} * {w} * {h} * i\nprint(bits // {speed})")
        page = [depth_line(colors, i), f"Пакет: {n} · {w} · {h} · {i} = {fmt(n * w * h * i)} бит.",
                f"Время: {fmt(n * w * h * i)} / {fmt(speed)} ≈ {float(t):.2f} с, целая часть — {ans}."]
    elif mode == "count":
        text = [f"Прибор автоматической фиксации нарушений правил дорожного движения делает цветные фотографии размером {w}×{h} "
                f"пикселей, используя палитру из {fmt(colors)} цветов. Снимки группируются в пакеты по несколько штук и передаются "
                f"в центр обработки информации со скоростью {fmt(speed)} бит/с.",
                f"Каково максимально возможное число снимков в одном пакете, если на передачу одного пакета отводится не более {tmax} секунд?"]
        code = (f"colors = {colors}\ni = 0\nwhile 2 ** i < colors:\n    i += 1\n"
                f"n = 0\nwhile (n + 1) * {w} * {h} * i <= {tmax} * {speed}:\n    n += 1\nprint(n)")
        page = [depth_line(colors, i), f"За {tmax} с передаётся {tmax} · {fmt(speed)} = {fmt(tmax * speed)} бит.",
                f"Один снимок — {w} · {h} · {i} = {fmt(w * h * i)} бит. Помещается {fmt(tmax * speed)} / {fmt(w * h * i)} ≈ "
                f"{float(F(tmax * speed, w * h * i)):.2f}, то есть {ans} целых снимков."]
    else:
        text = [f"Прибор автоматической фиксации нарушений правил дорожного движения делает цветные фотографии размером {w}×{h} "
                f"пикселей. Снимки группируются в пакеты по {n} {plural(n, 'штуке', 'штуки', 'штук')} и передаются в центр обработки информации со скоростью "
                f"{fmt(speed)} бит/с.",
                f"Каково максимально возможное количество цветов в палитре изображения, если на передачу одного пакета отводится "
                f"не более {tmax} секунд?"]
        code = (f"i = 1\nwhile {n} * {w} * {h} * (i + 1) <= {tmax} * {speed}:\n    i += 1\nprint(2 ** i)")
        page = [f"За {tmax} с передаётся {fmt(tmax * speed)} бит, на один пиксель пакета — {fmt(tmax * speed)} / ({n} · {w} · {h}) ≈ "
                f"{float(F(tmax * speed, n * w * h)):.3f} бит.", f"Целое количество бит — {per}, цветов не больше 2<sup>{per}</sup> = {fmt(ans)}."]
    return spec(text, ans, code, page, tags, level, control)


# ---------------- звук ----------------

CHANNELS = {1: "моно", 2: "стерео", 4: "квадро"}


def duration_text(sec):
    m, s = divmod(sec, 60)
    if m and s:
        return f"{m} {plural(m, 'минута', 'минуты', 'минут')} {s} {plural(s, 'секунда', 'секунды', 'секунд')}"
    if m:
        return f"{m} {plural(m, 'минута', 'минуты', 'минут')}"
    return f"{s} {plural(s, 'секунда', 'секунды', 'секунд')}"


def plural(n, one, few, many):
    if n % 10 == 1 and n % 100 != 11:
        return one
    if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14:
        return few
    return many


def snd_volume(rng, level, tags, control=False, channels=None, unit="Кбайт", rounding="exact", minutes=False):
    for _ in range(20000):
        ch = channels or rng.choice([1, 2])
        f = rng.choice([8000, 11025, 12000, 16000, 20000, 22050, 24000, 32000, 44100, 48000, 64000])
        bits = rng.choice([8, 16, 24, 32])
        t = rng.randint(61, 299) if minutes else rng.choice([10, 20, 30, 45, 60, 90, 120, 128, 180, 240, 256])
        total = ch * f * bits * t
        div = KB if unit == "Кбайт" else MB
        if rounding == "exact" and total % div == 0:
            ans = total // div
            break
        if rounding == "ceil" and total % div:
            ans = ceil(F(total, div))
            break
        if rounding == "floor" and total % div:
            ans = floor(F(total, div))
            break
    ch_word = CHANNELS[ch]
    t_text = duration_text(t) if minutes else f"{t} с"
    text = [f"Производится звукозапись в формате {ch_word} с частотой дискретизации {fmt(f)} Гц и глубиной кодирования {bits} бит. "
            f"Запись длится {t_text}, сжатие данных не производится."]
    if rounding == "exact":
        text.append(f"Определите размер полученного файла в {unit} без учёта заголовка.")
    elif rounding == "ceil":
        text.append(f"Определите наименьшее количество {unit}, необходимое для сохранения записи в памяти (без учёта заголовка). "
                    "В ответе укажите только число.")
    else:
        text.append(f"Определите размер полученного файла в {unit} без учёта заголовка. В ответе укажите только целую часть числа.")
    divexpr = "8 * 1024" if unit == "Кбайт" else "8 * 1024 * 1024"
    op = {"exact": "//", "floor": "//"}.get(rounding)
    code = (f"channels, f, bits, t = {ch}, {f}, {bits}, {t}\nsize = channels * f * bits * t  # бит\n"
            + (f"print(size {op} ({divexpr}))" if op else f"print(-(-size // ({divexpr})))"))
    page = ([f"{t_text} = {t} с."] if minutes else []) + [
        f"Объём: {ch} · {fmt(f)} · {bits} · {t} = {fmt(total)} бит = {fmt(F(total, div))} {unit}.",
        {"exact": "Делится нацело.", "ceil": f"Хранить можно только целое количество {unit}, поэтому округляем вверх: {ans}.",
         "floor": f"Целая часть — {ans}."}[rounding]]
    return spec(text, ans, code, page, tags, level, control)


def snd_duration(rng, level, tags, control=False):
    for _ in range(20000):
        ch = rng.choice([1, 2, 4])
        f = rng.choice([16000, 32000, 44100, 48000, 96000, 192000])
        bits = rng.choice([16, 24, 32])
        mb = rng.randint(30, 1000)
        minutes = F(mb * MB, ch * f * bits * 60)
        ans = round(minutes)
        if abs(minutes - ans) < F(2, 5) and ans >= 2:
            break
    text = [f"Производилась звукозапись в формате {CHANNELS[ch]} с частотой дискретизации {f // 1000 if f % 1000 == 0 else f / 1000} кГц и "
            f"{bits}-битным разрешением. В результате получен файл размером {mb} Мбайт без учёта заголовка и без сжатия данных.",
            "Определите длительность звукозаписи в минутах. В ответе укажите ближайшее к полученному времени целое число."]
    code = f"size = {mb} * 1024 * 1024 * 8\nseconds = size / ({ch} * {f} * {bits})\nprint(round(seconds / 60))"
    page = [f"{mb} Мбайт = {fmt(mb * MB)} бит.", f"Длительность: {fmt(mb * MB)} / ({ch} · {fmt(f)} · {bits}) ≈ {float(minutes * 60):.1f} с ≈ "
            f"{float(minutes):.2f} мин, ближайшее целое — {ans}."]
    return spec(text, ans, code, page, tags, level, control)


def snd_rerecord(rng, level, tags, control=False, three=False):
    for _ in range(20000):
        ch1 = rng.choice([1, 2, 4])
        ch2 = rng.choice([c for c in (1, 2, 4) if c != ch1])
        size = rng.choice([12, 20, 28, 35, 48, 64, 96, 128, 512])
        kf = rng.choice([F(2), F(3), F(4), F(3, 2), F(7, 2), F(1, 2), F(1, 4)])
        kb = rng.choice([F(1), F(2), F(3), F(1, 2), F(1, 3), F(7, 2)]) if three else F(1)
        res = F(size) * F(ch2, ch1) * kf * kb
        if res.denominator == 1 and res != size:
            ans = int(res)
            break
    def times(k, more, less):
        if k == 1:
            return None
        if k > 1:
            return f"в {str(k).replace('/', ',') if k.denominator == 1 else str(float(k)).replace('.', ',')} раза {more}"
        inv = 1 / k
        return f"в {str(float(inv)).replace('.0', '').replace('.', ',')} раза {less}"
    parts = [x for x in (("с разрешением " + times(kb, "выше", "меньше")) if kb != 1 else None,
                         ("частотой дискретизации " + times(kf, "больше", "меньше")) if kf != 1 else None) if x]
    text = [f"Музыкальный фрагмент был записан в формате {CHANNELS[ch1]}, оцифрован и сохранён в виде файла без сжатия данных. "
            f"Размер полученного файла — {size} Мбайт. Затем тот же фрагмент был записан повторно в формате {CHANNELS[ch2]} "
            f"и оцифрован {' и '.join(parts)}, чем в первый раз. Сжатие данных не производилось.",
            "Укажите размер файла в Мбайт, полученного при повторной записи."]
    code = (f"from fractions import Fraction\nsize = Fraction({size})\n"
            f"size = size * {ch2} / {ch1}  # каналы\nsize = size * Fraction({kf.numerator}, {kf.denominator})  # частота\n"
            f"size = size * Fraction({kb.numerator}, {kb.denominator})  # разрешение\nprint(size)")
    page = [f"Объём пропорционален числу каналов, частоте и разрешению. Каналы: {ch1} → {ch2}, множитель {ch2}/{ch1}.",
            f"Частота: множитель {kf}." + (f" Разрешение: множитель {kb}." if kb != 1 else ""),
            f"{size} · {ch2}/{ch1} · {kf}" + (f" · {kb}" if kb != 1 else "") + f" = {ans} Мбайт."]
    return spec(text, ans, code, page, tags, level, control)


def snd_max_depth(rng, level, tags, control=False):
    for _ in range(20000):
        ch = rng.choice([1, 2])
        f = rng.choice([22000, 32000, 44000, 48000, 64000])
        t = rng.randint(120, 420)
        mb = rng.randint(20, 200)
        depth = floor(F(mb * MB, ch * f * t))
        if 8 <= depth <= 40 and F(mb * MB, ch * f * t) - depth > F(1, 10):
            break
    text = [f"Производится звукозапись в формате {CHANNELS[ch]} с частотой дискретизации {f // 1000} кГц. Запись длится {duration_text(t)}, "
            "её результаты записываются в файл без сжатия данных, причём каждый сигнал кодируется минимально возможным и одинаковым "
            f"количеством бит. Информационный объём полученного файла без учёта заголовка не превышает {mb} Мбайт.",
            "Определите максимальную битовую глубину кодирования звука, которая могла быть использована в этой записи."]
    code = f"limit = {mb} * 1024 * 1024 * 8\nbits = 1\nwhile {ch} * {f} * (bits + 1) * {t} <= limit:\n    bits += 1\nprint(bits)"
    page = [f"{duration_text(t)} = {t} с; {mb} Мбайт = {fmt(mb * MB)} бит.",
            f"На один отсчёт одного канала: {fmt(mb * MB)} / ({ch} · {f} · {t}) ≈ {float(F(mb * MB, ch * f * t)):.2f} бит, "
            f"целая часть — {depth}."]
    return spec(text, depth, code, page, tags, level, control)


def snd_transfer(rng, level, tags, control=False):
    for _ in range(20000):
        ch = rng.choice([1, 2])
        f = rng.choice([8000, 12000, 16000, 24000, 48000, 56000])
        bits = rng.choice([8, 16, 24])
        t = rng.choice([60, 90, 120, 150, 180])
        speed = rng.choice([3200, 16000, 32000, 48000, 64000, 128000])
        total = ch * f * bits * t
        if total % speed == 0:
            ans = total // speed
            break
    text = [f"Голосовое сообщение продолжительностью {t} с было записано в формате {CHANNELS[ch]} и оцифровано с глубиной кодирования "
            f"{bits} бит и частотой дискретизации {fmt(f)} измерений в секунду. Сжатие данных не использовалось. Файл передали по каналу "
            f"связи, пропускная способность которого {fmt(speed)} бит/с.",
            "Сколько секунд длилась передача файла? В ответе запишите целое число."]
    code = f"size = {ch} * {f} * {bits} * {t}  # бит\nprint(size // {speed})"
    page = [f"Объём: {ch} · {fmt(f)} · {bits} · {t} = {fmt(total)} бит.", f"Время: {fmt(total)} / {fmt(speed)} = {ans} с."]
    return spec(text, ans, code, page, tags, level, control)


def snd_album(rng, level, tags, control=False):
    for _ in range(20000):
        f = rng.choice([44100, 48000, 96000])
        bits = rng.choice([16, 24, 32, 34])
        tracks = rng.randint(8, 16)
        t = rng.randint(30, 70) * 60 + rng.randint(0, 59)
        head = rng.choice([50, 64, 100, 110, 128])
        speed = rng.choice([2 ** 25, 2 ** 26, 314572800, 10 ** 8])
        total = 2 * f * bits * t + tracks * head * KB
        tt = F(total, speed)
        if tt - floor(tt) > F(1, 20) and floor(tt) >= 3:
            ans = floor(tt)
            break
    text = [f"Музыкальный альбом записан в формате стерео с частотой дискретизации {f / 1000:g} кГц и разрешением {bits} бит без сжатия. "
            f"В альбоме {tracks} треков общей длительностью {duration_text(t)}. Каждый трек содержит заголовок размером {head} Кбайт.".replace(".", ",", 1) if False else
            f"Музыкальный альбом записан в формате стерео с частотой дискретизации {str(f / 1000).replace('.0', '').replace('.', ',')} кГц и разрешением {bits} бит без сжатия. "
            f"В альбоме {tracks} треков общей длительностью {duration_text(t)}. Каждый трек содержит заголовок размером {head} Кбайт.",
            f"Сколько секунд потребуется для скачивания альбома по каналу со скоростью {fmt(speed)} бит/с? В ответе укажите целую часть числа."]
    code = (f"sound = 2 * {f} * {bits} * {t}  # бит\nheaders = {tracks} * {head} * 1024 * 8\nprint((sound + headers) // {speed})")
    page = [f"{duration_text(t)} = {t} с. Звук: 2 · {fmt(f)} · {bits} · {t} = {fmt(2 * f * bits * t)} бит.",
            f"Заголовки: {tracks} · {head} Кбайт = {fmt(tracks * head * KB)} бит. Всего {fmt(total)} бит.",
            f"Время: {fmt(total)} / {fmt(speed)} ≈ {float(tt):.2f} с, целая часть — {ans}."]
    return spec(text, ans, code, page, tags, level, control)


def generate(seed=707):
    rng = random.Random(seed)
    depth, vol, maxc, comp, extra, save_t, chan, pack = ("Бит на пиксель по палитре", "Объём изображения", "Максимум цветов", "Сжатие файла",
                                                       "Дополнительные биты", "Экономия при пересжатии", "Передача по каналу", "Снимков в пакете")
    I = [
        img_depth(rng, 1, [depth]),
        img_volume(rng, 1, [depth, vol]),
        img_volume(rng, 1, [depth, vol], unit="Мбайт"),
        img_max_colors(rng, 1, [maxc]),
        img_volume(rng, 1, [depth, vol], True),
        img_max_colors(rng, 1, [maxc], True),
        img_max_colors(rng, 2, [maxc, comp], mode="compress"),
        img_max_colors(rng, 2, [maxc, extra], mode="parity"),
        img_max_colors(rng, 2, [maxc, extra], mode="alpha"),
        img_savings(rng, 2, [save_t]),
        img_max_colors(rng, 2, [maxc, comp], True, mode="compress"),
        img_savings(rng, 2, [save_t], True),
        img_channel(rng, 3, [depth, chan], mode="time"),
        img_channel(rng, 3, [depth, chan, pack], mode="count"),
        img_channel(rng, 3, [maxc, chan], mode="colors"),
        img_channel(rng, 3, [depth, chan, pack], True, mode="count"),
        img_channel(rng, 3, [maxc, chan], True, mode="colors"),
    ]
    svol, ch_t, minutes, up, dur, rerec, mdepth, tran, heads = ("Объём звукозаписи", "Число каналов", "Минуты и секунды", "Округление вверх",
                                                               "Длительность по объёму", "Повторная запись", "Максимальная глубина",
                                                               "Передача по каналу", "Заголовки файлов")
    S = [
        snd_volume(rng, 1, [svol], channels=1),
        snd_volume(rng, 1, [svol, ch_t], channels=2),
        snd_volume(rng, 1, [svol, ch_t, minutes], minutes=True, rounding="floor"),
        snd_volume(rng, 1, [svol, up], rounding="ceil"),
        snd_volume(rng, 1, [svol, ch_t, minutes], True, channels=2, minutes=True, rounding="floor", unit="Мбайт"),
        snd_volume(rng, 1, [svol, ch_t, up], True, channels=2, rounding="ceil"),
        snd_duration(rng, 2, [dur, ch_t]),
        snd_rerecord(rng, 2, [rerec, ch_t]),
        snd_max_depth(rng, 2, [mdepth, minutes]),
        snd_rerecord(rng, 2, [rerec, ch_t], three=True),
        snd_rerecord(rng, 2, [rerec, ch_t], True, three=True),
        snd_duration(rng, 2, [dur, ch_t], True),
        snd_transfer(rng, 3, [tran, ch_t]),
        snd_album(rng, 3, [tran, heads, minutes]),
        snd_max_depth(rng, 3, [mdepth, minutes]),
        snd_transfer(rng, 3, [tran, ch_t], True),
        snd_album(rng, 3, [tran, heads, minutes], True),
    ]
    return {"task": 7, "task_title": "Вес картинки и звука", "variations": [
        {"title": "Изображение", "structure": {"Глубина цвета": [depth, maxc, extra], "Объём": [vol, comp, save_t],
                                               "Передача": [chan, pack]}, "problems": I},
        {"title": "Звук", "structure": {"Параметры записи": [svol, ch_t, minutes, up], "Обратные задачи": [dur, mdepth, rerec],
                                       "Передача": [tran, heads]}, "problems": S},
    ]}


if __name__ == "__main__":
    spec_ = generate()
    save(sys.argv[1], spec_)
    for v in spec_["variations"]:
        print("==", v["title"])
        for pr in v["problems"]:
            print(pr["level"], "К" if pr["control"] else " ", pr["answer"], pr["tags"])
