from pathlib import Path
from string import ascii_uppercase

from .routes.lessons import _tree_index

VARIATION_LETTERS = [
    "а", "б", "в", "г", "д", "е", "ж", "и", "к", "л", "м", "н", "п",
    "р", "с", "т", "у", "ф", "х", "ц", "ш", "щ", "э", "ю", "я",
]

LATIN_LETTERS = "abcdefghijklmnopqrstuvwxyz"


def _letters(index: int) -> list:
    cyrillic = VARIATION_LETTERS[index] if index < len(VARIATION_LETTERS) else None
    latin = LATIN_LETTERS[index] if index < len(LATIN_LETTERS) else None
    return [letter for letter in (cyrillic, latin) if letter]


def _stored_names(content) -> list:
    if not isinstance(content, dict):
        return []
    names = []
    for item in (content.get("files") or []):
        if isinstance(item, str):
            names.append(item)
        elif isinstance(item, dict) and isinstance(item.get("filename"), str):
            names.append(item["filename"])
    return names


async def build_index(conn):
    """Имена файлов условия выводятся из координат задачи: «17.а.1.2.1.txt».

    На диске файл лежит под непрозрачным именем, поэтому перемещение задачи или
    попытки само переименовывает её файлы — хранить координатное имя нельзя.
    """
    coords, _by_coords = await _tree_index(conn)

    variations = await conn.fetch(
        """
        SELECT v.position AS variation_position, t.position AS task_position
        FROM task_tree v JOIN task_tree t ON v.parent_id = t.id
        WHERE t.parent_id IS NULL AND NOT v.is_hidden
        ORDER BY t.position, v.position, v.id
        """
    )
    letters_by_variation = {}
    seen_by_task = {}
    for row in variations:
        task_position = row["task_position"]
        index = seen_by_task.get(task_position, 0)
        seen_by_task[task_position] = index + 1
        letters_by_variation[(task_position, row["variation_position"])] = _letters(index)

    attempts = await conn.fetch(
        """
        SELECT id, task_tree_id, position, is_hidden, content
        FROM problem_variations
        ORDER BY task_tree_id, position, id
        """
    )

    files_by_attempt = {}
    base_by_attempt = {}
    by_name = {}
    names_by_base = {}
    visible_seen = {}
    hidden_run = {}
    for attempt in attempts:
        problem_id = attempt["task_tree_id"]
        if attempt["is_hidden"]:
            run = hidden_run.get(problem_id, 0) + 1
            hidden_run[problem_id] = run
            number = f"{visible_seen.get(problem_id, 0)}.{run}"
        else:
            visible = visible_seen.get(problem_id, 0) + 1
            visible_seen[problem_id] = visible
            hidden_run[problem_id] = 0
            number = str(visible)

        key = coords.get(problem_id)
        if key is None:
            continue
        task_position, variation_position, level, problem_number = key
        letters = letters_by_variation.get((task_position, variation_position))
        if not letters:
            continue
        bases = [
            f"{task_position}.{letter}.{level}.{problem_number}.{number}"
            for letter in letters
        ]
        base_by_attempt[attempt["id"]] = bases[0]

        stored = _stored_names(attempt["content"])
        entries = []
        for index, filename in enumerate(stored):
            extension = Path(filename).suffix
            suffix = f".{ascii_uppercase[index]}" if len(stored) > 1 and index < len(ascii_uppercase) else ""
            entries.append({
                "filename": filename,
                "name": f"{bases[0]}{suffix}{extension}",
                "base": bases[0],
                "ext": extension,
            })
            for base in bases:
                for alias in (f"{base}{suffix}{extension}", f"{base}{suffix}"):
                    by_name.setdefault(alias.lower(), (attempt["id"], filename, entries[-1]["name"]))
                names_by_base.setdefault(base.lower(), []).append(entries[-1]["name"])
        if entries:
            files_by_attempt[attempt["id"]] = entries

    return files_by_attempt, base_by_attempt, by_name, names_by_base


def normalize_requested(name: str) -> str:
    return name.strip().strip("\"'").lower()


def suggestions_for(requested: str, names_by_base: dict) -> list:
    """Что предложить, когда имя не нашлось: у задачи с несколькими файлами
    работают только имена с буквой (…A.txt, …B.txt), без неё — нет."""
    stem = requested
    for _ in range(2):
        names = names_by_base.get(stem)
        if names:
            return names
        stem = stem.rsplit(".", 1)[0] if "." in stem else stem
    return []
