import os
import time
import unicodedata
from collections import deque
from pathlib import Path

from fastapi import HTTPException

PUBLIC_URL = os.getenv("PUBLIC_URL", "http://localhost").rstrip("/")
ALLOWED_ORIGINS = {PUBLIC_URL} | {
    origin.strip().rstrip("/") for origin in os.getenv("EXTRA_ORIGINS", "").split(",") if origin.strip()
}
COOKIE_SECURE = PUBLIC_URL.startswith("https://")
DOCS_ENABLED = os.getenv("DOCS_ENABLED") == "1"

MIN_PASSWORD_LENGTH = 6
MIN_SECRET_LENGTH = 32
KNOWN_DEV_SECRETS = {
    "CHANGE_ME_INSECURE_DEV_SECRET",
    "fz38ZDi6yeON2CT4OvF1U3qpz4U0T-r_gEjc7odsO2ed0IodI_-ydRy8OEhMErsq",
}

THROTTLE_WINDOW_SECONDS = 15 * 60
ACCOUNT_FAILURE_LIMIT = 10
IP_FAILURE_LIMIT = 30


def origin_allowed(origin: str | None) -> bool:
    return origin is None or origin.rstrip("/") in ALLOWED_ORIGINS


def check_secret(secret: str) -> None:
    if COOKIE_SECURE and (len(secret) < MIN_SECRET_LENGTH or secret in KNOWN_DEV_SECRETS):
        raise RuntimeError(
            "AUTH_SECRET не задан или небезопасен: сгенерируйте новый "
            "(python -c \"import secrets; print(secrets.token_urlsafe(48))\") и пропишите в .env"
        )


MAX_LOGIN_LENGTH = 64
MAX_THROTTLE_KEYS = 10_000


def validate_login(raw: str) -> str:
    login = (raw or "").strip()
    if not login:
        raise HTTPException(status_code=400, detail="Имя не может быть пустым")
    if len(login) > MAX_LOGIN_LENGTH:
        raise HTTPException(status_code=400, detail="Имя слишком длинное")
    if (
        login.startswith(".")
        or any(ch in "/\\" for ch in login)
        or any(unicodedata.category(ch) in ("Cc", "Cf", "Zl", "Zp") for ch in login)
    ):
        raise HTTPException(status_code=400, detail="Имя содержит недопустимые символы")
    return login


def child_dir(base: Path, name: str) -> Path:
    path = (base / name).resolve()
    if path.parent != base.resolve() or not name or name.startswith("."):
        raise HTTPException(status_code=400, detail="Недопустимое имя папки")
    return path


def app_route(route) -> bool:
    return (
        isinstance(route, str) and 0 < len(route) <= 512 and route.startswith("/")
        and not route.startswith(("//", "/\\")) and not any(unicodedata.category(ch) == "Cc" for ch in route)
    )


def check_password(password: str) -> None:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(status_code=400, detail=f"Пароль должен быть не короче {MIN_PASSWORD_LENGTH} символов")


class Throttle:
    def __init__(self, limit: int, window: float = THROTTLE_WINDOW_SECONDS):
        self.limit = limit
        self.window = window
        self.failures: dict[str, deque] = {}

    def _recent(self, key: str) -> deque:
        stamps = self.failures.get(key)
        if stamps is None:
            return deque()
        cutoff = time.monotonic() - self.window
        while stamps and stamps[0] < cutoff:
            stamps.popleft()
        if not stamps:
            del self.failures[key]
        return stamps

    def blocked(self, key: str) -> bool:
        return len(self._recent(key)) >= self.limit

    def fail(self, key: str) -> None:
        self._recent(key)
        if len(self.failures) >= MAX_THROTTLE_KEYS:
            for stale in list(self.failures):
                self._recent(stale)
        self.failures.setdefault(key, deque()).append(time.monotonic())

    def clear(self, key: str) -> None:
        self.failures.pop(key, None)


ACCOUNT_THROTTLE = Throttle(ACCOUNT_FAILURE_LIMIT)
IP_THROTTLE = Throttle(IP_FAILURE_LIMIT)
TOO_MANY_ATTEMPTS = "Слишком много неудачных попыток входа. Попробуйте через 15 минут."
