CREATE TABLE IF NOT EXISTS test_submissions (
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    test_id integer NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
    submitted_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, test_id)
);
