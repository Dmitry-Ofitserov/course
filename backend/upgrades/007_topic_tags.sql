ALTER TABLE topics ADD COLUMN variation_id integer REFERENCES task_tree(id);
ALTER TABLE topics ADD COLUMN position integer NOT NULL DEFAULT 0;

DELETE FROM topics_has_task_tree l
WHERE NOT EXISTS (
    SELECT 1 FROM task_tree p
    JOIN task_tree v ON v.id = p.parent_id
    JOIN task_tree t ON t.id = v.parent_id
    WHERE p.id = l.task_tree_id AND t.parent_id IS NULL
);

SELECT setval(pg_get_serial_sequence('topics', 'id'), (SELECT COALESCE(MAX(id), 1) FROM topics));

DO $$
DECLARE
    used record;
    copy_id integer;
BEGIN
    FOR used IN
        SELECT l.topic_id, p.parent_id AS variation_id
        FROM topics_has_task_tree l JOIN task_tree p ON p.id = l.task_tree_id
        GROUP BY l.topic_id, p.parent_id
        ORDER BY l.topic_id, min(p.position), p.parent_id
    LOOP
        IF (SELECT variation_id FROM topics WHERE id = used.topic_id) IS NULL THEN
            UPDATE topics SET variation_id = used.variation_id WHERE id = used.topic_id;
        ELSE
            INSERT INTO topics (title, variation_id)
            SELECT title, used.variation_id FROM topics WHERE id = used.topic_id
            RETURNING id INTO copy_id;
            UPDATE topics_has_task_tree SET topic_id = copy_id
            WHERE topic_id = used.topic_id
              AND task_tree_id IN (SELECT id FROM task_tree WHERE parent_id = used.variation_id);
        END IF;
    END LOOP;
END $$;

DELETE FROM content_revisions
WHERE entity_kind = 'tooltip' AND entity_id IN (
    SELECT id FROM info_tooltips
    WHERE subject_type = 'topic'
      AND subject_key NOT IN (SELECT id::text FROM topics WHERE variation_id IS NOT NULL)
);
DELETE FROM info_tooltips
WHERE subject_type = 'topic'
  AND subject_key NOT IN (SELECT id::text FROM topics WHERE variation_id IS NOT NULL);
DELETE FROM topics WHERE variation_id IS NULL;
ALTER TABLE topics ALTER COLUMN variation_id SET NOT NULL;

UPDATE topics SET position = ordered.n
FROM (
    SELECT t.id, row_number() OVER (PARTITION BY t.variation_id ORDER BY min(p.position), t.id) AS n
    FROM topics t
    JOIN topics_has_task_tree l ON l.topic_id = t.id
    JOIN task_tree p ON p.id = l.task_tree_id
    GROUP BY t.id, t.variation_id
) ordered
WHERE ordered.id = topics.id;

CREATE TABLE tags (
    id serial PRIMARY KEY,
    topic_id integer NOT NULL REFERENCES topics(id),
    title text NOT NULL,
    position integer NOT NULL DEFAULT 0
);

CREATE TABLE tags_has_task_tree (
    tag_id integer NOT NULL REFERENCES tags(id),
    task_tree_id integer NOT NULL REFERENCES task_tree(id),
    PRIMARY KEY (task_tree_id, tag_id)
);
