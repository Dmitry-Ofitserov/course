ALTER TABLE lesson_tasks ADD COLUMN carry_stop integer REFERENCES lessons(id) ON DELETE SET NULL;

UPDATE lesson_tasks t
SET carry_stop = (
    SELECT n.id FROM lessons l
    JOIN lessons n ON n.student_id = l.student_id AND (n.position, n.id) > (l.position, l.id)
    WHERE l.id = t.lesson_id
    ORDER BY n.position, n.id
    LIMIT 1
)
WHERE t.no_carry;

ALTER TABLE lesson_tasks DROP COLUMN no_carry;
