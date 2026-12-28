import { nextDate } from '../../lib/local-date';
import { saltG } from '../nutrition/salt';
import type { TrendDay } from './api';

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The seven days before today. Averages count only days with food; what is not known stays null. */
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
    averageCalories: logged.length ? Math.round(mean(logged.map((day) => day.caloriesIn))) : null,
    averageSaltG: sodium.some((value) => value > 0) ? saltG(mean(sodium)) : null,
    weightChangeKg: weights.length > 1 ? Math.round((weights[weights.length - 1] - weights[0]) * 10) / 10 || 0 : null,
  };
}
