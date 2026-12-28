import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import Nutrition from '../../../app/nutrition';
import { nutritionCsv } from '../export';
import { mainNutrients, nutrientFields } from '../fields';

jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
const fullDay = { totalCalories: 800, totalProtein: 40, totalCarbs: 90, totalFat: 25, totalSodiumMg: 350 };
let mockDay: object = fullDay;
let mockWeek: object[] = [];
let mockParams: { date?: string } = {};
jest.mock('expo-router', () => ({ Stack: { Screen: ({ options }: { options: { headerRight(): ReactNode } }) => options.headerRight() }, useLocalSearchParams: () => mockParams }));
const profile = {
  nutritionTargets: { targetCalories: 2000, proteinG: 100, carbsG: 225, fatG: 60 },
  nutritionalThresholds: [{ nutrient: 'sodium', maxAmount: 1500, unit: 'mg' }] as object[],
};
let mockProfile: object = profile;
jest.mock('../../account/session', () => ({ useSession: () => ({ api: {}, profile: mockProfile }) }));
jest.mock('../api', () => ({
  createNutritionApi: () => ({
    day: async () => mockDay,
    range: async () => mockWeek,
    logs: async () => [{ foodName: 'Rice', loggedOn: '2026-12-28' }],
  }),
}));
const mockFiles = new Set<string>();
jest.mock('expo-file-system', () => ({
  Paths: { cache: { list: () => [...mockFiles].map((uri) => ({
    name: uri.replace('cache/', ''),
    delete: () => {
      if (uri.includes('locked')) throw new Error('The file is in use.');
      mockFiles.delete(uri);
    },
  })) } },
  File: class {
    uri: string;
    constructor(_folder: object, name: string) { this.uri = `cache/${name}`; }
    create() { mockFiles.add(this.uri); }
    write() { return undefined; }
  },
}));
const mockShare = jest.fn();
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: (uri: string) => mockShare(uri) }));

function show() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
      <Nutrition />
    </QueryClientProvider>,
  );
}

test('shows the eight main nutrients and the rest behind Show all', async () => {
  show();
  expect(await screen.findByText('800 kcal')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Nutrients' }));
  for (const label of ['Calories', 'Protein', 'Fat', 'Carbs', 'Salt', 'Sugars', 'Saturated fat', 'Fiber']) {
    expect(screen.getAllByText(label).length).toBeGreaterThan(0);
  }
  expect(screen.getByText('2000 kcal')).toBeOnTheScreen();
  for (const label of ['Vitamin C', 'Cholesterol', 'Potassium']) expect(screen.queryByText(label)).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Show all' })).toBeCollapsed();
  fireEvent.press(screen.getByRole('button', { name: 'Show all' }));
  expect(screen.getByRole('button', { name: 'Show main only' })).toBeExpanded();
  expect(screen.getByText('Vitamin C')).toBeOnTheScreen();
  expect(screen.getByText('Cholesterol')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Show main only' }));
  expect(screen.queryByText('Vitamin C')).not.toBeOnTheScreen();
});

test('names the main nutrients by their food field', () => {
  expect(mainNutrients).toEqual(['calories', 'proteinG', 'totalFatG', 'totalCarbohydratesG', 'sodiumMg', 'sugarsG',
    'saturatedFatG', 'dietaryFibersG']);
});

test('keeps every nutrient in the CSV, with sodium still in milligrams', () => {
  const [header, row] = nutritionCsv([{ loggedOn: '2026-12-28', sodiumMg: 433, folateDfeUg: 7 }]).split('\r\n');
  for (const [, , label, unit] of nutrientFields) expect(header.split(',')).toContain(`${label} (${unit})`);
  expect(header).toContain('Sodium (mg)');
  expect(row.split(',')).toContain('433');
});

test('switches from the calorie summary to nutrients and macros without leaving the report', async () => {
  show();

  expect(await screen.findByText('800 kcal')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Nutrients' }));
  expect(screen.getByText('Salt')).toBeOnTheScreen();
  expect(screen.getByText('0.9 g')).toBeOnTheScreen();
  expect(screen.getByText('≤3.8 g')).toBeOnTheScreen();
  expect(screen.getByText('2.9 g')).toBeOnTheScreen();
  expect(screen.queryByText('Sodium')).not.toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Macros' }));
  expect(screen.getByText('40 g')).toBeOnTheScreen();
});

test.each([
  ['kidney_disease', false], ['Thyroid', false], ['diabetes', true],
])('with %s, general minimums are shown as the own level: %s', async (condition, shown) => {
  mockProfile = { ...profile, conditionTypes: [condition], nutritionalThresholds: [
    { nutrient: 'sodium', minAmount: 500, maxAmount: 1500, unit: 'mg' },
    { nutrient: 'potassium', minAmount: 4700, maxAmount: null, unit: 'mg' },
    { nutrient: 'protein', minAmount: 50, maxAmount: 110, unit: 'g' },
    { nutrient: 'fiber', minAmount: 25, maxAmount: null, unit: 'g' },
    { nutrient: 'cholesterol', minAmount: null, maxAmount: 300, unit: 'mg' },
  ] };
  show();
  expect(await screen.findByText('800 kcal')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Nutrients' }));
  fireEvent.press(screen.getByRole('button', { name: 'Show all' }));
  for (const goal of ['≥4700 mg', '≤110 g', '≥25 g']) expect(screen.queryAllByText(goal)).toHaveLength(shown ? 1 : 0);
  expect(screen.queryByText('100 g')).toBeNull();
  for (const goal of ['≤3.8 g', '≤300 mg', '225 g', '60 g']) expect(screen.getByText(goal)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Macros' }));
  expect(screen.queryAllByText('Goal 100 g')).toHaveLength(shown ? 1 : 0);
  expect(screen.getByText('Goal 225 g')).toBeOnTheScreen();
  mockProfile = profile;
});

test('opens on the day it was asked for', async () => {
  mockParams = { date: '2026-12-26' };
  show();
  expect(await screen.findByText('Sat, Dec 26')).toBeOnTheScreen();
  mockParams = {};
});

test('shows a dash for what is unknown on a single day', async () => {
  mockDay = { totalCalories: 800, totalProtein: 0, totalCarbs: 0, totalFat: 0, totalSodiumMg: 0,
    mealGroups: [{ mealType: 'lunch', logs: [{ id: 1 }] }] };
  show();
  expect(await screen.findByText('800 kcal')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Nutrients' }));
  // Protein, fat, carbs and salt: amount and what is left.
  expect(screen.queryByText('0.0 g')).toBeNull();
  expect(screen.queryByText('100 g')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Macros' }));
  expect(screen.getAllByText('— g')).toHaveLength(3);
  mockDay = fullDay;
});

describe('a week', () => {
  const nothing = { totalCalories: 0, totalProtein: 0, totalCarbs: 0, totalFat: 0, totalSodiumMg: 0, itemCount: 0 };
  async function openWeek(week: object[]) {
    mockWeek = week;
    show();
    await screen.findByText('800 kcal');
    fireEvent.press(screen.getByRole('tab', { name: 'Week' }));
    await screen.findByText(/Weekly goal/);
    fireEvent.press(screen.getByRole('tab', { name: 'Nutrients' }));
  }

  test('shows a dash for what no food of the week tells', async () => {
    await openWeek([{ ...nothing, date: '2026-12-27' }, { ...nothing, date: '2026-12-28', totalCalories: 800, itemCount: 2 }]);
    expect(screen.getByText('800 kcal')).toBeOnTheScreen();
    expect(screen.queryByText('0.0 g')).toBeNull();
    // The limit of the week, once: it is not what is left.
    expect(screen.getByText('≤26.7 g')).toBeOnTheScreen();
    expect(screen.queryByText('26.7 g')).toBeNull();
    fireEvent.press(screen.getByRole('tab', { name: 'Macros' }));
    expect(screen.getAllByText('— g')).toHaveLength(3);
  });

  test('keeps the 0 of a week without food, and what one day tells', async () => {
    await openWeek([{ ...nothing, date: '2026-12-28' }]);
    expect(screen.getByText('0.0 g')).toBeOnTheScreen();
    screen.unmount();
    await openWeek([{ ...nothing, date: '2026-12-27', totalCalories: 300, itemCount: 1 }, { ...fullDay, date: '2026-12-28', itemCount: 1 }]);
    expect(screen.getByText('0.9 g')).toBeOnTheScreen();
    expect(screen.queryByText('— g')).toBeNull();
  });
});

const exported = async () => {
  await screen.findByText('800 kcal');
  fireEvent.press(screen.getByRole('button', { name: 'Export CSV' }));
  await waitFor(() => expect(mockShare).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled());
};

// Android says "shared" before the other app has read the file.
test.each([
  ['shared', async () => undefined], ['not shared', async () => { throw new Error('Sharing failed'); }],
])('keeps the exported file when it was %s, and clears the older ones first', async (_, share) => {
  mockFiles.clear();
  for (const name of ['nutrition-2026-12-01-2026-12-01-1.csv', 'nutrition-2026-12-02-2026-12-08-2.csv', 'photo.jpg', 'other.csv']) {
    mockFiles.add(`cache/${name}`);
  }
  mockShare.mockReset().mockImplementation(share);
  show();
  await exported();
  expect([...mockFiles]).toEqual(['cache/photo.jpg', 'cache/other.csv', mockShare.mock.calls[0][0]]);
  mockFiles.clear();
});

test('exports also when an older file cannot be deleted, and still clears the next one', async () => {
  mockFiles.clear();
  mockFiles.add('cache/nutrition-locked.csv').add('cache/nutrition-old.csv');
  mockShare.mockReset().mockResolvedValue(undefined);
  show();
  await exported();
  expect([...mockFiles]).toEqual(['cache/nutrition-locked.csv', mockShare.mock.calls[0][0]]);
  expect(screen.queryByRole('alert')).toBeNull();
  mockFiles.clear();
});
