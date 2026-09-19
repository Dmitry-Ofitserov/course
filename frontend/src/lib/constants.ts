export const LEVELS_WEIGHT = {
    "lvl1": 0.4,
    "lvl2": 0.35,
    "lvl3": 0.25
}

export const CONVERSION_TABLE: [number, number][] = [
    [0, 0],
    [1, 7],
    [2, 14],
    [3, 20],
    [4, 27],
    [5, 34],
    [6, 40],
    [7, 43],
    [8, 46],
    [9, 48],
    [10, 51],
    [11, 54],
    [12, 56],
    [13, 59],
    [14, 62],
    [15, 64],
    [16, 67],
    [17, 70],
    [18, 72],
    [19, 75],
    [20, 78],
    [21, 80],
    [22, 83],
    [23, 85],
    [24, 88],
    [25, 90],
    [26, 93],
    [27, 95],
    [28, 98],
    [29, 100]
];

export const COLORS = {
    analytical: {
        backgroundColor: "#E3E3E3",
        mainColor: "#C2C2C2"
    },
    spreadsheet: {
        backgroundColor: "#D0ECE2",
        mainColor: "#7DC3A3"
    },
    code: {
        backgroundColor: "#D4E0FA",
        mainColor: "#90B3FF"
    }
}
export type TaskType = keyof typeof COLORS;

export const TASKS_TYPES: Record<string, TaskType> = {
    "1": "analytical",
    "2": "code",
    "3": "spreadsheet",
    "4": "analytical",
    "5": "code",
    "6": "code",
    "7": "analytical",
    "8": "code",
    "9": "spreadsheet",
    "10": "analytical",
    "11": "analytical",
    "12": "code",
    "13": "code",
    "14": "code",
    "15": "code",
    "16": "code",
    "17": "code",
    "18": "spreadsheet",
    "19-21": "code",
    "22": "spreadsheet",
    "23": "code",
    "24": "code",
    "25": "code",
    "26": "code",
    "27": "spreadsheet"
}

export const TASKS_TITLES: Record<string, string> = {
    "1": "analytical",
    "2": "code",
    "3": "spreadsheet",
    "4": "analytical",
    "5": "code",
    "6": "code",
    "7": "analytical",
    "8": "code",
    "9": "spreadsheet",
    "10": "analytical",
    "11": "analytical",
    "12": "code",
    "13": "code",
    "14": "code",
    "15": "code",
    "16": "code",
    "17": "code",
    "18": "spreadsheet",
    "19-21": "code",
    "22": "spreadsheet",
    "23": "code",
    "24": "code",
    "25": "code",
    "26": "code",
    "27": "spreadsheet"
}

export const TASKS_ANSWERS_COUNT: Record<number, number> = {
    1: 1,
    2: 1,
    3: 1,
    4: 1,
    5: 1,
    6: 1,
    7: 1,
    8: 1,
    9: 1,
    10: 1,
    11: 1,
    12: 1,
    13: 1,
    14: 1,
    15: 1,
    16: 1,
    17: 2,
    18: 2,
    19: 1,
    20: 2,
    21: 1,
    22: 1,
    23: 1,
    24: 1,
    25: 20,
    26: 2,
    27: 4,
}
// Задания, объединённые в одну карточку курса, спрашивают сразу несколько вопросов ЕГЭ,
// поэтому ответов у них больше, чем у отдельного задания с тем же номером.
export const TASK_ANSWERS_COUNT_BY_ID: Record<string, number> = {
    "19-21": 6,
}

export interface TaskGroup {
    slug: string;
    title: string;
    type: TaskType;
    icon: string | null;
    wrapperClass: string;
    tasks: { id: string; title: string; progress: number; medals: number[] }[];
}

export const TASK_GROUPS: TaskGroup[] = [
    {
        slug: 'analytical',
        title: 'Аналитическое решение',
        type: 'analytical',
        icon: 'group-icons/analitic.svg',
        wrapperClass: 'absolute top-0 left-0',
        tasks: [
            { id: '1', title: 'Дороги', progress: 50, medals: [0, 1, 2] },
            { id: '4', title: 'Условие Фано', progress: 50, medals: [0, 1, 2] },
            { id: '7', title: 'Вес картинки и звука', progress: 50, medals: [0, 1, 2] },
            { id: '11', title: 'Вес текста', progress: 50, medals: [0, 1, 2] },
            { id: '10', title: 'Поиск слов в тексте', progress: 50, medals: [0, 1, 2] },
        ],
    },
    {
        slug: 'spreadsheet',
        title: 'Электронные таблицы',
        type: 'spreadsheet',
        icon: 'group-icons/spreadsheet.svg',
        wrapperClass: 'flex justify-center absolute top-0 left-[210px]',
        tasks: [
            { id: '3', title: 'Таблицы товаров', progress: 50, medals: [0, 1, 2] },
            { id: '9', title: 'Условия для строки чисел', progress: 50, medals: [0, 1, 2] },
            { id: '18', title: 'Ходы по клеткам', progress: 50, medals: [0, 1, 2] },
            { id: '22', title: 'Сдвиги процессов', progress: 50, medals: [0, 1, 2] },
        ],
    },
    {
        slug: 'python-basics',
        title: 'Основы Python',
        type: 'code',
        icon: null,
        wrapperClass: 'absolute top-0 left-[420px]',
        tasks: [
            { id: '2', title: 'Таблица истинности', progress: 50, medals: [0, 1, 2] },
            { id: '8', title: 'Комбинаторика', progress: 50, medals: [0, 1, 2] },
            { id: '12', title: 'Замена символов строки', progress: 50, medals: [0, 1, 2] },
            { id: '14', title: 'Системы счисления', progress: 50, medals: [0, 1, 2] },
            { id: '5', title: 'алгоритмы в разных системах', progress: 50, medals: [0, 1, 2] },
            { id: '15', title: 'Сдвиги процессов', progress: 50, medals: [0, 1, 2] },
        ],
    },
    {
        slug: 'recursion',
        title: 'Рекурсивные функции',
        type: 'code',
        icon: 'group-icons/python.svg',
        wrapperClass: 'flex justify-center absolute top-0 left-[630px]',
        tasks: [
            { id: '16', title: 'Переписывание функции', progress: 50, medals: [0, 1, 2] },
            { id: '23', title: 'Ходы из числа в число', progress: 50, medals: [0, 1, 2] },
            { id: '19-21', title: 'Кучи камней', progress: 50, medals: [0, 1, 2] },
        ],
    },
    {
        slug: 'hard-algorithms',
        title: 'Сложные алгоритмы',
        type: 'code',
        icon: null,
        wrapperClass: 'absolute top-0 left-[840px]',
        tasks: [
            { id: '25', title: 'Маски и делители', progress: 50, medals: [0, 1, 2] },
            { id: '13', title: 'IP-адреса', progress: 50, medals: [0, 1, 2] },
            { id: '17', title: 'Пары/тройки чисел в файле', progress: 50, medals: [0, 1, 2] },
            { id: '27', title: 'Кластеры звезд', progress: 50, medals: [0, 1, 2] },
            { id: '24', title: 'Строка в файле', progress: 50, medals: [0, 1, 2] },
            { id: '26', title: 'Уникальные условия для файла', progress: 50, medals: [0, 1, 2] },
        ],
    },
    {
        slug: 'code-rewriting',
        title: 'Переписывание кода',
        type: 'code',
        icon: null,
        wrapperClass: 'absolute left-[630px] top-[425px]',
        tasks: [
            { id: '6', title: 'Черепаха', progress: 50, medals: [0, 1, 2] },
        ],
    },
];
