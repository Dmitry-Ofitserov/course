ALTER TABLE tests ADD COLUMN IF NOT EXISTS source text;

CREATE INDEX IF NOT EXISTS idx_tests_source ON tests (source) WHERE source IS NOT NULL
