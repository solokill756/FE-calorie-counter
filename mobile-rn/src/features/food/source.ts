/** Whether a food comes from the Standard Tables of Food Composition in Japan. */
export const fromJapaneseTables = (source?: string | null) => Boolean(source?.startsWith('MEXT:'));

/** Whether a food is one bought ready in a shop. Its figures are calculated from those tables for one portion. */
export const fromShopList = (source?: string | null) => Boolean(source?.startsWith('SHOP:'));

/** Whether the figures of a food are measured, also a 0. */
export const isMeasured = (source?: string | null) => fromJapaneseTables(source) || fromShopList(source);
