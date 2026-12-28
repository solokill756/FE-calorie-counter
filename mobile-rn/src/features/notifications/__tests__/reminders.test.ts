import { reconcileMealReminders } from '../reminders';

const at = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute).getTime();
const on = { enabled: true, hour: 20, minute: 0 };
// The old app scheduled six reminders at midnight.
const midnight = Array.from({ length: 6 }, (_, index) => ({ identifier: `meal-old-${index}`, time: at(22 + index, 0) }));

test('off removes every reminder, including the old midnight ones, and adds none', () => {
  const plan = reconcileMealReminders(new Date(at(21, 10)), midnight, { ...on, enabled: false });
  expect(plan.remove).toEqual(midnight.map((item) => item.identifier));
  expect(plan.add).toEqual([]);
});

test('starts today when the time is still ahead', () => {
  const plan = reconcileMealReminders(new Date(at(21, 19)), [], on);
  expect(plan.add).toEqual([21, 22, 23, 24, 25, 26].map((day) => at(day, 20)));
});

test('starts tomorrow once the time has passed', () => {
  const plan = reconcileMealReminders(new Date(at(21, 21)), [], on);
  expect(plan.add).toEqual([22, 23, 24, 25, 26, 27].map((day) => at(day, 20)));
});

test('a new time replaces all the old reminders', () => {
  const now = new Date(at(21, 10));
  const old = reconcileMealReminders(now, [], on).add.map((time, index) => ({ identifier: `meal-${index}`, time }));
  const plan = reconcileMealReminders(now, old, { enabled: true, hour: 7, minute: 30 });
  expect(plan.remove).toEqual(old.map((item) => item.identifier));
  expect(plan.add).toHaveLength(6);
  expect(plan.add[0]).toBe(at(22, 7, 30));
});

test('keeps a wanted reminder and removes duplicates and past ones', () => {
  const now = new Date(at(21, 10));
  const plan = reconcileMealReminders(now, [
    { identifier: 'meal-1', time: at(21, 20) },
    { identifier: 'meal-duplicate', time: at(21, 20) },
    { identifier: 'meal-past', time: at(20, 20) },
  ], on);
  expect(plan.remove).toEqual(['meal-duplicate', 'meal-past']);
  expect(plan.add).toHaveLength(5);
  expect(plan.add).not.toContain(at(21, 20));
});
