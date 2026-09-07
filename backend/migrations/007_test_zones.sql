ALTER TABLE test_panels ADD COLUMN IF NOT EXISTS zone text NOT NULL DEFAULT 'yearly';
UPDATE test_panels SET zone = 'custom' WHERE title = 'Авторские варианты';
