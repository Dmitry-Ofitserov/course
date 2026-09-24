CREATE TABLE IF NOT EXISTS course_settings (
    key text PRIMARY KEY,
    value jsonb NOT NULL
);

INSERT INTO course_settings (key, value)
SELECT 'exam_date', to_jsonb(to_char(
    make_date(
        extract(year FROM (now() AT TIME ZONE 'Europe/Moscow'))::int
            + CASE WHEN (now() AT TIME ZONE 'Europe/Moscow')::date > make_date(extract(year FROM (now() AT TIME ZONE 'Europe/Moscow'))::int, 6, 15) THEN 1 ELSE 0 END,
        6, 15),
    'YYYY-MM-DD'))
ON CONFLICT (key) DO NOTHING;

ALTER TABLE lessons ALTER COLUMN title SET DEFAULT '';
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS created_at timestamptz;
UPDATE lessons SET created_at = COALESCE(started_at, now()) WHERE created_at IS NULL;
ALTER TABLE lessons ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS week_offset integer NOT NULL DEFAULT 0;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS score_before double precision;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS score_after double precision;

CREATE TABLE IF NOT EXISTS student_goals (
    id serial PRIMARY KEY,
    student_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_primary double precision NOT NULL,
    deadline date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_goals_student ON student_goals (student_id, deadline);

ALTER TABLE student_goals ADD COLUMN IF NOT EXISTS start_week date;
UPDATE student_goals SET start_week = date_trunc('week', created_at AT TIME ZONE 'Europe/Moscow')::date WHERE start_week IS NULL;
ALTER TABLE student_goals ADD COLUMN IF NOT EXISTS start_primary double precision NOT NULL DEFAULT 0
