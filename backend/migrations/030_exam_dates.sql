INSERT INTO course_settings (key, value)
SELECT 'exam_dates', jsonb_build_array(jsonb_build_object('date', value, 'title', ''))
FROM course_settings WHERE key = 'exam_date'
ON CONFLICT (key) DO NOTHING
