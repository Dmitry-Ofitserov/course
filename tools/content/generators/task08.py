"""Задание 8: задачи обеих вариаций (этап 3, 10.11.2026).

Печатает проверку ответов и пишет SPEC в scratchpad. Ответ каждой попытки считается
дважды: запуском основного кода (вложенные циклы) и независимой проверкой check;
второй код (product) тоже запускается и должен дать тот же ответ.
"""

import contextlib
import io
import itertools
import json
import sys

WORD_LEN = {3: "трёх", 4: "четырёх", 5: "пяти", 6: "шести", 7: "семи"}
NUM_LEN = {3: "трёхзначных", 4: "четырёхзначных", 5: "пятизначных", 6: "шестизначных", 7: "семизначных"}
BASE_NAME = {2: "двоичной", 3: "троичной", 4: "четверичной", 5: "пятеричной", 6: "шестеричной", 7: "семеричной",
             8: "восьмеричной", 9: "девятеричной", 10: "десятичной"}
DIGITS = "0123456789ABCDEF"
VOWELS = "аеёиоуыэюя"
NOTE = "<br><i>Примечание. </i>Слово — последовательность идущих подряд букв, не обязательно осмысленная."


def run(code):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        try:
            exec(code, {})
        except SystemExit:
            pass
    return out.getvalue().split()


# ---------- вариация а: список слов ----------

def word_text(letters, length, question, from_word=None, start=5):
    words = ["".join(w).upper() for w in itertools.islice(itertools.product(sorted(letters), repeat=length), start)]
    source = f"букв слова {from_word}" if from_word else "букв " + ", ".join(letters.upper())
    lines = "<br>".join(f"{i}. {w}" for i, w in enumerate(words, 1))
    return (f"Все {WORD_LEN[length]}буквенные слова, составленные из {source}, записаны в алфавитном порядке "
            f"и пронумерованы.<br>Вот начало списка:<br>{lines}<br>…<br>{question}{NOTE}")


BODY = {
    "first": (["n = 0"], ["print(n)", "exit()"], []),
    "last": (["n = 0", "max_n = 0"], ["max_n = n"], ["print(max_n)"]),
    "count": (["n = 0", "k = 0"], ["k += 1"], ["print(k)"]),
    "diff": (["n = 0", "min_n = 0", "max_n = 0"], ["if min_n == 0:", "    min_n = n", "max_n = n"], ["print(max_n - min_n)"]),
    "sum": (["n = 0", "sm = 0"], ["sm += n"], ["print(sm)"]),
    "word": (["n = 0"], ["print(n)", "exit()"], []),
}


def word_code(letters, length, cond, mode, pre=None):
    init, body, tail = BODY[mode]
    names = "abcdefg"[:length]
    lines = [f'letters = sorted("{letters}")'] + init
    for depth, name in enumerate(names):
        lines.append("    " * depth + f"for {name} in letters:")
    ind = "    " * length
    lines += [ind + "n += 1", ind + "s = " + " + ".join(names)] + ([ind + pre] if pre else []) + [ind + f"if {cond}:"]
    lines += [ind + "    " + b for b in body]
    return "\n".join(lines + tail)


def word_alt(letters, length, cond, mode, pre=None):
    init, body, tail = BODY[mode]
    if mode in ("first", "word"):
        body = ["print(n)", "break"]
    lines = ["from itertools import product", ""] + init
    lines += [f'for t in product(sorted("{letters}"), repeat={length}):', "    n += 1", '    s = "".join(t)'] + (["    " + pre] if pre else []) + [f"    if {cond}:"]
    lines += ["        " + b for b in body]
    return "\n".join(lines + tail)


def word_brute(letters, length, check, mode):
    hits = [n for n, t in enumerate(itertools.product(sorted(letters), repeat=length), 1) if check("".join(t), n)]
    return {"first": hits[0], "word": hits[0], "last": hits[-1], "count": len(hits),
            "diff": hits[-1] - hits[0], "sum": sum(hits)}[mode]


def W(letters, length, question, cond, check, mode, from_word=None, text=None):
    """Попытка вариации а: условие, ответ, код."""
    main, alt = word_code(letters, length, cond, mode), word_alt(letters, length, cond, mode)
    answer = word_brute(letters, length, check, mode)
    got_main, got_alt = run(main), run(alt)
    assert got_main == [str(answer)], (question, got_main, answer)
    assert got_alt == [str(answer)], (question, got_alt, answer)
    return {"text": text or word_text(letters, length, question, from_word), "answer": [answer], "code": [main, alt]}


# ---------- вариация б: числа и кодовые слова ----------

def num_text(base, length, rest):
    if base in BASE_NAME:
        return f"Определите количество {NUM_LEN[length]} чисел, записанных в {BASE_NAME[base]} системе счисления, {rest}"
    return f"Определите количество {base}-ричных {NUM_LEN[length]} чисел, {rest}"


def num_code(alphabet, length, cond, lead_zero=False):
    names = "abcdefg"[:length]
    lines = ["k = 0"]
    for depth, name in enumerate(names):
        src = alphabet if (depth or lead_zero) else alphabet[1:]
        lines.append("    " * depth + f'for {name} in "{src}":')
    ind = "    " * length
    lines += [ind + "s = " + " + ".join(names), ind + f"if {cond}:", ind + "    k += 1", "print(k)"]
    return "\n".join(lines)


def num_alt(alphabet, length, cond, lead_zero=False):
    first = "" if lead_zero else f's[0] != "{alphabet[0]}" and '
    return "\n".join(["from itertools import product", "", "k = 0",
                      f'for t in product("{alphabet}", repeat={length}):', '    s = "".join(t)',
                      f"    if {first}({cond}):", "        k += 1", "print(k)"])


def N(alphabet, length, text, cond, check, lead_zero=False):
    main, alt = num_code(alphabet, length, cond, lead_zero), num_alt(alphabet, length, cond, lead_zero)
    answer = sum(1 for t in itertools.product(alphabet, repeat=length)
                 if (lead_zero or t[0] != alphabet[0]) and check("".join(t)))
    got_main, got_alt = run(main), run(alt)
    assert got_main == [str(answer)], (text, got_main, answer)
    assert got_alt == [str(answer)], (text, got_alt, answer)
    return {"text": text, "answer": [answer], "code": [main, alt]}


def D(base):
    return DIGITS[:base]


def val(c):
    return int(c, 16)


def T(text, answer, code=None):
    """Тест или задача вручную без кода."""
    return {"text": text, "answer": [answer], "code": [code] if code else []}


def KEEP(answer, code=None, text=None, alt=None, check=True):
    """Попытка с сайта: текст не трогаем (или правим, если text), ответ проверен, код заменяем, если дан.
    alt — второе решение (product) к сохранённому коду репетитора."""
    out = {"keep": True, "answer": [answer]}
    for c in ((code or []) + ([alt] if alt else [])) if check else []:
        assert run(c) == [str(answer)], (c[:80], run(c), answer)
    if alt is not None:
        out["alt"] = alt
    if code is not None:
        out["code"] = code
    if text is not None:
        out["text"] = text
    return out


def P(level, tags, attempts, pid=None, control=False):
    return {"level": level, "tags": tags, "attempts": attempts, "pid": pid, "control": control}


# ================= ВАРИАЦИЯ а =================

A1, A2, A3, A4, A5, A6 = ("Номер первого подходящего слова", "Номер последнего подходящего слова",
                          "Чётный или нечётный номер слова", "Количество подходящих слов",
                          "Разность номеров последнего и первого подходящих", "Сумма номеров подходящих")
C1, C2, C3, C4, C5 = "Буква по индексу", "Буква по индексу из набора", "Наличие или отсутствие буквы", "Количество букв", "Соседние буквы"
C6, C7, C8, C9 = "Сравнение количества букв", "Количество различных букв", "Количество букв как в слове", "Буквы в алфавитном порядке"
TA1, TA2 = "Перебор букв", "Номер конкретного слова в списке"


def no_cons_near(s, letter, vowels):
    return all(not (s[i] == letter and j in range(len(s)) and s[j] not in vowels)
               for i in range(len(s)) for j in (i - 1, i + 1))


def var_a():
    P_ = []
    # ---------- уровень 1 ----------
    P_.append(P(1, [TA1], [
        KEEP(3, code=['for x in "abcde":\n    print(x)'], check=False),
        T('<b>Тест:</b><br>Какой из способов записи цикла for перебирает все буквы строки s = "кот"?<br><br>'
          '1) for x in range(s)<br>2) for x in len(s)<br>3) for x in s<br>4) for s in x<br>5) for x in range(len(s), s)',
          3, 's = "кот"\nfor x in s:\n    print(x)'),
    ], pid=74))
    P_.append(P(1, [C1], [
        T('<b>Тест:</b><br>Что выведет программа?<br><pre>w = "КАРЕТА"\nprint(w[0], w[-1], w[2])</pre>'
          '1) К А Р<br>2) К Т Р<br>3) А А Е<br>4) К А А', 1, 'w = "КАРЕТА"\nprint(w[0], w[-1], w[2])'),
        T('<b>Тест:</b><br>Что выведет программа?<br><pre>w = "СИНТАКСИС"\nprint(w[1], w[-2], w[4])</pre>'
          '1) И С К<br>2) С И А<br>3) И И А<br>4) И С А', 3, 'w = "СИНТАКСИС"\nprint(w[1], w[-2], w[4])'),
    ]))
    P_.append(P(1, [TA1], [
        KEEP(27),
        T("Сколько различных пятибуквенных слов можно составить, используя буквы Т, О, К?" + NOTE, 3 ** 5),
    ], pid=82))
    P_.append(P(1, [TA2], [
        KEEP(word_brute("абв", 3, lambda s, n: s == "баа", "first")),
        W("кот", 3, "Под каким номером идёт слово ТОК?", 's == "ток"', lambda s, n: s == "ток", "word"),
    ], pid=79))
    P_.append(P(1, [A1, C1], [
        W("абв", 3, "Под каким номером идёт первое слово, которое начинается на буквы ВБ?",
          's[0] == "в" and s[1] == "б"', lambda s, n: s.startswith("вб"), "first"),
        W("абв", 4, "Под каким номером идёт первое слово, которое начинается на буквы БВ?",
          's[0] == "б" and s[1] == "в"', lambda s, n: s[:2] == "бв", "first"),
    ], pid=80))
    P_.append(P(1, [A1, C1], [
        KEEP(word_brute("абвгд", 5, lambda s, n: s[0] == "г", "first"),
             code=[word_code("абвгд", 5, 's[0] == "г"', "first"), word_alt("абвгд", 5, 's[0] == "г"', "first")]),
        W("клмно", 5, "Под каким номером идёт первое слово, которое начинается с буквы Н?",
          's[0] == "н"', lambda s, n: s.startswith("н"), "first"),
    ], pid=77, control=True))
    P_.append(P(1, [A1, C1], [
        W("абвгд", 5, "Под каким номером идёт первое слово, у которого вторая буква Д, а последняя буква не А?",
          's[1] == "д" and s[-1] != "а"', lambda s, n: s[1:2] == "д" and not s.endswith("а"), "first"),
        W("рост", 6, "Под каким номером идёт первое слово, у которого третья буква С, а первая буква не О?",
          's[2] == "с" and s[0] != "о"', lambda s, n: s[2] == "с" and s[0] != "о", "first"),
    ], pid=81, control=True))

    # ---------- уровень 2 ----------
    P_.append(P(2, [A2, C1], [
        W("крот", 5, "Под каким номером идёт последнее слово, которое начинается с буквы Р?",
          's[0] == "р"', lambda s, n: s.startswith("р"), "last"),
        W("лучи", 6, "Под каким номером идёт последнее слово, которое начинается на буквы ЛУ?",
          's[0] == "л" and s[1] == "у"', lambda s, n: s.startswith("лу"), "last"),
    ]))
    P_.append(P(2, [A1, C2], [
        W("вилпа", 5, "Под каким номером идёт первое слово, которое не начинается с букв А, В или И?",
          's[0] not in "ави"', lambda s, n: s[0] not in {"а", "в", "и"}, "first"),
        W("жикцфе", 6, "Под каким номером идёт первое слово, которое не начинается с букв Е, Ж или И и не заканчивается буквами Е или И?",
          's[0] not in "жие" and s[-1] not in "еи"', lambda s, n: s[0] not in {"е", "ж", "и"} and s[-1] not in {"е", "и"}, "first"),
    ]))
    P_.append(P(2, [A2, C3], [
        W("логик", 5, "Под каким номером идёт последнее слово, в котором нет букв Л и О?",
          '"л" not in s and "о" not in s', lambda s, n: not set(s) & {"л", "о"}, "last"),
        W("матрц", 5, "Под каким номером идёт последнее слово, которое содержит букву А и не содержит буквы Т?",
          '"а" in s and "т" not in s', lambda s, n: s.find("а") >= 0 and s.find("т") < 0, "last"),
    ]))
    P_.append(P(2, [A2, C4], [
        W("абруз", 5, "Под каким номером идёт последнее слово, в котором ровно две буквы А и не более одной буквы Б?",
          's.count("а") == 2 and s.count("б") <= 1', lambda s, n: sum(c == "а" for c in s) == 2 and sum(c == "б" for c in s) < 2, "last"),
        W("домик", 6, "Под каким номером идёт первое слово, в котором ровно три буквы О?",
          's.count("о") == 3', lambda s, n: sum(c == "о" for c in s) == 3, "first"),
    ]))
    P_.append(P(2, [A1, A3, C2, C4], [
        KEEP(word_brute("лимон", 5, lambda s, n: n % 2 == 1 and s[0] not in "ио" and "о" in s, "first"),
             code=[word_code("лимон", 5, 'n % 2 != 0 and s[0] not in "ио" and s.count("о") >= 1', "first"),
                   word_alt("лимон", 5, 'n % 2 != 0 and s[0] not in "ио" and s.count("о") >= 1', "first")]),
        W("сокул", 5, "Определите, под каким номером в этом списке стоит первое слово с чётным номером, которое не начинается на согласную и содержит в своей записи не менее двух букв К.",
          'n % 2 == 0 and s[0] not in "клс" and s.count("к") >= 2',
          lambda s, n: n % 2 == 0 and s[0] in VOWELS and sum(c == "к" for c in s) >= 2, "first"),
    ], pid=84))
    P_.append(P(2, [A4, A3, C3, C4], [
        W("текса", 6, "Определите количество слов с чётными номерами, в которых ровно две буквы Т и нет ни одной буквы К.",
          'n % 2 == 0 and s.count("т") == 2 and "к" not in s',
          lambda s, n: n % 2 == 0 and sum(c == "т" for c in s) == 2 and not set(s) & {"к"}, "count"),
        W("ромаш", 5, "Определите количество слов с нечётными номерами, в которых ровно одна буква Р и нет ни одной буквы Ш.",
          'n % 2 != 0 and s.count("р") == 1 and "ш" not in s',
          lambda s, n: n % 2 == 1 and sum(c == "р" for c in s) == 1 and "ш" not in set(s), "count"),
    ]))
    P_.append(P(2, [A2, C4, C5], [
        W("икрот", 5, "Под каким номером идёт последнее слово, в котором ровно две буквы И и никакая согласная буква не стоит рядом с буквой И?",
          's.count("и") == 2 and "ки" not in s and "ри" not in s and "ти" not in s and "ик" not in s and "ир" not in s and "ит" not in s',
          lambda s, n: sum(c == "и" for c in s) == 2 and no_cons_near(s, "и", VOWELS), "last"),
        W("машин", 5, "Под каким номером идёт первое слово, которое начинается с буквы М и в котором нет двух одинаковых букв, стоящих рядом?",
          's[0] == "м" and s[0] != s[1] and s[1] != s[2] and s[2] != s[3] and s[3] != s[4]',
          lambda s, n: s[0] == "м" and all(x != y for x, y in zip(s, s[1:])), "first"),
    ]))
    P_.append(P(2, [A2, C3, C4], [
        KEEP(word_brute("прив", 5, lambda s, n: "п" not in s and s.count("р") == 1, "last"), alt=word_alt("прив", 5, '"п" not in s and s.count("р") == 1', "last")),
        W("сбор", 5, "Определите, под каким номером в этом списке стоит последнее слово, которое не содержит букв Б и при этом содержит ровно две буквы О.",
          '"б" not in s and s.count("о") == 2', lambda s, n: "б" not in set(s) and sum(c == "о" for c in s) == 2, "last"),
    ], pid=75))
    P_.append(P(2, [A1, C3, C4], [
        KEEP(word_brute("мыло", 5, lambda s, n: "л" not in s and s.count("м") <= 2, "first"), alt=word_alt("мыло", 5, '"л" not in s and s.count("м") <= 2', "first")),
        W("рысак", 6, "Определите, под каким номером в этом списке стоит первое слово, которое не содержит букв А и при этом содержит не более одной буквы К.",
          '"а" not in s and s.count("к") <= 1', lambda s, n: "а" not in set(s) and sum(c == "к" for c in s) < 2, "first"),
    ], pid=83))
    P_.append(P(2, [A1, A3, C2, C4], [
        KEEP(word_brute("мания", 6, lambda s, n: n % 2 == 0 and s[0] in VOWELS and s.count("а") == 1 and s.count("и") <= 2, "first"),
             code=[word_code("мания", 6, 'n % 2 == 0 and s[0] not in "мн" and s.count("а") == 1 and s.count("и") <= 2', "first"),
                   word_alt("мания", 6, 'n % 2 == 0 and s[0] not in "мн" and s.count("а") == 1 and s.count("и") <= 2', "first")]),
        W("лиреа", 6, "Определите, под каким номером в этом списке стоит первое слово с нечётным номером, которое не начинается на гласную и содержит в своей записи ровно одну букву Р и не более двух букв Е.",
          'n % 2 != 0 and s[0] not in "аеи" and s.count("р") == 1 and s.count("е") <= 2',
          lambda s, n: n % 2 == 1 and s[0] not in VOWELS and sum(c == "р" for c in s) == 1 and sum(c == "е" for c in s) <= 2, "first"),
    ], pid=85, control=True))
    k86 = 'n % 2 != 0 and s[0] not in "кнстр" and "с" not in s and "н" not in s and "к" not in s and s.count("а") >= 2'
    P_.append(P(2, [A2, A3, C2, C3, C4], [
        KEEP(word_brute("канистр", 6, lambda s, n: n % 2 == 1 and s[0] in VOWELS and not set(s) & set("снк") and s.count("а") >= 2, "last"),
             code=[word_code("канистр", 6, k86, "last"), word_alt("канистр", 6, k86, "last")]),
        W("портие", 6, "Определите, под каким номером в этом списке стоит последнее слово с чётным номером, которое не начинается на гласную и при этом не содержит в своей записи ни одной из букв Р или Т, но содержит не менее двух букв О.",
          'n % 2 == 0 and s[0] not in "еио" and "р" not in s and "т" not in s and s.count("о") >= 2',
          lambda s, n: n % 2 == 0 and s[0] not in VOWELS and not set(s) & {"р", "т"} and sum(c == "о" for c in s) >= 2, "last"),
    ], pid=86, control=True))
    P_.append(P(2, [A4, A3, C2, C4, C5], [
        W("тьепл", 6, "Определите количество слов с нечётными номерами, которые не начинаются с букв Ь или Е, содержат ровно две буквы Т, и в которых две буквы Т не стоят рядом.",
          'n % 2 != 0 and s[0] not in "ье" and s.count("т") == 2 and "тт" not in s',
          lambda s, n: n % 2 == 1 and s[0] not in {"ь", "е"} and sum(c == "т" for c in s) == 2 and "тт" not in s, "count"),
        W("кремь", 6, "Определите количество слов с чётными номерами, которые не начинаются с букв Ь или Р, содержат ровно две буквы К, и в которых две буквы К не стоят рядом.",
          'n % 2 == 0 and s[0] not in "ьр" and s.count("к") == 2 and "кк" not in s',
          lambda s, n: n % 2 == 0 and s[0] not in {"ь", "р"} and sum(c == "к" for c in s) == 2 and "кк" not in s, "count"),
    ], control=True))

    # ---------- уровень 3 ----------
    P_.append(P(3, [A5, C2, C4], [
        W("рекаб", 5, "Найдите разность номеров последнего и первого слов, которые начинаются с гласной и содержат ровно одну букву Р.",
          's[0] in "ае" and s.count("р") == 1', lambda s, n: s[0] in VOWELS and sum(c == "р" for c in s) == 1, "diff"),
        W("гусли", 6, "Найдите разность номеров последнего и первого слов, которые не начинаются с гласной и содержат ровно две буквы С.",
          's[0] not in "иу" and s.count("с") == 2', lambda s, n: s[0] not in VOWELS and sum(c == "с" for c in s) == 2, "diff"),
    ]))
    P_.append(P(3, [A6, A3, C4], [
        W("котл", 5, "Найдите сумму номеров всех слов с чётными номерами, в которых ровно две буквы К.",
          'n % 2 == 0 and s.count("к") == 2', lambda s, n: n % 2 == 0 and sum(c == "к" for c in s) == 2, "sum"),
        W("пион", 5, "Найдите сумму номеров всех слов с нечётными номерами, в которых ровно три буквы О.",
          'n % 2 != 0 and s.count("о") == 3', lambda s, n: n % 2 == 1 and sum(c == "о" for c in s) == 3, "sum"),
    ]))
    P_.append(P(3, [A2, C6], [
        W("минус", 6, "Под каким номером идёт последнее слово, в котором гласных букв столько же, сколько согласных, и которое начинается с согласной?",
          's.count("и") + s.count("у") == s.count("м") + s.count("н") + s.count("с") and s[0] not in "иу"',
          lambda s, n: sum(c in VOWELS for c in s) == 3 and s[0] not in VOWELS, "last"),
        W("лотус", 6, "Под каким номером идёт первое слово, в котором букв Л столько же, сколько букв О, и обе эти буквы встречаются?",
          's.count("л") == s.count("о") and s.count("л") > 0',
          lambda s, n: s.count("л") == s.count("о") >= 1, "first"),
    ]))
    P_.append(P(3, [A2, C7, C5, C2], [
        KEEP(word_brute("цветик", 6, lambda s, n: len(set(s)) == 6 and "цт" not in s and "тц" not in s and s[0] in VOWELS, "last"),
             alt=word_alt("цветик", 6, 'len(set(s)) == 6 and "цт" not in s and "тц" not in s and s[0] in "еи"', "last")),
        W("ракето", 6, "Определите, под каким номером в этом списке стоит последнее слово, в котором каждая буква встречается ровно один раз, при этом буква Р не стоит рядом с буквой Т и слово начинается с согласной буквы.",
          'len(set(s)) == 6 and "рт" not in s and "тр" not in s and s[0] not in "аео"',
          lambda s, n: sorted(s) == sorted("аекорт") and "рт" not in s and "тр" not in s and s[0] not in VOWELS, "last"),
    ], pid=76))
    P_.append(P(3, [A1, C8, C2], [
        KEEP(word_brute("облак", 6, lambda s, n: sorted(s) == sorted("облако") and s[0] in VOWELS and s[-1] not in VOWELS, "first"),
             code=[word_code("облак", 6, 'sorted(s) == sorted("облако") and s[0] not in "блк" and s[-1] not in "оа"', "first"),
                   word_alt("облак", 6, 'sorted(s) == sorted("облако") and s[0] not in "блк" and s[-1] not in "оа"', "first")]),
        W("мокар", 6,
          "Определите, под каким номером в этом списке стоит последнее слово, которое можно получить перестановкой букв слова МОРОКА, при этом слово начинается на согласную букву и заканчивается на гласную букву.",
          'sorted(s) == sorted("морока") and s[0] not in "ао" and s[-1] in "ао"',
          lambda s, n: sorted(s) == sorted("морока") and s[0] not in VOWELS and s[-1] in VOWELS, "last", from_word="МОРОКА"),
    ], pid=87))
    P_.append(P(3, [A2, C9, C2], [
        KEEP(word_brute("чеклист", 6, lambda s, n: s[0] in VOWELS and list(s) == sorted(s), "last"), alt=word_alt("чеклист", 6, 's[0] not in "чклст" and s[0] <= s[1] and s[1] <= s[2] and s[2] <= s[3] and s[3] <= s[4] and s[4] <= s[5]', "last")),
        W("парус", 5, "Определите, под каким номером в этом списке стоит последнее слово, которое начинается с согласной буквы и буквы в котором расположены в неубывающем алфавитном порядке.",
          's[0] not in "ау" and s[0] <= s[1] and s[1] <= s[2] and s[2] <= s[3] and s[3] <= s[4]',
          lambda s, n: s[0] not in VOWELS and "".join(sorted(s)) == s, "last"),
    ], pid=88))

    def alternates(s, vowels, other=""):
        kind = ["v" if c in vowels else ("o" if c in other else "c") for c in s]
        return all(x != y for x, y in zip(kind, kind[1:]))
    c90 = ('s.replace("р", "в").replace("м", "в").replace("ш", "в").replace("л", "в").replace("и", "е")')
    cond90 = ('s1[0] != s1[1] and s1[1] != s1[2] and s1[2] != s1[3] and s1[3] != s1[4] and s1[4] != s1[5] and '
              's.count("в") <= 1 and s.count("р") <= 1 and s.count("м") <= 1 and s.count("ш") <= 1 and s.count("л") <= 1')
    code90 = word_code("вермишль", 6, cond90, "last", pre=f"s1 = {c90}")
    alt90 = word_alt("вермишль", 6, cond90, "last", pre=f"s1 = {c90}")
    ans90 = word_brute("вермишль", 6, lambda s, n: alternates(s, "еи", "ь") and all(s.count(c) <= 1 for c in "врмшл"), "last")
    assert run(code90) == [str(ans90)] and run(alt90) == [str(ans90)], (run(code90), run(alt90), ans90)
    P_.append(P(3, [A2, C5, C7], [
        KEEP(ans90, code=[code90, alt90]),
        W("пилот", 6, "Определите, под каким номером в этом списке стоит последнее слово, в котором гласные и согласные буквы чередуются и каждая согласная буква встречается не более одного раза.",
          '(s[0] in "ио") != (s[1] in "ио") and (s[1] in "ио") != (s[2] in "ио") and (s[2] in "ио") != (s[3] in "ио") and '
          '(s[3] in "ио") != (s[4] in "ио") and (s[4] in "ио") != (s[5] in "ио") and s.count("п") <= 1 and s.count("л") <= 1 and s.count("т") <= 1',
          lambda s, n: alternates(s, VOWELS) and all(s.count(c) <= 1 for c in "плт"), "last"),
    ], pid=90))
    c89 = ('len(set(s)) == 5 and ("кк" in s or "аа" in s or "пп" in s or "ии" in s or "тт" in s or "лл" in s) '
           'and s.count("к") + s.count("п") + s.count("т") + s.count("л") <= 3')

    def one_double_adjacent(s):
        counts = {c: s.count(c) for c in set(s)}
        doubles = [c for c, k in counts.items() if k == 2]
        return len(doubles) == 1 and all(k <= 2 for k in counts.values()) and len(counts) == len(s) - 1 and doubles[0] * 2 in s
    text89 = word_text("капитл", 6, "Определите, под каким номером в этом списке стоит последнее слово, в котором только одна буква встречается дважды и стоит подряд, а остальные буквы различны, при этом общее количество согласных букв не более трёх.")
    P_.append(P(3, [A2, C7, C5, C4], [
        KEEP(word_brute("капитл", 6, lambda s, n: one_double_adjacent(s) and sum(c not in VOWELS for c in s) <= 3, "last"),
             code=[word_code("капитл", 6, c89, "last"), word_alt("капитл", 6, c89, "last")], text=text89),
        W("солнце", 6, "Определите, под каким номером в этом списке стоит последнее слово, в котором только одна буква встречается дважды и стоит подряд, а остальные буквы различны, при этом слово начинается с гласной.",
          'len(set(s)) == 5 and ("сс" in s or "оо" in s or "лл" in s or "нн" in s or "цц" in s or "ее" in s) and s[0] in "ео"',
          lambda s, n: one_double_adjacent(s) and s[0] in VOWELS, "last"),
    ], pid=89))
    P_.append(P(3, [A5, C7, C9], [
        W("абвгд", 5, "Найдите разность номеров последнего и первого слов, в которых ровно три различные буквы и буквы расположены в неубывающем алфавитном порядке.",
          'len(set(s)) == 3 and s[0] <= s[1] and s[1] <= s[2] and s[2] <= s[3] and s[3] <= s[4]',
          lambda s, n: len({*s}) == 3 and "".join(sorted(s)) == s, "diff"),
        W("клмнор", 6, "Найдите разность номеров последнего и первого слов, в которых ровно четыре различные буквы и буквы расположены в неубывающем алфавитном порядке.",
          'len(set(s)) == 4 and s[0] <= s[1] and s[1] <= s[2] and s[2] <= s[3] and s[3] <= s[4] and s[4] <= s[5]',
          lambda s, n: len({*s}) == 4 and "".join(sorted(s)) == s, "diff"),
    ], control=True))
    P_.append(P(3, [A6, A3, C8, C2], [
        W("катерс", 5, "Найдите сумму номеров слов с нечётными номерами, которые можно получить перестановкой букв слова КАТЕР и которые не начинаются с гласной.",
          'n % 2 != 0 and sorted(s) == sorted("катер") and s[0] not in "ае"',
          lambda s, n: n % 2 == 1 and sorted(s) == sorted("катер") and s[0] not in VOWELS, "sum"),
        W("ребуск", 5, "Найдите сумму номеров слов с чётными номерами, которые можно получить перестановкой букв слова РЕБУС и которые заканчиваются на согласную.",
          'n % 2 == 0 and sorted(s) == sorted("ребус") and s[-1] not in "еу"',
          lambda s, n: n % 2 == 0 and sorted(s) == sorted("ребус") and s[-1] not in VOWELS, "sum"),
    ], control=True))
    return P_


# ================= ВАРИАЦИЯ б =================

B1, B2, B3, B4, B5 = "Символ по индексу", "Символ по индексу из набора", "Наличие или отсутствие символа", "Количество символов", "Соседние символы"
B6, B7, B8, B9 = "Сравнение количества символов", "Количество различных символов", "Количество символов как в строке", "Символы по порядку"
V1, V2, V3, V4 = "Основание больше 10", "Количество цифр со свойством", "Делимость числа", "Сумма цифр"
TB1, TB2 = "Перебор чисел", "Запись числа в системе счисления"


def adjacent_ok(s, bad):
    return all(not bad(x, y) for x, y in zip(s, s[1:]))


def var_b():
    P_ = []
    # ---------- уровень 1 ----------
    P_.append(P(1, [TB1], [
        T('<b>Тест:</b><br>Сколько раз выполнится команда print?<pre>for a in "1234":\n    for b in "01234":\n        for c in "01234":\n            print(a + b + c)</pre>'
          '1) 125<br>2) 100<br>3) 80<br>4) 64', 2),
        T('<b>Тест:</b><br>Сколько раз выполнится команда print?<pre>for a in "12":\n    for b in "012":\n        for c in "012":\n            for d in "012":\n                print(a + b + c + d)</pre>'
          '1) 81<br>2) 27<br>3) 54<br>4) 24', 3),
    ]))
    P_.append(P(1, [TB2], [
        T("<b>Тест:</b><br>Какие цифры используются в двенадцатеричной системе счисления?<br><br>"
          "1) 0–9, A, B<br>2) 1–9, A, B, C<br>3) 0–9, A, B, C<br>4) 0–11", 1),
        T("<b>Тест:</b><br>Чему равно значение цифры E в шестнадцатеричной системе счисления?<br><br>1) 13<br>2) 14<br>3) 15<br>4) 16", 2),
    ]))
    P_.append(P(1, [TB1], [KEEP(9 * 10 ** 3), T("Сколько всего существует пятизначных чисел в восьмеричной системе счисления?", 7 * 8 ** 4)], pid=92))
    P_.append(P(1, [TB1], [KEEP(9 * 10 ** 3 * 5), T("Сколько всего существует четырёхзначных нечётных чисел в шестеричной системе счисления?", 5 * 6 * 6 * 3)], pid=95))
    P_.append(P(1, [TB1, TB2], [
        KEEP(sum(1 for t in itertools.product("01", repeat=5) if ("1" + "".join(t)).count("1") == 5)),
        T("Сколько всего существует семизначных чисел в двоичной системе счисления, в записи которых ровно два нуля?",
          sum(1 for t in itertools.product("01", repeat=6) if t.count("0") == 2)),
    ], pid=96))
    P_.append(P(1, [TB1], [
        KEEP(sum(1 for t in itertools.product("01234", repeat=3) if t[0] != "0" and t.count("0") == 1)),
        T("Определите количество четырёхзначных чисел в троичной системе счисления, в записи которых ровно одна цифра 2.",
          sum(1 for t in itertools.product("012", repeat=4) if t[0] != "0" and t.count("2") == 1)),
    ], pid=97))
    P_.append(P(1, [B1], [
        N(D(7), 5, num_text(7, 5, "которые начинаются с цифры 3 и оканчиваются цифрой 0."), 's[0] == "3" and s[-1] == "0"', lambda s: s[0] == "3" and s[4] == "0"),
        N(D(6), 6, num_text(6, 6, "которые начинаются с цифры 5 и у которых вторая цифра 0."), 's[0] == "5" and s[1] == "0"', lambda s: s.startswith("50")),
    ], control=True))
    P_.append(P(1, [B1], [
        N(D(5), 6, num_text(5, 6, "у которых третья цифра 4, а последняя цифра не 0."), 's[2] == "4" and s[-1] != "0"', lambda s: s[2] == "4" and s[5] != "0"),
        N(D(9), 5, num_text(9, 5, "у которых вторая цифра 8, а последняя цифра не 1."), 's[1] == "8" and s[-1] != "1"', lambda s: s[1] == "8" and s[4] != "1"),
    ], control=True))

    # ---------- уровень 2 ----------
    P_.append(P(2, [B4], [
        KEEP(sum(1 for t in itertools.product(D(7), repeat=4) if t[0] != "0" and t.count("2") == 1 and t.count("3") >= 1), alt=num_alt(D(7), 4, 's.count("2") == 1 and s.count("3") >= 1')),
        N(D(6), 5, num_text(6, 5, "в записи которых ровно две цифры 5 и не более одной цифры 0."), 's.count("5") == 2 and s.count("0") <= 1',
          lambda s: sum(c == "5" for c in s) == 2 and sum(c == "0" for c in s) < 2),
    ], pid=98))
    P_.append(P(2, [B3, B4], [
        KEEP(sum(1 for t in itertools.product(D(4), repeat=5) if t[0] != "0" and "3" not in t and t.count("1") <= 2), alt=num_alt(D(4), 5, '"3" not in s and s.count("1") <= 2')),
        N(D(5), 6, num_text(5, 6, "которые не содержат цифры 4 и содержат не менее двух цифр 2."), '"4" not in s and s.count("2") >= 2',
          lambda s: "4" not in set(s) and sum(c == "2" for c in s) >= 2),
    ], pid=99))
    P_.append(P(2, [B2], [
        N(D(7), 5, num_text(7, 5, "которые не начинаются с нечётной цифры и не оканчиваются цифрами 0 или 6."), 's[0] not in "135" and s[-1] not in "06"',
          lambda s: int(s[0]) % 2 == 0 and s[4] not in {"0", "6"}),
        N(D(8), 6, num_text(8, 6, "которые начинаются с чётной цифры и оканчиваются цифрой, меньшей 3."), 's[0] in "246" and s[-1] in "012"',
          lambda s: int(s[0]) % 2 == 0 and int(s[5]) < 3),
    ]))
    P_.append(P(2, [B4, B5], [
        KEEP(sum(1 for t in itertools.product(D(7), repeat=5) if t[0] != "0" and t.count("4") == 2 and "44" not in "".join(t)), alt=num_alt(D(7), 5, 's.count("4") == 2 and "44" not in s')),
        N(D(8), 6, "Сколько существует восьмеричных шестизначных чисел, содержащих в своей записи ровно две цифры 7, не стоящие рядом?",
          's.count("7") == 2 and "77" not in s', lambda s: sum(c == "7" for c in s) == 2 and adjacent_ok(s, lambda x, y: x == y == "7")),
    ], pid=93))
    P_.append(P(2, [B5], [
        KEEP(sum(1 for t in itertools.product(D(5), repeat=6) if t[0] != "0" and adjacent_ok(t, lambda x, y: x == y)),
             code=[num_code(D(5), 6, 's[0] != s[1] and s[1] != s[2] and s[2] != s[3] and s[3] != s[4] and s[4] != s[5]'),
                   num_alt(D(5), 6, 's[0] != s[1] and s[1] != s[2] and s[2] != s[3] and s[3] != s[4] and s[4] != s[5]')]),
        N(D(6), 5, "Сколько существует шестеричных пятизначных чисел, не содержащих идущих подряд одинаковых цифр?",
          's[0] != s[1] and s[1] != s[2] and s[2] != s[3] and s[3] != s[4]', lambda s: adjacent_ok(s, lambda x, y: x == y)),
    ], pid=102))
    P_.append(P(2, [B4, B5], [
        KEEP(sum(1 for t in itertools.product(D(8), repeat=5) if t[0] != "0" and t.count("1") == 1 and t.count("0") == 1
                 and "10" not in "".join(t) and "01" not in "".join(t)),
             alt=num_alt(D(8), 5, 's.count("1") == 1 and s.count("0") == 1 and "10" not in s and "01" not in s'),
             text="Сколько существует восьмеричных пятизначных чисел, в записи которых ровно одна цифра 1 и ровно одна цифра 0, и эти цифры не стоят рядом?"),
        N(D(9), 5, "Сколько существует девятеричных пятизначных чисел, в записи которых ровно одна цифра 2 и ровно одна цифра 5, и эти цифры не стоят рядом?",
          's.count("2") == 1 and s.count("5") == 1 and "25" not in s and "52" not in s',
          lambda s: sum(c == "2" for c in s) == 1 and sum(c == "5" for c in s) == 1 and abs(s.index("2") - s.index("5")) > 1),
    ], pid=100))
    P_.append(P(2, [V2], [
        KEEP(sum(1 for t in itertools.product(D(6), repeat=6) if t[0] != "0" and sum(int(c) % 2 == 0 for c in t) <= 3),
             code=[num_code(D(6), 6, "sum(int(c) % 2 == 0 for c in s) <= 3"), num_alt(D(6), 6, "sum(int(c) % 2 == 0 for c in s) <= 3")]),
        N(D(7), 5, num_text(7, 5, "в записи которых не менее трёх нечётных цифр."), "sum(int(c) % 2 != 0 for c in s) >= 3",
          lambda s: len([c for c in s if c in "135"]) >= 3),
    ], pid=101))
    P_.append(P(2, [V1, B1, B2], [
        N(D(12), 5, num_text(12, 5, "которые начинаются с цифры A и оканчиваются нечётной цифрой."), 's[0] == "A" and int(s[-1], 12) % 2 != 0',
          lambda s: s[0] == "A" and s[4] in "13579B"),
        N(D(16), 4, num_text(16, 4, "которые оканчиваются чётной цифрой, а первая цифра которых больше 9."), 'int(s[0], 16) > 9 and int(s[-1], 16) % 2 == 0',
          lambda s: s[0] in "ABCDEF" and s[3] in "02468ACE"),
    ]))
    P_.append(P(2, [B4, V2], [
        KEEP(sum(1 for t in itertools.product(D(9), repeat=6) if t[0] != "0" and t.count("0") >= 2 and sum(int(c) > 5 for c in t) == 2),
             code=[num_code(D(9), 6, 's.count("0") >= 2 and sum(int(c) > 5 for c in s) == 2'),
                   num_alt(D(9), 6, 's.count("0") >= 2 and sum(int(c) > 5 for c in s) == 2')]),
        N(D(8), 6, "Сколько существует шестизначных чисел, восьмеричная запись которых содержит ровно одну цифру 0 и не менее трёх цифр с числовым значением, превышающим 4?",
          's.count("0") == 1 and sum(int(c) > 4 for c in s) >= 3', lambda s: s.count("0") == 1 and len([c for c in s if c in "567"]) >= 3),
    ], pid=103))
    P_.append(P(2, [V1, B4, V2], [
        KEEP(sum(1 for t in itertools.product(D(14), repeat=6) if t[0] != "0" and t.count("0") == 1 and sum(val(c) > 8 for c in t) >= 3),
             code=[num_code(D(14), 6, 's.count("0") == 1 and sum(int(c, 14) > 8 for c in s) >= 3'),
                   num_alt(D(14), 6, 's.count("0") == 1 and sum(int(c, 14) > 8 for c in s) >= 3')]),
        N(D(13), 5, num_text(13, 5, "в записи которых ровно одна цифра 9 и не более двух цифр с числовым значением, превышающим 10."),
          's.count("9") == 1 and sum(int(c, 13) > 10 for c in s) <= 2', lambda s: s.count("9") == 1 and len([c for c in s if c in "BC"]) <= 2),
    ], pid=104))
    P_.append(P(2, [B2, B4], [
        KEEP(sum(1 for t in itertools.product("йцукен", repeat=5) if t[0] in "уе" and sum(c in "уе" for c in t) <= 2), alt=num_alt("йцукен", 5, 's[0] not in "йцкн" and s.count("у") + s.count("е") <= 2', lead_zero=True)),
        N("бгоря", 6, "Андрей составляет таблицу кодовых слов для передачи сообщений, каждому сообщению соответствует своё кодовое слово. "
          "В качестве кодовых слов Андрей использует 6-буквенные слова, в которых могут быть только буквы Б, Г, О, Р, Я, причём слово не должно "
          "заканчиваться гласной и должно содержать не менее двух гласных. Сколько различных кодовых слов может использовать Андрей?",
          's[-1] not in "оя" and s.count("о") + s.count("я") >= 2', lambda s: s[-1] not in VOWELS and sum(c in VOWELS for c in s) >= 2, lead_zero=True),
    ], pid=105))
    P_.append(P(2, [B3, V2], [
        KEEP(sum(1 for t in itertools.product(D(8), repeat=6) if t[0] != "0" and "6" in t and sum(int(c) > 5 for c in t) == 2 and all(int(c) % 2 == 0 for c in t)),
             code=[num_code(D(8), 6, '"6" in s and sum(int(c) > 5 for c in s) == 2 and sum(int(c) % 2 != 0 for c in s) == 0'),
                   num_alt(D(8), 6, '"6" in s and sum(int(c) > 5 for c in s) == 2 and sum(int(c) % 2 != 0 for c in s) == 0')]),
        N(D(9), 5, "Сколько существует пятизначных чисел, девятеричная запись которых содержит хотя бы одну цифру 3 и ровно три цифры с числовым значением, меньшим 4, а также не содержит ни одной цифры 8?",
          '"3" in s and sum(int(c) < 4 for c in s) == 3 and "8" not in s', lambda s: s.count("3") >= 1 and len([c for c in s if c in "0123"]) == 3 and "8" not in s),
    ], pid=106, control=True))
    P_.append(P(2, [V1, V2, B5], [
        KEEP(sum(1 for t in itertools.product(D(16), repeat=5) if t[0] != "0" and sum(val(c) > 8 for c in t) >= 3 and adjacent_ok(t, lambda x, y: x == y)),
             code=[num_code(D(16), 5, 'sum(int(c, 16) > 8 for c in s) >= 3 and s[0] != s[1] and s[1] != s[2] and s[2] != s[3] and s[3] != s[4]'),
                   num_alt(D(16), 5, 'sum(int(c, 16) > 8 for c in s) >= 3 and s[0] != s[1] and s[1] != s[2] and s[2] != s[3] and s[3] != s[4]')],
             text="Определите количество 16-ричных пятизначных чисел, в записи которых не менее трёх цифр с числовым значением, превышающим 8, и никакие две цифры, стоящие рядом, не равны друг другу."),
        N(D(12), 5, num_text(12, 5, "в записи которых ровно две цифры с числовым значением, превышающим 7, и никакие две одинаковые цифры не стоят рядом."),
          'sum(int(c, 12) > 7 for c in s) == 2 and s[0] != s[1] and s[1] != s[2] and s[2] != s[3] and s[3] != s[4]',
          lambda s: len([c for c in s if c in "89AB"]) == 2 and adjacent_ok(s, lambda x, y: x == y)),
    ], pid=107, control=True))
    P_.append(P(2, [B2, B4], [
        KEEP(sum(1 for t in itertools.product("фываолдж", repeat=7)
                 if ((t[0] in "ыао") != (t[-1] in "ыао")) and sum(c in "ыао" for c in t) >= 3),
             alt=num_alt("фываолдж", 7, '(s[0] in "ыао" and s[-1] in "фвлдж" or s[0] in "фвлдж" and s[-1] in "ыао") and s.count("ы") + s.count("а") + s.count("о") >= 3', lead_zero=True),
             text="Сергей составляет таблицу кодовых слов для передачи сообщений, каждому сообщению соответствует своё кодовое слово. "
                  "В качестве кодовых слов Сергей использует 7-буквенные слова, в которых могут быть только буквы Ф, Ы, В, А, О, Л, Д, Ж, "
                  "причём слово должно на одном конце иметь согласную букву, а на другом гласную, и должно содержать не менее трёх гласных букв. "
                  "Сколько различных кодовых слов может использовать Сергей?"),
        N("лунаит", 6, "Ольга составляет таблицу кодовых слов для передачи сообщений, каждому сообщению соответствует своё кодовое слово. "
          "В качестве кодовых слов Ольга использует 6-буквенные слова, в которых могут быть только буквы Л, У, Н, А, И, Т, причём слово должно "
          "начинаться и заканчиваться согласной и содержать ровно две гласные. Сколько различных кодовых слов может использовать Ольга?",
          's[0] in "лнт" and s[-1] in "лнт" and s.count("у") + s.count("а") + s.count("и") == 2',
          lambda s: s[0] not in VOWELS and s[5] not in VOWELS and sum(c in VOWELS for c in s) == 2, lead_zero=True),
    ], pid=108, control=True))

    # ---------- уровень 3 ----------
    P_.append(P(3, [B6, V1, V2, B4], [
        N(D(12), 6, num_text(12, 6, "в записи которых ровно одна цифра B и чётных цифр столько же, сколько нечётных."),
          's.count("B") == 1 and sum(int(c, 12) % 2 == 0 for c in s) == sum(int(c, 12) % 2 != 0 for c in s)',
          lambda s: s.count("B") == 1 and len([c for c in s if c in "02468A"]) == 3),
        N(D(8), 5, num_text(8, 5, "в записи которых цифр, больших 4, столько же, сколько цифр, меньших 3, и есть хотя бы одна цифра 7."),
          'sum(int(c) > 4 for c in s) == sum(int(c) < 3 for c in s) and "7" in s',
          lambda s: len([c for c in s if c in "567"]) == len([c for c in s if c in "012"]) and "7" in s),
    ], pid=94))
    P_.append(P(3, [B7, B2], [
        N(D(14), 5, num_text(14, 5, "в записи которых ровно две различные цифры и которые оканчиваются цифрой 0 или 3."),
          'len(set(s)) == 2 and s[-1] in "03"', lambda s: len(dict.fromkeys(s)) == 2 and s[4] in {"0", "3"}),
        N(D(7), 6, num_text(7, 6, "в записи которых ровно три различные цифры и нет цифры 0."),
          'len(set(s)) == 3 and "0" not in s', lambda s: len(dict.fromkeys(s)) == 3 and s.find("0") < 0),
    ]))
    P_.append(P(3, [B7, B5], [
        N(D(8), 6, "Сколько существует восьмеричных шестизначных чисел, в которых все цифры различны и никакие две чётные или две нечётные цифры не стоят рядом?",
          'len(set(s)) == 6 and int(s[0]) % 2 != int(s[1]) % 2 and int(s[1]) % 2 != int(s[2]) % 2 and int(s[2]) % 2 != int(s[3]) % 2 '
          'and int(s[3]) % 2 != int(s[4]) % 2 and int(s[4]) % 2 != int(s[5]) % 2',
          lambda s: len(dict.fromkeys(s)) == 6 and adjacent_ok(s, lambda x, y: int(x) % 2 == int(y) % 2)),
        N(D(9), 5, "Сколько существует девятеричных пятизначных чисел, в которых все цифры различны и которые не начинаются с нечётной цифры?",
          'len(set(s)) == 5 and int(s[0]) % 2 == 0', lambda s: len(dict.fromkeys(s)) == 5 and s[0] in "2468"),
    ]))
    perm_rule = lambda word: (lambda s: sorted(s) == sorted(word))
    P_.append(P(3, [B8, B5], [
        N("".join(sorted(set("просто"))), 6, "Петя составляет слова, переставляя буквы слова ПРОСТО. Сколько различных слов может составить Петя, если две одинаковые буквы не должны стоять рядом?",
          'sorted(s) == sorted("просто") and s[0] != s[1] and s[1] != s[2] and s[2] != s[3] and s[3] != s[4] and s[4] != s[5]',
          lambda s: perm_rule("просто")(s) and adjacent_ok(s, lambda x, y: x == y), lead_zero=True),
        N("".join(sorted(set("макака"))), 6, "Маша составляет слова, переставляя буквы слова МАКАКА. Сколько различных слов может составить Маша, если две буквы А не должны стоять рядом?",
          'sorted(s) == sorted("макака") and "аа" not in s', lambda s: perm_rule("макака")(s) and adjacent_ok(s, lambda x, y: x == y == "а"), lead_zero=True),
    ]))
    P_.append(P(3, [B9, V1], [
        N(D(16), 4, num_text(16, 4, "в записи которых цифры следуют слева направо в строго убывающем порядке."),
          's[0] > s[1] and s[1] > s[2] and s[2] > s[3]', lambda s: all(val(x) > val(y) for x, y in zip(s, s[1:]))),
        N(D(12), 5, num_text(12, 5, "в записи которых цифры следуют слева направо в неубывающем порядке."),
          's[0] <= s[1] and s[1] <= s[2] and s[2] <= s[3] and s[3] <= s[4]', lambda s: all(val(x) <= val(y) for x, y in zip(s, s[1:]))),
    ]))
    P_.append(P(3, [V3, B7], [
        N(D(7), 5, num_text(7, 5, "которые делятся на 4 и в записи которых все цифры различны."),
          'int(s, 7) % 4 == 0 and len(set(s)) == 5', lambda s: sum(int(c) * 7 ** i for i, c in enumerate(reversed(s))) % 4 == 0 and len(dict.fromkeys(s)) == 5),
        N(D(5), 6, num_text(5, 6, "которые делятся на 3 и в записи которых нет цифры 0."),
          'int(s, 5) % 3 == 0 and "0" not in s', lambda s: sum(int(c) * 5 ** i for i, c in enumerate(reversed(s))) % 3 == 0 and s.find("0") < 0),
    ]))
    P_.append(P(3, [V4, B4], [
        N(D(7), 5, num_text(7, 5, "в записи которых только одна цифра 6 и сумма чётных цифр меньше суммы нечётных цифр."),
          's.count("6") == 1 and sum(int(c) for c in s if int(c) % 2 == 0) < sum(int(c) for c in s if int(c) % 2 != 0)',
          lambda s: s.count("6") == 1 and sum(int(c) for c in s if c in "0246") < sum(int(c) for c in s if c in "135")),
        N(D(9), 6, num_text(9, 6, "сумма цифр которых равна 20 и в записи которых ровно две цифры 8."),
          'sum(int(c) for c in s) == 20 and s.count("8") == 2', lambda s: sum(map(int, s)) == 20 and s.count("8") == 2),
    ]))
    P_.append(P(3, [B9, V4], [
        N(D(9), 6, num_text(9, 6, "в записи которых цифры следуют слева направо в неубывающем порядке, а сумма цифр делится на 5."),
          's[0] <= s[1] and s[1] <= s[2] and s[2] <= s[3] and s[3] <= s[4] and s[4] <= s[5] and sum(int(c) for c in s) % 5 == 0',
          lambda s: list(s) == sorted(s) and sum(map(int, s)) % 5 == 0),
        N(D(8), 5, num_text(8, 5, "в записи которых цифры следуют слева направо в невозрастающем порядке, а сумма цифр чётна."),
          's[0] >= s[1] and s[1] >= s[2] and s[2] >= s[3] and s[3] >= s[4] and sum(int(c) for c in s) % 2 == 0',
          lambda s: list(s) == sorted(s, reverse=True) and sum(map(int, s)) % 2 == 0),
    ]))
    P_.append(P(3, [V3, B7, V1], [
        N(D(16), 5, num_text(16, 5, "которые делятся на 5 и в записи которых ровно три различные цифры."),
          'int(s, 16) % 5 == 0 and len(set(s)) == 3', lambda s: int(s, 16) % 5 == 0 and len(dict.fromkeys(s)) == 3),
        N(D(12), 5, num_text(12, 5, "которые делятся на 7 и в записи которых все цифры различны."),
          'int(s, 12) % 7 == 0 and len(set(s)) == 5', lambda s: int(s, 12) % 7 == 0 and len(dict.fromkeys(s)) == 5),
    ], control=True))
    P_.append(P(3, [B8, B5, B2], [
        N("".join(sorted(set("канкан"))), 6, "Коля составляет коды, переставляя буквы слова КАНКАН. Сколько различных кодов может составить Коля, если две одинаковые буквы не должны стоять рядом и код не может начинаться с гласной?",
          'sorted(s) == sorted("канкан") and s[0] != s[1] and s[1] != s[2] and s[2] != s[3] and s[3] != s[4] and s[4] != s[5] and s[0] != "а"',
          lambda s: perm_rule("канкан")(s) and adjacent_ok(s, lambda x, y: x == y) and s[0] not in VOWELS, lead_zero=True),
        N("".join(sorted(set("ворота"))), 6, "Артур составляет коды, переставляя буквы слова ВОРОТА. Сколько различных кодов может составить Артур, если две гласные не должны стоять рядом и код не может начинаться с гласной?",
          'sorted(s) == sorted("ворота") and s[0] not in "ао" and "оо" not in s and "оа" not in s and "ао" not in s',
          lambda s: perm_rule("ворота")(s) and adjacent_ok(s, lambda x, y: x in VOWELS and y in VOWELS) and s[0] not in VOWELS, lead_zero=True),
    ], control=True))
    return P_


STRUCTURE = {
    "a": {"Базовая теория": [TA1, TA2], "Что нужно в ответе": [A1, A2, A3, A4, A5, A6],
          "Проверка слова": [C1, C2, C3, C4, C5, C6, C7, C8, C9]},
    "b": {"Базовая теория": [TB1, TB2], "Проверка записи": [B1, B2, B3, B4, B5, B6, B7, B8, B9],
          "Значения цифр": [V1, V2, V3, V4]},
}

if __name__ == "__main__":
    spec = {"a": {"id": 73, "title": "Номер слова в списке", "problems": var_a(), "structure": STRUCTURE["a"]},
            "b": {"id": 91, "title": "Количество чисел и слов", "problems": var_b(), "structure": STRUCTURE["b"]}}
    for key, var in spec.items():
        print("=== вариация", key)
        for p in var["problems"]:
            print(f"  ур.{p['level']}{' К' if p['control'] else '  '} p{p['pid'] or 'NEW'}: "
                  + " | ".join(str(a["answer"][0]) for a in p["attempts"]))
    out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/task08-spec.json"
    with open(out, "w", encoding="utf-8") as f:
        json.dump(spec, f, ensure_ascii=False)
    print("SPEC →", out)
