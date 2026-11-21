CREATE TABLE users (
    id serial PRIMARY KEY,
    login text NOT NULL UNIQUE
        CONSTRAINT users_login_safe CHECK (length(login) BETWEEN 1 AND 64 AND login !~ '[/\\[:cntrl:]]' AND login !~ '^\.'),
    password text NOT NULL,
    role text NOT NULL DEFAULT 'student' CONSTRAINT users_role_known CHECK (role IN ('student', 'teacher', 'guest')),
    is_active boolean NOT NULL DEFAULT true,
    is_superuser boolean NOT NULL DEFAULT false,
    is_verified boolean NOT NULL DEFAULT true,
    last_location integer[],
    position integer,
    is_anonymous boolean NOT NULL DEFAULT false,
    parent_token text UNIQUE,
    is_deactivated boolean NOT NULL DEFAULT false
);

CREATE TABLE task_tree (
    id serial PRIMARY KEY,
    parent_id integer REFERENCES task_tree(id),
    title text,
    position integer NOT NULL,
    is_hidden boolean NOT NULL DEFAULT false
);

CREATE TABLE problem_variations (
    id serial PRIMARY KEY,
    task_tree_id integer NOT NULL REFERENCES task_tree(id),
    content jsonb NOT NULL,
    position integer NOT NULL DEFAULT 1,
    is_hidden boolean NOT NULL DEFAULT false
);

CREATE TABLE topics (
    title text,
    id serial PRIMARY KEY,
    variation_id integer NOT NULL REFERENCES task_tree(id),
    position integer NOT NULL DEFAULT 0,
    is_basic boolean NOT NULL DEFAULT false
);

CREATE TABLE topics_has_task_tree (
    topic_id integer NOT NULL REFERENCES topics(id),
    task_tree_id integer NOT NULL REFERENCES task_tree(id),
    PRIMARY KEY (task_tree_id, topic_id)
);

CREATE TABLE tags (
    id serial PRIMARY KEY,
    topic_id integer NOT NULL REFERENCES topics(id),
    title text NOT NULL,
    position integer NOT NULL DEFAULT 0
);

CREATE TABLE tags_has_task_tree (
    tag_id integer NOT NULL REFERENCES tags(id),
    task_tree_id integer NOT NULL REFERENCES task_tree(id),
    PRIMARY KEY (task_tree_id, tag_id)
);

CREATE TABLE user_progress (
    user_id integer NOT NULL,
    task_tree_id integer NOT NULL REFERENCES task_tree(id),
    progress integer NOT NULL,
    solved_attempt integer,
    last_attempts integer,
    reopened integer[] NOT NULL DEFAULT '{}',
    PRIMARY KEY (user_id, task_tree_id)
);

CREATE TABLE user_solutions (
    user_id integer NOT NULL REFERENCES users(id),
    code text DEFAULT '',
    analytical jsonb DEFAULT '[]'::jsonb,
    spreadsheet jsonb DEFAULT '[]'::jsonb,
    answer jsonb DEFAULT '[]'::jsonb,
    submission_time timestamp with time zone,
    attempt_id integer NOT NULL REFERENCES problem_variations(id),
    code_updated_at timestamp with time zone,
    PRIMARY KEY (user_id, attempt_id)
);

CREATE TABLE slide_groups (
    id serial PRIMARY KEY,
    title text NOT NULL,
    color text NOT NULL DEFAULT '#6b7280',
    position integer NOT NULL DEFAULT 0
);

CREATE TABLE theory_slides (
    id serial PRIMARY KEY,
    content jsonb NOT NULL,
    is_hidden boolean NOT NULL DEFAULT false,
    group_id integer REFERENCES slide_groups(id) ON DELETE SET NULL
);
CREATE INDEX idx_theory_slides_group ON theory_slides (group_id);

CREATE TABLE theory_slide_tasks (
    id serial PRIMARY KEY,
    slide_id integer NOT NULL REFERENCES theory_slides(id) ON DELETE CASCADE,
    task_id integer NOT NULL CHECK (task_id BETWEEN 0 AND 27),
    position integer NOT NULL,
    UNIQUE (slide_id, task_id)
);
CREATE INDEX idx_theory_slide_tasks_task ON theory_slide_tasks (task_id, position);

CREATE TABLE test_panels (
    id serial PRIMARY KEY,
    title text NOT NULL,
    position integer NOT NULL,
    zone text NOT NULL DEFAULT 'yearly'
);

CREATE TABLE tests (
    id serial PRIMARY KEY,
    panel_id integer NOT NULL REFERENCES test_panels(id) ON DELETE CASCADE,
    title text NOT NULL,
    position integer NOT NULL,
    is_hidden boolean NOT NULL DEFAULT false,
    source text
);
CREATE INDEX idx_tests_panel ON tests (panel_id, position);
CREATE INDEX idx_tests_source ON tests (source) WHERE source IS NOT NULL;

CREATE TABLE test_tasks (
    id serial PRIMARY KEY,
    test_id integer NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
    task_number integer NOT NULL,
    exam_number integer CHECK (exam_number BETWEEN 1 AND 27),
    content jsonb NOT NULL
);
CREATE INDEX idx_test_tasks_test ON test_tasks (test_id, task_number);

CREATE TABLE test_answers (
    user_id integer NOT NULL,
    test_task_id integer NOT NULL REFERENCES test_tasks(id) ON DELETE CASCADE,
    answer jsonb NOT NULL,
    updated_at timestamp with time zone,
    PRIMARY KEY (user_id, test_task_id)
);

CREATE TABLE test_submissions (
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    test_id integer NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
    submitted_at timestamp with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, test_id)
);

CREATE TABLE test_user_solutions (
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    test_task_id integer NOT NULL REFERENCES test_tasks(id) ON DELETE CASCADE,
    code text NOT NULL DEFAULT '',
    analytical text[] NOT NULL DEFAULT '{}'::text[],
    spreadsheet text[] NOT NULL DEFAULT '{}'::text[],
    code_updated_at timestamp with time zone,
    PRIMARY KEY (user_id, test_task_id)
);

CREATE TABLE lessons (
    id serial PRIMARY KEY,
    student_id integer NOT NULL,
    title text NOT NULL DEFAULT '',
    grade text,
    position integer NOT NULL,
    board jsonb,
    grade_lesson text,
    description text,
    lesson_date date,
    started_at timestamp with time zone,
    ended_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    week_offset integer NOT NULL DEFAULT 0,
    score_before double precision,
    score_after double precision,
    variation_counts jsonb
);
CREATE INDEX idx_lessons_student ON lessons (student_id, position);

CREATE TABLE lesson_tasks (
    id serial PRIMARY KEY,
    lesson_id integer NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    task integer NOT NULL,
    variation integer NOT NULL,
    level integer NOT NULL,
    problem integer NOT NULL,
    position integer NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    carry_stop integer REFERENCES lessons(id) ON DELETE SET NULL
);

CREATE TABLE lesson_tests (
    id serial PRIMARY KEY,
    lesson_id integer NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    test_id integer NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
    position integer NOT NULL
);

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

CREATE TABLE submission_log (
    id serial PRIMARY KEY,
    user_id integer NOT NULL,
    problem_id integer NOT NULL,
    attempt_id integer NOT NULL,
    attempt_position integer NOT NULL,
    answer jsonb,
    is_correct integer NOT NULL,
    submitted_at timestamp with time zone NOT NULL DEFAULT now(),
    bucket text,
    bucket_lesson_id integer,
    content_revision_id integer,
    by_teacher boolean NOT NULL DEFAULT false
);
CREATE INDEX idx_submission_log_attempt ON submission_log (user_id, attempt_id);
CREATE INDEX idx_submission_log_user_time ON submission_log (user_id, submitted_at);

CREATE TABLE student_goals (
    id serial PRIMARY KEY,
    student_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_primary double precision NOT NULL,
    deadline date NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    start_week date,
    start_primary double precision NOT NULL DEFAULT 0
);
CREATE INDEX idx_student_goals_student ON student_goals (student_id, deadline);
CREATE UNIQUE INDEX uq_student_goals_student ON student_goals (student_id);

CREATE TABLE guest_accounts (
    user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    number integer NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    seen_at timestamp with time zone NOT NULL DEFAULT now(),
    wrong_test_tasks integer[] NOT NULL DEFAULT '{}'
);

CREATE TABLE usage_sessions (
    id serial PRIMARY KEY,
    user_id integer REFERENCES users(id) ON DELETE SET NULL,
    guest_number integer,
    started_at timestamp with time zone NOT NULL,
    last_seen_at timestamp with time zone NOT NULL,
    active_seconds integer NOT NULL DEFAULT 0,
    board_seconds integer NOT NULL DEFAULT 0,
    answers integer NOT NULL DEFAULT 0,
    solved integer NOT NULL DEFAULT 0
);
CREATE INDEX usage_sessions_user ON usage_sessions (user_id, started_at);

CREATE TABLE usage_hours (
    session_id integer NOT NULL REFERENCES usage_sessions(id) ON DELETE CASCADE,
    hour timestamp with time zone NOT NULL,
    active_seconds integer NOT NULL DEFAULT 0,
    PRIMARY KEY (session_id, hour)
);

CREATE TABLE task_groups (
    id serial PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    title text NOT NULL,
    type text NOT NULL,
    icon text,
    x integer NOT NULL DEFAULT 0,
    y integer NOT NULL DEFAULT 0,
    position integer NOT NULL DEFAULT 0
);

CREATE TABLE task_cards (
    task_id text PRIMARY KEY,
    group_id integer NOT NULL REFERENCES task_groups(id),
    title text NOT NULL,
    position integer NOT NULL DEFAULT 0,
    id serial
);
CREATE UNIQUE INDEX task_cards_id_idx ON task_cards (id);

CREATE TABLE info_tooltips (
    id serial PRIMARY KEY,
    subject_type text NOT NULL,
    subject_key text NOT NULL,
    content jsonb NOT NULL DEFAULT '{"blocks": []}'::jsonb,
    is_hidden boolean NOT NULL DEFAULT false,
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX info_tooltips_subject_idx ON info_tooltips (subject_type, subject_key);

CREATE TABLE content_changesets (
    id serial PRIMARY KEY,
    status text NOT NULL DEFAULT 'open',
    title text,
    author_id integer,
    scheduled_at timestamp with time zone,
    published_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE content_revisions (
    id serial PRIMARY KEY,
    entity_kind text NOT NULL,
    entity_id integer NOT NULL,
    op text NOT NULL DEFAULT 'edit',
    payload jsonb,
    state text NOT NULL DEFAULT 'draft',
    changeset_id integer REFERENCES content_changesets(id) ON DELETE SET NULL,
    author_id integer,
    label text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    live_from timestamp with time zone,
    live_until timestamp with time zone,
    group_key text
);
CREATE INDEX content_revisions_entity ON content_revisions (entity_kind, entity_id, state);
CREATE INDEX content_revisions_group ON content_revisions (group_key) WHERE state = 'draft';
CREATE INDEX content_revisions_pending ON content_revisions (changeset_id) WHERE state = 'draft';
CREATE UNIQUE INDEX content_revisions_one_draft ON content_revisions (entity_kind, entity_id) WHERE state = 'draft';
CREATE UNIQUE INDEX content_revisions_one_live ON content_revisions (entity_kind, entity_id) WHERE state = 'live';

CREATE TABLE content_version (
    lock boolean PRIMARY KEY DEFAULT true,
    version bigint NOT NULL DEFAULT 1
);

CREATE TABLE course_settings (
    key text PRIMARY KEY,
    value jsonb NOT NULL
);

CREATE TABLE task_answer_counts (
    id integer PRIMARY KEY CHECK (id >= 1 AND id <= 27),
    answers integer NOT NULL CHECK (answers >= 1)
);

CREATE TABLE score_conversion (
    id integer PRIMARY KEY CHECK (id >= 0 AND id <= 29),
    secondary integer NOT NULL CHECK (secondary >= 0 AND secondary <= 100)
);

INSERT INTO content_version (lock, version) VALUES (true, 1);

INSERT INTO course_settings (key, value) VALUES ('exam_dates', '[{"date": "2027-06-15", "title": ""}]');

INSERT INTO task_answer_counts (id, answers) VALUES
    (1, 1), (2, 1), (3, 1), (4, 1), (5, 1), (6, 1), (7, 1), (8, 1), (9, 1),
    (10, 1), (11, 1), (12, 1), (13, 1), (14, 1), (15, 1), (16, 1), (17, 2), (18, 2),
    (19, 1), (20, 2), (21, 1), (22, 1), (23, 1), (24, 1), (25, 28), (26, 2), (27, 4);

INSERT INTO score_conversion (id, secondary) VALUES
    (0, 0), (1, 7), (2, 14), (3, 20), (4, 27), (5, 34), (6, 40), (7, 43), (8, 46), (9, 48),
    (10, 51), (11, 54), (12, 56), (13, 59), (14, 62), (15, 64), (16, 67), (17, 70), (18, 72), (19, 75),
    (20, 78), (21, 80), (22, 83), (23, 85), (24, 88), (25, 90), (26, 93), (27, 95), (28, 98), (29, 100);

INSERT INTO task_groups (slug, title, type, icon, x, y, position) VALUES
    ('analytical', 'Аналитическое решение', 'analytical', 'group-icons/analitic.svg', 0, 0, 1),
    ('spreadsheet', 'Электронные таблицы', 'spreadsheet', 'group-icons/spreadsheet.svg', 210, 0, 2),
    ('python-basics', 'Основы Python', 'code', NULL, 420, 0, 3),
    ('recursion', 'Рекурсивные функции', 'code', 'group-icons/python.svg', 630, 0, 4),
    ('hard-algorithms', 'Сложные алгоритмы', 'code', NULL, 840, 0, 5),
    ('code-rewriting', 'Переписывание кода', 'code', NULL, 630, 425, 6);

INSERT INTO task_cards (task_id, group_id, title, position) VALUES
    ('10', 1, 'Поиск слов в тексте', 5),
    ('11', 1, 'Вес текста', 4),
    ('7', 1, 'Вес картинки и звука', 3),
    ('4', 1, 'Условие Фано', 2),
    ('1', 1, 'Дороги', 1),
    ('22', 2, 'Сдвиги процессов', 4),
    ('18', 2, 'Ходы по клеткам', 3),
    ('9', 2, 'Условия для строки чисел', 2),
    ('3', 2, 'Таблицы товаров', 1),
    ('15', 3, 'Сдвиги процессов', 6),
    ('5', 3, 'алгоритмы в разных системах', 5),
    ('14', 3, 'Системы счисления', 4),
    ('12', 3, 'Замена символов строки', 3),
    ('8', 3, 'Комбинаторика', 2),
    ('2', 3, 'Таблица истинности', 1),
    ('19-21', 4, 'Кучи камней', 3),
    ('23', 4, 'Ходы из числа в число', 2),
    ('16', 4, 'Переписывание функции', 1),
    ('26', 5, 'Уникальные условия для файла', 6),
    ('24', 5, 'Строка в файле', 5),
    ('27', 5, 'Кластеры звезд', 4),
    ('17', 5, 'Пары/тройки чисел в файле', 3),
    ('13', 5, 'IP-адреса', 2),
    ('25', 5, 'Маски и делители', 1),
    ('6', 6, 'Черепаха', 1);

INSERT INTO test_panels (title, position, zone) VALUES
    ('Варианты 2025 года', 1, 'yearly'),
    ('Варианты 2024 года', 2, 'yearly'),
    ('Варианты 2023 года', 3, 'yearly'),
    ('Варианты 2022 года', 4, 'yearly'),
    ('Авторские варианты', 5, 'custom');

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

CREATE TABLE lesson_interactive_tasks (
    id serial PRIMARY KEY,
    lesson_id integer NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    interactive_lesson_id integer NOT NULL REFERENCES interactive_lessons(id) ON DELETE CASCADE,
    position integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    carry_stop integer REFERENCES lessons(id) ON DELETE SET NULL,
    UNIQUE (lesson_id, interactive_lesson_id)
);

CREATE TABLE schema_upgrades (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);
