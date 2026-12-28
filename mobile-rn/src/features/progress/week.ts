import { nextDate } from '../../lib/local-date';
import { roundedDown, saltGExact } from '../nutrition/salt';
import type { TrendDay } from './api';

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The seven days before today. Averages count only days with food and are shown as "at least", so they
 * are rounded down; what is not known, or rounds down to 0, is null. */
export function weekSummary(days: TrendDay[], todayKey: string): {
  loggedDays: number; averageCalories: number | null; averageSaltG: number | null; weightChangeKg: number | null;
} {
  const from = nextDate(todayKey, -7);
  const week = days.filter(({ date }) => date >= from && date < todayKey).sort((a, b) => a.date.localeCompare(b.date));
  const logged = week.filter((day) => day.loggedItems > 0);
  // The server counts a food without a salt figure as 0, so a total of 0 means nothing is known.
  const sodium = logged.map((day) => day.sodiumMg);
  const weights = week.flatMap(({ weightKg }) => weightKg == null ? [] : [weightKg]);
  return {
    loggedDays: logged.length,
    averageCalories: logged.length ? roundedDown(mean(logged.map((day) => day.caloriesIn)), 0) || null : null,
    // The server sends whole milligrams, so half a one may be missing: 2 g of salt comes as 787 mg.
    averageSaltG: sodium.some((value) => value > 0) ? roundedDown(saltGExact(mean(sodium) + 0.5), 1) || null : null,
    weightChangeKg: weights.length > 1 ? Math.round((weights[weights.length - 1] - weights[0]) * 10) / 10 || 0 : null,
  };
}
