import type { ChartDay } from '../../components/figures';
import { nextDate, parseLocalDate } from '../../lib/local-date';
import { keyDay, weekday } from '../diary/today-copy';
import type { LabelLanguage } from '../labels/language';

/** The seven days from `start` on, for a `BarChart`. */
export function weekOf(language: LabelLanguage, start: string, value: (key: string) => number | null): ChartDay[] {
  return Array.from({ length: 7 }, (_, index) => {
    const key = nextDate(start, index);
    const day = parseLocalDate(key);
    return { label: day ? weekday(language, day) : key, spoken: keyDay(language, key), value: value(key) };
  });
}
