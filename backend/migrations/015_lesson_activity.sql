ALTER TABLE lessons ADD COLUMN IF NOT EXISTS grade_lesson text;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS lesson_date date;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS started_at timestamptz;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS ended_at timestamptz;

CREATE TABLE IF NOT EXISTS submission_log (
    id serial PRIMARY KEY,
    user_id integer NOT NULL,
    problem_id integer NOT NULL,
    attempt_id integer NOT NULL,
    attempt_position integer NOT NULL,
    answer jsonb,
    is_correct integer NOT NULL,
    submitted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_submission_log_user_time ON submission_log (user_id, submitted_at);
CREATE INDEX IF NOT EXISTS idx_submission_log_attempt ON submission_log (user_id, attempt_id);
