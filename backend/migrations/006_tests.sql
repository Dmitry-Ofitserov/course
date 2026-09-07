CREATE TABLE IF NOT EXISTS test_panels (
    id serial PRIMARY KEY,
    title text NOT NULL,
    position integer NOT NULL
);

CREATE TABLE IF NOT EXISTS tests (
    id serial PRIMARY KEY,
    panel_id integer NOT NULL REFERENCES test_panels(id) ON DELETE CASCADE,
    title text NOT NULL,
    position integer NOT NULL,
    is_hidden boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS test_tasks (
    id serial PRIMARY KEY,
    test_id integer NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
    task_number integer NOT NULL,
    content jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tests_panel ON tests (panel_id, position);
CREATE INDEX IF NOT EXISTS idx_test_tasks_test ON test_tasks (test_id, task_number);

INSERT INTO test_panels (title, position) SELECT 'Варианты 2025 года', 1 WHERE NOT EXISTS (SELECT 1 FROM test_panels WHERE title = 'Варианты 2025 года');
INSERT INTO test_panels (title, position) SELECT 'Варианты 2024 года', 2 WHERE NOT EXISTS (SELECT 1 FROM test_panels WHERE title = 'Варианты 2024 года');
INSERT INTO test_panels (title, position) SELECT 'Варианты 2023 года', 3 WHERE NOT EXISTS (SELECT 1 FROM test_panels WHERE title = 'Варианты 2023 года');
INSERT INTO test_panels (title, position) SELECT 'Варианты 2022 года', 4 WHERE NOT EXISTS (SELECT 1 FROM test_panels WHERE title = 'Варианты 2022 года');
INSERT INTO test_panels (title, position) SELECT 'Авторские варианты', 5 WHERE NOT EXISTS (SELECT 1 FROM test_panels WHERE title = 'Авторские варианты');
