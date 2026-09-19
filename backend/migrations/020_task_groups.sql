CREATE TABLE IF NOT EXISTS task_groups (
    id serial PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    title text NOT NULL,
    type text NOT NULL,
    icon text,
    x integer NOT NULL DEFAULT 0,
    y integer NOT NULL DEFAULT 0,
    position integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS task_cards (
    task_id text PRIMARY KEY,
    group_id integer NOT NULL REFERENCES task_groups (id),
    title text NOT NULL,
    position integer NOT NULL DEFAULT 0
);

INSERT INTO task_groups (slug, title, type, icon, x, y, position) VALUES
    ('analytical', 'Аналитическое решение', 'analytical', 'group-icons/analitic.svg', 0, 0, 1),
    ('spreadsheet', 'Электронные таблицы', 'spreadsheet', 'group-icons/spreadsheet.svg', 210, 0, 2),
    ('python-basics', 'Основы Python', 'code', NULL, 420, 0, 3),
    ('recursion', 'Рекурсивные функции', 'code', 'group-icons/python.svg', 630, 0, 4),
    ('hard-algorithms', 'Сложные алгоритмы', 'code', NULL, 840, 0, 5),
    ('code-rewriting', 'Переписывание кода', 'code', NULL, 630, 425, 6)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO task_cards (task_id, group_id, title, position)
SELECT seed.task_id, g.id, seed.title, seed.position
FROM (VALUES
    ('1', 'analytical', 'Дороги', 1),
    ('4', 'analytical', 'Условие Фано', 2),
    ('7', 'analytical', 'Вес картинки и звука', 3),
    ('11', 'analytical', 'Вес текста', 4),
    ('10', 'analytical', 'Поиск слов в тексте', 5),
    ('3', 'spreadsheet', 'Таблицы товаров', 1),
    ('9', 'spreadsheet', 'Условия для строки чисел', 2),
    ('18', 'spreadsheet', 'Ходы по клеткам', 3),
    ('22', 'spreadsheet', 'Сдвиги процессов', 4),
    ('2', 'python-basics', 'Таблица истинности', 1),
    ('8', 'python-basics', 'Комбинаторика', 2),
    ('12', 'python-basics', 'Замена символов строки', 3),
    ('14', 'python-basics', 'Системы счисления', 4),
    ('5', 'python-basics', 'алгоритмы в разных системах', 5),
    ('15', 'python-basics', 'Сдвиги процессов', 6),
    ('16', 'recursion', 'Переписывание функции', 1),
    ('23', 'recursion', 'Ходы из числа в число', 2),
    ('19-21', 'recursion', 'Кучи камней', 3),
    ('25', 'hard-algorithms', 'Маски и делители', 1),
    ('13', 'hard-algorithms', 'IP-адреса', 2),
    ('17', 'hard-algorithms', 'Пары/тройки чисел в файле', 3),
    ('27', 'hard-algorithms', 'Кластеры звезд', 4),
    ('24', 'hard-algorithms', 'Строка в файле', 5),
    ('26', 'hard-algorithms', 'Уникальные условия для файла', 6),
    ('6', 'code-rewriting', 'Черепаха', 1)
) AS seed (task_id, slug, title, position)
JOIN task_groups g ON g.slug = seed.slug
ON CONFLICT (task_id) DO NOTHING;
