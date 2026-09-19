ALTER TABLE submission_log ADD COLUMN IF NOT EXISTS bucket text;
ALTER TABLE submission_log ADD COLUMN IF NOT EXISTS bucket_lesson_id integer;

INSERT INTO submission_log (user_id, problem_id, attempt_id, attempt_position, answer, is_correct, submitted_at)
SELECT us.user_id, pv.task_tree_id, us.attempt_id, 0, us.answer, 1, us.submission_time
FROM user_solutions us
JOIN problem_variations pv ON pv.id = us.attempt_id
WHERE us.submission_time IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM submission_log sl WHERE sl.user_id = us.user_id AND sl.attempt_id = us.attempt_id)
