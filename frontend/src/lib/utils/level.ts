export interface ConditionFile {
    filename: string,
    name: string,
    base?: string | null,
    ext?: string,
}

export interface AttemptData {
    id: number,
    is_hidden?: boolean,
    hasDraft?: boolean,
    content: {
        text: string,
        files?: ConditionFile[],
        correctSolutions: CorrectSolutionsContent,
        correctAnswer: string[],
        userSolutions: {
            analytical: string[],
            spreadsheet: string[],
            code: string,
            codeUpdatedAt?: string | null,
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

export function attemptLabels(attempts: { is_hidden?: boolean }[]): string[] {
  const visibleTotal = attempts.filter(a => !a.is_hidden).length;
  const hiddenTotal = attempts.length - visibleTotal;
  const total = hiddenTotal > 0 ? `${visibleTotal}.${hiddenTotal}` : `${visibleTotal}`;

  let visible = 0;
  let hiddenRun = 0;
  return attempts.map(a => {
    if (!a.is_hidden) {
      visible += 1;
      hiddenRun = 0;
      return `${visible}/${total}`;
    }
    hiddenRun += 1;
    return `${visible}.${hiddenRun}/${total}`;
  });
}

const VARIATION_LETTERS = [
  'а', 'б', 'в', 'г', 'д', 'е', 'ж', 'и', 'к', 'л', 'м', 'н', 'п',
  'р', 'с', 'т', 'у', 'ф', 'х', 'ц', 'ш', 'щ', 'э', 'ю', 'я',
];

export function varLetter(variation: number): string {
  return VARIATION_LETTERS[variation - 1] ?? String(variation);
}

export type LetteredVariations = Record<string, { is_hidden?: boolean }> | undefined;

export function variationLayerShown(variations: LetteredVariations, variationOrder: string | number): boolean {
  if (!variations) return true;
  if (variations[String(variationOrder)]?.is_hidden) return true;
  return Object.values(variations).filter((variation) => !variation?.is_hidden).length >= 2;
}

export function variationLetter(variations: LetteredVariations, variationOrder: string | number): string | null {
  const order = Number(variationOrder);
  if (!variations) return varLetter(order);
  const visible = Object.keys(variations)
    .filter((key) => !variations[key]?.is_hidden)
    .map(Number)
    .sort((a, b) => a - b);
  const index = visible.indexOf(order);
  return index === -1 ? null : varLetter(index + 1);
}

type LevelItems = { problems?: { solvedAttempt: number }[]; controls?: { solvedAttempt: number }[] };

export function firstUnsolvedPosition(level: LevelItems | undefined): number {
  const items = [...(level?.problems || []), ...(level?.controls || [])];
  if (items.length === 0) return 1;
  const index = items.findIndex((item) => !(item.solvedAttempt > 0));
  return index === -1 ? items.length : index + 1;
}

export function nextLevel(curlvl: string | number | undefined): number {
  const solved = parseInt(String(curlvl ?? 0));
  return Math.min(Math.max(Number.isNaN(solved) ? 0 : solved, 0) + 1, 3);
}

export function medalTarget(variation: {
  curlvl: string | number;
  levels?: Record<string, LevelItems>;
}): { level: number; position: number } {
  const level = nextLevel(variation.curlvl);
  return { level, position: firstUnsolvedPosition(variation.levels?.[`lvl${level}`]) };
}
