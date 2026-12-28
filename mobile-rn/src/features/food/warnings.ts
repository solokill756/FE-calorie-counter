import type { UserProfile } from '../account/api';
import { showNumber, shortNumber, todayCopy } from '../diary/today-copy';
import type { LabelLanguage } from '../labels/language';
import { hasCondition } from '../nutrition/own-levels';
import { saltG, sodiumMgFromSalt } from '../nutrition/salt';
import { profileCopy } from '../profile/profile-copy';

const options = [
  ['calories', 'totalCalories', 'calories', 'kcal'],
  ['carbs', 'totalCarbs', 'totalCarbohydratesG', 'g'],
  ['fat', 'totalFat', 'totalFatG', 'g'],
  ['sugars', 'totalSugarsG', 'sugarsG', 'g'],
  ['sodium', 'totalSodiumMg', 'sodiumMg', 'mg'],
  ['saturatedfat', 'totalSaturatedFatG', 'saturatedFatG', 'g'],
  ['cholesterol', 'totalCholesterolMg', 'cholesterolMg', 'mg'],
  ['protein', 'totalProtein', 'proteinG', 'g'],
  ['fiber', 'totalDietaryFibersG', 'dietaryFibersG', 'g'],
  ['potassium', 'totalPotassiumMg', 'potassiumMg', 'mg'],
] as const;

type Totals = Partial<Record<(typeof options)[number][1], number>>;
export type Additions = Partial<Record<(typeof options)[number][2], number>>;

/** The server's general limits for Japan, for accounts without their own. Any declared condition caps salt at 6 g. */
function saltLimitG(profile?: UserProfile | null) {
  const general = profile?.gender?.trim().toLowerCase() === 'male' ? 7.5 : 6.5;
  return hasCondition(profile) ? Math.min(general, 6) : general;
}

export function projectedWarnings(language: LabelLanguage, totals: Totals, added: Additions, profile?: UserProfile | null) {
  const { energy, carbs, fat, protein, salt, nutrients } = profileCopy[language].goal;
  const names = { calories: energy, carbs, fat, protein, sodium: salt, ...nutrients };
  const t = todayCopy[language];
  const calories = profile?.nutritionTargets?.targetCalories || 2300;
  const defaults: Record<string, number | undefined> = {
    calories,
    carbs: profile?.nutritionTargets?.carbsG,
    fat: profile?.nutritionTargets?.fatG,
    sugars: calories * 0.1 / 4,
    sodium: sodiumMgFromSalt(saltLimitG(profile)),
    saturatedfat: calories * 0.07 / 9,
  };
  return options.flatMap(([key, totalKey, addKey, unit]) => {
    const custom = profile?.nutritionalThresholds?.find((item) =>
      item.nutrient.toLowerCase().replace(/[^a-z0-9]/g, '') === key && Number(item.maxAmount) > 0);
    const max = custom ? Number(custom.maxAmount) : defaults[key];
    const projected = (Number(totals[totalKey]) || 0) + (Number(added[addKey]) || 0);
    if (!max || projected <= max) return [];
    // Sodium is compared in mg and shown as grams of salt.
    const isSalt = key === 'sodium';
    const show = (value: number) => (isSalt ? showNumber(language, saltG(value), 1) : shortNumber(language, value));
    const [amount, limit] = [show(projected), show(max)];
    const shownUnit = isSalt ? 'g' : custom?.unit || unit;
    // Rounding may hide a small excess.
    return [`${names[key]} · ${amount === limit ? t.justOverLimit(limit, shownUnit) : t.overLimit(amount, limit, shownUnit)}`];
  });
}
