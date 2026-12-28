import type { UserProfile } from '../../account/api';
import { projectedWarnings as warningsIn } from '../warnings';

type Rest = Parameters<typeof warningsIn> extends [unknown, ...infer Others] ? Others : never;
const projectedWarnings = (...rest: Rest) => warningsIn('en', ...rest);

test('checks the account-specific nutrient cap before logging', () => {
  expect(projectedWarnings(
    { totalCalories: 1500, totalSodiumMg: 1300 },
    { calories: 150, sodiumMg: 300 },
    {
      id: 7, displayName: 'Lan', isProfileComplete: true,
      nutritionTargets: { targetCalories: 1900, proteinG: 100, carbsG: 200, fatG: 60 },
      nutritionalThresholds: [{ nutrient: 'sodium', maxAmount: 1500, unit: 'mg' }],
    },
  )).toEqual(['Salt · 4.1 of 3.8 g']);
});

describe('without limits of the account', () => {
  const profile = (change: Partial<UserProfile>): UserProfile => ({
    id: 7, displayName: 'Lan', isProfileComplete: true,
    nutritionTargets: { targetCalories: 1800, proteinG: 100, carbsG: 200, fatG: 60 }, ...change,
  });
  const overBy1Mg = (max: string) => [`Salt · just over ${max} g`];

  test.each<[string, Partial<UserProfile>, number, string]>([
    ['a man', { gender: 'male' }, 2953, '7.5'],
    ['a man written differently', { gender: ' Male ' }, 2953, '7.5'],
    ['a woman', { gender: 'female' }, 2559, '6.5'],
    ['an unknown gender', {}, 2559, '6.5'],
    ['a man with a condition', { gender: 'male', conditionTypes: ['thyroid'] }, 2362, '6.0'],
    ['a woman with a condition', { gender: 'female', conditionTypes: ['hypertension'] }, 2362, '6.0'],
    ['an empty condition', { gender: 'male', conditionTypes: ['', ' '] }, 2953, '7.5'],
  ])('uses the salt limit of Japan for %s', (_name, change, maxMg, max) => {
    expect(projectedWarnings({}, { sodiumMg: maxMg }, profile(change))).toEqual([]);
    expect(projectedWarnings({}, { sodiumMg: maxMg + 1 }, profile(change))).toEqual(overBy1Mg(max));
  });

  test('uses the lowest general limit without a profile', () => {
    expect(projectedWarnings({}, { sodiumMg: 2559 })).toEqual([]);
    expect(projectedWarnings({}, { sodiumMg: 2560 })).toEqual(overBy1Mg('6.5'));
  });

  test('takes 2,300 kcal, as the server does, without a calorie target', () => {
    expect(projectedWarnings({}, { calories: 2300 })).toEqual([]);
    expect(projectedWarnings({}, { calories: 2301 })).toEqual(['Energy · 2,301 of 2,300 kcal']);
  });

  test('allows 7 % of the energy as saturated fat', () => {
    expect(projectedWarnings({}, { saturatedFatG: 14 }, profile({}))).toEqual([]);
    expect(projectedWarnings({}, { saturatedFatG: 14.1 }, profile({}))).toEqual(['Saturated fat · 14.1 of 14 g']);
  });

  test('keeps a limit the person has, also with a condition', () => {
    const own = profile({
      gender: 'male', conditionTypes: ['diabetes'], nutritionalThresholds: [{ nutrient: 'sodium', maxAmount: 2300, unit: 'mg' }],
    });
    expect(projectedWarnings({}, { sodiumMg: 2300 }, own)).toEqual([]);
    expect(projectedWarnings({}, { sodiumMg: 5000 }, own)).toEqual(['Salt · 12.7 of 5.8 g']);
  });
});

test('shows salt in grams and never two equal amounts', () => {
  const profile: UserProfile = {
    id: 7, displayName: 'Lan', isProfileComplete: true, nutritionalThresholds: [
      { nutrient: 'sodium', maxAmount: 2000, unit: 'mg' }, { nutrient: 'fat', maxAmount: 60, unit: 'g' },
    ],
  };
  expect(projectedWarnings({ totalSodiumMg: 2000 }, { sodiumMg: 323 }, profile)).toEqual(['Salt · 5.9 of 5.1 g']);
  expect(projectedWarnings({ totalSodiumMg: 2000 }, { sodiumMg: 1 }, profile)).toEqual(['Salt · just over 5.1 g']);
  expect(projectedWarnings({ totalFat: 60 }, { totalFatG: 0.01 }, profile)).toEqual(['Fat · just over 60 g']);
});

test.each([
  ['vi', ['Muối · 5,9 g, mức là 5,1 g', 'Chất béo bão hoà · nhỉnh hơn mức 16 g']],
  ['ja', ['食塩 · 5.9 g（目安 5.1 g）', '飽和脂肪酸 · 目安の 16 g をわずかに超過']],
] as const)('speaks %s', (language, texts) => {
  const profile: UserProfile = { id: 7, displayName: 'Lan', isProfileComplete: true, nutritionalThresholds: [
    { nutrient: 'sodium', maxAmount: 2000, unit: 'mg' }, { nutrient: 'saturatedFat', maxAmount: 16, unit: 'g' },
  ] };
  expect(warningsIn(language, { totalSodiumMg: 2000 }, { sodiumMg: 323, saturatedFatG: 16.01 }, profile)).toEqual(texts);
});
