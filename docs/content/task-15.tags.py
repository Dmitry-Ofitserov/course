# Правила условий задания 15 для tools/content/kompege_survey.py tags (структура 13.11.2026, по правилам задания 8).
# Метод а: def f(x[, y]), перебор a, all(f(...) for x in range(...)) — одинаково везде.
# Метод б: в f строки P = p1 <= x <= p2 ..., A = a1 <= x <= a2; точки X = концы ± 0.1; перебор a1, a2 по X.
# Условия — то, что ученик дописывает к шаблону: что стоит в f и что спрашивают.


def _t(t):
    return t["plain"].replace("\\", " ")


def _sets(t):
    p = t["plain"]
    return (re.search(r"множеств", p, re.I) is not None and re.search(r"\{", p) is not None) \
        or re.search(r"битовых цепоч|делителей числа", p, re.I) is not None


def _segment_task(t):
    p = _t(t)
    return _sets(t) or (re.search(r"отрез|промежут", p, re.I) is not None
                        and re.search(r"длин|отрезок A таков|отрезков A|= \[\d+[;,] ?E\]", p, re.I) is not None)


def _num(t):
    return not _segment_task(t)


def _seg(t):
    return _segment_task(t) and not _sets(t)


def _answer(t):
    try:
        return int(str(t.get("key", "")).strip())
    except ValueError:
        return None


def _y(t):
    return re.search(r"\by\b|\bу\b", _t(t)) is not None


def _z(t):
    return re.search(r"\bz\b", _t(t)) is not None


OWN_FUNCS = r"МИН|МАКС|MAKC|\bmod\b|ТРЕУГ|\bОД\(|ПОЗ\(|ПЛОЩ|БОЛЬ\(|СУММБОЛ|ПОДАРКИ|\bdiv\b|ЦИФ\(|DIG\(|НОД\(|УГОЛ\("

TAGS = {
    # --- вариация а «Найти число A» ---
    "а · Ручной подбор A": lambda t: False,
    "а · Неравенства": lambda t: _num(t) and re.search(r"ДЕЛ|&|поразрядн|" + OWN_FUNCS, t["plain"], re.I) is None
        and re.search(r"[<>≤≥⩽⩾≠]|leq|geq|neq", _t(t)) is not None,
    "а · ДЕЛ": lambda t: _num(t) and "ДЕЛ" in t["plain"],
    "а · Отрезок B (x ∈ B)": lambda t: _num(t) and re.search(r"∈|in B|in В|отрез", _t(t)) is not None,
    "а · Поразрядная конъюнкция (&)": lambda t: _num(t) and re.search(r"поразрядн|&", t["plain"], re.I) is not None,
    "а · Своя функция": lambda t: _num(t) and re.search(OWN_FUNCS, t["plain"]) is not None,
    "а · Одна переменная: x": lambda t: _num(t) and not _y(t),
    "а · Две переменные: x и y": lambda t: _num(t) and _y(t) and not _z(t),
    # Только реальные задачи, где начало с 0 вместо 1 (или наоборот) меняет ответ — проверено решением всех 37.
    "а · Перебор с 0 или с 1": lambda t: t["taskId"] in {3221, 4595, 4675, 7265, 23374, 6047},
    "а · Три переменные": lambda t: _num(t) and _z(t),
    "а · Мин / макс A": lambda t: _num(t) and re.search(r"наименьш|наибольш|минимальн|максимальн", t["plain"], re.I) is not None
        and re.search(r"сколько|количеств", t["plain"], re.I) is None,
    "а · Тождественно ложно": lambda t: _num(t) and re.search(r"ложн", t["plain"], re.I) is not None,
    "а · Количество A": lambda t: _num(t) and re.search(r"сколько|количеств", t["plain"], re.I) is not None,
    # Проверено решением: наибольшее A > 1000, перебор возможен (13–14.11.2026).
    "а · Наибольшее A больше 1000": lambda t: t["taskId"] in {4265, 11607, 20577, 28702, 28703},
    "а · Хотя бы при одном x": lambda t: t["taskId"] in {13082, 8473},
    # --- вариация б «Найти отрезок A» ---
    "б · Ручной подбор A": lambda t: False,
    "б · Два отрезка": lambda t: _seg(t) and re.search(r"три отрезка|четыре отрезка", t["plain"], re.I) is None,
    "б · Три отрезка и больше": lambda t: _seg(t) and re.search(r"три отрезка|четыре отрезка", t["plain"], re.I) is not None,
    "б · Неравенства с x": lambda t: t["taskId"] in {498, 19980},
    "б · ДЕЛ и отрезки": lambda t: _seg(t) and "ДЕЛ" in t["plain"],
    "б · Наименьшая длина": lambda t: _seg(t) and re.search(r"(наименьш|минимальн)\w* (возможн\w* |допустим\w* )?длин", t["plain"], re.I) is not None,
    "б · Наибольшая длина": lambda t: _seg(t) and re.search(r"(наибольш|максимальн)\w* (возможн\w* )?длин", t["plain"], re.I) is not None,
    "б · Тождественно ложно": lambda t: _segment_task(t) and re.search(r"ложн", t["plain"], re.I) is not None,
    "б · Не длина отрезка": lambda t: _seg(t) and re.search(r"= \[\d+[;,] ?E\]|количество целых чисел|сколько отрезков", t["plain"], re.I) is not None,
    }
