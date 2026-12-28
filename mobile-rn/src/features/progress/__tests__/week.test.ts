import type { TrendDay } from '../api';
import { weekSummary } from '../week';

const day = (date: string, change: Partial<TrendDay> = {}): TrendDay =>
  ({ date, weightKg: null, caloriesIn: 0, sodiumMg: 0, loggedItems: 0, ...change });
const food = (date: string, caloriesIn: number, sodiumMg = 0) => day(date, { caloriesIn, sodiumMg, loggedItems: 1 });
const today = '2026-12-28';

it('averages only the days with food', () => {
  expect(weekSummary([
    food('2026-12-22', 1800, 2000), day('2026-12-23'), food('2026-12-24', 2000, 3000), food('2026-12-27', 2200, 4000),
  ], today)).toEqual({ loggedDays: 3, averageCalories: 2000, averageSaltG: 7.6, weightChangeKg: null });
});

it('rounds both averages down, because they are shown as "at least"', () => {
  expect(weekSummary([food('2026-12-25', 1666, 8101), food('2026-12-26', 1667, 8102), food('2026-12-27', 1667, 8102)], today))
    .toMatchObject({ averageCalories: 1666, averageSaltG: 20.5 });
});

it('still reads 2 g of salt as 2 g after the server rounded its sodium to whole milligrams', () => {
  expect(weekSummary([food('2026-12-27', 500, 787)], today).averageSaltG).toBe(2);
});

it('knows nothing about an average that rounds down to 0', () => {
  expect(weekSummary([food('2026-12-26', 0, 10), food('2026-12-27', 1, 12)], today))
    .toMatchObject({ loggedDays: 2, averageCalories: null, averageSaltG: null });
  expect(weekSummary([food('2026-12-27', 1, 40)], today)).toMatchObject({ averageCalories: 1, averageSaltG: 0.1 });
});

it('covers the seven days before today', () => {
  expect(weekSummary([
    food('2026-12-20', 9000), food('2026-12-21', 1000), food('2026-12-27', 2000), food('2026-12-28', 9000),
  ], today)).toMatchObject({ loggedDays: 2, averageCalories: 1500 });
});

it('knows nothing about a week without food', () => {
  expect(weekSummary([day('2026-12-27')], today))
    .toEqual({ loggedDays: 0, averageCalories: null, averageSaltG: null, weightChangeKg: null });
});

it('keeps salt unknown when no logged food has a salt figure', () => {
  expect(weekSummary([food('2026-12-27', 500)], today).averageSaltG).toBeNull();
});

it('needs two weighings for a change, taken in date order', () => {
  expect(weekSummary([day('2026-12-27', { weightKg: 70 })], today).weightChangeKg).toBeNull();
  expect(weekSummary([
    day('2026-12-26', { weightKg: 69.4 }), day('2026-12-22', { weightKg: 70.1 }), day('2026-12-28', { weightKg: 60 }),
  ], today).weightChangeKg).toBe(-0.7);
});

it('does not report a tiny drop as minus zero', () => {
  expect(weekSummary([day('2026-12-22', { weightKg: 70.02 }), day('2026-12-27', { weightKg: 70 })], today).weightChangeKg)
    .toBe(0);
});
