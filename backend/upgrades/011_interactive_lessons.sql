-- Интерактивные уроки: код урока живёт во фронтенде (frontend/src/lessons), здесь — где он стоит в полосе задач,
-- какие условия отмечает пройденными и что ученик в нём сделал (шаги, состояние, оценка, отзыв).
CREATE TABLE interactive_lessons (
    id serial PRIMARY KEY,
    key text NOT NULL UNIQUE,
    title text NOT NULL,
    variation_id integer NOT NULL REFERENCES task_tree(id) ON DELETE CASCADE,
    level integer NOT NULL CONSTRAINT interactive_lessons_level CHECK (level BETWEEN 1 AND 3),
    before_id integer REFERENCES task_tree(id) ON DELETE SET NULL,
    position integer NOT NULL DEFAULT 0,
    is_hidden boolean NOT NULL DEFAULT false
);

CREATE TABLE interactive_lesson_tags (
    lesson_id integer NOT NULL REFERENCES interactive_lessons(id) ON DELETE CASCADE,
    tag_id integer NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (lesson_id, tag_id)
);

CREATE TABLE interactive_lesson_progress (
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id integer NOT NULL REFERENCES interactive_lessons(id) ON DELETE CASCADE,
    state jsonb NOT NULL DEFAULT '{}'::jsonb,
    finished_at timestamptz,
    rating text,
    comment text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, lesson_id)
);
