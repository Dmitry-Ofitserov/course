-- Интерактивный урок как домашнее задание: задан к уроку lesson_id, выполнен, когда ученик прошёл урок после выдачи.
-- Невыполненный переносится на следующие уроки, как задачи из lesson_tasks; carry_stop — урок, на котором перенос снят.
CREATE TABLE lesson_interactive_tasks (
    id serial PRIMARY KEY,
    lesson_id integer NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    interactive_lesson_id integer NOT NULL REFERENCES interactive_lessons(id) ON DELETE CASCADE,
    position integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    carry_stop integer REFERENCES lessons(id) ON DELETE SET NULL,
    UNIQUE (lesson_id, interactive_lesson_id)
);
