import itertools
import random
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import esc, p, table, th, save, run_code

NOTE = ("Примечание. Условие Фано означает, что никакое кодовое слово не является началом другого кодового слова. "
        "Это обеспечивает возможность однозначной расшифровки закодированных сообщений.")
NOTE_REV = ("Примечание. Обратное условие Фано означает, что никакое кодовое слово не является окончанием другого "
            "кодового слова. Это тоже обеспечивает возможность однозначной расшифровки закодированных сообщений.")
ALPHA = "АБВГДЕЖЗИКЛМНОПРСТУ"


def strings(max_len):
    for n in range(1, max_len + 1):
        for b in itertools.product("01", repeat=n):
            yield "".join(b)


def compatible(w, used, rev=False):
    if rev:
        return all(not u.endswith(w) and not w.endswith(u) for u in used)
    return all(not u.startswith(w) and not w.startswith(u) for u in used)


def shortest(used, rev=False):
    for w in strings(10):
        if compatible(w, used, rev):
            return w


def shortest_by_trie(used, rev=False):
    codes = [u[::-1] for u in used] if rev else list(used)
    best = None
    for depth in range(1, 11):
        cands = []
        for node in ("".join(b) for b in itertools.product("01", repeat=depth)):
            prefix_blocked = any(node.startswith(c) for c in codes)
            inside = any(c.startswith(node) for c in codes)
            if not prefix_blocked and not inside:
                cands.append(node[::-1] if rev else node)
        if cands:
            best = min(cands, key=lambda s: int(s, 2))
            return best


def random_prefix_code(rng, count, max_len, rev=False):
    for _ in range(10000):
        codes = []
        pool = list(strings(max_len))
        rng.shuffle(pool)
        for w in pool:
            if len(codes) == count:
                break
            if compatible(w, codes, rev):
                codes.append(w)
        if len(codes) == count:
            return codes
    raise RuntimeError("no code")


def codes_line(pairs):
    return ", ".join(f"{a} – {c}" for a, c in pairs)


def code_table(pairs, missing, two_col=True, header=("Буква", "Кодовое слово")):
    rows = [(a, "" if a == missing else c) for a, c in pairs]
    if two_col and len(rows) > 5:
        half = (len(rows) + 1) // 2
        left, right = rows[:half], rows[half:]
        right += [("", "")] * (half - len(right))
        return table([[l[0], l[1], r[0], r[1]] for l, r in zip(left, right)], header=list(header) * 2)
    return table([list(r) for r in rows], header=list(header))


# ---------- вариация А: кодовое слово для буквы ----------

def fano_choice(rng):
    sets = []
    good = random_prefix_code(rng, 5, 4)
    sets.append(("good", good))
    while len(sets) < 4:
        bad = random_prefix_code(rng, 5, 4)
        i, j = rng.sample(range(5), 2)
        bad = bad[:]
        bad[j] = bad[i] + rng.choice(["0", "1", "01", "10"])
        if len(set(bad)) == 5 and max(map(len, bad)) <= 5:
            sets.append(("bad", bad))
    rng.shuffle(sets)
    answer = next(i + 1 for i, (k, _) in enumerate(sets) if k == "good")
    letters = "АБВГД"
    opts = "".join(f"<p>{i + 1}) " + ", ".join(f"{letters[j]} – {c}" for j, c in enumerate(codes)) + "</p>"
                   for i, (_, codes) in enumerate(sets))
    text = (p("Для кодирования букв А, Б, В, Г, Д используется двоичный код. Какой из наборов кодовых слов "
              "удовлетворяет условию Фано? В ответе укажите номер варианта.") + opts + p(NOTE))
    code = ("options = [\n" + "".join(f"    {codes},\n" for _, codes in sets) + "]\n\n"
            "def fano(codes):\n"
            "    return all(not b.startswith(a) for a in codes for b in codes if a != b)\n\n"
            "for i, codes in enumerate(options, 1):\n"
            "    if fano(codes):\n"
            "        print(i)")
    assert run_code(code) == str(answer)
    page = ("<h3>Решение</h3>" + p("Проверяем каждый набор: нет ли кодового слова, которое служит началом другого.")
            + "".join(p(f"{i + 1}) " + ("условие выполняется." if k == "good" else
                      "нарушено: " + next(f"{a} — начало {b}" for a in codes for b in codes if a != b and b.startswith(a)) + "."))
                      for i, (k, codes) in enumerate(sets))
            + p(f"Ответ: {answer}."))
    return text, answer, code, page


def shortest_problem(rng, letters_count, max_len, rev=False, table_view=False, tie=None, objects=None, wording="fano"):
    for _ in range(5000):
        codes = random_prefix_code(rng, letters_count - 1, max_len, rev)
        answer = shortest(codes, rev)
        if answer is None or len(answer) < 2:
            continue
        same_len = [w for w in strings(len(answer)) if len(w) == len(answer) and compatible(w, codes, rev)]
        if tie is True and len(same_len) < 2:
            continue
        if tie is False and len(same_len) != 1:
            continue
        if len(answer) <= max(map(len, codes)) - 2:
            continue
        break
    assert shortest_by_trie(codes, rev) == answer
    names = objects or list(ALPHA[:letters_count])
    missing = rng.choice(names)
    pairs = list(zip([n for n in names if n != missing], codes))
    pairs_all = sorted(pairs + [(missing, None)], key=lambda x: names.index(x[0]))
    kind = "цветов" if objects else "букв"
    cond = "обратному условию Фано" if rev else ("условию Фано" if wording == "fano" else None)
    intro = ((f"По каналу связи передаются сообщения о цветах: {', '.join(names)}. " if objects else
              f"По каналу связи передаются сообщения, содержащие только буквы: {', '.join(names)}. ")
             + "Для передачи используется двоичный код, "
             + (f"удовлетворяющий {cond}." if cond else "допускающий однозначное декодирование."))
    if table_view:
        body = p(intro + " Кодовые слова для некоторых " + ("элементов" if objects else "букв") + " известны:") + \
            code_table([(a, c or "") for a, c in pairs_all], missing,
                       header=("Цвет", "Кодовое слово") if objects else ("Буква", "Кодовое слово"))
    else:
        body = p(intro + " Кодовые слова для некоторых букв известны: " + codes_line(pairs) + ".")
    ask = (f"Укажите кратчайшее кодовое слово для {'цвета' if objects else 'буквы'} «{missing}» , при котором код "
           + (f"будет удовлетворять {cond}." if cond else "будет допускать однозначное декодирование.")
           + " Если таких кодов несколько, укажите код с наименьшим числовым значением.").replace("» ,", "»,")
    text = body + p(ask) + p(NOTE_REV if rev else NOTE)
    check = "endswith" if rev else "startswith"
    code = (f"codes = {codes}\n\n"
            "def free(word):\n"
            f"    return all(not c.{check}(word) and not word.{check}(c) for c in codes)\n\n"
            "from itertools import product\n"
            "for length in range(1, 10):\n"
            "    found = [''.join(b) for b in product('01', repeat=length) if free(''.join(b))]\n"
            "    if found:\n"
            "        print(found[0])\n"
            "        break")
    assert run_code(code) == answer
    side = "окончанием" if rev else "началом"
    page = ("<h3>Решение</h3>"
            + p(("Переворачиваем все кодовые слова (читаем справа налево): обратное условие Фано превращается в обычное. "
                 if rev else "")
                + "Строим двоичное дерево: от корня 0 — влево, 1 — вправо; каждое известное кодовое слово — лист. "
                f"Новое слово не может проходить через лист и не может быть {side} уже занятого слова.")
            + p(f"Перебираем слова по возрастанию длины: длины {', '.join(str(n) for n in range(1, len(answer)))} заняты — "
                f"каждое такое слово либо является {side} известного, либо известное слово является его {side}."
                if len(answer) > 1 else "")
            + p(f"Первая свободная длина — {len(answer)}. Подходящие слова этой длины: {', '.join(same_len)}."
                + (" Берём слово с наименьшим числовым значением." if len(same_len) > 1 else ""))
            + p(f"Ответ: {answer}."))
    return text, answer, code, page


# ---------- вариация Б: минимальная длина кода ----------

WORDS = ["КОЛОБОК", "МОЛОКО", "БАРАБАН", "ТАРАКАН", "КАРАВАЙ", "ПАРОВОЗ", "САМОКАТ", "КОМПОТ", "ОГОРОД", "ЛОПАТА",
         "ГОЛОВОЛОМКА", "КАНАРЕЙКА", "ПОДСОЛНУХ", "ВЕРЕТЕНО", "МАКАРОНЫ", "КАРАМЕЛЬ", "ПАРАДОКС", "АНАНАС", "БАНАН",
         "КОРОБКА", "ЗАКАЗЧИК", "ПОРОСЕНОК", "ДОМОВОЙ", "КОЛОКОЛЬЧИК", "СТРЕКОЗА", "ЧЕРЕПАХА"]


def greedy_place(used, lengths):
    used = list(used)
    for n in sorted(lengths):
        w = next((w for w in strings(n) if len(w) == n and compatible(w, used)), None)
        if w is None:
            return False
        used.append(w)
    return True


def best_lengths(known, unknown, weights, max_len=6):
    best = None
    for lens in itertools.product(range(1, max_len + 1), repeat=len(unknown)):
        cost = sum(w * l for w, l in zip(weights, lens))
        if best is not None and cost >= best:
            continue
        if greedy_place(known, lens):
            best = cost
    return best


def best_strings(known, unknown, weights, max_len=6):
    cands = list(strings(max_len))
    best = [None]

    def go(i, used, cost):
        if best[0] is not None and cost >= best[0]:
            return
        if i == len(unknown):
            best[0] = cost
            return
        for w in cands:
            if compatible(w, used):
                go(i + 1, used + [w], cost + weights[i] * len(w))
    order = sorted(range(len(unknown)), key=lambda i: -weights[i])
    go_w = [weights[i] for i in order]
    weights = go_w
    go(0, list(known), 0)
    return best[0]


def equal_brute(known_codes, k, L):
    cands = [w for w in strings(L) if len(w) == L and compatible(w, known_codes)]
    def go(i, used, start):
        if i == k:
            return True
        for j in range(start, len(cands)):
            if compatible(cands[j], used):
                if go(i + 1, used + [cands[j]], j + 1):
                    return True
        return False
    return go(0, list(known_codes), 0)


def minimal_free(used):
    free = [w for w in strings(6) if compatible(w, used)]
    return [w for w in free if not any(w.startswith(f) and w != f for f in free)]


def word_problem(rng, n_known, n_unknown, max_known_len=4, equal=False, sum_only=False, letters_in_word=True,
                 split=None, freq=None):
    for _ in range(20000):
        word = rng.choice(WORDS)
        alphabet = sorted(set(word), key=word.index)
        extra = [c for c in "БВГДЕЖЗИЛМНПРСТУ" if c not in alphabet]
        if sum_only:
            alphabet = list(ALPHA[:n_known + n_unknown])
        elif len(alphabet) < n_known + n_unknown:
            alphabet = alphabet + rng.sample(extra, n_known + n_unknown - len(alphabet))
        if len(alphabet) != n_known + n_unknown:
            continue
        order = alphabet[:]
        rng.shuffle(order)
        unknown = sorted(order[:n_unknown], key=alphabet.index)
        known_letters = sorted(order[n_unknown:], key=alphabet.index)
        known_codes = random_prefix_code(rng, n_known, max_known_len)
        known = dict(zip(known_letters, known_codes))
        if sum_only:
            weights = [1] * n_unknown
        else:
            weights = [word.count(c) for c in unknown]
            if sum(weights) == 0 or not all(weights) and letters_in_word:
                continue
        has_split = len(minimal_free(known_codes)) < n_unknown
        if split is not None and has_split != split:
            continue
        if freq is not None and (len(set(weights)) > 1) != freq:
            continue
        if equal:
            ans = None
            for L in range(1, 8):
                if greedy_place(known_codes, [L] * n_unknown):
                    ans = L * n_unknown + sum(len(c) for c in known_codes)
                    break
            if ans is None:
                continue
            brute = next(L for L in range(1, 8) if equal_brute(known_codes, n_unknown, L)) * n_unknown + sum(map(len, known_codes))
            assert brute == ans
            return word, alphabet, unknown, known, weights, ans, "equal"
        lens_answer = best_lengths(known_codes, unknown, weights)
        str_answer = best_strings(known_codes, unknown, weights)
        if lens_answer is None or lens_answer != str_answer:
            continue
        free_now = [w for w in strings(6) if compatible(w, known_codes)]
        min_free = min(len(w) for w in free_now)
        if min_free >= 4:
            continue
        total = lens_answer if sum_only else lens_answer + sum(len(known[c]) * word.count(c) for c in known)
        return word, alphabet, unknown, known, weights, total, "sum" if sum_only else "word"
    raise RuntimeError("no word problem")


def word_text(word, alphabet, unknown, known, kind):
    names = {2: "двух", 3: "трёх", 4: "четырёх", 5: "пяти"}
    head = (f"По каналу связи передаются сообщения, содержащие только буквы из набора: {', '.join(alphabet)}. "
            "Для передачи используется двоичный код, удовлетворяющий условию Фано. ")
    if kind == "word":
        return p(head + "Кодовые слова для некоторых букв известны: "
                 + ", ".join(f"{a} – {c}" for a, c in known.items()) + ". "
                 + (f"Для оставшейся буквы {unknown[0]} кодовое слово неизвестно." if len(unknown) == 1 else
                    f"Для {names[len(unknown)]} оставшихся букв {', '.join(unknown[:-1])} и {unknown[-1]} кодовые слова неизвестны.")) \
            + p(f"Какое количество двоичных знаков требуется для кодирования слова {word}, если известно, что оно "
                "закодировано минимально возможным количеством двоичных знаков?") + p(NOTE)
    pairs = list(known.items())
    body = p(head + "Кодовые слова для некоторых букв известны:") + table([list(x) for x in pairs], header=["Буква", "Кодовое слово"])
    if kind == "sum":
        return body + p(f"Какое наименьшее количество двоичных знаков требуется для кодирования {names[len(unknown)]} "
                        f"оставшихся букв ({', '.join(unknown)})? В ответе запишите суммарную длину их кодовых слов.") + p(NOTE)
    return body + p(f"Кодовые слова оставшихся букв ({', '.join(unknown)}) имеют одинаковую длину. Определите наименьшую "
                    f"возможную сумму длин всех {len(alphabet)} кодовых слов.") + p(NOTE)


def word_code(word, alphabet, unknown, known, kind):
    head = (f"known = {known}\n"
            f"unknown = {unknown!r}\n")
    if kind == "word":
        head += f"word = '{word}'\n"
    lines = [head,
             "from itertools import product",
             "",
             "def fits(lengths):",
             "    used = list(known.values())",
             "    for n in sorted(lengths):",
             "        free = [''.join(b) for b in product('01', repeat=n)",
             "                if all(not u.startswith(''.join(b)) and not ''.join(b).startswith(u) for u in used)]",
             "        if not free:",
             "            return False",
             "        used.append(free[0])",
             "    return True",
             ""]
    if kind == "equal":
        lines += ["for n in range(1, 10):",
                  "    if fits([n] * len(unknown)):",
                  "        print(n * len(unknown) + sum(len(c) for c in known.values()))",
                  "        break"]
    else:
        cost = ("sum(n * word.count(c) for n, c in zip(lengths, unknown)) + sum(len(known[c]) * word.count(c) for c in known)"
                if kind == "word" else "sum(lengths)")
        lines += ["best = None",
                  "for lengths in product(range(1, 7), repeat=len(unknown)):",
                  f"    cost = {cost}",
                  "    if (best is None or cost < best) and fits(lengths):",
                  "        best = cost",
                  "print(best)"]
    return "\n".join(lines)


def assignment(known, unknown, weights, kind):
    best = None
    for lens in itertools.product(range(1, 7), repeat=len(unknown)):
        if kind == "equal" and len(set(lens)) > 1:
            continue
        cost = sum(w * l for w, l in zip(weights, lens))
        if (best is None or cost < best[0]) and greedy_place(list(known.values()), lens):
            best = (cost, lens)
    used = list(known.values())
    out = {}
    for i in sorted(range(len(unknown)), key=lambda i: best[1][i]):
        n = best[1][i]
        w = next(w for w in strings(n) if len(w) == n and compatible(w, used))
        used.append(w)
        out[unknown[i]] = w
    return out


def word_page(word, alphabet, unknown, known, kind, answer):
    weights = [word.count(c) for c in unknown] if kind == "word" else [1] * len(unknown)
    chosen = assignment(known, unknown, weights, kind)
    example = p("Например, так: " + ", ".join(f"{c} — {chosen[c]}" for c in unknown) + "."
                + (" Длина для неизвестных букв: " + " + ".join(f"{weights[i]}·{len(chosen[c])}" for i, c in enumerate(unknown))
                   + f" = {sum(weights[i] * len(chosen[c]) for i, c in enumerate(unknown))}." if kind == "word" else ""))
    used = list(known.values())
    free = sorted({w for w in strings(6) if compatible(w, used)}, key=lambda s: (len(s), s))
    minimal = [w for w in free if not any(w.startswith(f) and w != f for f in free)]
    parts = ["<h3>Решение</h3>",
             p("Строим двоичное дерево известных кодовых слов. Свободные узлы, в которые ещё можно поместить новые слова "
               "(ближайшие к корню): " + ", ".join(minimal[:8]) + "."),
             ]
    if kind == "word":
        counts = ", ".join(f"{c} — {word.count(c)}" for c in unknown)
        known_cost = sum(len(known[c]) * word.count(c) for c in known)
        parts.append(p(f"Сколько раз неизвестные буквы встречаются в слове {word}: {counts}. Чаще встречающимся буквам "
                       "выгодно дать более короткие коды; если свободных узлов не хватает, один из них делим на два "
                       "(каждое из двух слов становится на 1 длиннее)."))
        parts.append(p(f"Известные буквы дают {known_cost} двоичных знаков; лучший вариант для неизвестных — "
                       f"{answer - known_cost}. Итого {answer}."))
    elif kind == "sum":
        parts.append(p(f"Нужно разместить {len(unknown)} новых кодовых слова как можно ближе к корню. Если свободных узлов меньше, "
                       "чем букв, самый короткий из них делим на два. Минимальная суммарная длина — " + str(answer) + "."))
    else:
        parts.append(p("Все новые слова одной длины n: перебираем n = 1, 2, 3, … и проверяем, помещаются ли столько слов "
                       f"длины n в свободные узлы. Сумма длин всех кодовых слов — {answer}."))
    parts.append(example)
    parts.append(p(f"Ответ: {answer}."))
    return "".join(parts)


def word_spec(rng, *args, **kw):
    word, alphabet, unknown, known, weights, answer, kind = word_problem(rng, *args, **kw)
    code = word_code(word, alphabet, unknown, known, kind)
    assert run_code(code) == str(answer), (run_code(code), answer)
    return word_text(word, alphabet, unknown, known, kind), answer, code, word_page(word, alphabet, unknown, known, kind, answer)


def uniform_spec(rng):
    word = rng.choice(WORDS)
    letters = sorted(set(word), key=word.index)
    extra = rng.randint(0, 4)
    alphabet = letters + rng.sample([c for c in "БВГДЕЖЗИЛМНПРСТУ" if c not in letters], extra)
    n = len(alphabet)
    bits = (n - 1).bit_length()
    answer = bits * len(word)
    text = (p(f"Для кодирования сообщений, составленных из букв {', '.join(alphabet)}, используется равномерный двоичный код: "
              "все кодовые слова имеют одинаковую и минимально возможную длину.")
            + p(f"Сколько двоичных знаков займёт слово {word}?"))
    code = (f"alphabet = {alphabet!r}\nword = '{word}'\n\n"
            "length = 1\nwhile 2 ** length < len(alphabet):\n    length += 1\nprint(length * len(word))")
    assert run_code(code) == str(answer)
    page = ("<h3>Решение</h3>" + p(f"Букв в наборе {n}. Двоичных слов длины k ровно 2<sup>k</sup>; "
                                   f"наименьшее k, при котором 2<sup>k</sup> ≥ {n}, — это {bits}.")
            + p(f"В слове {word} {len(word)} букв, каждая занимает {bits} бит: {len(word)} · {bits} = {answer}.")
            + p(f"Ответ: {answer}."))
    return text, answer, code, page


def generate(seed=404):
    rng = random.Random(seed)
    A = []

    def add(level, control, spec, tags, store):
        text, answer, code, page = spec
        store.append({"level": level, "control": control, "text": text, "answer": [answer], "code": code,
                      "page": page, "tags": tags})

    check, short, tie, tab, other, rev, deep = ("Проверка условия Фано", "Кратчайшее кодовое слово", "Наименьшее числовое значение",
                                                "Коды в таблице", "Кодируются не буквы", "Обратное условие Фано", "Длинные коды")
    add(1, False, fano_choice(rng), [check], A)
    add(1, False, fano_choice(rng), [check], A)
    add(1, False, shortest_problem(rng, 4, 3, tie=False), [short], A)
    add(1, False, shortest_problem(rng, 5, 3, tie=False), [short], A)
    add(1, True, shortest_problem(rng, 5, 3, tie=False), [short], A)
    add(1, True, shortest_problem(rng, 6, 3, tie=False), [short], A)
    add(2, False, shortest_problem(rng, 6, 4, tie=True), [short, tie], A)
    add(2, False, shortest_problem(rng, 9, 4, table_view=True, tie=False), [short, tab], A)
    add(2, False, shortest_problem(rng, 10, 4, table_view=True, tie=True), [short, tab, tie], A)
    add(2, False, shortest_problem(rng, 6, 5, table_view=True, tie=True,
                                   objects=["Белый", "Зелёный", "Красный", "Синий", "Фиолетовый", "Чёрный"]), [short, tab, tie, other], A)
    add(2, True, shortest_problem(rng, 10, 4, table_view=True, tie=True), [short, tab, tie], A)
    add(2, True, shortest_problem(rng, 8, 4, table_view=True, tie=True, wording="decode"), [short, tab, tie], A)
    add(3, False, shortest_problem(rng, 5, 3, rev=True, tie=False), [short, rev], A)
    add(3, False, shortest_problem(rng, 7, 4, rev=True, tie=True), [short, rev, tie], A)
    add(3, False, shortest_problem(rng, 12, 5, table_view=True, tie=True), [short, tab, tie, deep], A)
    add(3, True, shortest_problem(rng, 8, 4, rev=True, table_view=True, tie=True), [short, rev, tab, tie], A)
    add(3, True, shortest_problem(rng, 13, 5, table_view=True, tie=True), [short, tab, tie, deep], A)

    B = []
    uni, word, ssum, eq, split, freq = ("Равномерный код", "Длина закодированного слова", "Сумма длин оставшихся букв",
                                        "Одинаковая длина оставшихся", "Деление свободного узла", "Частые буквы — короче")
    add(1, False, uniform_spec(rng), [uni], B)
    add(1, False, uniform_spec(rng), [uni], B)
    add(1, False, word_spec(rng, 3, 1, split=False), [word], B)
    add(1, False, word_spec(rng, 3, 2, sum_only=True, split=False), [ssum], B)
    add(1, True, word_spec(rng, 4, 1, split=False), [word], B)
    add(1, True, word_spec(rng, 4, 2, sum_only=True, split=False), [ssum], B)
    add(2, False, word_spec(rng, 3, 2, freq=True, split=False), [word, freq], B)
    add(2, False, word_spec(rng, 4, 3, sum_only=True, split=True), [ssum, split], B)
    add(2, False, word_spec(rng, 3, 3, freq=True, split=True), [word, freq, split], B)
    add(2, False, word_spec(rng, 2, 3, freq=True, split=True), [word, freq, split], B)
    add(2, True, word_spec(rng, 4, 4, sum_only=True, split=True), [ssum, split], B)
    add(2, True, word_spec(rng, 3, 3, freq=True, split=True), [word, freq, split], B)
    add(3, False, word_spec(rng, 4, 3, equal=True, sum_only=True, split=False), [eq], B)
    add(3, False, word_spec(rng, 2, 4, freq=True, split=True), [word, freq, split], B)
    add(3, False, word_spec(rng, 5, 3, max_known_len=5, freq=True, split=True), [word, freq, split], B)
    add(3, True, word_spec(rng, 3, 4, equal=True, sum_only=True, split=True), [eq, split], B)
    add(3, True, word_spec(rng, 2, 4, max_known_len=5, freq=True, split=True), [word, freq, split], B)

    return {
        "task": 4,
        "task_title": "Условие Фано",
        "variations": [
            {"title": "Кодовое слово для буквы",
             "structure": {"Условие Фано": [check, rev], "Что найти": [short, tie], "Вид условия": [tab, other, deep]},
             "problems": A},
            {"title": "Минимальная длина кода",
             "structure": {"Что посчитать": [uni, word, ssum, eq], "Дерево кода": [split, freq]},
             "problems": B},
        ],
    }


if __name__ == "__main__":
    spec = generate()
    save(sys.argv[1], spec)
    for v in spec["variations"]:
        print("==", v["title"])
        for pr in v["problems"]:
            print(pr["level"], "К" if pr["control"] else " ", pr["answer"], pr["tags"])
