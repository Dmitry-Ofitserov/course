CREATE TABLE IF NOT EXISTS content_changesets (
    id serial PRIMARY KEY,
    status text NOT NULL DEFAULT 'open',
    title text,
    author_id integer,
    scheduled_at timestamptz,
    published_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS content_revisions (
    id serial PRIMARY KEY,
    entity_kind text NOT NULL,
    entity_id integer NOT NULL,
    op text NOT NULL DEFAULT 'edit',
    payload jsonb,
    state text NOT NULL DEFAULT 'draft',
    changeset_id integer REFERENCES content_changesets(id) ON DELETE SET NULL,
    author_id integer,
    label text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    live_from timestamptz,
    live_until timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS content_revisions_one_live ON content_revisions (entity_kind, entity_id) WHERE state = 'live';

CREATE UNIQUE INDEX IF NOT EXISTS content_revisions_one_draft ON content_revisions (entity_kind, entity_id) WHERE state = 'draft';

CREATE INDEX IF NOT EXISTS content_revisions_entity ON content_revisions (entity_kind, entity_id, state);

CREATE INDEX IF NOT EXISTS content_revisions_pending ON content_revisions (changeset_id) WHERE state = 'draft';

CREATE TABLE IF NOT EXISTS content_version (
    lock boolean PRIMARY KEY DEFAULT true,
    version bigint NOT NULL DEFAULT 1
);

INSERT INTO content_version (lock, version) VALUES (true, 1) ON CONFLICT (lock) DO NOTHING;

ALTER TABLE submission_log ADD COLUMN IF NOT EXISTS content_revision_id integer;

ALTER TABLE content_revisions ADD COLUMN IF NOT EXISTS group_key text;

CREATE INDEX IF NOT EXISTS content_revisions_group ON content_revisions (group_key) WHERE state = 'draft';

ALTER TABLE task_cards ADD COLUMN IF NOT EXISTS id serial;

CREATE UNIQUE INDEX IF NOT EXISTS task_cards_id_idx ON task_cards (id);
