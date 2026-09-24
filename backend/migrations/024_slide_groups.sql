CREATE TABLE IF NOT EXISTS slide_groups (
    id serial PRIMARY KEY,
    title text NOT NULL,
    color text NOT NULL DEFAULT '#6b7280',
    position integer NOT NULL DEFAULT 0
);

ALTER TABLE theory_slides ADD COLUMN IF NOT EXISTS group_id integer REFERENCES slide_groups (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_theory_slides_group ON theory_slides (group_id);
