CREATE TABLE IF NOT EXISTS task_answer_counts (
    id integer PRIMARY KEY CHECK (id BETWEEN 1 AND 27),
    answers integer NOT NULL CHECK (answers >= 1)
);

INSERT INTO task_answer_counts (id, answers)
SELECT n, CASE n WHEN 17 THEN 2 WHEN 18 THEN 2 WHEN 20 THEN 2 WHEN 25 THEN 28 WHEN 26 THEN 2 WHEN 27 THEN 4 ELSE 1 END
FROM generate_series(1, 27) AS n
ON CONFLICT (id) DO NOTHING
