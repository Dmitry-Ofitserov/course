CREATE TABLE IF NOT EXISTS test_user_solutions (
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    test_task_id integer NOT NULL REFERENCES test_tasks(id) ON DELETE CASCADE,
    code text NOT NULL DEFAULT '',
    analytical text[] NOT NULL DEFAULT '{}',
    spreadsheet text[] NOT NULL DEFAULT '{}',
    PRIMARY KEY (user_id, test_task_id)
);
