import random
import re
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import p, save, run_code, fmt, bits_for, ceil_div

UNITS = {"байт": 1, "Кбайт": 1024, "Мбайт": 1024 ** 2, "Гбайт": 1024 ** 3}


def DEC(x):
    return re.sub(r"(\d)\.(\d)", r"\1,\2", x)


def spec(text, answer, code, page, tags, level, control=False):
    out = run_code(code)
    assert out == str(answer), (out, answer, code)
    return {"level": level, "control": control, "text": p(*text), "answer": [answer], "code": code,
            "page": "<h3>Решение</h3>" + "".join(f"<p>{DEC(x)}</p>" for x in page) + f"<p>Ответ: {answer}.</p>", "tags": tags}


def per_id(n, length):
    return ceil_div(length * bits_for(n), 8)


def alphabet_parts(rng, kind):
    if kind == "plain":
        n = rng.choice([7, 8, 12, 15, 20, 26, 33, 52, 60, 100, 250, 300])
        return n, f"содержащий только символы из {n}-символьного набора", "", 0
    if kind == "digits":
        spec_ = rng.choice([63, 250, 950, 1500, 1650, 2021, 2050, 4550, 5000])
        return 10 + spec_, f"содержащий только десятичные цифры и символы из {spec_}-символьного специального алфавита", "10 + " + str(spec_), spec_
    spec_ = rng.choice([34, 120, 450, 458, 500, 963, 8164])
    return 10 + 52 + spec_, (f"содержащий десятичные цифры, 52 латинские буквы (с учётом регистра) и символы из {spec_}-символьного "
                             "специального алфавита"), "10 + 52 + " + str(spec_), spec_


INTRO = ("При регистрации в компьютерной системе каждому объекту присваивается идентификатор, состоящий из {L} и {alpha}. "
         "В базе данных для хранения каждого идентификатора отведено одинаковое и минимально возможное целое число байт. "
         "При этом используется посимвольное кодирование идентификаторов, все символы кодируются одинаковым и минимально возможным "
         "количеством бит.")

SERIAL = ("На предприятии каждой изготовленной детали присваивают серийный номер, состоящий из {L}. В базе данных для хранения "
          "каждого серийного номера отведено одинаковое и минимально возможное целое число байт. При этом используется посимвольное "
          "кодирование серийных номеров, все символы кодируются одинаковым и минимально возможным числом бит.")
SERIAL_ALPHA = ("На предприятии каждой изготовленной детали присваивают серийный номер, {alpha}. В базе данных для хранения каждого "
                "серийного номера отведено одинаковое и минимально возможное целое число байт. При этом используется посимвольное "
                "кодирование серийных номеров, все символы кодируются одинаковым и минимально возможным числом бит.")


def i_line(n, expr=""):
    i = bits_for(n)
    return (f"Мощность алфавита: {expr + ' = ' if expr else ''}{fmt(n)}. 2<sup>{i - 1}</sup> = {fmt(2 ** (i - 1))} &lt; {fmt(n)} ≤ "
            f"2<sup>{i}</sup> = {fmt(2 ** i)}, значит, на символ нужно {i} бит.")


ALPHA_CODE = "n = {n}\ni = 0\nwhile 2 ** i < n:\n    i += 1\n"


def direct(rng, level, tags, control=False, ask="total", kind="digits", unit="байт", extra=False, find_extra=False, ceil_unit=False):
    for _ in range(20000):
        n, alpha, expr, _ = alphabet_parts(rng, kind)
        length = rng.choice([10, 15, 19, 25, 35, 39, 60, 86, 94, 105, 113, 213, 250, 294, 318])
        k = rng.choice([1, 20, 32, 50, 64, 100, 128, 256, 500, 1024, 2048, 4096, 10000])
        ex = rng.choice([5, 10, 12, 20, 32, 50]) if extra or find_extra else 0
        b = per_id(n, length) + ex
        total = k * b
        div = UNITS[unit]
        if ask == "total" and not ceil_unit and total % div:
            continue
        if ask == "total" and ceil_unit and total % div == 0:
            continue
        if per_id(n, length) * 8 == length * bits_for(n):
            continue
        break
    i = bits_for(n)
    if ask == "bits":
        ans = i
    elif ask == "per":
        ans = per_id(n, length)
    elif find_extra:
        ans = ex
    else:
        ans = -(-total // div)
    base = INTRO.format(L=chars(length), alpha=alpha)
    if extra or find_extra:
        base = base.replace("для хранения каждого идентификатора", "для хранения сведений о каждом объекте").replace(
            "отведено одинаковое и минимально возможное целое число байт.",
            "отведено одинаковое и минимально возможное целое число байт: в него входит идентификатор и дополнительные сведения.")
    if ask == "bits":
        q = "Сколько бит отводится на один символ идентификатора?"
    elif ask == "per":
        q = "Сколько байт отводится на хранение одного идентификатора?"
    elif find_extra:
        q = (f"Для хранения сведений о {fmt(k)} объектах потребовалось {fmt(total)} байт. Сколько байт выделено для хранения "
             "дополнительных сведений об одном объекте? В ответе запишите только целое число — количество байт.")
    else:
        extra_txt = f" Дополнительные сведения об одном объекте занимают {ex} байт." if extra else ""
        unit_q = "байтах" if unit == "байт" else unit
        q = (extra_txt + f" Определите объём памяти (в {unit_q}), необходимый для хранения {fmt(k)} "
             f"{'идентификатора' if k % 10 == 1 and k % 100 != 11 else 'идентификаторов'}" + (" и сведений" if extra else "") + "."
             + (f" Ответ округлите вверх до целого числа {unit}." if ceil_unit else " В ответе запишите только целое число.")).strip()
    code = ALPHA_CODE.format(n=expr or n) + f"length = {length}\nper_id = (length * i + 7) // 8\n"
    if ask == "bits":
        code += "print(i)"
    elif ask == "per":
        code += "print(per_id)"
    elif find_extra:
        code += f"total = {total}\nprint(total // {k} - per_id)"
    else:
        code += (f"extra = {ex}\n" if extra else "") + f"total = {k} * (per_id{' + extra' if extra else ''})  # байт\n" + \
            (f"print(-(-total // {div}))" if div > 1 else "print(total)")
    page = [i_line(n, expr)]
    if ask != "bits":
        page.append(f"Один идентификатор: {length} · {i} = {length * i} бит = {length * i / 8:g} байт → округляем вверх до целого: "
                    f"{per_id(n, length)} байт.")
    if find_extra:
        page.append(f"На один объект: {fmt(total)} / {fmt(k)} = {b} байт, из них {per_id(n, length)} — идентификатор, "
                    f"значит, на дополнительные сведения {ex} байт.")
    elif ask == "total":
        page.append(f"На один объект — {b} байт" + (f" ({per_id(n, length)} + {ex})" if extra else "") + f"; на {fmt(k)}: {fmt(total)} байт"
                    + (f" = {fmt(total / div)} {unit}" if div > 1 else "") + ("; округляем вверх." if ceil_unit else "."))
    return spec([base, q], ans, code, page, tags, level, control)


def bound_text(sign, value, unit):
    return {"le": f"отведено не более {fmt(value)} {unit} памяти", "ge": f"требуется не менее {fmt(value)} {unit} памяти",
            "gt": f"требуется более {fmt(value)} {unit} памяти"}[sign]


def fits(sign, need, limit):
    return need <= limit if sign == "le" else need >= limit if sign == "ge" else need > limit


def chars(n):
    return f"{n} символа" if n % 10 == 1 and n % 100 != 11 else f"{n} символов"


def inverse(rng, level, tags, control=False, find="count", sign="le", kind="plain", unit="Мбайт"):
    for _ in range(50000):
        n, alpha, expr, spec_part = alphabet_parts(rng, kind)
        base_n = n - spec_part
        length = rng.choice([25, 57, 105, 157, 172, 248, 257, 261, 289, 440])
        k = rng.choice([3548, 12450, 75600, 187564, 252500, 295740, 356984, 1892412, 3845627])
        unit_size = UNITS[unit]
        if find == "count":
            value = rng.randint(2, 900)
            limit = value * unit_size
            ans = limit // per_id(n, length)
            if not 10 <= ans < 10 ** 8:
                continue
            assert max(c for c in range(ans - 3, ans + 4) if c * per_id(n, length) <= limit) == ans
            break
        if find == "length":
            target = rng.randint(50, 600)
            need = k * per_id(n, target)
            value = need // unit_size if sign == "le" else -(-need // unit_size)
            if value < 2:
                continue
            limit = value * unit_size
            cands = [L for L in range(1, 5000) if fits(sign, k * per_id(n, L), limit)]
            if not cands:
                continue
            ans = max(cands) if sign == "le" else min(cands)
            if not 20 <= ans <= 1000:
                continue
            break
        i_target = rng.randint(5, 13)
        need = k * ceil_div(length * i_target, 8)
        value = need // unit_size if sign == "le" else max(1, need // unit_size - rng.randint(0, 2))
        if value < 2:
            continue
        limit = value * unit_size
        top = 2 ** 14
        cands = [m for m in range(1, top) if (m + base_n if kind != "plain" else m) > 1
                 and fits(sign, k * per_id(m + base_n if kind != "plain" else m, length), limit)]
        if not cands:
            continue
        ans = max(cands) if sign == "le" else min(cands)
        if sign == "le" and ans == top - 1:
            continue
        nn = ans + base_n if kind != "plain" else ans
        i = bits_for(nn)
        closed = (2 ** i - base_n if kind != "plain" else 2 ** i) if sign == "le" else (2 ** (i - 1) + 1 - base_n if kind != "plain" else 2 ** (i - 1) + 1)
        if closed != ans or ans < 10:
            continue
        break
    if find == "count":
        base = INTRO.format(L=chars(length), alpha=alpha)
        q = f"Известно, что для хранения идентификаторов {bound_text('le', value, unit)}. Какое наибольшее количество идентификаторов можно сохранить?"
    elif find == "length":
        base = SERIAL_ALPHA.format(alpha=alpha)
        word = "максимально" if sign == "le" else "минимально"
        q = f"Известно, что для хранения {fmt(k)} серийных номеров {bound_text(sign, value, unit)}. Определите {word} возможную длину серийного номера."
    else:
        if kind == "plain":
            base = SERIAL.format(L=chars(length))
            target = "мощность алфавита, используемого для записи серийных номеров"
            word_g = "ую"
        else:
            alpha_q = alpha.replace(f"{spec_part}-символьного", "некоторого").replace("символы из некоторого", "символы из некоторого")
            base = SERIAL_ALPHA.format(alpha=f"состоящий из {chars(length)} и {alpha_q}")
            target = "количество символов в специальном алфавите"
            word_g = "ое"
        word = "максимально" if sign == "le" else "минимально"
        q = f"Известно, что для хранения {fmt(k)} серийных номеров {bound_text(sign, value, unit)}. Определите {word} возможн{word_g} {target}."
    code_n = ("m" if kind == "plain" else f"m + {base_n}")
    per = f"({{L}} * bits({code_n}) + 7) // 8"
    head = "def bits(n):\n    i = 0\n    while 2 ** i < n:\n        i += 1\n    return i\n\n"
    lim = f"limit = {value} * {UNITS[unit]}  # байт\n"
    op = {"le": "<=", "ge": ">=", "gt": ">"}[sign]
    if find == "count":
        code = head + lim + f"per_id = ({length} * bits({n}) + 7) // 8\nprint(limit // per_id)"
    elif find == "length":
        rng_expr = "range(20000, 0, -1)" if sign == "le" else "range(1, 20000)"
        code = head + lim + (f"for L in {rng_expr}:\n    if {k} * ((L * bits({n}) + 7) // 8) {op} limit:\n        print(L)\n        break")
    else:
        rng_expr = "range(70000, 1, -1)" if sign == "le" else "range(2, 70000)"
        code = head + lim + (f"for m in {rng_expr}:\n    if {k} * (({length} * bits({code_n}) + 7) // 8) {op} limit:\n        print(m)\n        break")
    page = [f"{fmt(value)} {unit} = {fmt(limit)} байт."]
    if find == "count":
        page += [i_line(n, expr), f"Один идентификатор: ⌈{length} · {bits_for(n)} / 8⌉ = {per_id(n, length)} байт.",
                 f"Помещается {fmt(limit)} / {per_id(n, length)} ≈ {limit / per_id(n, length):.2f}, то есть {fmt(ans)} идентификаторов."]
    elif find == "length":
        page += [i_line(n, expr), f"На один номер {'можно потратить не больше' if sign == 'le' else 'приходится не меньше'} "
                 f"{fmt(limit)} / {fmt(k)} ≈ {limit / k:.2f} байт, то есть {(limit // k) if sign == 'le' else -(-limit // k)} целых байт.",
                 f"Длина L подходит, если ⌈L · {bits_for(n)} / 8⌉ {'≤' if sign == 'le' else '≥'} этого числа. "
                 f"{'Наибольшая' if sign == 'le' else 'Наименьшая'} такая длина — {ans}."]
    else:
        nn = ans + base_n if kind != "plain" else ans
        i = bits_for(nn)
        page += [f"На один номер {'можно потратить не больше' if sign == 'le' else 'приходится не меньше'} {fmt(limit)} / {fmt(k)} ≈ "
                 f"{limit / k:.2f} байт; при длине {length} это значит {i} бит на символ "
                 f"({'наибольшее' if sign == 'le' else 'наименьшее'} подходящее целое количество бит).",
                 (f"{i} бит хватает на алфавит до 2<sup>{i}</sup> = {fmt(2 ** i)} символов." if sign == "le" else
                  f"Чтобы на символ понадобилось {i} бит, в алфавите должно быть больше 2<sup>{i - 1}</sup> = {fmt(2 ** (i - 1))}, то есть не меньше {fmt(2 ** (i - 1) + 1)} символов.")
                 + (f" Вычитаем {base_n} символов (цифры{' и латинские буквы' if base_n > 10 else ''}): {fmt(ans)}." if kind != "plain" else "")]
    return spec([base, q], ans, code, page, tags, level, control)


def generate(seed=1111):
    rng = random.Random(seed)
    bits, whole, comp, kb, extra, findx, up = ("Бит на символ", "Целое число байт на идентификатор", "Составной алфавит", "Ответ в Кбайт и Мбайт",
                                               "Дополнительные сведения", "Найти дополнительные сведения", "Округление вверх")
    D = [
        direct(rng, 1, [bits], ask="bits", kind="plain"),
        direct(rng, 1, [bits, whole], ask="per", kind="plain"),
        direct(rng, 1, [bits, whole], kind="plain"),
        direct(rng, 1, [bits, whole, comp], kind="digits"),
        direct(rng, 1, [bits, whole], True, kind="plain"),
        direct(rng, 1, [bits, whole, comp], True, kind="digits"),
        direct(rng, 2, [whole, comp, kb], kind="digits", unit="Кбайт"),
        direct(rng, 2, [whole, extra], kind="plain", extra=True),
        direct(rng, 2, [whole, comp, kb], kind="letters", unit="Кбайт"),
        direct(rng, 2, [whole, comp, extra], kind="digits", extra=True),
        direct(rng, 2, [whole, comp, kb], True, kind="letters", unit="Кбайт"),
        direct(rng, 2, [whole, extra], True, kind="digits", extra=True),
        direct(rng, 3, [whole, findx], kind="plain", find_extra=True),
        direct(rng, 3, [whole, comp, kb, up], kind="letters", unit="Кбайт", ceil_unit=True),
        direct(rng, 3, [whole, comp, findx], kind="digits", find_extra=True),
        direct(rng, 3, [whole, comp, kb, up], True, kind="digits", unit="Мбайт", ceil_unit=True),
        direct(rng, 3, [whole, comp, findx], True, kind="letters", find_extra=True),
    ]
    cnt, length, amax, amin, spec_t, le, ge = ("Количество идентификаторов", "Длина номера", "Наибольшая мощность алфавита",
                                               "Наименьшая мощность алфавита", "Специальный алфавит", "Не более", "Не менее")
    I = [
        inverse(rng, 1, [cnt], find="count", kind="plain", unit="Кбайт"),
        inverse(rng, 1, [cnt], find="count", kind="digits", unit="Кбайт"),
        inverse(rng, 1, [length, le], find="length", sign="le", kind="plain"),
        inverse(rng, 1, [amax, le], find="alpha", sign="le"),
        inverse(rng, 1, [cnt], True, find="count", kind="digits", unit="Мбайт"),
        inverse(rng, 1, [amax, le], True, find="alpha", sign="le"),
        inverse(rng, 2, [amin, ge], find="alpha", sign="ge"),
        inverse(rng, 2, [length, ge], find="length", sign="ge", kind="digits"),
        inverse(rng, 2, [amax, spec_t, le], find="alpha", sign="le", kind="digits"),
        inverse(rng, 2, [amin, ge], find="alpha", sign="gt"),
        inverse(rng, 2, [amin, ge], True, find="alpha", sign="ge"),
        inverse(rng, 2, [amax, spec_t, le], True, find="alpha", sign="le", kind="digits"),
        inverse(rng, 3, [amin, spec_t, ge], find="alpha", sign="ge", kind="letters"),
        inverse(rng, 3, [length, le], find="length", sign="le", kind="letters", unit="Гбайт"),
        inverse(rng, 3, [amax, spec_t, le], find="alpha", sign="le", kind="letters", unit="Гбайт"),
        inverse(rng, 3, [amin, spec_t, ge], True, find="alpha", sign="gt", kind="digits"),
        inverse(rng, 3, [length, ge], True, find="length", sign="ge", kind="letters", unit="Гбайт"),
    ]
    return {"task": 11, "task_title": "Вес текста", "variations": [
        {"title": "Объём памяти", "structure": {"Кодирование символов": [bits, comp], "Байты": [whole, kb, up],
                                               "Дополнительные сведения": [extra, findx]}, "problems": D},
        {"title": "Обратная задача", "structure": {"Что найти": [cnt, length, amax, amin, spec_t], "Ограничение": [le, ge]}, "problems": I},
    ]}


if __name__ == "__main__":
    s = generate()
    save(sys.argv[1], s)
    for v in s["variations"]:
        print("==", v["title"])
        for pr in v["problems"]:
            print(pr["level"], "К" if pr["control"] else " ", pr["answer"], pr["tags"])
