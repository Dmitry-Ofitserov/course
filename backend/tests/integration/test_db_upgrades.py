from pathlib import Path

import pytest

from app import db_upgrades
from app.db_upgrades import UpgradeError, differences, expected_structure, prepare, schema_drift, upgrade_files

BASELINE = Path(__file__).parent / "schema_baseline.sql"


def write(directory: Path, name: str, sql: str) -> Path:
    directory.mkdir(exist_ok=True)
    (directory / name).write_text(sql, encoding="utf-8")
    return directory


async def column_exists(db, table: str, column: str) -> bool:
    return bool(await db.fetchval(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2",
        table, column,
    ))


async def test_a_fresh_database_matches_schema_sql(db):
    assert await schema_drift(db) == []


async def test_the_baseline_plus_every_upgrade_equals_schema_sql(db):
    tx = db.transaction()
    await tx.start()
    try:
        await db.execute("CREATE SCHEMA zz_base")
        await db.execute("SET LOCAL search_path TO zz_base")
        await db.execute(BASELINE.read_text(encoding="utf-8"))
        await db.execute(
            "CREATE TABLE IF NOT EXISTS schema_upgrades (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
        )
        for _name, sql in upgrade_files():
            await db.execute(sql)
        upgraded = await db_upgrades._structure(db, "zz_base")
        problems = differences(upgraded, await expected_structure(db))
    finally:
        await tx.rollback()
    assert problems == [], "schema.sql изменён без файла в backend/upgrades/: " + "; ".join(problems)


async def test_an_upgrade_runs_once_and_is_recorded(db, tmp_path):
    folder = write(tmp_path / "up", "001_touch_topics.sql", "UPDATE topics SET title = title")
    assert await prepare(db, directory=folder, log=lambda _m: None) == ["001_touch_topics.sql"]
    assert await db.fetchval("SELECT count(*) FROM schema_upgrades WHERE name = '001_touch_topics.sql'") == 1
    assert await prepare(db, directory=folder, log=lambda _m: None) == []


async def test_a_failing_upgrade_changes_nothing(db, tmp_path):
    folder = write(tmp_path / "up", "001_broken.sql", "ALTER TABLE topics ADD COLUMN note text; ALTER TABLE nowhere ADD COLUMN x int")
    with pytest.raises(UpgradeError, match="001_broken.sql"):
        await prepare(db, directory=folder, log=lambda _m: None)
    assert not await column_exists(db, "topics", "note")
    assert await db.fetchval("SELECT count(*) FROM schema_upgrades WHERE name = '001_broken.sql'") == 0


async def test_a_dry_run_reports_but_leaves_the_database_alone(db, tmp_path):
    folder = write(tmp_path / "up", "001_touch_topics.sql", "UPDATE topics SET title = title")
    assert await prepare(db, directory=folder, dry_run=True, log=lambda _m: None) == ["001_touch_topics.sql"]
    assert await db.fetchval("SELECT count(*) FROM schema_upgrades WHERE name = '001_touch_topics.sql'") == 0


async def test_a_structure_that_drifts_from_schema_sql_is_refused(db, tmp_path):
    folder = write(tmp_path / "up", "001_extra.sql", "ALTER TABLE topics ADD COLUMN note text")
    with pytest.raises(UpgradeError, match="лишняя колонка topics.note"):
        await prepare(db, directory=folder, dry_run=True, log=lambda _m: None)
    assert not await column_exists(db, "topics", "note")
    with pytest.raises(UpgradeError, match="лишняя колонка topics.note"):
        await prepare(db, directory=folder, log=lambda _m: None)


async def test_an_existing_database_without_the_bookkeeping_table_gets_it(db, tmp_path):
    await db.execute("DROP TABLE schema_upgrades")
    assert await prepare(db, directory=tmp_path, log=lambda _m: None) == []
    assert await db.fetchval("SELECT to_regclass('public.schema_upgrades') IS NOT NULL")


async def test_column_order_and_unvalidated_keys_are_not_drift(db):
    await db.execute("ALTER TABLE topics DROP COLUMN title")
    await db.execute("ALTER TABLE topics ADD COLUMN title text")
    await db.execute("ALTER TABLE topics_has_task_tree DROP CONSTRAINT topics_has_task_tree_topic_id_fkey")
    await db.execute(
        "ALTER TABLE topics_has_task_tree ADD CONSTRAINT topics_has_task_tree_topic_id_fkey "
        "FOREIGN KEY (topic_id) REFERENCES topics(id) NOT VALID"
    )
    assert await schema_drift(db) == []


async def test_a_database_restored_from_a_dump_is_not_drift(db):
    checks = await db.fetch(
        """
        SELECT c.relname AS table_name, con.conname AS name, pg_get_constraintdef(con.oid) AS definition
        FROM pg_constraint con
        JOIN pg_class c ON c.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND con.contype = 'c'
        """
    )
    assert checks
    for row in checks:
        await db.execute(f'ALTER TABLE {row["table_name"]} DROP CONSTRAINT {row["name"]}')
        await db.execute(f'ALTER TABLE {row["table_name"]} ADD CONSTRAINT {row["name"]} {row["definition"]}')
    partial = await db.fetch("SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexdef LIKE '% WHERE %'")
    assert partial
    for row in partial:
        await db.execute(f'DROP INDEX {row["indexname"]}')
        await db.execute(row["indexdef"])
    assert await schema_drift(db) == []


async def test_a_changed_check_rule_is_still_drift(db):
    await db.execute("ALTER TABLE users DROP CONSTRAINT users_login_safe")
    await db.execute("ALTER TABLE users ADD CONSTRAINT users_login_safe CHECK (length(login) <= 128)")
    problems = await schema_drift(db)
    assert any("users_login_safe" in p or "length login <= 128" in p for p in problems), problems
