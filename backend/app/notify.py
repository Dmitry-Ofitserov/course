from typing import Any, Awaitable, Callable

Listener = Callable[[int, dict], Awaitable[None]]

_listeners: list[Listener] = []


def on_invalidate(listener: Listener) -> None:
    _listeners.append(listener)


async def invalidate(user_id: int | None, scope: str, **fields: Any) -> None:
    if user_id is None or not _listeners:
        return
    payload = {"type": "invalidate", "scope": scope, "userId": user_id, **fields}
    for listener in list(_listeners):
        try:
            await listener(user_id, payload)
        except Exception as error:
            print(f"[notify] не удалось разослать {scope}: {error}")
