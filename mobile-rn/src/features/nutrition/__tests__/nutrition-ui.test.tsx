import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import Nutrition from '../../../app/nutrition';
import { todayCopy } from '../../diary/today-copy';
import { resetLanguageForTests, useLabelLanguage } from '../../labels/language';
import { nutritionCsv } from '../export';
import { mainNutrients, nutrientFields } from '../fields';
import { nutrientNames, nutrientUnit } from '../nutrient-names';

jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
const fullDay = { totalCalories: 800, totalProtein: 40, totalCarbs: 90, totalFat: 25, totalSodiumMg: 350 };
let mockDay: object = fullDay;
let mockWeek: object[] = [];
let mockParams: { date?: string } = {};
let mockTitle: string | undefined;
let mockLogs: object[] = [{ foodName: 'Rice', loggedOn: '2026-12-28' }];
jest.mock('expo-router', () => ({ Stack: { Screen: ({ options }: { options: { title?: string; headerRight(): ReactNode } }) => {
  mockTitle = options.title;
  return options.headerRight();
} }, useLocalSearchParams: () => mockParams }));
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
    logs: async () => mockLogs,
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
let mockCanShare = true;
jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => mockCanShare,
  shareAsync: (uri: string, options: object) => mockShare(uri, options),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

/** Loaded before the screen opens, as in the app. */
async function speak(language: string) {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const { result, unmount } = renderHook(() => useLabelLanguage());
  await waitFor(() => expect(result.current.ready).toBe(true));
  unmount();
}
beforeEach(() => speak('en'));

function show() {
  render(
    <QueryClientProvider client={new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
    })}>
      <Nutrition />
    </QueryClientProvider>,
  );
}

test('shows the eight main nutrients and the rest behind Show all', async () => {
  show();
  expect(await screen.findByText('800 kcal')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Nutrients' }));
  for (const label of ['Energy', 'Protein', 'Fat', 'Carbs', 'Salt', 'Sugars', 'Saturated fat', 'Fiber']) {
    expect(screen.getAllByText(label).length).toBeGreaterThan(0);
  }
  expect(screen.getByText('2,000 kcal')).toBeOnTheScreen();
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

test.each(['vi', 'ja', 'en'] as const)('keeps every nutrient in the %s CSV, with salt in grams', (language) => {
  const [header, row] = nutritionCsv([{ loggedOn: '2026-12-28', sodiumMg: '787', folateDfeUg: 7 }], language).split('\r\n');
  for (const [key] of nutrientFields) {
    expect(header.split(',')).toContain(`${nutrientNames[language][key]} (${nutrientUnit(language, key)})`);
  }
  expect(header).not.toMatch(/Sodium|Natri|ナトリウム/);
  expect(row.split(',')).toContain('2');
  expect(row).not.toContain('787');
});

test.each([
  [null, ''], [undefined, ''], [0, '0'], ['0', '0'], [5, '0.01'], ['433', '1.1'],
])('writes the salt of %j mg of sodium as %j', (sodiumMg, salt) => {
  const [header, row] = nutritionCsv([{ sodiumMg: sodiumMg as number | undefined }], 'en').split('\r\n');
  expect(row.split(',')[header.split(',').indexOf('Salt (g)')]).toBe(salt);
});

// The server stores this English text for a quick entry without a name.
test.each(['vi', 'ja', 'en'] as const)('names an entry without a name in %s', (language) => {
  const { unnamed } = todayCopy[language];
  for (const foodName of ['Quick add', '', '  ', undefined]) {
    expect(nutritionCsv([{ foodName }], language).split('\r\n')[1].split(',')[2]).toBe(unnamed);
  }
});

// Without the mark, Excel reads the file in the code page of the computer and garbles Vietnamese and Japanese.
test('starts with the UTF-8 mark and names columns and meals in the chosen language', () => {
  const logs = [{ loggedOn: '2026-12-28', meal: 'BREAKFAST', foodName: 'Phở bò' },
    { loggedOn: '2026-12-28', mealType: 'snack', foodName: 'おにぎり' }];
  const vi = nutritionCsv(logs, 'vi');
  expect(vi.startsWith('\uFEFFNgày,Bữa,Tên món,')).toBe(true);
  expect(vi).toContain('2026-12-28,Bữa sáng,Phở bò,');
  expect(vi).toContain(',Lượng mỗi phần,Số phần\r\n');
  const ja = nutritionCsv(logs, 'ja');
  expect(ja.startsWith('\uFEFF日付,食事,食品名,')).toBe(true);
  expect(ja).toContain('2026-12-28,間食,おにぎり,');
});

test.each(['=1+1', '+1', '-1', '@SUM(A1)', '  =1', '\t=1', '\u3000=1', '＝1+1', '＋1', '－1', '＠a'])(
  'does not let the food name %j run as a formula', (name) => {
    expect(nutritionCsv([{ foodName: name }], 'en').split('\r\n')[1].split(',')[2]).toBe(`'${name.trim()}`);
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
  for (const goal of ['≥4,700 mg', '≤110 g', '≥25 g']) expect(screen.queryAllByText(goal)).toHaveLength(shown ? 1 : 0);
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

test('writes a week range with the wave dash in Japanese', async () => {
  await speak('ja');
  mockParams = { date: '2026-12-27' };
  mockWeek = [{ ...fullDay, date: '2026-12-27', itemCount: 1 }];
  show();
  fireEvent.press(await screen.findByRole('tab', { name: '週' }));
  expect(await screen.findByText('12/21(月)〜12/27(日)')).toBeOnTheScreen();
  mockParams = {};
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

test.each([
  ['vi', 'Dinh dưỡng', ['Calo', 'Các chất', '3 chất chính'], 'Tuần', 'Mục tiêu ngày · 2.000 kcal', 'CN 27/12',
    ['Chất', 'Đã ăn', 'Mức', 'Còn lại', 'Muối', '0,9 g', '≤3,8 g'], 'Xem tất cả', 'Mục tiêu 100 g', 'Xuất file CSV'],
  ['ja', '栄養', ['カロリー', '栄養素', 'PFCバランス'], '週', '1日の目標 · 2,000 kcal', '12/27(日)',
    ['摂取量', '目安', '残り', '食塩相当量', '0.9 g', '≤3.8 g'], 'すべて表示', '目標 100 g', 'CSVを書き出す'],
])('is fully in %s', async (language, title, tabs, week, goal, date, table, showAll, macroGoal, exportLabel) => {
  await speak(language);
  mockParams = { date: '2026-12-27' };
  show();
  expect(await screen.findByText(goal)).toBeOnTheScreen();
  expect(mockTitle).toBe(title);
  expect(screen.getByText(date)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: exportLabel })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: week })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: tabs[1] }));
  for (const text of table) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  expect(screen.getByRole('button', { name: showAll })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: tabs[2] }));
  expect(screen.getByText(macroGoal)).toBeOnTheScreen();
  mockParams = {};
});

test.each([
  ['there is nothing to export', () => { mockLogs = []; }, 'この期間に書き出せる食事の記録はありません。'],
  ['the device cannot share', () => { mockCanShare = false; }, 'この端末ではファイルを共有できません。'],
  ['sharing failed', () => { mockShare.mockRejectedValue(new Error('Another share request is being processed')); },
    '書き出せませんでした。もう一度お試しください。'],
])('says in Japanese that %s', async (_, arrange, sentence) => {
  await speak('ja');
  mockShare.mockReset();
  arrange();
  show();
  await screen.findByText('800 kcal');
  fireEvent.press(screen.getByRole('button', { name: 'CSVを書き出す' }));
  expect(await screen.findByText(sentence)).toBeOnTheScreen();
  mockLogs = [{ foodName: 'Rice', loggedOn: '2026-12-28' }];
  mockCanShare = true;
});

test('writes and titles the export in Vietnamese', async () => {
  await speak('vi');
  mockShare.mockReset().mockResolvedValue(undefined);
  mockFiles.clear();
  show();
  await screen.findByText('800 kcal');
  fireEvent.press(screen.getByRole('button', { name: 'Xuất file CSV' }));
  await waitFor(() => expect(mockShare).toHaveBeenCalledWith(expect.any(String),
    { mimeType: 'text/csv', dialogTitle: 'Xuất nhật ký dinh dưỡng' }));
  mockFiles.clear();
});
