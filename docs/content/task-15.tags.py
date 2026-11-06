# Правила тегов задания 15 для tools/content/kompege_survey.py tags (и для разметки задач сайта).
# Метод решения: функция f с выражением, перебор A и all() по x (и y) — одинаково везде.
# Теги — то, что меняется вокруг шаблона: вид условий (как записать их в f), что ищем
# (направление перебора, ==0 вместо ==1), на каких x и y и в каком диапазоне перебирать.


def _t(t):
    return t["plain"].replace("\\", " ")


def _segments(t):
    return re.search(r"отрез", t["plain"], re.I) is not None


def _sets(t):
    return re.search(r"множеств", t["plain"], re.I) is not None and re.search(r"\{", t["plain"]) is not None


def _segment_task(t):
    return (_segments(t) and re.search(r"длин|отрезок A таков|A = \[\d+[;,] ?E\]", _t(t), re.I) is not None) or _sets(t)


def _number_task(t):
    return not _segment_task(t)


def _answer(t):
    try:
        return int(str(t.get("key", "")).strip())
    except ValueError:
        return None


def _two_vars(t):
    return re.search(r"\by\b|\bу\b", _t(t)) is not None


def _test(t):
    return t["plain"].startswith("Тест")


TAGS = {
    "Разбор на числовой прямой": _test,
    # --- вариация «Найти число А» ---
    "Неравенства": lambda t: _number_task(t) and not re.search(r"ДЕЛ|&|МИН|МАКС|mod|отрез|≠|neq", _t(t))
        and re.search(r"[<>≤≥]|leq|geq", _t(t)) is not None,
    "Условие-уравнение (≠)": lambda t: _number_task(t) and re.search(r"≠|neq", _t(t)) is not None,
    "Произведение x·y": lambda t: _number_task(t) and re.search(r"\bxy\b|x ?· ?y|x ?\* ?y|cdot y|xу", _t(t)) is not None,
    "ДЕЛ": lambda t: _number_task(t) and "ДЕЛ" in t["plain"] and not _segments(t),
    "ДЕЛ и отрезок": lambda t: _number_task(t) and "ДЕЛ" in t["plain"] and _segments(t),
    "Поразрядная конъюнкция": lambda t: _number_task(t) and re.search(r"поразрядн", t["plain"], re.I) is not None,
    "МИН и МАКС": lambda t: _number_task(t) and re.search(r"МИН|МАКС", t["plain"]) is not None,
    "Остаток mod": lambda t: _number_task(t) and re.search(r"\bmod\b", t["plain"]) is not None,
    "Наибольшее A": lambda t: _number_task(t) and re.search(r"наибольш|максимальн", t["plain"], re.I) is not None,
    "Тождественно ложно (число)": lambda t: _number_task(t) and re.search(r"ложн", t["plain"], re.I) is not None,
    "Две переменные": lambda t: _number_task(t) and _two_vars(t),
    "x и y с нуля": lambda t: _number_task(t) and re.search(r"неотрицательн\w*( целы?\w*)?( значени\w+)?( переменн\w+)? [xyху]\b", t["plain"], re.I) is not None,
    "Большой диапазон перебора": lambda t: _number_task(t) and (_answer(t) or 0) >= 300,
    # --- вариация «Найти отрезок А» ---
    "Наименьшая длина": lambda t: _segment_task(t) and not _sets(t) and re.search(r"наименьш\w* (возможн\w* )?длин|минимальн\w* (допустим\w* )?длин", t["plain"], re.I) is not None,
    "Наибольшая длина": lambda t: _segment_task(t) and re.search(r"наибольш\w* (возможн\w* )?длин|максимальн\w* длин", t["plain"], re.I) is not None,
    "Конец отрезка": lambda t: _segment_task(t) and re.search(r"A = \[\d+[;,] ?E\]", t["plain"]) is not None,
    "Тождественно ложно (отрезок)": lambda t: _segment_task(t) and re.search(r"ложн", t["plain"], re.I) is not None,
    "Три отрезка и больше": lambda t: _segment_task(t) and re.search(r"три отрезка|четыре отрезка", t["plain"], re.I) is not None,
    "Равносильность ≡": lambda t: _segment_task(t) and re.search(r"≡|≢|equiv", t["plain"]) is not None,
    "Ненулевой отрезок": lambda t: _segment_task(t) and re.search(r"ненулев", t["plain"], re.I) is not None,
    "Множества: количество": lambda t: _sets(t) and re.search(r"количеств", t["plain"], re.I) is not None,
    "Множества: сумма": lambda t: _sets(t) and re.search(r"сумм", t["plain"], re.I) is not None,
}

STRUCTURE = {
    "Найти число А": {
        "Без программы": ["Разбор на числовой прямой"],
        "Вид условия": ["Неравенства", "Условие-уравнение (≠)", "Произведение x·y", "ДЕЛ", "ДЕЛ и отрезок",
                        "Поразрядная конъюнкция", "МИН и МАКС", "Остаток mod"],
        "Что найти": ["Наибольшее A", "Тождественно ложно (число)"],
        "Где перебирать": ["Две переменные", "x и y с нуля", "Большой диапазон перебора"],
    },
    "Найти отрезок А": {
        "Без программы": ["Разбор на числовой прямой"],
        "Что найти": ["Наименьшая длина", "Наибольшая длина", "Конец отрезка", "Тождественно ложно (отрезок)", "Ненулевой отрезок"],
        "Вид выражения": ["Три отрезка и больше", "Равносильность ≡"],
        "Множества": ["Множества: количество", "Множества: сумма"],
    },
}
