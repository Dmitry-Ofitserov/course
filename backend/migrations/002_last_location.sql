ALTER TABLE users DROP COLUMN IF EXISTS last_task_path;
ALTER TABLE users DROP COLUMN IF EXISTS last_level_path;
ALTER TABLE users DROP COLUMN IF EXISTS last_task_id;
ALTER TABLE users DROP COLUMN IF EXISTS last_level_task_id;
ALTER TABLE users DROP COLUMN IF EXISTS last_level_variation;
ALTER TABLE users DROP COLUMN IF EXISTS last_level_number;
ALTER TABLE users DROP COLUMN IF EXISTS last_level_problem;

ALTER TABLE users ADD COLUMN IF NOT EXISTS last_location int[];
