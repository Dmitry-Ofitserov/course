ALTER TABLE theory_slides ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;
