ALTER TABLE task_tree ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;
ALTER TABLE task_tree DROP COLUMN IF EXISTS shadowed;
ALTER TABLE problem_variations ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;
ALTER TABLE problem_variations DROP COLUMN IF EXISTS shadowed;
