"""Заменяет адрес бэкенда, вшитый в сохранённый контент (картинки в слайдах, вариантах, подсказках, на досках).

    python scripts/rewrite_urls.py http://localhost:8000 https://example.ru/backend [--dry-run]
"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import asyncpg

from app import database

TEXT_TYPES = ("json", "jsonb", "text", "character varying")


async def main(old: str, new: str, dry_run: bool) -> None:
    conn = await asyncpg.connect(
        user=database.DB_USER, password=database.DB_PASSWORD, host=database.DB_HOST, database=database.DB_NAME,
    )
    try:
        columns = await conn.fetch(
            """
            SELECT table_name, column_name, data_type FROM information_schema.columns
            WHERE table_schema = 'public' AND data_type = ANY($1::text[])
            ORDER BY table_name, column_name
            """,
            list(TEXT_TYPES),
        )
        total = 0
        async with conn.transaction():
            for column in columns:
                table, name, kind = column["table_name"], column["column_name"], column["data_type"]
                cast = f"::{kind}" if kind in ("json", "jsonb") else ""
                where = f'strpos("{name}"::text, $1) > 0'
                count = await conn.fetchval(f'SELECT count(*) FROM "{table}" WHERE {where}', old)
                if not count:
                    continue
                total += count
                print(f"{table}.{name}: {count}")
                if not dry_run:
                    await conn.execute(
                        f'UPDATE "{table}" SET "{name}" = replace("{name}"::text, $1, $2){cast} WHERE {where}',
                        old, new,
                    )
        print(f"{'Найдено' if dry_run else 'Заменено'} строк: {total}")
    finally:
        await conn.close()


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--dry-run"]
    if len(args) != 2:
        sys.exit(__doc__)
    asyncio.run(main(args[0].rstrip("/"), args[1].rstrip("/"), "--dry-run" in sys.argv))
