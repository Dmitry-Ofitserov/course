from pathlib import Path

KINDS = ("code", "analytical", "spreadsheet")


def is_hidden(item) -> bool:
    return isinstance(item, dict) and bool(item.get("hidden"))


def file_name(item) -> str | None:
    if isinstance(item, str):
        return Path(item).name or None
    if isinstance(item, dict) and isinstance(item.get("name"), str):
        return Path(item["name"]).name or None
    return None


def all_solutions(solutions) -> dict:
    solutions = solutions if isinstance(solutions, dict) else {}
    return {kind: list(solutions.get(kind) or []) for kind in KINDS}


def public_page(page):
    """Страница без доски: всё за рамкой слайда хранится только для правок."""
    if isinstance(page, dict) and "board" in page:
        return {k: v for k, v in page.items() if k != "board"}
    return page


def board_images(board) -> list[str]:
    if not isinstance(board, dict) or not isinstance(board.get("objects"), list):
        return []
    return [
        o["src"] for o in board["objects"]
        if isinstance(o, dict) and o.get("type") == "image" and isinstance(o.get("src"), str)
    ]


def public_solutions(solutions) -> dict:
    """То, что видит ученик: непустой код, нескрытые страницы и таблицы."""
    full = all_solutions(solutions)
    return {
        "code": [code for code in full["code"] if isinstance(code, str) and code.strip()],
        "analytical": [public_page(page) for page in full["analytical"] if not is_hidden(page)],
        "spreadsheet": [item for item in full["spreadsheet"] if not is_hidden(item)],
    }
