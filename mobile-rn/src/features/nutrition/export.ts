import { entryName, knownSaltG, type LoggedFood } from '../diary/api';
import { todayCopy } from '../diary/today-copy';
import type { LabelLanguage } from '../labels/language';
import { nutrientFields } from './fields';
import { nutrientNames, nutrientUnit } from './nutrient-names';
import { nutritionCopy } from './nutrition-copy';
import { saltGExact } from './salt';

export type ExportLog = {
  loggedOn?: string;
  loggedAt?: string;
  LoggedAt?: string;
  date?: string;
  meal?: string;
  mealType?: string;
  foodName?: string;
  food?: { description?: string; source?: string | null };
  servingSize?: number;
  numberOfServings?: number;
} & Partial<Record<(typeof nutrientFields)[number][0], number | string | null>>;

function escapeCell(value: unknown) {
  const raw = String(value ?? '');
  // Japanese input methods type the full-width signs, which Excel there also takes as the start of a formula.
  const text = typeof value === 'string' && /^\s*[=+@\-＝＋＠－]/.test(raw) ? `'${raw}` : raw;
  return /[,"\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function day(log: ExportLog) {
  return (log.loggedOn ?? log.date ?? log.loggedAt ?? log.LoggedAt ?? '').slice(0, 10);
}

function mealName(language: LabelLanguage, meal = '') {
  const names: Partial<Record<string, string>> = todayCopy[language].meals;
  return names[meal.toLowerCase()] ?? meal;
}

/** Empty when the server has no figure. Two decimals, so that sums in a spreadsheet do not drift. */
function saltCell({ sodiumMg, food }: ExportLog) {
  return knownSaltG(sodiumMg, food?.source) === undefined ? '' : Math.round(saltGExact(Number(sodiumMg)) * 100) / 100;
}

export function nutritionCsv(items: ExportLog[], language: LabelLanguage) {
  const { date, foodName } = nutritionCopy[language];
  const { meal, servingSize, servings, unnamed } = todayCopy[language];
  const headings = [date, meal, foodName,
    ...nutrientFields.map(([key]) => `${nutrientNames[language][key]} (${nutrientUnit(language, key)})`),
    servingSize(), servings];
  const logs = [...items].sort((first, second) => day(first).localeCompare(day(second)));
  const rows = logs.map((log) => [
    day(log), mealName(language, log.meal ?? log.mealType), entryName(log as LoggedFood, unnamed),
    ...nutrientFields.map(([key]) => (key === 'sodiumMg' ? saltCell(log) : log[key] ?? '')),
    log.servingSize ?? 0, log.numberOfServings ?? 0,
  ]);
  // The mark at the start makes Excel read the file as UTF-8.
  return '\uFEFF' + [headings, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n') + '\r\n';
}
