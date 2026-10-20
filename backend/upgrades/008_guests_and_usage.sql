ALTER TABLE users DROP CONSTRAINT users_role_known;
ALTER TABLE users ADD CONSTRAINT users_role_known CHECK (role IN ('student', 'teacher', 'guest'));

ALTER TABLE submission_log ADD COLUMN by_teacher boolean NOT NULL DEFAULT false;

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
