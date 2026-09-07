CREATE TABLE IF NOT EXISTS lessons (
    id serial PRIMARY KEY,
    student_id integer NOT NULL,
    title text NOT NULL,
    grade text,
    board_url text,
    position integer NOT NULL
);

CREATE TABLE IF NOT EXISTS lesson_tasks (
    id serial PRIMARY KEY,
    lesson_id integer NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    task integer NOT NULL,
    variation integer NOT NULL,
    level integer NOT NULL,
    problem integer NOT NULL,
    position integer NOT NULL
);

CREATE TABLE IF NOT EXISTS lesson_tests (
    id serial PRIMARY KEY,
    lesson_id integer NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    test_id integer NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
    position integer NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lessons_student ON lessons (student_id, position);
