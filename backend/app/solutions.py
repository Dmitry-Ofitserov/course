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


def public_solutions(solutions) -> dict:
    """То, что видит ученик: непустой код, нескрытые страницы и таблицы."""
    full = all_solutions(solutions)
    return {
        "code": [code for code in full["code"] if isinstance(code, str) and code.strip()],
        "analytical": [page for page in full["analytical"] if not is_hidden(page)],
        "spreadsheet": [item for item in full["spreadsheet"] if not is_hidden(item)],
    }
