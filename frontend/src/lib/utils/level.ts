export interface AttemptData {
    id: number,
    is_hidden?: boolean,
    content: {
        text: string,
        correctSolutions: CorrectSolutionsContent,
        correctAnswer: string[],
        userSolutions: {
            analytical: string[],
            spreadsheet: string[],
            code: string,
        },
        userAnswer: string[],
        submissionTime: string,
    }
}

interface CorrectSolutionsContent {
    [typeName: string]: {
        len: number,
        content: any[],
    }
}

export function getLevelMedal(levelNum: number): string {
  if (levelNum === 1) return 'bronze';
  if (levelNum === 2) return 'silver';
  return 'gold';
}
