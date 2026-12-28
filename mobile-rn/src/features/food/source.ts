/** Whether a food comes from the Standard Tables of Food Composition in Japan. Its figures are measured, also a 0. */
export const fromJapaneseTables = (source?: string | null) => Boolean(source?.startsWith('MEXT:'));
