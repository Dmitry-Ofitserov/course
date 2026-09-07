CREATE TABLE IF NOT EXISTS theory_slides (
    id serial PRIMARY KEY,
    task_id integer NOT NULL,
    position integer NOT NULL,
    content jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_theory_slides_task ON theory_slides (task_id, position);
