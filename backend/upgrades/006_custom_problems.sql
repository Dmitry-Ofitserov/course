CREATE TABLE lesson_custom_problems (
    id serial PRIMARY KEY,
    board_lesson_id integer NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    lesson_id integer NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    zone text NOT NULL DEFAULT 'lesson' CHECK (zone IN ('lesson', 'homework')),
    title text NOT NULL,
    x double precision NOT NULL,
    y double precision NOT NULL,
    w double precision NOT NULL,
    h double precision NOT NULL,
    solved_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);
