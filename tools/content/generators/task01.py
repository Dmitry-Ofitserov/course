import itertools
import random
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from common import esc, p, table, th, svg_img, pre, save, run_code

LAYOUT = {
    7: [(50, 55), (175, 28), (305, 55), (45, 185), (165, 130), (300, 175), (175, 232)],
    8: [(40, 50), (150, 25), (275, 40), (350, 135), (275, 222), (150, 205), (35, 185), (165, 118)],
}
INTRO = ("На рисунке схема дорог N-ского района изображена в виде графа; в таблице содержатся сведения "
         "о протяжённости каждой из этих дорог (в километрах). Так как таблицу и схему рисовали независимо "
         "друг от друга, нумерация населённых пунктов в таблице никак не связана с буквенными обозначениями на графе.")
INTRO_STARS = ("На рисунке справа схема дорог N-ского района изображена в виде графа, в таблице звёздочкой обозначено "
               "наличие дороги из одного населённого пункта в другой. Отсутствие звёздочки означает, что такой дороги нет. "
               "Каждому населённому пункту на схеме соответствует номер в таблице, но неизвестно, какой именно номер.")


def cross(a, b, c, d):
    def orient(p, q, r):
        v = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
        return (v > 0) - (v < 0)
    if len({a, b, c, d}) < 4:
        return False
    return orient(a, b, c) != orient(a, b, d) and orient(c, d, a) != orient(c, d, b)


def seg_dist(p, a, b):
    ax, ay = a
    bx, by = b
    px, py = p
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return ((px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2) ** 0.5


def make_graph(rng, n, edges_target):
    fx, fy = rng.random() < 0.5, rng.random() < 0.5
    pts = [((390 - x if fx else x) + rng.randint(-14, 14), (260 - y if fy else y) + rng.randint(-12, 12)) for x, y in LAYOUT[n]]
    pairs = sorted(itertools.combinations(range(n), 2),
                   key=lambda e: (pts[e[0]][0] - pts[e[1]][0]) ** 2 + (pts[e[0]][1] - pts[e[1]][1]) ** 2)
    edges = []
    for a, b in pairs:
        if rng.random() < 0.25:
            continue
        if any(cross(pts[a], pts[b], pts[c], pts[d]) for c, d in edges):
            continue
        if any(seg_dist(pts[k], pts[a], pts[b]) < 24 for k in range(n) if k not in (a, b)):
            continue
        edges.append((a, b))
    rng.shuffle(edges)
    edges = set(edges)
    for e in list(edges):
        if len(edges) <= edges_target:
            break
        trial = edges - {e}
        deg = [sum(1 for x in trial if v in x) for v in range(n)]
        if min(deg) >= 2 and connected(n, trial):
            edges = trial
    return pts, edges


def connected(n, edges):
    seen, stack = {0}, [0]
    while stack:
        v = stack.pop()
        for a, b in edges:
            for u, w in ((a, b), (b, a)):
                if u == v and w not in seen:
                    seen.add(w)
                    stack.append(w)
    return len(seen) == n


class Case:
    def __init__(self, rng, n, edges_target):
        self.n = n
        self.letters = [chr(65 + i) for i in range(n)]
        order = self.letters[:]
        rng.shuffle(order)
        self.pts, raw = make_graph(rng, n, edges_target)
        self.name = order
        self.adj = {v: set() for v in self.letters}
        for a, b in raw:
            self.adj[order[a]].add(order[b])
            self.adj[order[b]].add(order[a])
        nums = list(range(1, n + 1))
        rng.shuffle(nums)
        self.true = dict(zip(self.letters, nums))
        self.tadj = {k: set() for k in range(1, n + 1)}
        self.w = {}
        for v in self.letters:
            for u in self.adj[v]:
                a, b = self.true[v], self.true[u]
                self.tadj[a].add(b)
                if (min(a, b), max(a, b)) not in self.w:
                    self.w[(min(a, b), max(a, b))] = rng.randint(3, 45)
        if min(len(a) for a in self.adj.values()) < 2:
            self.isos = []
            return
        self.isos = []
        order_v = sorted(self.letters, key=lambda v: -len(self.adj[v]))
        def extend(m, used):
            if len(m) == n:
                self.isos.append(dict(m))
                return
            v = order_v[len(m)]
            for k in range(1, n + 1):
                if k in used or len(self.tadj[k]) != len(self.adj[v]):
                    continue
                if all((m[u] in self.tadj[k]) == (u in self.adj[v]) for u in m):
                    m[v] = k
                    used.add(k)
                    extend(m, used)
                    del m[v]
                    used.discard(k)
        extend({}, set())

    def deg(self, v):
        return len(self.adj[v])

    def tdeg(self, k):
        return len(self.tadj[k])

    def kind(self, v):
        if [self.deg(u) for u in self.letters].count(self.deg(v)) == 1:
            return "deg"
        images = {m[v] for m in self.isos}
        if len(images) > 1:
            return "sym"
        sig = self.sig(v)
        if [self.sig(u) for u in self.letters].count(sig) == 1:
            return "nbr"
        return "deep"

    def sig(self, v):
        return (self.deg(v), tuple(sorted(self.deg(u) for u in self.adj[v])))

    def tsig(self, k):
        return (self.tdeg(k), tuple(sorted(self.tdeg(u) for u in self.tadj[k])))

    def weight(self, m, a, b):
        x, y = m[a], m[b]
        return self.w[(min(x, y), max(x, y))]

    def svg(self):
        pos = {self.name[i]: self.pts[i] for i in range(self.n)}
        parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="390" height="260" viewBox="0 0 390 260">',
                 '<rect width="390" height="260" fill="white"/>']
        done = set()
        for v in self.letters:
            for u in self.adj[v]:
                if (u, v) in done:
                    continue
                done.add((v, u))
                (x1, y1), (x2, y2) = pos[v], pos[u]
                parts.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#111" stroke-width="2"/>')
        for v in self.letters:
            x, y = pos[v]
            parts.append(f'<circle cx="{x}" cy="{y}" r="15" fill="white" stroke="#111" stroke-width="2"/>')
            parts.append(f'<text x="{x}" y="{y + 6}" font-family="Arial, sans-serif" font-size="17" font-weight="bold" '
                         f'text-anchor="middle" fill="#111">{v}</text>')
        parts.append("</svg>")
        return "".join(parts)

    def table_html(self, stars=False):
        n = self.n
        rows = []
        for i in range(1, n + 1):
            row = [th(i)]
            for j in range(1, n + 1):
                if j in self.tadj[i]:
                    row.append("*" if stars else self.w[(min(i, j), max(i, j))])
                else:
                    row.append("")
            rows.append(row)
        return table(rows, header=["П"] + [str(j) for j in range(1, n + 1)]).replace("<th>П</th>", "<th></th>", 1)


def explain(case, verts):
    m = case.isos[0]
    lines = []
    lines.append("Степени пунктов на схеме (сколько дорог выходит из пункта): "
                 + ", ".join(f"{v} — {case.deg(v)}" for v in case.letters) + ".")
    lines.append("Степени пунктов в таблице (сколько заполненных клеток в строке; П1 — пункт 1 таблицы): "
                 + ", ".join(f"П{k} — {case.tdeg(k)}" for k in range(1, case.n + 1)) + ".")
    explained = set()
    for v in verts:
        if v in explained:
            continue
        kind = case.kind(v)
        d = case.deg(v)
        same_g = [u for u in case.letters if case.deg(u) == d]
        same_t = [k for k in range(1, case.n + 1) if case.tdeg(k) == d]
        if kind == "deg":
            lines.append(f"Степень {d} на схеме только у пункта {v}, в таблице — только у П{m[v]}. Значит, {v} — это П{m[v]}.")
        elif kind == "nbr":
            sig = case.sig(v)[1]
            lines.append(f"Степень {d} у пунктов {', '.join(same_g)} и у П{', П'.join(map(str, same_t))} — по степени не различить. "
                         f"Смотрим на соседей: степени соседей {v} — {', '.join(map(str, sig))}; "
                         f"в таблице такой набор степеней соседей только у П{m[v]}. Значит, {v} — это П{m[v]}.")
        else:
            images = sorted({mm[v] for mm in case.isos})
            twins = [u for u in case.letters if {mm[u] for mm in case.isos} == set(images)]
            lines.append(f"Пункты {' и '.join(twins)} на схеме устроены одинаково: у них одинаковые степени и одинаковые соседи. "
                         f"Различить их нельзя, им соответствуют П{' и П'.join(map(str, images))} в каком-то порядке.")
            explained.update(twins)
        explained.add(v)
    return lines


def code_for(case, ask):
    graph = "{" + ", ".join(f"'{v}': '{''.join(sorted(case.adj[v]))}'" for v in case.letters) + "}"
    rows = []
    for k in range(1, case.n + 1):
        cells = ", ".join(f"{j}: {case.w[(min(k, j), max(k, j))]}" for j in sorted(case.tadj[k]))
        rows.append(f"    {k}: {{{cells}}},")
    lines = [
        "from itertools import permutations",
        "",
        f"graph = {graph}",
        "table = {",
        *rows,
        "}",
        "",
        "letters = sorted(graph)",
        "answers = set()",
        f"for p in permutations(range(1, {case.n + 1})):",
        "    m = dict(zip(letters, p))",
        "    if all((m[b] in table[m[a]]) == (b in graph[a]) for a in letters for b in letters if a != b):",
    ]
    if ask[0] == "sum":
        terms = " + ".join(f"table[m['{a}']][m['{b}']]" for a, b in ask[1])
        lines.append(f"        answers.add({terms})")
    else:
        a, b = ask[1]
        lines.append(f"        answers.add(''.join(map(str, sorted([m['{a}'], m['{b}']]))))")
    lines.append("print(*answers)")
    return "\n".join(lines)


def build(rng, n, level_kind, question, target_edges):
    for _ in range(4000):
        case = Case(rng, n, target_edges or rng.randint(9, 12) if n == 7 else target_edges or rng.randint(11, 14))
        if not case.isos:
            continue
        kinds = {v: case.kind(v) for v in case.letters}
        if "deep" in kinds.values() and level_kind != "deep":
            pass
        edges = sorted({tuple(sorted((v, u))) for v in case.letters for u in case.adj[v]})
        rng.shuffle(edges)
        if question == "numbers":
            pairs = list(itertools.combinations(case.letters, 2))
            rng.shuffle(pairs)
            for a, b in pairs:
                ks = {kinds[a], kinds[b]}
                if not fits(level_kind, ks, case, (a, b)):
                    continue
                answers = {"".join(map(str, sorted([m[a], m[b]]))) for m in case.isos}
                if len(answers) == 1:
                    return case, ("numbers", (a, b)), int(answers.pop())
            continue
        count = 1 if question == "single" else 2
        for combo in itertools.combinations(edges, count):
            verts = [v for e in combo for v in e]
            if len(set(verts)) < len(verts) - (1 if count == 2 and rng.random() < 0.3 else 0):
                pass
            ks = {kinds[v] for v in verts}
            if not fits(level_kind, ks, case, verts):
                continue
            answers = {sum(case.weight(m, a, b) for a, b in combo) for m in case.isos}
            if len(answers) == 1:
                ask = ("sum", [(a, b) if rng.random() < 0.5 else (b, a) for a, b in combo])
                return case, ask, answers.pop()
    raise RuntimeError(f"no case for {n} {level_kind} {question}")


def fits(level_kind, ks, case, verts):
    if "deep" in ks:
        return False
    if level_kind == "deg":
        return ks == {"deg"}
    if level_kind == "nbr":
        return "nbr" in ks and "sym" not in ks
    if level_kind == "sym":
        return "sym" in ks
    return False


def problem(rng, n, level_kind, question, tags, level, control=False, edges=None):
    case, ask, answer = build(rng, n, level_kind, question, edges)
    if ask[0] == "numbers":
        a, b = ask[1]
        text = (p(INTRO_STARS) + case.table_html(stars=True) + p(svg_img(case.svg(), 390))
                + p(f"Определите, какие номера в таблице могут соответствовать населённым пунктам {a} и {b} на схеме. "
                    "В ответе запишите эти два номера в возрастающем порядке без пробелов и знаков препинания."))
        verts = [a, b]
    else:
        roads = ask[1]
        if len(roads) == 1:
            (a, b), = roads
            q = f"Определите, какова протяжённость дороги из пункта {a} в пункт {b}. В ответе запишите целое число — так, как оно указано в таблице."
        else:
            (a, b), (c, d) = roads
            q = (f"Определите, какова сумма протяжённостей дорог из пункта {a} в пункт {b} и из пункта {c} в пункт {d}. "
                 "В ответе запишите целое число.")
        text = p(INTRO) + case.table_html() + p(svg_img(case.svg(), 390)) + p(q)
        verts = [v for road in roads for v in road]
    code = code_for(case, ask)
    out = run_code(code)
    expected = str(answer)
    assert out == expected, (out, expected)
    m = case.isos[0]
    steps = explain(case, verts)
    if ask[0] == "sum":
        parts = [f"дорога {a}{b} — это П{m[a]}–П{m[b]}, {case.weight(m, a, b)} км" for a, b in ask[1]]
        tail = ("Значит, " + "; ".join(parts) + (f". Сумма: {' + '.join(str(case.weight(m, a, b)) for a, b in ask[1])} = {answer}."
                                                 if len(ask[1]) > 1 else f". Ответ: {answer}."))
    else:
        tail = f"Пунктам {ask[1][0]} и {ask[1][1]} соответствуют номера {', '.join(str(answer))} — ответ {answer}."
    analytical = "<h3>Решение</h3>" + "".join(f"<p>{esc(s)}</p>" for s in steps + [tail])
    return {"level": level, "control": control, "text": text, "answer": [answer], "code": code,
            "page": analytical, "tags": tags}


def generate(seed=2026):
    rng = random.Random(seed)
    one, two, nums = "Длина одной дороги", "Сумма двух дорог", "Номера пунктов"
    deg, nbr, sym, big = "Уникальные степени", "Степени соседей", "Неразличимые пункты", "Восемь пунктов"
    plan = [
        (1, False, 7, "deg", "single", [one, deg]),
        (1, False, 7, "deg", "single", [one, deg]),
        (1, False, 7, "deg", "sum", [two, deg]),
        (1, False, 7, "deg", "sum", [two, deg]),
        (1, True, 7, "deg", "sum", [two, deg]),
        (1, True, 7, "deg", "sum", [two, deg]),
        (2, False, 7, "nbr", "sum", [two, nbr]),
        (2, False, 7, "deg", "numbers", [nums, deg]),
        (2, False, 7, "nbr", "numbers", [nums, nbr]),
        (2, False, 7, "nbr", "sum", [two, nbr]),
        (2, True, 7, "nbr", "sum", [two, nbr]),
        (2, True, 7, "nbr", "numbers", [nums, nbr]),
        (3, False, 7, "sym", "sum", [two, sym]),
        (3, False, 7, "sym", "numbers", [nums, sym]),
        (3, False, 8, "nbr", "sum", [two, nbr, big]),
        (3, True, 8, "sym", "sum", [two, sym, big]),
        (3, True, 8, "sym", "numbers", [nums, sym, big]),
    ]
    problems = [problem(rng, n, kind, q, tags, level, control) for level, control, n, kind, q, tags in plan]
    return {
        "task": 1,
        "task_title": "Дороги",
        "variations": [{
            "title": "Таблица и схема",
            "structure": {
                "Что найти": [one, two, nums],
                "Как опознать пункт": [deg, nbr, sym],
                "Схема": [big],
            },
            "problems": problems,
        }],
    }


if __name__ == "__main__":
    spec = generate()
    save(sys.argv[1], spec)
    for pr in spec["variations"][0]["problems"]:
        print(pr["level"], "К" if pr["control"] else " ", pr["answer"], pr["tags"])
