DROP TABLE IF EXISTS test_answers;

CREATE TABLE IF NOT EXISTS test_answers (
    user_id integer NOT NULL,
    test_task_id integer NOT NULL REFERENCES test_tasks(id) ON DELETE CASCADE,
    answer jsonb NOT NULL,
    PRIMARY KEY (user_id, test_task_id)
);
