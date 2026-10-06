import asyncio
import base64
import hashlib
import html
import ipaddress
import json
import re
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

BASE_URL = "https://kompege.ru"
USER_AGENT = "Mozilla/5.0 (compatible; course-platform)"
TIMEOUT_SECONDS = 30
RETRIES = 3
MAX_DOWNLOAD_BYTES = 80 * 1024 * 1024
ARCHIVE_TTL_SECONDS = 3600
VARIANT_TTL_SECONDS = 600
VARIANT_CACHE_SIZE = 50
DOWNLOAD_CONCURRENCY = 4
NUM_TASKS = 27
ARCHIVED_NUMBER = 100

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"}
IMAGE_MIME_EXTENSIONS = {"png": ".png", "jpeg": ".jpg", "jpg": ".jpg", "gif": ".gif", "webp": ".webp", "svg+xml": ".svg"}
FORBIDDEN_EXTENSIONS = {".exe", ".bat", ".cmd", ".com", ".msi", ".sh", ".ps1", ".scr", ".vbs", ".jar", ".html", ".htm", ".js"}

ALLOWED_TAGS = {
    "p", "div", "br", "b", "strong", "i", "em", "u", "s", "ul", "ol", "li",
    "pre", "code", "img", "a", "span", "blockquote", "h3",
    "sup", "sub", "table", "thead", "tbody", "tr", "td", "th", "caption",
}
DROPPED_TAGS = {
    "script", "style", "iframe", "object", "embed", "link", "meta", "svg", "math",
    "template", "noscript", "form", "input", "button", "textarea", "select", "video", "audio",
}
VOID_TAGS = {"br", "img", "input", "meta", "link", "embed"}
DATA_IMAGE = re.compile(r"^data:image/([a-z0-9.+-]+);base64,(.+)$", re.I | re.S)
ARCHIVE_TOKEN = re.compile(
    r'<h1[^>]*>(.*?)</h1>'
    r'|<span style="font-weight:\s*600;?"[^>]*>(.*?)</span>'
    r'|<a href="/variant\?kim=(\d+)"[^>]*>(.*?)</a>',
    re.S,
)

_archive_cache: tuple[float, list | None] = (0.0, None)
_variant_cache: dict[int, tuple[float, dict]] = {}


class KompegeError(Exception):
    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


def check_public_url(url: str) -> None:
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise KompegeError("Недопустимая ссылка", 400)
    try:
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        addresses = {info[4][0] for info in socket.getaddrinfo(parsed.hostname, port, type=socket.SOCK_STREAM)}
    except (OSError, ValueError) as error:
        raise KompegeError("kompege.ru не отвечает, попробуйте позже") from error
    if not addresses or any(not ipaddress.ip_address(address.split("%")[0]).is_global for address in addresses):
        raise KompegeError("Ссылка ведёт во внутреннюю сеть", 400)


class _PublicRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_public_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_opener = urllib.request.build_opener(_PublicRedirects)


def _fetch(url: str) -> bytes:
    check_public_url(url)
    last = None
    for attempt in range(RETRIES):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with _opener.open(request, timeout=TIMEOUT_SECONDS) as response:
                data = response.read(MAX_DOWNLOAD_BYTES + 1)
            if len(data) > MAX_DOWNLOAD_BYTES:
                raise KompegeError("Файл на kompege.ru слишком большой")
            return data
        except urllib.error.HTTPError as error:
            if error.code == 404:
                raise KompegeError("Не найдено на kompege.ru", 404) from error
            last = error
        except (urllib.error.URLError, OSError) as error:
            last = error
        time.sleep(1 + attempt)
    raise KompegeError("kompege.ru не отвечает, попробуйте позже") from last


async def fetch(url: str, limit: asyncio.Semaphore | None = None) -> bytes:
    if limit is None:
        return await asyncio.to_thread(_fetch, url)
    async with limit:
        return await asyncio.to_thread(_fetch, url)


def absolute_url(src: str) -> str:
    src = src.strip()
    if src.startswith("//"):
        return "https:" + src
    if src.startswith("/"):
        return BASE_URL + src
    return src


def plain_text(fragment: str) -> str:
    text = re.sub(r"<[^>]+>", " ", fragment).replace("\\xA0", " ")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def parse_kim(source: str) -> int | None:
    text = source.strip()
    match = re.search(r"kim[=/](\d+)", text) or re.fullmatch(r"(\d{5,10})", text)
    return int(match.group(1)) if match else None


async def archive() -> list[dict]:
    global _archive_cache
    stamp, cached = _archive_cache
    if cached is not None and time.monotonic() - stamp < ARCHIVE_TTL_SECONDS:
        return cached
    page = (await fetch(f"{BASE_URL}/")).decode("utf-8", "replace")
    entry = re.search(r'src="(/assets/index-[^"]+\.js)"', page)
    if entry is None:
        raise KompegeError("Не удалось прочитать архив kompege.ru")
    bundle = (await fetch(BASE_URL + entry.group(1))).decode("utf-8", "replace")
    chunk = re.search(r"assets/(ArchivePage-[A-Za-z0-9_-]+\.js)", bundle)
    if chunk is None:
        raise KompegeError("Не удалось прочитать архив kompege.ru")
    source = (await fetch(f"{BASE_URL}/assets/{chunk.group(1)}")).decode("utf-8", "replace")

    year = group = ""
    seen: set[int] = set()
    variants = []
    for match in ARCHIVE_TOKEN.finditer(source):
        if match.group(1) is not None:
            heading = plain_text(match.group(1))
            found = re.search(r"\d{4}/\d{2}", heading)
            year = found.group(0) if found else heading
            group = ""
        elif match.group(2) is not None:
            group = plain_text(match.group(2))
        else:
            kim = int(match.group(3))
            if kim in seen:
                continue
            seen.add(kim)
            variants.append({"kim": kim, "title": plain_text(match.group(4)) or str(kim), "year": year, "group": group})
    if not variants:
        raise KompegeError("Не удалось прочитать архив kompege.ru")
    _archive_cache = (time.monotonic(), variants)
    return variants


async def archive_entry(kim: int) -> dict | None:
    try:
        variants = await archive()
    except KompegeError:
        return None
    return next((v for v in variants if v["kim"] == kim), None)


async def variant(kim: int) -> dict:
    hit = _variant_cache.get(kim)
    if hit is not None and time.monotonic() - hit[0] < VARIANT_TTL_SECONDS:
        return hit[1]
    try:
        raw = await fetch(f"{BASE_URL}/api/v1/variant/kim/{kim}")
    except KompegeError as error:
        if error.status == 404:
            raise KompegeError(f"Вариант {kim} не найден на kompege.ru", 404) from error
        raise
    try:
        data = json.loads(raw)
    except ValueError as error:
        raise KompegeError("kompege.ru вернул непонятный ответ") from error
    if not isinstance(data, dict) or not isinstance(data.get("tasks"), list) or not data["tasks"]:
        raise KompegeError(f"В варианте {kim} нет заданий", 404)
    if len(_variant_cache) >= VARIANT_CACHE_SIZE:
        _variant_cache.pop(min(_variant_cache, key=lambda k: _variant_cache[k][0]))
    _variant_cache[kim] = (time.monotonic(), data)
    return data


def as_list(value) -> list:
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return []
    return value if isinstance(value, list) else []


def task_number(task: dict) -> int | None:
    try:
        return int(str(task.get("number")).strip())
    except ValueError:
        return None


def current_tasks(tasks: list) -> list:
    return [task for task in tasks if (task_number(task) or 0) < ARCHIVED_NUMBER]


def suggest_numbers(tasks: list) -> list[int | None]:
    numbers: list[int | None] = []
    for task in tasks:
        number = task_number(task)
        numbers.append(number if number is not None and 1 <= number <= NUM_TASKS else None)
    return numbers


def slot_plan(numbers: list[int | None]) -> list[tuple[int, int | None]]:
    plan: list[tuple[int, int | None]] = []
    for exam_number in range(1, NUM_TASKS + 1):
        indexes = [index for index, number in enumerate(numbers) if number == exam_number]
        plan.extend((exam_number, index) for index in indexes or [None])
    return plan


def answer_values(key) -> list[str]:
    if key is None:
        return []
    return str(key).replace("\\n", "\n").split()


def file_items(task: dict) -> list[dict]:
    items = []
    for item in as_list(task.get("files")):
        if not isinstance(item, dict) or not isinstance(item.get("url"), str):
            continue
        url = absolute_url(item["url"])
        name = Path(str(item.get("name") or "")).name or Path(url.split("?")[0]).name
        items.append({"url": url, "name": name})
    return items


class _Sanitizer(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self.stack: list[str] = []
        self.skip = 0
        self.images: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag in DROPPED_TAGS:
            if tag not in VOID_TAGS:
                self.skip += 1
            return
        if self.skip or tag not in ALLOWED_TAGS:
            return
        attributes = {name: value or "" for name, value in attrs}
        if tag == "img":
            self._image(attributes)
            return
        extra = ""
        if tag == "a":
            href = absolute_url(attributes.get("href", ""))
            if re.match(r"^(https?:|mailto:)", href, re.I):
                extra = f' href="{html.escape(href)}" target="_blank" rel="noreferrer"'
        if tag in ("td", "th"):
            for name in ("colspan", "rowspan"):
                if attributes.get(name, "").isdigit():
                    extra += f' {name}="{attributes[name]}"'
        self.out.append(f"<{tag}{extra}>")
        if tag not in VOID_TAGS:
            self.stack.append(tag)

    def _image(self, attributes):
        src = absolute_url(attributes.get("src", ""))
        if not (re.match(r"^https?://", src, re.I) or DATA_IMAGE.match(src)):
            return
        width = re.search(r"width:\s*(\d+)px", attributes.get("style", ""))
        width_value = int(width.group(1)) if width else int(attributes["width"]) if attributes.get("width", "").isdigit() else 0
        style = f' style="width:{min(width_value, 2000)}px; max-width:100%;"' if width_value > 0 else ' style="max-width:100%;"'
        self.out.append(f'<img src="{image_placeholder(len(self.images))}"{style}>')
        self.images.append(src)

    def handle_endtag(self, tag):
        if tag in DROPPED_TAGS:
            if tag not in VOID_TAGS and self.skip:
                self.skip -= 1
            return
        if self.skip or tag not in self.stack:
            return
        while self.stack:
            open_tag = self.stack.pop()
            self.out.append(f"</{open_tag}>")
            if open_tag == tag:
                break

    def handle_data(self, data):
        if self.skip:
            return
        if "pre" not in self.stack and "code" not in self.stack:
            data = data.replace("\\(", "$").replace("\\)", "$").replace("\\[", "$$").replace("\\]", "$$")
        self.out.append(html.escape(data, quote=False))

    def result(self) -> str:
        self.close()
        while self.stack:
            self.out.append(f"</{self.stack.pop()}>")
        return "".join(self.out).strip()


def image_placeholder(index: int) -> str:
    return f"kompege-image-{index}"


def sanitize(text: str) -> tuple[str, list[str]]:
    parser = _Sanitizer()
    parser.feed(text)
    return parser.result(), parser.images


def store(directory: Path, data: bytes, extension: str) -> str:
    directory.mkdir(parents=True, exist_ok=True)
    name = f"{hashlib.sha256(data).hexdigest()[:24]}{extension}"
    path = directory / name
    if not path.exists():
        path.write_bytes(data)
    return name


async def _image(src: str, directory: Path, limit: asyncio.Semaphore) -> str | None:
    embedded = DATA_IMAGE.match(src)
    if embedded:
        extension = IMAGE_MIME_EXTENSIONS.get(embedded.group(1).lower())
        if extension is None:
            return None
        try:
            data = base64.b64decode(embedded.group(2), validate=False)
        except ValueError:
            return None
        return store(directory, data, extension)
    extension = Path(src.split("?")[0]).suffix.lower()
    if extension not in IMAGE_EXTENSIONS:
        extension = ".png"
    try:
        data = await fetch(src, limit)
    except KompegeError:
        return None
    return store(directory, data, extension)


async def build_content(task: dict, number: int, api_base: str, directory: Path, limit: asyncio.Semaphore) -> tuple[dict, list[str]]:
    warnings: list[str] = []
    text, images = sanitize(str(task.get("text") or ""))
    stored = await asyncio.gather(*(_image(src, directory, limit) for src in images))
    for index, (src, name) in enumerate(zip(images, stored)):
        if name is None:
            warnings.append(f"Задание {number}: не удалось сохранить картинку, оставлена ссылка на kompege.ru")
            url = src if not src.startswith("data:") else ""
        else:
            url = f"{api_base}/uploads/test-files/{name}"
        text = text.replace(f'"{image_placeholder(index)}"', f'"{html.escape(url)}"', 1)

    files = []
    for item in file_items(task):
        extension = Path(item["name"]).suffix.lower()
        if extension in FORBIDDEN_EXTENSIONS:
            warnings.append(f"Задание {number}: файл «{item['name']}» пропущен — недопустимый тип")
            continue
        try:
            data = await fetch(item["url"], limit)
        except KompegeError:
            warnings.append(f"Задание {number}: не удалось скачать файл «{item['name']}»")
            continue
        files.append({"filename": store(directory, data, extension), "name": item["name"]})

    content = {
        "text": text,
        "answer": answer_values(task.get("key")),
        "solutions": {"analytical": [], "spreadsheet": [], "code": []},
        "files": files,
    }
    return content, warnings
