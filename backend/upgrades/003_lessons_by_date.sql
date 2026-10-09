WITH ranked AS (
    SELECT id,
           row_number() OVER (PARTITION BY student_id ORDER BY position, id) AS was,
           row_number() OVER (PARTITION BY student_id ORDER BY COALESCE(lesson_date, (created_at AT TIME ZONE 'Europe/Moscow')::date), created_at, id) AS now
    FROM lessons
)
UPDATE lessons l
SET position = r.now,
    score_before = CASE WHEN r.was = r.now THEN l.score_before END,
    score_after = CASE WHEN r.was = r.now THEN l.score_after END,
    variation_counts = CASE WHEN r.was = r.now THEN l.variation_counts END
FROM ranked r
WHERE l.id = r.id AND (l.position <> r.now OR r.was <> r.now);
