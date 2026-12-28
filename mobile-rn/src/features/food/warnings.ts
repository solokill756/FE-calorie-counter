import type { UserProfile } from '../account/api';
import { saltG, sodiumMgFromSalt } from '../nutrition/salt';

const options = [
  ['calories', 'totalCalories', 'calories', 'Calories', 'kcal'],
  ['carbs', 'totalCarbs', 'totalCarbohydratesG', 'Carbs', 'g'],
  ['fat', 'totalFat', 'totalFatG', 'Fat', 'g'],
  ['sugars', 'totalSugarsG', 'sugarsG', 'Sugars', 'g'],
  ['sodium', 'totalSodiumMg', 'sodiumMg', 'Salt', 'mg'],
  ['saturatedfat', 'totalSaturatedFatG', 'saturatedFatG', 'Saturated fat', 'g'],
  ['cholesterol', 'totalCholesterolMg', 'cholesterolMg', 'Cholesterol', 'mg'],
  ['protein', 'totalProtein', 'proteinG', 'Protein', 'g'],
  ['fiber', 'totalDietaryFibersG', 'dietaryFibersG', 'Fiber', 'g'],
  ['potassium', 'totalPotassiumMg', 'potassiumMg', 'Potassium', 'mg'],
] as const;

type Totals = Partial<Record<(typeof options)[number][1], number>>;
export type Additions = Partial<Record<(typeof options)[number][2], number>>;

/** The server's general limits for Japan, for accounts without their own. Any declared condition caps salt at 6 g. */
function saltLimitG(profile?: UserProfile | null) {
  const general = profile?.gender?.trim().toLowerCase() === 'male' ? 7.5 : 6.5;
  return profile?.conditionTypes?.some((condition) => condition.trim()) ? Math.min(general, 6) : general;
}

export function projectedWarnings(totals: Totals, added: Additions, profile?: UserProfile | null) {
  const calories = profile?.nutritionTargets?.targetCalories || 2300;
  const defaults: Record<string, number | undefined> = {
    calories,
    carbs: profile?.nutritionTargets?.carbsG,
    fat: profile?.nutritionTargets?.fatG,
    sugars: calories * 0.1 / 4,
    sodium: sodiumMgFromSalt(saltLimitG(profile)),
    saturatedfat: calories * 0.07 / 9,
  };
  const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  return options.flatMap(([key, totalKey, addKey, label, unit]) => {
    const custom = profile?.nutritionalThresholds?.find((item) =>
      item.nutrient.toLowerCase().replace(/[^a-z0-9]/g, '') === key && Number(item.maxAmount) > 0);
    const max = custom ? Number(custom.maxAmount) : defaults[key];
    const projected = (Number(totals[totalKey]) || 0) + (Number(added[addKey]) || 0);
    if (!max || projected <= max) return [];
    // Sodium is compared in mg and shown as grams of salt.
    const isSalt = key === 'sodium';
    const show = (value: number) => (isSalt ? saltG(value).toFixed(1) : format.format(value));
    const [amount, limit] = [show(projected), show(max)];
    // Rounding may hide a small excess.
    const compared = amount === limit ? `just over ${limit}` : `${amount} of ${limit}`;
    return [`${label} · ${compared} ${isSalt ? 'g' : custom?.unit || unit}`];
  });
}
