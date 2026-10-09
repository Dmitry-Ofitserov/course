WITH last AS (
    SELECT DISTINCT ON (student_id) id FROM lessons ORDER BY student_id, position DESC, id DESC
)
UPDATE lessons
SET lesson_date = (created_at AT TIME ZONE 'Europe/Moscow')::date
WHERE lesson_date IS NULL AND id NOT IN (SELECT id FROM last);

WITH ranked AS (
    SELECT id,
           row_number() OVER (PARTITION BY student_id ORDER BY position, id) AS was,
           row_number() OVER (PARTITION BY student_id ORDER BY lesson_date NULLS LAST, created_at, id) AS now
    FROM lessons
)
UPDATE lessons l
SET position = r.now,
    score_before = CASE WHEN r.was = r.now THEN l.score_before END,
    score_after = CASE WHEN r.was = r.now THEN l.score_after END,
    variation_counts = CASE WHEN r.was = r.now THEN l.variation_counts END
FROM ranked r
WHERE l.id = r.id AND (l.position <> r.now OR r.was <> r.now);
