# Database upgrades

Every change to `../schema.sql` that an existing database must also receive gets a file here:
`NNN_short_name.sql` (three-digit number, lowercase, underscores), applied once, in number order,
each in its own transaction, when the backend starts. `schema_upgrades` records which ran.

- A fresh database is built from `schema.sql` and every file here is marked as applied, so
  `schema.sql` must always describe the result of all of them.
- After upgrading, the backend compares the live structure with `schema.sql` and refuses to start
  on any difference, listing it.
- `./start.sh` first runs the same upgrades against the real database inside a transaction that is
  rolled back (`bootstrap_auth.py --dry-run`), so a failing upgrade never replaces the running site.
- `tests/integration/schema_baseline.sql` is the schema every real database had when this
  mechanism was introduced; a test applies every file here to it and requires the result to equal
  `schema.sql`. Never edit the baseline and never edit a file that has already been deployed:
  add a new one.
- Data changes (backfills, renames of stored values) go in the same file as the structure change
  they belong to.
