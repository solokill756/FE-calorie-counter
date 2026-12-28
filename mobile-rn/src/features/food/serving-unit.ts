/** The unit the server keeps for "one serving"; the screens show it in the language of the app. */
export const SERVING = 'serving';
const servingWords = [SERVING, 'servings', 'phần', '食分'];

export const isServing = (unit?: string | null) => Boolean(unit && servingWords.includes(unit.trim().toLowerCase()));

/** What is typed in any language is saved as the one word, so that it follows a later change of language. */
export const savedUnit = (typed: string) => (isServing(typed) ? SERVING : typed.trim());
