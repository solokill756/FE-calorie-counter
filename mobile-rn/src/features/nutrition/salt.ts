/** Labels and limits in Japan use grams of salt; the server stores milligrams of sodium. */
const SALT_PER_SODIUM = 2.54;

export const saltGExact = (sodiumMg: number) => sodiumMg * SALT_PER_SODIUM / 1000;

/**
 * For "at least": never more than was logged, as the advice of the server does it. The diary rounds what it stores, so
 * 2 g of salt comes back as 1.999996 g and must still read as 2 g.
 */
export function roundedDown(value: number, decimals: number) {
  return Math.floor(Number(((value + 0.001) * 10 ** decimals).toFixed(6))) / 10 ** decimals;
}

/** What is certain of a total that misses the figure of a food, for "at least". None when all that is known is 0. */
export const leastOf = (value: number, decimals: number) => roundedDown(value, decimals) || undefined;

/** Grams of salt with one decimal. */
export function saltG(sodiumMg: number): number {
  return Math.round(sodiumMg * SALT_PER_SODIUM / 100) / 10;
}

export function sodiumMgFromSalt(saltGrams: number): number {
  return Math.round(saltGrams * 1000 / SALT_PER_SODIUM);
}
