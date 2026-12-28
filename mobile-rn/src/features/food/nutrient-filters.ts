import { typedNumber } from '../diary/today-copy';
import type { LabelLanguage } from '../labels/language';
import { nutrientNames } from '../nutrition/nutrient-names';
import { saltGExact, sodiumMgFromSalt } from '../nutrition/salt';
import { foodCopy } from './food-copy';

/** All typed in grams; sodium as salt. */
export const foodFilterNutrients = [
  'proteinG', 'totalCarbohydratesG', 'totalFatG', 'dietaryFibersG', 'sugarsG', 'saturatedFatG', 'sodiumMg',
] as const;

export type FoodFilterNutrient = (typeof foodFilterNutrients)[number];
/** As the server takes them: sodium in milligrams. */
export type FoodNutrientFilters = Partial<Record<FoodFilterNutrient, { min?: number; max?: number }>>;
export type NutrientFilterDraft = Partial<Record<FoodFilterNutrient, { min?: string; max?: string }>>;

function parseBound(input?: string) {
  const value = input?.trim();
  if (!value) return undefined;
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(value)) return NaN;
  const amount = Number(value.replace(',', '.'));
  return Number.isFinite(amount) ? amount : NaN;
}

export function toNutrientFilterDraft(language: LabelLanguage, filters?: FoodNutrientFilters): NutrientFilterDraft {
  const draft: NutrientFilterDraft = {};
  for (const key of foodFilterNutrients) {
    const bounds = filters?.[key];
    if (bounds) {
      // Two decimals of salt are enough to give the same milligrams again.
      const typed = (value?: number) => value === undefined ? undefined
        : typedNumber(language, key === 'sodiumMg' ? Number(saltGExact(value).toFixed(2)) : value);
      draft[key] = {
        min: typed(bounds.min),
        max: typed(bounds.max),
      };
    }
  }
  return draft;
}

export function parseNutrientFilterDraft(language: LabelLanguage, draft: NutrientFilterDraft):
  { filters: FoodNutrientFilters; error?: never } | { error: string; filters?: never } {
  const t = foodCopy[language].filters;
  const filters: FoodNutrientFilters = {};
  for (const key of foodFilterNutrients) {
    const min = parseBound(draft[key]?.min);
    const max = parseBound(draft[key]?.max);
    if (Number.isNaN(min) || Number.isNaN(max)) {
      return { error: t.notNumbers(nutrientNames[language][key]) };
    }
    if (min !== undefined && max !== undefined && min > max) {
      return { error: t.minAboveMax(nutrientNames[language][key]) };
    }
    if (min !== undefined || max !== undefined) {
      const sent = (value?: number) => value !== undefined && key === 'sodiumMg' ? sodiumMgFromSalt(value) : value;
      filters[key] = { min: sent(min), max: sent(max) };
    }
  }
  return { filters };
}
