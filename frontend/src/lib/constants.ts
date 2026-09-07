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
type TaskType = keyof typeof COLORS;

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
    19: 6,
    22: 1,
    23: 1,
    24: 1,
    25: 20,
    26: 2,
    27: 4,
}