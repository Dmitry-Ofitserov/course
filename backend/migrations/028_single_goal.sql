DELETE FROM student_goals g
WHERE EXISTS (
    SELECT 1 FROM student_goals n
    WHERE n.student_id = g.student_id AND (n.start_week, n.id) > (g.start_week, g.id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_student_goals_student ON student_goals (student_id)
