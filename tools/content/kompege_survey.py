"""Банк заданий kompege.ru по номеру ЕГЭ: выгрузка, классы источников, подсчёт тегов.

    python3 -I tools/content/kompege_survey.py fetch 2 OUT_DIR
    python3 -I tools/content/kompege_survey.py tags OUT_DIR docs/content/task-02.tags.py

fetch пишет OUT_DIR/bank.json (как отдал kompege) и OUT_DIR/bank.md (текст для чтения).
tags читает OUT_DIR/bank.json и файл правил с TAGS = {"название": функция(task) -> bool},
где task — словарь kompege плюс поля plain (текст условия) и source (класс источника).
"""

import html
import json
import re
import sys
import urllib.request
from collections import Counter
from pathlib import Path

BANK_URL = "https://kompege.ru/api/v1/task/number/{n}"
USER_AGENT = "Mozilla/5.0 (compatible; course-platform)"

SOURCE_CLASSES = [
    ("exam", r"основн|досрочн|резерв|пересдач|егкр"),
    ("official", r"демо|апробац|фипи|openfipi|открытый вариант"),
]
CLASS_TITLES = {
    "exam": "ЕГЭ (основная, досрочная, резерв, пересдача)",
    "official": "ФИПИ (демо, апробация, банк)",
    "author": "авторские (подписаны)",
    "unknown": "без подписи",
}


def source_class(comment: str) -> str:
    text = (comment or "").strip().lower()
    if not text:
        return "unknown"
    for name, pattern in SOURCE_CLASSES:
        if re.search(pattern, text):
            return name
    return "author"


def plain(fragment: str) -> str:
    text = fragment or ""
    text = re.sub(r"<tr[^>]*>\s*", "| ", text, flags=re.I)
    text = re.sub(r"</t[dh]>\s*", " | ", text, flags=re.I)
    text = re.sub(r"</tr>|<br\s*/?>|</p>|</div>|</li>", "\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text).replace("\xa0", " ")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
    return "\n".join(line for line in lines if line)


def enrich(tasks: list[dict]) -> list[dict]:
    for task in tasks:
        task["plain"] = plain(task.get("text", ""))
        task["source"] = source_class(task.get("comment", ""))
    return tasks


def fetch(number: int, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(BANK_URL.format(n=number), headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        tasks = json.loads(response.read())
    (out_dir / "bank.json").write_text(json.dumps(tasks, ensure_ascii=False, indent=1), encoding="utf-8")
    enrich(tasks)
    order = list(CLASS_TITLES)
    tasks.sort(key=lambda t: (order.index(t["source"]), t.get("comment") or "", t.get("taskId") or 0))
    lines = [f"# Банк kompege, задание {number}: {len(tasks)} задач", ""]
    counts = Counter(t["source"] for t in tasks)
    lines += [f"- {CLASS_TITLES[c]}: {counts.get(c, 0)}" for c in order] + [""]
    for task in tasks:
        lines.append(
            f"## {task.get('taskId')} · {task['source']} · {task.get('comment') or '—'}"
            f" · сложность {task.get('difficulty')} · ответ {task.get('key')!r}"
            + (" · файлы" if task.get("files") else "")
        )
        lines += [task["plain"], ""]
    (out_dir / "bank.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"{len(tasks)} задач → {out_dir}/bank.md")
    for c in order:
        print(f"  {CLASS_TITLES[c]}: {counts.get(c, 0)}")


def tags(out_dir: Path, rules_path: Path) -> None:
    tasks = enrich(json.loads((out_dir / "bank.json").read_text(encoding="utf-8")))
    scope: dict = {"re": re}
    exec(compile(rules_path.read_text(encoding="utf-8"), str(rules_path), "exec"), scope)
    rules = scope["TAGS"]
    official = ("exam", "official")
    width = max(len(name) for name in rules)
    print(f"{'тег':<{width}}  всего  ЕГЭ  ФИПИ  авт.  б/п  последний реальный")
    untagged = [t for t in tasks if not any(rule(t) for rule in rules.values())]
    for name, rule in rules.items():
        hit = [t for t in tasks if rule(t)]
        c = Counter(t["source"] for t in hit)
        real = sorted((t.get("comment") or "" for t in hit if t["source"] in official), key=_year)
        print(
            f"{name:<{width}}  {len(hit):>5}  {c['exam']:>3}  {c['official']:>4}  {c['author']:>4}"
            f"  {c['unknown']:>3}  {real[-1] if real else '—'}"
        )
    print(f"\nбез тегов: {len(untagged)} (taskId: {', '.join(str(t.get('taskId')) for t in untagged[:30])})")


def _year(comment: str) -> str:
    found = re.findall(r"(?:20)?(\d{2})\b", comment)
    return found[-1] if found else "00"


if __name__ == "__main__":
    command, *args = sys.argv[1:] or ["help"]
    if command == "fetch" and len(args) == 2:
        fetch(int(args[0]), Path(args[1]))
    elif command == "tags" and len(args) == 2:
        tags(Path(args[0]), Path(args[1]))
    else:
        print(__doc__)
        sys.exit(1)
