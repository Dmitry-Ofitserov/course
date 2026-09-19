CREATE TABLE IF NOT EXISTS info_tooltips (
    id SERIAL PRIMARY KEY,
    subject_type TEXT NOT NULL,
    subject_key TEXT NOT NULL,
    content JSONB NOT NULL DEFAULT '{"blocks": []}'::jsonb,
    is_hidden BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE info_tooltips ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS info_tooltips_subject_idx ON info_tooltips (subject_type, subject_key);
