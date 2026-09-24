ALTER TABLE users ADD COLUMN IF NOT EXISTS position integer;

UPDATE users u SET position = ordered.rn
FROM (SELECT id, row_number() OVER (ORDER BY login) AS rn FROM users WHERE role = 'student') ordered
WHERE u.id = ordered.id AND u.position IS NULL;
