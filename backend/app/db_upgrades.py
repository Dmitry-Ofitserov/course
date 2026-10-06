import re
from pathlib import Path

import asyncpg

BACKEND_DIR = Path(__file__).resolve().parent.parent
SCHEMA_FILE = BACKEND_DIR / "schema.sql"
UPGRADES_DIR = BACKEND_DIR / "upgrades"
UPGRADE_NAME = re.compile(r"^(\d{3})_[a-z0-9_]+\.sql$")
LOCK_KEY = 727401
SCRATCH_SCHEMA = "zz_expected_schema"


class UpgradeError(Exception):
    pass


class _Rollback(Exception):
    pass


def upgrade_files(directory: Path = UPGRADES_DIR) -> list[tuple[str, str]]:
    if not directory.exists():
        return []
    files = []
    numbers = set()
    for path in sorted(directory.glob("*.sql")):
        match = UPGRADE_NAME.match(path.name)
        if match is None:
            raise UpgradeError(f"Неверное имя файла обновления: {path.name} (нужно 001_описание.sql)")
        if match.group(1) in numbers:
            raise UpgradeError(f"Номер {match.group(1)} использован дважды")
        numbers.add(match.group(1))
        files.append((path.name, path.read_text(encoding="utf-8")))
    return files


def _strip(text: str | None, schemas: tuple[str, ...]) -> str | None:
    if text is None:
        return None
    for schema in schemas:
        text = text.replace(f"{schema}.", "")
    return text.replace(" NOT VALID", "")


def _shape(text: str | None, schemas: tuple[str, ...]) -> str | None:
    text = _strip(text, schemas)
    if text is None:
        return None
    return re.sub(r"\s+", " ", re.sub(r"\s*([()])\s*", " ", text)).strip()


async def _structure(conn: asyncpg.Connection, schema: str) -> dict:
    schemas = (schema, "public", SCRATCH_SCHEMA)
    columns = await conn.fetch(
        """
        SELECT c.relname AS table_name, a.attname AS column_name,
               format_type(a.atttypid, a.atttypmod) AS type, a.attnotnull AS not_null,
               pg_get_expr(d.adbin, d.adrelid) AS default_value
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
        LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
        WHERE n.nspname = $1 AND c.relkind = 'r'
        """,
        schema,
    )
    constraints = await conn.fetch(
        """
        SELECT c.relname AS table_name, pg_get_constraintdef(con.oid) AS definition
        FROM pg_constraint con
        JOIN pg_class c ON c.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = $1
        """,
        schema,
    )
    indexes = await conn.fetch(
        "SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = $1", schema
    )
    return {
        "tables": {row["table_name"] for row in columns},
        "columns": {
            (row["table_name"], row["column_name"]): (
                row["type"], row["not_null"], _shape(row["default_value"], schemas)
            )
            for row in columns
        },
        "constraints": {(row["table_name"], _shape(row["definition"], schemas)) for row in constraints},
        "indexes": {(row["tablename"], _shape(row["indexdef"], schemas)) for row in indexes},
    }


async def expected_structure(conn: asyncpg.Connection, schema_sql: str | None = None) -> dict:
    sql = SCHEMA_FILE.read_text(encoding="utf-8") if schema_sql is None else schema_sql
    result: dict = {}
    try:
        async with conn.transaction():
            await conn.execute(f"CREATE SCHEMA {SCRATCH_SCHEMA}")
            await conn.execute(f"SET LOCAL search_path TO {SCRATCH_SCHEMA}")
            await conn.execute(sql)
            result = await _structure(conn, SCRATCH_SCHEMA)
            raise _Rollback()
    except _Rollback:
        pass
    return result


def differences(actual: dict, expected: dict) -> list[str]:
    problems = []
    for table in sorted(expected["tables"] - actual["tables"]):
        problems.append(f"нет таблицы {table}")
    for table in sorted(actual["tables"] - expected["tables"]):
        problems.append(f"лишняя таблица {table}")
    shared = expected["tables"] & actual["tables"]
    for key in sorted(set(expected["columns"]) | set(actual["columns"])):
        if key[0] not in shared:
            continue
        want, have = expected["columns"].get(key), actual["columns"].get(key)
        name = f"{key[0]}.{key[1]}"
        if have is None:
            problems.append(f"нет колонки {name}")
        elif want is None:
            problems.append(f"лишняя колонка {name}")
        elif want != have:
            problems.append(f"колонка {name}: ожидается {want}, в базе {have}")
    for kind, title in (("constraints", "ограничение"), ("indexes", "индекс")):
        for table, definition in sorted(expected[kind] - actual[kind]):
            if table in shared:
                problems.append(f"нет: {title} {table}: {definition}")
        for table, definition in sorted(actual[kind] - expected[kind]):
            if table in shared:
                problems.append(f"лишнее: {title} {table}: {definition}")
    return problems


async def schema_drift(conn: asyncpg.Connection, schema: str = "public") -> list[str]:
    return differences(await _structure(conn, schema), await expected_structure(conn))


async def _initialized(conn: asyncpg.Connection) -> bool:
    return bool(await conn.fetchval("SELECT to_regclass('public.users') IS NOT NULL"))


async def _apply(conn: asyncpg.Connection, files: list[tuple[str, str]], log) -> list[str]:
    if not await _initialized(conn):
        async with conn.transaction():
            await conn.execute(SCHEMA_FILE.read_text(encoding="utf-8"))
            await conn.executemany(
                "INSERT INTO schema_upgrades (name) VALUES ($1) ON CONFLICT DO NOTHING",
                [(name,) for name, _sql in files],
            )
        log("База создана из schema.sql.")
        return []

    await conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_upgrades (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
    )
    done = {row["name"] for row in await conn.fetch("SELECT name FROM schema_upgrades")}
    applied = []
    for name, sql in files:
        if name in done:
            continue
        try:
            async with conn.transaction():
                await conn.execute(sql)
                await conn.execute("INSERT INTO schema_upgrades (name) VALUES ($1)", name)
        except Exception as error:
            raise UpgradeError(f"Обновление {name} не применилось и откатилось: {error}") from error
        applied.append(name)
        log(f"Применено обновление базы: {name}")
    return applied


async def prepare(conn: asyncpg.Connection, *, dry_run: bool = False, log=print, directory: Path = UPGRADES_DIR) -> list[str]:
    files = upgrade_files(directory)
    await conn.execute("SELECT pg_advisory_lock($1)", LOCK_KEY)
    try:
        if not dry_run:
            applied = await _apply(conn, files, log)
            problems = await schema_drift(conn)
            if problems:
                raise UpgradeError("База не совпадает со schema.sql:\n  " + "\n  ".join(problems))
            return applied

        applied: list[str] = []
        problems: list[str] = []
        try:
            async with conn.transaction():
                applied = await _apply(conn, files, log)
                problems = await schema_drift(conn)
                raise _Rollback()
        except _Rollback:
            pass
        if problems:
            raise UpgradeError("После обновления база не совпадёт со schema.sql:\n  " + "\n  ".join(problems))
        return applied
    finally:
        await conn.execute("SELECT pg_advisory_unlock($1)", LOCK_KEY)
