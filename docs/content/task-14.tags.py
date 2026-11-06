# Правила тегов задания 14 для tools/content/kompege_survey.py tags (и для разметки задач сайта).
# Метод решения: функция перевода числа в систему (список цифр) или int(s, base) — одинаково везде.
# Теги — что меняется вокруг: что считать в полученной записи, основание (цифры > 9, > 36),
# перебор x (направление, экстремум, x в показателе), неизвестная цифра в операндах.


def _t(t):
    return t["plain"].replace("\\", " ")


def _unknown_digit(t):
    return re.search(r"неизвестн\w* цифр", t["plain"], re.I) is not None


def _from_decimal(t):
    return not _unknown_digit(t) and not _theory(t) and re.search(r"записали|запис\w+ в\b|систем\w* счисления с основанием|-ричн|ичной", t["plain"], re.I) is not None


def _bases(t):
    found = [int(b) for b in re.findall(r"основани\w* (\d+)", t["plain"])]
    found += [int(b) for b in re.findall(r"(\d+)-ричн", t["plain"])]
    found += [int(b) for b in re.findall(r"_\{(\d+)\}", t["plain"])]
    words = {"двоичн": 2, "троичн": 3, "четверичн": 4, "пятерич": 5, "шестерич": 6, "семерич": 7, "восьмерич": 8, "девятерич": 9,
             "шестнадцатерич": 16}
    found += [v for k, v in words.items() if k in t["plain"].lower()]
    return found


def _theory(t):
    return t["plain"].startswith("Тест") or re.search(r"во сколько раз", t["plain"], re.I) is not None


def _manual(t):
    return not _theory(t) and not re.search(r"выражени", t["plain"], re.I)


TAGS = {
    "Как устроена запись числа": _theory,
    # --- вариация «Перевод из десятичной системы» ---
    "Перевод вручную": lambda t: _manual(t) and not re.search(r"в десятичную", t["plain"], re.I),
    "Количество цифры": lambda t: _from_decimal(t) and not _theory(t)
        and re.search(r"количеств\w* цифр «?\d|сколько (цифр «?\d|единиц|двоек|троек|четв[её]рок|пят[её]рок|шест[её]рок|сем[её]рок)|количеств\w* цифр \d и|количество (единиц|троек)|\d+ (единиц|двоек|троек|четв[её]рок|пят[её]рок|шест[её]рок|сем[её]рок)\b", t["plain"], re.I) is not None,
    "Количество нулей": lambda t: _from_decimal(t) and re.search(r"нул(ей|я)", t["plain"], re.I) is not None,
    "Сумма цифр": lambda t: _from_decimal(t) and re.search(r"сумм\w* (всех )?цифр|сумм\w* разрядов", t["plain"], re.I) is not None,
    "Различные цифры": lambda t: _from_decimal(t) and re.search(r"различн\w* (чётн\w* |четн\w* )?цифр", t["plain"], re.I) is not None,
    "Цифры по условию": lambda t: _from_decimal(t) and re.search(r"(чётн|четн|нечётн|нечетн)\w* (числов\w* значени\w*|цифр)|числовым значением|цифр с нечетным|чётных цифр|четных цифр", t["plain"], re.I) is not None,
    "Самая частая цифра": lambda t: _from_decimal(t) and re.search(r"чаще всего", t["plain"], re.I) is not None,
    "Цифры больше 9": lambda t: _from_decimal(t) and any(b > 10 for b in _bases(t)),
    "Перебор x": lambda t: _from_decimal(t) and re.search(r"значени\w* x|значени\w* х", _t(t), re.I) is not None,
    "Наибольшее x": lambda t: _from_decimal(t) and re.search(r"наибольш\w* значени\w* [xх]", t["plain"], re.I) is not None,
    "Максимум или минимум по x": lambda t: _from_decimal(t) and re.search(r"(максимальн|минимальн|наименьшее количество|наибольшее количество)", t["plain"], re.I) is not None
        and re.search(r"значени\w* [xх]|[xх] -|[xх] –", _t(t)) is not None,
    "x в показателе степени": lambda t: _from_decimal(t) and (re.search(r"\^\{?[xх]\}", _t(t)) is not None
        or re.search(r"выражения положительно|получилось положительное", t["plain"], re.I) is not None),
    # --- вариация «Перевод в десятичную систему» ---
    "Перевод в десятичную": lambda t: _manual(t) and re.search(r"в десятичную", t["plain"], re.I) is not None,
    "Выражение из операндов": lambda t: not _unknown_digit(t) and re.search(r"операнд", t["plain"], re.I) is not None,
    "Неизвестная цифра x": _unknown_digit,
    "Наибольшая цифра x": lambda t: _unknown_digit(t) and re.search(r"наибольш\w* значени", t["plain"], re.I) is not None,
    "x несколько раз в числе": lambda t: _unknown_digit(t) and re.search(r"[xх]\w*[xх]|[xх] ?\d+ ?[xх]", re.sub(r"значени\w*|алфавит\w*|частн\w*|выражени\w*|ичной|кратн\w*", "", _t(t))) is not None,
    "Основание больше 36": lambda t: _unknown_digit(t) and any(b > 36 for b in _bases(t)),
    "Разные основания": lambda t: _unknown_digit(t) and len(set(b for b in _bases(t) if b > 1)) > 1,
}

STRUCTURE = {
    "Перевод из десятичной системы": {
        "Основы": ["Как устроена запись числа", "Перевод вручную"],
        "Что посчитать в записи": ["Количество цифры", "Количество нулей", "Сумма цифр", "Различные цифры", "Цифры по условию", "Самая частая цифра"],
        "Основание больше 10": ["Цифры больше 9"],
        "Перебор x": ["Перебор x", "Наибольшее x", "Максимум или минимум по x", "x в показателе степени"],
    },
    "Перевод в десятичную систему": {
        "Основы": ["Как устроена запись числа", "Перевод в десятичную", "Выражение из операндов"],
        "Неизвестная цифра": ["Неизвестная цифра x", "Наибольшая цифра x", "x несколько раз в числе", "Основание больше 36", "Разные основания"],
    },
}
