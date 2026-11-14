"""Помощник для записи контента на сервере от имени репетитора.

Не импортируется — склеивается перед скриптом конкретного шага и уходит в контейнер:

    cat tools/content/content_ops.py step.py | timeout 300 ssh -o BatchMode=yes -o ConnectTimeout=30 \
        course@46.8.220.95 'cd ~/course && docker compose exec -T backend python -'

Работает с бэкендом напрямую на 127.0.0.1:8000 без заголовка Origin. Все функции синхронные.
"""

import asyncio
import html
import json
import re
import urllib.error
import urllib.request

from app.auth.backend import get_jwt_strategy
from app.database import connection

BASE = "http://127.0.0.1:8000"
LEVELS = ("lvl1", "lvl2", "lvl3")


class _User:
    def __init__(self, id):
        self.id = id


async def _token():
    async with connection() as conn:
        tid = await conn.fetchval("SELECT id FROM users WHERE role = 'teacher' ORDER BY id LIMIT 1")
    return await get_jwt_strategy().write_token(_User(tid))


TOKEN = asyncio.run(_token())


def call(method, path, body=None, draft=False):
    headers = {"Content-Type": "application/json", "Cookie": "course_auth=" + TOKEN}
    if draft:
        headers["X-Content-View"] = "draft"
    req = urllib.request.Request(
        BASE + path, method=method, headers=headers,
        data=None if body is None else json.dumps(body, ensure_ascii=False).encode(),
    )
    try:
        with urllib.request.urlopen(req) as res:
            text = res.read().decode()
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"{method} {path} → {error.code}: {error.read().decode()}") from None
    return json.loads(text) if text else None


def sql(query, *args):
    async def run():
        async with connection() as conn:
            return [dict(row) for row in await conn.fetch(query, *args)]
    return asyncio.run(run())


def plain(fragment, limit=None):
    text = re.sub(r"<[^>]+>", " ", fragment or "")
    text = re.sub(r"\s+", " ", html.unescape(text).replace("\xa0", " ")).strip()
    return text if limit is None or len(text) <= limit else text[:limit] + "…"


# --- чтение (черновой вид) ---

def tree(task):
    """Вариации задания в черновом виде: {позиция: {...levels...}}, как видит репетитор."""
    tasks = call("GET", "/users/me/progress", draft=True)["userProgress"]["tasks"]
    return (tasks.get(str(task)) or tasks.get(task) or {}).get("variations", {})


def attempts(problem_id):
    return [r["id"] for r in sql(
        "SELECT id FROM problem_variations WHERE task_tree_id = $1 ORDER BY position", problem_id)]


def batch(problem_ids):
    return call("POST", "/api/problems/batch", {"problem_ids": problem_ids}, draft=True)["problems"]


def show(task, text=80):
    """Печатает дерево задания в черновом виде: уровни, задачи, контрольные, попытки, теги."""
    for vpos, var in sorted(tree(task).items(), key=lambda kv: int(kv[0])):
        flag = " (скрыта)" if var["is_hidden"] else ""
        print(f"\n=== вариация {vpos} «{var['title']}» id={var['id']}{flag}")
        tags_of = {}
        for topic in var.get("topics") or []:
            for tag in topic.get("tags") or []:
                for pid in tag.get("problems") or []:
                    tags_of.setdefault(pid, []).append(tag["title"])
        for level in LEVELS:
            groups = var["levels"][level]
            for kind in ("problems", "controls"):
                items = groups[kind]
                if not items:
                    continue
                print(f"  {level} {'контрольные' if kind == 'controls' else 'задачи'}:")
                content = batch([p["id"] for p in items])
                for n, p in enumerate(items, 1):
                    hidden = " скрыта" if p["is_hidden"] else ""
                    print(f"    {n}. id={p['id']}{hidden} теги: {', '.join(tags_of.get(p['id'], [])) or '—'}")
                    for a in content.get(str(p["id"])) or content.get(p["id"]) or []:
                        c = a["content"]
                        print(f"       попытка {a['id']}: ответ {c.get('correctAnswer')} · {plain(c.get('text'), text)}")


def topics(variation_id):
    return call("GET", f"/api/topics/variations/{variation_id}")


# --- запись: структура (черновики) ---

def new_variation(task, title):
    """Новая скрытая вариация с тремя уровнями по одной пустой задаче (у каждой маркер lvlN)."""
    return call("POST", f"/tasks/{task}/variations", {"title": title})["id"]


def rename_variation(variation_id, title):
    return call("PUT", f"/tasks/variations/{variation_id}/title", {"title": title})


def insert_problem(after_id, before=False):
    return call("POST", f"/tasks/nodes/{after_id}/insert-problem" + ("?before=true" if before else ""))["problem_id"]


def move(node_id, direction, confirm=False):
    query = f"?direction={direction}" + ("&confirm=true" if confirm else "")
    return call("POST", f"/tasks/nodes/{node_id}/move{query}")


def add_attempt(problem_id):
    return call("POST", f"/api/problems/{problem_id}/attempts")["id"]


def set_content(attempt_id, text, answer, files=None):
    """Условие и ответ попытки (черновик). answer — список, как у остальных задач задания.
    files — имена из upload_condition_file, порядок задаёт суффиксы A, B…"""
    body = {"text": text, "answer": answer}
    if files is not None:
        body["files"] = files
    return call("PUT", f"/api/problems/variations/{attempt_id}/content", body)


def upload_condition_file(attempt_id, name, data):
    """Файл условия (data — bytes; в скрипт шага его кладут как base64). Возвращает имя для set_content."""
    boundary = "----content-ops-boundary"
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"solution_type\"\r\n\r\ncondition\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\n"
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(
        f"{BASE}/api/problems/variations/{attempt_id}/content-file", method="POST", data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}", "Cookie": "course_auth=" + TOKEN},
    )
    with urllib.request.urlopen(req) as res:
        return json.loads(res.read().decode())["filename"]


def set_solutions(attempt_id, code=None, analytical=None):
    """Эталонные решения пишутся сразу (не черновик), но попытка скрыта, пока не опубликована."""
    body = {}
    if code is not None:
        body["code"] = code
    if analytical is not None:
        body["analytical"] = analytical
    return call("PUT", f"/api/problems/variations/{attempt_id}/solutions", body)


def delete_problem(node_id):
    return call("DELETE", f"/tasks/nodes/{node_id}")


# --- запись: темы и теги (сразу, не черновики) ---

def create_topic(variation_id, title):
    return call("POST", f"/api/topics/variations/{variation_id}", {"title": title})["id"]


def set_topic_basic(topic_id, basic=True):
    return call("PATCH", f"/api/topics/{topic_id}", {"is_basic": basic})


def create_tag(topic_id, title):
    return call("POST", f"/api/topics/{topic_id}/tags", {"title": title})["id"]


def mark(problem_id, tag_ids, topic_ids=()):
    """Заменяет темы и теги задачи целиком; тема тега добавляется сама."""
    return call("PUT", f"/api/topics/problems/{problem_id}", {"tag_ids": list(tag_ids), "topic_ids": list(topic_ids)})


# --- запись: подсказки и слайды (черновики) ---

def save_tooltip(subject_type, subject_key, blocks):
    """blocks: [{"title", "body" (HTML), "format": "html", "locked": bool}]; ключи — см. CLAUDE.md «Info tooltips»."""
    return call("PUT", "/api/tooltips", {"subject_type": subject_type, "subject_key": str(subject_key), "blocks": blocks})


def new_slide(task_id, neighbor_id=None, side="right"):
    return call("POST", "/api/theory/slides", {"task_id": task_id, "neighbor_id": neighbor_id, "side": side})["id"]


def set_slide(slide_id, page):
    return call("PUT", f"/api/theory/slides/{slide_id}", {"text": page})
