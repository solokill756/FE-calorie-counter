import { mealForTime } from '../meal-for-time';

test.each([
  ['05:00', 'breakfast'], ['10:59', 'breakfast'],
  ['11:00', 'lunch'], ['14:59', 'lunch'],
  ['17:00', 'dinner'], ['21:59', 'dinner'],
  ['15:00', 'snack'], ['22:00', 'snack'], ['04:59', 'snack'],
])('at %s the meal is %s', (time, meal) => {
  const [hour, minute] = time.split(':').map(Number);
  expect(mealForTime(new Date(2026, 11, 28, hour, minute))).toBe(meal);
});
