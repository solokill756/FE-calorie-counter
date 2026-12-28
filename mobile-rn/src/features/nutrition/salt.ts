/** Labels and limits in Japan use grams of salt; the server stores milligrams of sodium. */
const SALT_PER_SODIUM = 2.54;

/** Grams of salt with one decimal. */
export function saltG(sodiumMg: number): number {
  return Math.round(sodiumMg * SALT_PER_SODIUM / 100) / 10;
}

export function sodiumMgFromSalt(saltGrams: number): number {
  return Math.round(saltGrams * 1000 / SALT_PER_SODIUM);
}
