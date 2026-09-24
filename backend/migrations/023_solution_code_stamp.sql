ALTER TABLE user_solutions ADD COLUMN IF NOT EXISTS code_updated_at timestamptz;

ALTER TABLE test_user_solutions ADD COLUMN IF NOT EXISTS code_updated_at timestamptz;
