import { todayCopy } from '../diary/today-copy';
import type { LabelLanguage } from '../labels/language';
import { profileCopy } from '../profile/profile-copy';
import { nutrientFields, type NutrientKey } from './fields';

/** The words of the diary and the profile. Sodium is shown as salt, so its value has to be converted with `salt.ts`. */
function namesIn(language: LabelLanguage): Record<NutrientKey, string> {
  const { protein, fat, carbs, salt } = todayCopy[language];
  const { energy, nutrients } = profileCopy[language].goal;
  return {
    calories: energy,
    totalCarbohydratesG: carbs,
    proteinG: protein,
    totalFatG: fat,
    sodiumMg: salt,
    dietaryFibersG: nutrients.fiber,
    sugarsG: nutrients.sugars,
    saturatedFatG: nutrients.saturatedfat,
    cholesterolMg: nutrients.cholesterol,
    potassiumMg: nutrients.potassium,
    calciumMg: nutrients.calcium,
    ironMg: nutrients.iron,
    magnesiumMg: nutrients.magnesium,
    phosphorusMg: nutrients.phosphorus,
    zincMg: nutrients.zinc,
    vitaminAUg: nutrients.vitamina,
    vitaminCMg: nutrients.vitaminc,
    vitaminDUg: nutrients.vitamind,
    vitaminEMg: nutrients.vitamine,
    vitaminKUg: nutrients.vitamink,
    vitaminB6Mg: nutrients.vitaminb6,
    vitaminB12Ug: nutrients.vitaminb12,
    folateDfeUg: nutrients.folatedfe,
  };
}

export const nutrientNames: Record<LabelLanguage, Record<NutrientKey, string>> = {
  vi: namesIn('vi'), ja: namesIn('ja'), en: namesIn('en'),
};

/** The unit to show next to `nutrientNames`: grams for salt. Japanese labels write μg, not mcg. */
export function nutrientUnit(language: LabelLanguage, key: NutrientKey): string {
  if (key === 'sodiumMg') return 'g';
  const unit = nutrientFields.find(([field]) => field === key)![3];
  return language === 'ja' && unit === 'mcg' ? 'μg' : unit;
}
