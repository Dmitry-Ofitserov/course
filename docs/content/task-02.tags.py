# Правила тегов задания 2 для tools/content/kompege_survey.py tags.
# Метод решения: программа перебирает наборы и печатает строки с нужным F (одинаково везде),
# затем вручную сопоставляются строки и столбцы фрагмента с выводом. Теги — трудности этого сопоставления.
# Выражение и таблица разбираются из условия; приоритет операций ЕГЭ: ¬, ∧, ∨, →, ≡.
from itertools import permutations, product

OPS = [
    (r"\\neg|\\lnot|¬", "¬"), (r"\\land|\\wedge|∧|˄", "∧"), (r"\\lor|\\vee|∨|˅", "∨"),
    (r"\\rightarrow|\\to|→", "→"), (r"\\equiv|≡", "≡"),
]
LEVEL = ["≡", "→", "∨", "∧"]
VAR = r"[A-Za-zА-Я](?:_?\d)?(?![A-Za-zА-Яа-я])"


def _norm(s):
    s = s.replace("\\(", " ").replace("\\)", " ")
    for pattern, sym in OPS:
        s = re.sub(pattern, sym, s)
    return s.replace("\\left", "").replace("\\right", "").replace("\\", " ")


def _expression(t):
    if "_e" in t:
        return t["_e"]
    text = _norm(t["plain"].split("Пример")[0])
    text = re.sub(r"[А-Я](?=[а-я])", "#", text)
    best = None
    for m in re.finditer(r"[ \tA-Za-zА-Я_\d()¬∧∨→≡=]+", text):
        span = m.group(0)
        if not re.search("[∧∨→≡]", span):
            continue
        span = re.sub(r"^.*=", "", span) if "=" in span else span
        span = re.sub(r"^\s*[A-Za-z]\s*$", "", span)
        if best is None or len(span) > len(best):
            best = span
    tree = None
    if best:
        try:
            tree = _Parser(best).parse()
        except Exception:
            tree = None
    t["_e"] = tree
    return tree


class _Parser:
    def __init__(self, s):
        self.toks = re.findall(VAR + r"|[()¬∧∨→≡]", s)
        self.i = 0

    def parse(self):
        node = self.level(0)
        if self.i != len(self.toks):
            raise ValueError("лишнее")
        return node

    def peek(self):
        return self.toks[self.i] if self.i < len(self.toks) else None

    def level(self, k):
        if k == len(LEVEL):
            return self.unary()
        op = LEVEL[k]
        items = [self.level(k + 1)]
        while self.peek() == op:
            self.i += 1
            items.append(self.level(k + 1))
        if len(items) == 1:
            return items[0]
        mixed = any(c["kind"] == "bin" and not c["paren"] for c in items)
        if op in "→≡" and len(items) > 2:
            mixed = True
        node = {"kind": "bin", "op": op, "items": items, "paren": False, "prec": mixed}
        return node

    def unary(self):
        tok = self.peek()
        if tok == "¬":
            self.i += 1
            return {"kind": "not", "item": self.unary(), "paren": False, "prec": False}
        if tok == "(":
            self.i += 1
            node = self.level(0)
            if self.peek() != ")":
                raise ValueError("скобка")
            self.i += 1
            node = dict(node)
            node["paren"] = True
            return node
        if tok and re.fullmatch(VAR, tok):
            self.i += 1
            return {"kind": "var", "name": tok, "paren": False, "prec": False}
        raise ValueError(tok)


def _eval(n, env):
    if n["kind"] == "var":
        return env[n["name"]]
    if n["kind"] == "not":
        return 1 - _eval(n["item"], env)
    vals = [_eval(c, env) for c in n["items"]]
    op = n["op"]
    if op == "∧":
        return int(all(vals))
    if op == "∨":
        return int(any(vals))
    acc = vals[0]
    for v in vals[1:]:
        acc = int((not acc) or v) if op == "→" else int(acc == v)
    return acc


def _walk(n):
    yield n
    for c in n.get("items", []) + ([n["item"]] if "item" in n else []):
        yield from _walk(c)


def _vars(n):
    return sorted({x["name"] for x in _walk(n) if x["kind"] == "var"})


def _table(t):
    if "_t" in t:
        return t["_t"]
    rows = []
    for line in t["plain"].split("Пример")[0].split("\n"):
        if line.startswith("|"):
            rows.append([c.strip() for c in line.strip().strip("|").split("|")])
        elif rows:
            break
    t["_t"] = rows
    return rows


def _body(t):
    rows = _table(t)
    if len(rows) < 2:
        return []
    return [r for r in rows[1:] if all(c in ("", "0", "1") for c in r)]


def _fvals(t):
    return {r[-1] for r in _body(t) if r and r[-1] in ("0", "1")}


def _standard(t):
    return (
        _expression(t) is not None
        and len(_body(t)) >= 1
        and re.fullmatch(r"[A-Za-zА-Я]+", str(t.get("key") or "")) is not None
        and not re.search(r"двух функц|две логические|трех таблиц|трёх таблиц|p_\d|пропущен|пропуска", t["plain"], re.I)
    )


def _solutions(t):
    """Перестановки переменных, совместимые с фрагментом (строки различны, F совпадает)."""
    if "_s" in t:
        return t["_s"]
    result = None
    e = _expression(t)
    body = _body(t)
    if _standard(t) and body:
        names = _names(t)
        width = len(body[0]) - 1
        if len(names) == width and all(len(r) == width + 1 for r in body) and len(names) <= 5:
            result = []
            every = re.search(r"все наборы", t["plain"])
            for perm in permutations(names):
                if _fits(e, perm, body, every):
                    result.append("".join(perm))
    t["_s"] = result
    return result


def _fits(e, perm, body, every):
    options = []
    for r in body:
        cells = r[:-1]
        f = int(r[-1])
        blanks = [i for i, c in enumerate(cells) if c == ""]
        fills = []
        for bits in product((0, 1), repeat=len(blanks)):
            vals = [int(c) if c else 0 for c in cells]
            for i, b in zip(blanks, bits):
                vals[i] = b
            if _eval(e, dict(zip(perm, vals))) == f:
                fills.append(tuple(vals))
        if not fills:
            return False
        options.append(fills)
    for combo in product(*options):
        if len(set(combo)) != len(combo):
            continue
        if every:
            f = int(body[0][-1])
            total = sum(1 for vals in product((0, 1), repeat=len(perm)) if _eval(e, dict(zip(perm, vals))) == f)
            if total != len(combo):
                continue
        return True
    return False


def _names(t):
    names = _vars(_expression(t))
    key = str(t.get("key") or "")
    if set(names) < set(key) and len(set(key)) == len(key):
        names = sorted(key)
    return names


def _top(t):
    e = _expression(t)
    if e is None:
        return None
    return "¬" if e["kind"] == "not" else e.get("op")


def _lone_literal(t):
    e = _expression(t)
    if not e or e["kind"] != "bin" or e["op"] not in "∧∨":
        return False
    return any(c["kind"] == "var" or (c["kind"] == "not" and c["item"]["kind"] == "var") for c in e["items"])


def _splits(n, value):
    """Значение F сразу задаёт значения частей: ∨ = 0, ∧ = 1, → = 0 (¬ меняет значение)."""
    if n["kind"] == "not":
        return _splits(n["item"], 1 - value)
    if n["kind"] != "bin":
        return False
    return (n["op"], value) in (("∨", 0), ("∧", 1)) or (n["op"] == "→" and value == 0 and len(n["items"]) == 2)


def _forced(t):
    f = _fvals(t)
    return len(f) == 1 and _splits(_expression(t), int(next(iter(f))))


def _normal_form(t, outer, inner):
    e = _expression(t)
    if not e or e["kind"] != "bin" or e["op"] != outer or len(e["items"]) < 2:
        return False
    def literal(n):
        return n["kind"] == "var" or (n["kind"] == "not" and n["item"]["kind"] == "var")
    return all(c["kind"] == "bin" and c["op"] == inner and all(literal(x) for x in c["items"]) for c in e["items"])


def _blank_count(t):
    return sum(c == "" for r in _body(t) for c in r[:-1])


def _duplicate_rows(t):
    rows = [tuple(r) for r in _body(t)]
    return len(rows) != len(set(rows))



def _exam_format(t):
    """Формат реального ЕГЭ: 4 переменные, 3 строки, одно значение F."""
    return _standard(t) and len(_names(t)) == 4 and len(_body(t)) == 3 and len(_fvals(t)) == 1


def _output(t):
    if "_o" not in t:
        e, names, body = _expression(t), _names(t), _body(t)
        f = int(body[0][-1])
        t["_o"] = [v for v in product((0, 1), repeat=len(names)) if _eval(e, dict(zip(names, v))) == f]
    return t["_o"]


def _frag(t):
    return [[None if c == "" else int(c) for c in r[:-1]] for r in _body(t)]


def _sums(t):
    out = _output(t)
    return sorted(sum(o[v] for o in out) for v in range(len(out[0])))


def _alldiff(domains):
    changed = True
    while changed:
        changed = False
        for i, d in enumerate(domains):
            if len(d) == 1:
                x = next(iter(d))
                for j, d2 in enumerate(domains):
                    if j != i and x in d2:
                        d2.discard(x)
                        changed = True
        for x in set().union(*domains):
            holders = [i for i, d in enumerate(domains) if x in d]
            if len(holders) == 1 and len(domains[holders[0]]) > 1:
                domains[holders[0]].intersection_update({x})
                changed = True


def _stage(t):
    """Чем решается сопоставление вручную: 'столбцы' — подсчётом единиц в столбцах;
    'строки' — нужно ещё сопоставлять строки по заполненным клеткам; 'случаи' — без предположения не обойтись."""
    if "_st" in t:
        return t["_st"]
    out, frag = _output(t), _frag(t)
    n, m, K = len(out[0]), len(frag), len(out)
    colsum = [sum(o[v] for o in out) for v in range(n)]
    V = [{v for v in range(n)
          if sum(r[j] == 1 for r in frag) <= colsum[v] and sum(r[j] == 0 for r in frag) <= K - colsum[v]}
         for j in range(n)]
    R = [{o for o in range(K)
          if sum(c == 1 for c in frag[i]) <= sum(out[o]) and sum(c == 0 for c in frag[i]) <= n - sum(out[o])}
         for i in range(m)]
    cols = [set(d) for d in V]
    _alldiff(cols)
    if all(len(d) == 1 for d in cols):
        t["_st"] = "столбцы"
        return t["_st"]
    changed = True
    while changed:
        changed = False
        _alldiff(V)
        _alldiff(R)
        for i in range(m):
            for o in list(R[i]):
                if not all(any(frag[i][j] is None or frag[i][j] == out[o][v] for v in V[j]) for j in range(n)):
                    R[i].discard(o)
                    changed = True
        for j in range(n):
            for v in list(V[j]):
                if not all(any(frag[i][j] is None or frag[i][j] == out[o][v] for o in R[i]) for i in range(m)):
                    V[j].discard(v)
                    changed = True
    t["_st"] = "строки" if all(len(d) == 1 for d in V) else "случаи"
    return t["_st"]


def _fit(t):
    return _exam_format(t) and len(_output(t)) == 3



def _py_traps(t):
    """Где прямой перевод в Python (¬→not, ∧→and, ∨→or, →→<=, ≡→==, скобки условия) ломается.
    В Python <= и == связывают сильнее not/and/or, а a <= b <= c — цепочка сравнений."""
    if "_py" in t:
        return t["_py"]
    traps = set()
    e = _expression(t)
    for n in _walk(e) if e else []:
        if n["kind"] != "bin" or n["op"] not in "→≡":
            continue
        for i, c in enumerate(n["items"]):
            if c["paren"]:
                continue
            if c["kind"] == "not":
                traps.add("not слева" if i == 0 else "not справа")
            elif c["kind"] == "bin" and c["op"] in "∧∨":
                traps.add("and/or")
            elif c["kind"] == "bin" and c["op"] in "→≡":
                traps.add("цепочка")
        if len(n["items"]) > 2:
            traps.add("цепочка")
    t["_py"] = traps
    return traps


def _has(t, op):
    e = _expression(t)
    return bool(e) and any(n.get("op") == op for n in _walk(e))


def _inequality(t):
    e = _expression(t)
    return bool(e) and any(n["kind"] == "not" and n["item"].get("op") == "≡" for n in _walk(e))


def _row_sums_equal(t):
    out = _output(t)
    return len({sum(o) for o in out}) < len(out)


def _extra(t):
    return len(_output(t)) - len(_body(t))


TAGS = {
    # --- формат (реальный ЕГЭ — всегда первый) ---
    "Формат ЕГЭ: 4 переменные, 3 строки, одно F": _exam_format,
    "Не формат ЕГЭ (3 переменные / другое число строк / разные F)": lambda t: _standard(t) and not _exam_format(t),
    "Не порядок столбцов (другой вопрос)": lambda t: not _standard(t),
    # --- вывод программы ---
    "Вывод = фрагмент (3 строки)": lambda t: _exam_format(t) and len(_output(t)) == 3,
    "Вывод больше фрагмента (лишние строки)": lambda t: _exam_format(t) and len(_output(t)) > 3,
    # --- столбцы вывода ---
    "Два постоянных столбца (из нулей и из единиц)": lambda t: _fit(t) and _sums(t)[0] == 0 and _sums(t)[-1] == 3,
    "Один постоянный столбец": lambda t: _fit(t) and (_sums(t)[0] == 0) != (_sums(t)[-1] == 3),
    "Все столбцы различаются числом единиц": lambda t: _fit(t) and len(set(_sums(t))) == 4,
    "Два столбца с одинаковым числом единиц": lambda t: _fit(t) and len(set(_sums(t))) < 4,
    # --- как сопоставляется ---
    "Хватает подсчёта единиц в столбцах": lambda t: _fit(t) and _stage(t) == "столбцы",
    "Нужно сопоставлять строки": lambda t: _fit(t) and _stage(t) == "строки",
    "Нужен разбор случаев": lambda t: _fit(t) and _stage(t) == "случаи",
    # --- фрагмент ---
    "Во фрагменте 7 пропусков из 12": lambda t: _fit(t) and _blank_count(t) == 7,
    "Во фрагменте 4–5 пропусков": lambda t: _fit(t) and _blank_count(t) in (4, 5),
    "Во фрагменте полностью заполненный столбец": lambda t: _fit(t) and any(all(r[j] is not None for r in _frag(t)) for j in range(4)),
    "Во фрагменте полностью заполненная строка": lambda t: _fit(t) and any(all(c is not None for c in r) for r in _frag(t)),
    # --- перевод в Python ---
    "Есть →": lambda t: _exam_format(t) and _has(t, "→"),
    "Есть ≡": lambda t: _exam_format(t) and _has(t, "≡"),
    "Есть ¬(a ≡ b) (неравенство)": lambda t: _exam_format(t) and _inequality(t),
    "Скобки нужны только для not": lambda t: _exam_format(t) and _py_traps(t) and _py_traps(t) <= {"not слева", "not справа"},
    "  not слева от <= / == (тихая ошибка)": lambda t: _exam_format(t) and "not слева" in _py_traps(t),
    "  not справа от <= / == (SyntaxError)": lambda t: _exam_format(t) and "not справа" in _py_traps(t),
    "Скобки нужны не для not (and/or или цепочка)": lambda t: _exam_format(t) and bool(_py_traps(t) - {"not слева", "not справа"}),
    "  and/or внутри операнда → / ≡": lambda t: _exam_format(t) and "and/or" in _py_traps(t),
    "  цепочка → / ≡ (a <= b <= c)": lambda t: _exam_format(t) and "цепочка" in _py_traps(t),
    "Скобки не нужны": lambda t: _exam_format(t) and not _py_traps(t),
    # --- строки вывода ---
    "Одинаковое число единиц и в столбцах, и в строках": lambda t: _fit(t) and len(set(_sums(t))) < 4 and _row_sums_equal(t),
    "Одинаковое в столбцах, строки различаются": lambda t: _fit(t) and len(set(_sums(t))) < 4 and not _row_sums_equal(t),
    "Лишних строк 1": lambda t: _exam_format(t) and _extra(t) == 1,
    "Лишних строк 2": lambda t: _exam_format(t) and _extra(t) == 2,
    "Лишних строк 3+": lambda t: _exam_format(t) and _extra(t) >= 3,
    # --- проверка разбора ---
    "Ответ kompege подтверждён перебором": lambda t: _solutions(t) is not None and str(t.get("key")) in _solutions(t),
}
