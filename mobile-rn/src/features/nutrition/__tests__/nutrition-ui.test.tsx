import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Nutrition from '../../../app/nutrition';
import { Ring } from '../../../components/figures';
import { colors } from '../../../components/ui';
import { todayCopy } from '../../diary/today-copy';
import { resetLanguageForTests, useLabelLanguage } from '../../labels/language';
import { nutritionCsv } from '../export';
import { mainNutrients, nutrientFields } from '../fields';
import { nutrientNames, nutrientUnit } from '../nutrient-names';

jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
const fullDay = { totalCalories: 800, totalProtein: 40, totalCarbs: 90, totalFat: 25, totalSodiumMg: 350,
  totalSugarsG: 5, totalSaturatedFatG: 0, totalDietaryFibersG: 0 };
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
beforeEach(async () => {
  mockDay = fullDay;
  mockWeek = [];
  mockParams = {};
  mockProfile = profile;
  await speak('en');
  // The days below are of 2026, and a date of another year is written with its year.
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 12) });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function show() {
  render(
    <QueryClientProvider client={new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
    })}>
      <Nutrition />
    </QueryClientProvider>,
  );
}

/** How much of the bar of a nutrient, or of the ring, is filled. */
const hidden = { includeHiddenElements: true };
const ring = () => {
  const arc = screen.queryByTestId('ring-fill', hidden);
  return arc ? arc.props.strokeDasharray[0] / arc.props.strokeDasharray[1] : 0;
};
const bars = () => screen.queryAllByTestId('bar-fill', hidden).map((bar) => StyleSheet.flatten(bar.props.style).width);

test('shows the energy, the four bars and the other nutrients on one page, the rest behind Show all', async () => {
  show();
  expect(await screen.findByText('800')).toBeOnTheScreen();
  expect(screen.getByLabelText('800 kcal eaten, Daily goal 2,000 kcal, 1,200 kcal left')).toBeOnTheScreen();
  expect(screen.getByText('goal 2,000')).toBeOnTheScreen();
  expect(ring()).toBeCloseTo(0.4);
  for (const label of ['Salt, 0.9 / 3.8 g, 2.9 g left', 'Protein, 40 / 100 g, 60 g left', 'Fat, 25 / 60 g, 35 g left',
    'Carbs, 90 / 225 g, 135 g left', 'Sugars, 5 g', 'Saturated fat, 0 g', 'Fiber, 0 g']) {
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  }
  expect(screen.queryByText('Sodium')).toBeNull();
  expect(bars()).toEqual([`${350 / 1500 * 100}%`, '40%', `${25 / 60 * 100}%`, '40%']);
  for (const label of ['Vitamin C', 'Cholesterol', 'Potassium']) expect(screen.queryByText(label)).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Show all' })).toBeCollapsed();
  fireEvent.press(screen.getByRole('button', { name: 'Show all' }));
  expect(screen.getByRole('button', { name: 'Show main only' })).toBeExpanded();
  expect(screen.getByText('Vitamin C')).toBeOnTheScreen();
  expect(screen.getByText('Cholesterol')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Show main only' }));
  expect(screen.queryByText('Vitamin C')).not.toBeOnTheScreen();
});

test('says from what the energy comes', async () => {
  show();
  // 160, 225 and 360 kcal.
  expect(await screen.findByText('Energy from: Protein 21% · Fat 30% · Carbs 48%')).toBeOnTheScreen();
});

test('leaves out a nutrient figure that the server does not send', async () => {
  mockDay = { ...fullDay, totalSugarsG: undefined };
  show();
  expect(await screen.findByLabelText('Sugars, unknown')).toBeOnTheScreen();
});

test('says that other nutrients have no level only when none has, and it is not for a doctor to set', async () => {
  const sentence = 'You have not set levels for these.';
  show();
  expect(await screen.findByText(sentence)).toBeOnTheScreen();
  screen.unmount();
  mockProfile = { ...profile, conditionTypes: ['kidney_disease'] };
  show();
  await screen.findByText('800');
  expect(screen.queryByText(sentence)).toBeNull();
  screen.unmount();
  mockProfile = { ...profile, nutritionalThresholds: [{ nutrient: 'sugars', maxAmount: 25, unit: 'g' }] };
  show();
  expect(await screen.findByLabelText('Sugars, 5 / 25 g, 20 g left')).toBeOnTheScreen();
  expect(screen.queryByText(sentence)).toBeNull();
});

describe('over and without a target', () => {
  test('at 200 % the ring and the bars are full, and words say by how much it is over', async () => {
    mockDay = { ...fullDay, totalCalories: 4000, totalProtein: 200, totalSodiumMg: 3000 };
    show();
    expect(await screen.findByLabelText('4,000 kcal eaten, Daily goal 2,000 kcal, 2,000 kcal over')).toBeOnTheScreen();
    expect(ring()).toBeCloseTo(1);
    expect(screen.getByText('2,000 kcal over')).toBeOnTheScreen();
    expect(screen.getByLabelText('Protein, 200 / 100 g, 100 g over')).toBeOnTheScreen();
    expect(screen.getByLabelText('Salt, 7.6 / 3.8 g, 3.8 g over')).toBeOnTheScreen();
    expect(screen.getByText('3.8 g over')).toHaveStyle({ color: colors.saltText, fontWeight: '600' });
    expect(bars().slice(0, 2)).toEqual(['100%', '100%']);
  });

  test('salt a little over the limit is not said to be over by 0', async () => {
    mockDay = { ...fullDay, totalSodiumMg: 1504 };
    show();
    expect(await screen.findByLabelText('Salt, 3.8 / 3.8 g, just over 3.8 g')).toBeOnTheScreen();
  });

  test('without targets there are only the figures', async () => {
    mockProfile = {};
    show();
    expect(await screen.findByLabelText('800 kcal eaten')).toBeOnTheScreen();
    expect(ring()).toBe(0);
    expect(bars()).toEqual([]);
    expect(screen.getByLabelText('Salt, 0.9 g')).toBeOnTheScreen();
    expect(screen.queryByText(/left|over|goal/)).toBeNull();
  });
});

describe('a total that misses the figure of a food', () => {
  const limits = [
    { nutrient: 'sodium', maxAmount: 1500, unit: 'mg' }, { nutrient: 'sugars', maxAmount: 25, unit: 'g' },
    { nutrient: 'saturated fat', maxAmount: 16, unit: 'g' }, { nutrient: 'fiber', minAmount: 20, unit: 'g' },
  ];
  beforeEach(() => { mockProfile = { ...profile, nutritionalThresholds: limits }; });

  test('is shown as at least, and never said to be within its limit', async () => {
    mockDay = { ...fullDay, totalSaturatedFatG: 3, totalDietaryFibersG: 4, totalSodiumMg: 351,
      incompleteNutrients: ['totalSugarsG', 'totalDietaryFibersG', 'totalSodiumMg', 'totalFat', 'totalCalories'] };
    show();
    expect(await screen.findByLabelText('Sugars, at least 5 / 25 g')).toBeOnTheScreen();
    // 0.8915 g, rounded down.
    expect(screen.getByLabelText('Salt, at least 0.8 / 3.8 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('Fat, at least 25 / 60 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('Fiber, at least 4 / 20 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('at least 800 kcal eaten, Daily goal 2,000 kcal')).toBeOnTheScreen();
    expect(screen.getByText('kcal eaten, at least')).toBeOnTheScreen();
    // The others are known.
    expect(screen.getByLabelText('Saturated fat, 3 / 16 g, 13 g left')).toBeOnTheScreen();
    expect(screen.getByLabelText('Protein, 40 / 100 g, 60 g left')).toBeOnTheScreen();
    // The shares would be wrong.
    expect(screen.queryByText(/Energy from/)).toBeNull();
  });

  test('may be said to be over, or to have reached what is needed', async () => {
    mockDay = { ...fullDay, totalSugarsG: 30, totalDietaryFibersG: 21, incompleteNutrients: ['totalSugarsG', 'totalDietaryFibersG'] };
    show();
    expect(await screen.findByLabelText('Sugars, at least 30 / 25 g, at least 5 g over')).toBeOnTheScreen();
    expect(screen.getByLabelText('Fiber, at least 21 / 20 g, reached')).toBeOnTheScreen();
  });

  test('is unknown when all that is known is 0', async () => {
    mockDay = { ...fullDay, totalSugarsG: 0, incompleteNutrients: ['totalSugarsG'] };
    show();
    expect(await screen.findByLabelText('Sugars, unknown / 25 g')).toBeOnTheScreen();
    expect(screen.getByText('— / 25 g')).toBeOnTheScreen();
  });

  test.each([['absent', undefined], ['empty', []]])('stays as it was when the field is %s', async (_, incompleteNutrients) => {
    mockDay = { ...fullDay, incompleteNutrients };
    show();
    expect(await screen.findByLabelText('Sugars, 5 / 25 g, 20 g left')).toBeOnTheScreen();
    expect(screen.queryByText(/at least/)).toBeNull();
  });

  test('counts for the whole week when one day misses it', async () => {
    mockWeek = [{ ...fullDay, date: '2026-12-27', itemCount: 1, incompleteNutrients: ['totalSugarsG'] },
      { ...fullDay, date: '2026-12-28', itemCount: 1, incompleteNutrients: [] }];
    show();
    fireEvent.press(await screen.findByRole('tab', { name: 'Week' }));
    expect(await screen.findByLabelText('Sugars, at least 10 / 175 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('Protein, 80 / 700 g, 620 g left')).toBeOnTheScreen();
  });

  test.each([
    ['vi', 'Đường, ít nhất 5 / 25 g', 'ít nhất 5 / 25 g'], ['ja', '糖類, 少なくとも5 / 25 g', '少なくとも5 / 25 g'],
  ])('says so in %s', async (language, label, text) => {
    await speak(language);
    mockDay = { ...fullDay, incompleteNutrients: ['totalSugarsG'] };
    show();
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(screen.getByLabelText(new RegExp(text))).toHaveProp('accessibilityLabel', label.replace(/^[^,]+/, nutrientNames[language as 'vi'].sugarsG));
  });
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
  [null, ''], [undefined, ''], [0, ''], ['0', ''], [5, '0.01'], ['433', '1.1'],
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

test.each([
  ['kidney_disease', false], ['Thyroid', false], ['diabetes', true],
])('with %s, general minimums are shown as the own level: %s', async (condition, shown) => {
  mockDay = { ...fullDay, totalPotassiumMg: 1000, totalCholesterolMg: 100 };
  mockProfile = { ...profile, conditionTypes: [condition], nutritionalThresholds: [
    { nutrient: 'sodium', minAmount: 500, maxAmount: 1500, unit: 'mg' },
    { nutrient: 'potassium', minAmount: 4700, maxAmount: null, unit: 'mg' },
    { nutrient: 'protein', minAmount: 50, maxAmount: 110, unit: 'g' },
    { nutrient: 'fiber', minAmount: 25, maxAmount: null, unit: 'g' },
    { nutrient: 'cholesterol', minAmount: null, maxAmount: 300, unit: 'mg' },
  ] };
  show();
  expect(await screen.findByText('800')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Show all' }));
  for (const label of shown
    ? ['Potassium, 1,000 / 4,700 mg, 3,700 mg to go', 'Protein, 40 / 100 g, 60 g left', 'Fiber, 0 / 25 g, 25 g to go']
    : ['Potassium, 1,000 mg', 'Protein, 40 g', 'Fiber, 0 g']) expect(screen.getByLabelText(label)).toBeOnTheScreen();
  for (const label of ['Salt, 0.9 / 3.8 g, 2.9 g left', 'Cholesterol, 100 / 300 mg, 200 mg left',
    'Carbs, 90 / 225 g, 135 g left', 'Fat, 25 / 60 g, 35 g left']) expect(screen.getByLabelText(label)).toBeOnTheScreen();
});

test('opens on the day it was asked for', async () => {
  mockParams = { date: '2026-12-26' };
  show();
  expect(await screen.findByText('Sat, Dec 26')).toBeOnTheScreen();
});

test('shows a dash for what is unknown on a single day', async () => {
  mockDay = { totalCalories: 800, totalProtein: 0, totalCarbs: 0, totalFat: 0, totalSodiumMg: 0,
    mealGroups: [{ mealType: 'lunch', logs: [{ id: 1 }] }] };
  show();
  expect(await screen.findByText('800')).toBeOnTheScreen();
  for (const label of ['Salt, unknown / 3.8 g', 'Protein, unknown / 100 g', 'Fat, unknown / 60 g', 'Carbs, unknown / 225 g']) {
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  }
  expect(screen.getByText('— / 3.8 g')).toBeOnTheScreen();
  expect(bars()).toEqual([]);
  expect(screen.queryByText(/Energy from/)).toBeNull();
});

describe('a week', () => {
  const nothing = { totalCalories: 0, totalProtein: 0, totalCarbs: 0, totalFat: 0, totalSodiumMg: 0, itemCount: 0 };
  async function openWeek(week: object[]) {
    mockParams = { date: '2026-12-28' };
    mockWeek = week;
    show();
    await screen.findByText('800');
    fireEvent.press(screen.getByRole('tab', { name: 'Week' }));
    await screen.findByLabelText(/Weekly goal/);
  }

  test('shows a dash for what no food of the week tells', async () => {
    await openWeek([{ ...nothing, date: '2026-12-27' }, { ...nothing, date: '2026-12-28', totalCalories: 800, itemCount: 2 }]);
    expect(screen.getByLabelText('800 kcal eaten, Weekly goal 14,000 kcal, 13,200 kcal left')).toBeOnTheScreen();
    // The limit of the week, and nothing about what is left.
    expect(screen.getByLabelText('Salt, unknown / 26.7 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('Protein, unknown / 700 g')).toBeOnTheScreen();
  });

  test('keeps the 0 of a week without food, and what one day tells', async () => {
    await openWeek([{ ...nothing, date: '2026-12-28' }]);
    expect(screen.getByLabelText('Salt, 0.0 / 26.7 g, 26.7 g left')).toBeOnTheScreen();
    screen.unmount();
    await openWeek([{ ...nothing, date: '2026-12-27', totalCalories: 300, itemCount: 1 }, { ...fullDay, date: '2026-12-28', itemCount: 1 }]);
    expect(screen.getByLabelText('Salt, 0.9 / 26.7 g, 25.8 g left')).toBeOnTheScreen();
    expect(screen.getByLabelText('Protein, 40 / 700 g, 660 g left')).toBeOnTheScreen();
  });

  test('shows the energy of each day, with a dash for a day without food', async () => {
    await openWeek([{ ...nothing, date: '2026-12-26' }, { ...fullDay, date: '2026-12-27', totalCalories: 2100, itemCount: 1 },
      { ...fullDay, date: '2026-12-28', itemCount: 1 }]);
    expect(screen.getByText('Energy (kcal)')).toBeOnTheScreen();
    expect(screen.getByRole('image')).toHaveProp('accessibilityLabel', expect.stringContaining(
      'Sat, Dec 26: unknown. Sun, Dec 27: 2,100, over the limit. Mon, Dec 28: 800. your goal 2,000 kcal'));
    fireEvent.press(screen.getByRole('tab', { name: 'Day' }));
    await screen.findByLabelText(/Daily goal/);
    expect(screen.queryByText('Energy (kcal)')).toBeNull();
  });
});

test('moves by a day, and by a week', async () => {
  mockParams = { date: '2026-12-26' };
  show();
  fireEvent.press(screen.getByRole('button', { name: 'Next period' }));
  expect(screen.getByText('Sun, Dec 27')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Week' }));
  fireEvent.press(screen.getByRole('button', { name: 'Previous period' }));
  expect(screen.getByText('Mon, Dec 14 – Sun, Dec 20')).toBeOnTheScreen();
  await screen.findByText('No nutrition data for this period.');
});

test.each([[1, true], [2, false]])('with text at %s times its size, the words are inside the ring: %s', async (fontScale, inside) => {
  const native = jest.requireActual<typeof import('react-native')>('react-native');
  jest.spyOn(native, 'useWindowDimensions').mockReturnValue({ width: 320, height: 640, scale: 2, fontScale });
  show();
  const figure = await screen.findByText('800');
  expect(figure).toHaveProp('adjustsFontSizeToFit', true);
  // The figure is always inside; the block around the ring holds what is below.
  const block = within(screen.getByLabelText(/^800 kcal eaten/));
  const [ring] = block.UNSAFE_getAllByType(Ring);
  expect(within(ring).queryAllByText('kcal eaten')).toHaveLength(inside ? 1 : 0);
  expect(block.getByText('kcal eaten')).toBeOnTheScreen();
});

test('writes a week range with the wave dash in Japanese', async () => {
  await speak('ja');
  mockParams = { date: '2026-12-27' };
  mockWeek = [{ ...fullDay, date: '2026-12-27', itemCount: 1 }];
  show();
  fireEvent.press(await screen.findByRole('tab', { name: '週' }));
  expect(await screen.findByText('12/21(月)〜12/27(日)')).toBeOnTheScreen();
});

const exported = async () => {
  await screen.findByText('800');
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
  ['vi', 'Dinh dưỡng', 'Tuần', '800 kcal đã ăn, Mục tiêu ngày 2.000 kcal, còn 1.200 kcal', 'CN 27/12', 'mức 2.000',
    ['Muối, 0,9 / 3,8 g, còn 2,9 g', 'Đạm, 40 / 100 g, còn 60 g'], 'Chất khác', 'Bạn chưa đặt mức cho các chất này.',
    'Năng lượng từ: Đạm 21% · Béo 30% · Bột đường 48%', 'Xem tất cả', 'Xuất file CSV'],
  ['ja', '栄養', '週', '800 kcal 摂取, 1日の目標 2,000 kcal, 残り 1,200 kcal', '12/27(日)', '目標 2,000',
    ['食塩相当量, 0.9 / 3.8 g, 残り 2.9 g', 'たんぱく質, 40 / 100 g, 残り 60 g'], 'その他の栄養素', 'これらの栄養素の目安は設定されていません。',
    'PFCバランス: たんぱく質 21% · 脂質 30% · 炭水化物 48%', 'すべて表示', 'CSVを書き出す'],
])('is fully in %s', async (language, title, week, energy, date, level, rows, others, noLevels, shares, showAll, exportLabel) => {
  await speak(language);
  mockParams = { date: '2026-12-27' };
  show();
  expect(await screen.findByLabelText(energy)).toBeOnTheScreen();
  expect(mockTitle).toBe(title);
  for (const text of [date, level, others, noLevels, shares]) expect(screen.getByText(text)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: exportLabel })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: week })).toBeOnTheScreen();
  for (const label of rows) expect(screen.getByLabelText(label)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: showAll })).toBeOnTheScreen();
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
  await screen.findByText('800');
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
  await screen.findByText('800');
  fireEvent.press(screen.getByRole('button', { name: 'Xuất file CSV' }));
  await waitFor(() => expect(mockShare).toHaveBeenCalledWith(expect.any(String),
    { mimeType: 'text/csv', dialogTitle: 'Xuất nhật ký dinh dưỡng' }));
  mockFiles.clear();
});

describe('targets and limits', () => {
  const range = (nutrient: string, maxAmount: number) => ({ nutrient, minAmount: 1, maxAmount, unit: 'g' });

  test('protein, fat and carbs are compared with the target, as on Today, and with a limit only without one', async () => {
    const nutritionalThresholds = [range('protein', 141.1), range('fat', 70), range('carbs', 280)];
    mockProfile = { ...profile, nutritionalThresholds };
    show();
    expect(await screen.findByLabelText('Protein, 40 / 100 g, 60 g left')).toBeOnTheScreen();
    expect(screen.getByLabelText('Fat, 25 / 60 g, 35 g left')).toBeOnTheScreen();
    expect(screen.getByLabelText('Carbs, 90 / 225 g, 135 g left')).toBeOnTheScreen();
    screen.unmount();
    mockProfile = { nutritionalThresholds };
    show();
    expect(await screen.findByLabelText('Protein, 40 / 141.1 g, 101.1 g left')).toBeOnTheScreen();
  });

  test('a limit that is passed has the colours of salt over its limit', async () => {
    mockDay = { ...fullDay, totalSaturatedFatG: 13.6, totalSodiumMg: 3000 };
    mockProfile = { nutritionalThresholds: [...profile.nutritionalThresholds, { nutrient: 'saturated fat', maxAmount: 13.5, unit: 'g' }] };
    show();
    expect(await screen.findByLabelText('Saturated fat, 13.6 / 13.5 g, 0.1 g over')).toBeOnTheScreen();
    expect(screen.getByText('0.1 g over')).toHaveStyle({ color: colors.saltText, fontWeight: '600' });
    expect(screen.getAllByTestId('bar-fill', hidden).map((bar) => StyleSheet.flatten(bar.props.style).backgroundColor))
      .toEqual([colors.salt, colors.salt]);
  });
});

describe('a server that stores what is unknown as 0', () => {
  const limits = [{ nutrient: 'saturated fat', maxAmount: 13.5, unit: 'g' }, { nutrient: 'fiber', minAmount: 20, unit: 'g' },
    { nutrient: 'sugars', maxAmount: 25, unit: 'g' }, { nutrient: 'cholesterol', maxAmount: 300, unit: 'mg' },
    { nutrient: 'potassium', minAmount: 2500, unit: 'mg' }];
  const zeros = { ...fullDay, totalSugarsG: 0, totalCholesterolMg: 0, totalPotassiumMg: 0 };
  const meal = { mealGroups: [{ mealType: 'lunch', logs: [{ id: 1 }] }] };
  beforeEach(() => { mockProfile = { ...profile, nutritionalThresholds: limits }; });

  test('gives no 0 and no verdict once there is food', async () => {
    mockDay = { ...zeros, ...meal };
    show();
    await screen.findByText('800');
    fireEvent.press(screen.getByRole('button', { name: 'Show all' }));
    for (const label of ['Saturated fat, unknown / 13.5 g', 'Fiber, unknown / 20 g', 'Sugars, unknown / 25 g',
      'Cholesterol, unknown / 300 mg', 'Potassium, unknown / 2,500 mg']) expect(screen.getByLabelText(label)).toBeOnTheScreen();
  });

  test.each([
    ['a day without food', { ...zeros, mealGroups: [] }],
    ['a server that names what is missing', { ...zeros, ...meal, incompleteNutrients: [] }],
  ])('leaves the 0 of %s', async (_, day) => {
    mockDay = day;
    show();
    expect(await screen.findByLabelText('Saturated fat, 0 / 13.5 g, 13.5 g left')).toBeOnTheScreen();
    expect(screen.getByLabelText('Fiber, 0 / 20 g, 20 g to go')).toBeOnTheScreen();
  });
});

test('draws no bar for a day with food whose energy is not known', async () => {
  mockParams = { date: '2026-12-28' };
  mockWeek = [{ ...fullDay, date: '2026-12-27', totalCalories: 0, itemCount: 1 }, { ...fullDay, date: '2026-12-28', itemCount: 1 }];
  show();
  fireEvent.press(await screen.findByRole('tab', { name: 'Week' }));
  expect(await screen.findByRole('image')).toHaveProp('accessibilityLabel',
    expect.stringContaining('Sun, Dec 27: unknown. Mon, Dec 28: 800.'));
});

test('leaves the cell of an unknown figure empty, and keeps a 0 that the server sends', () => {
  const [header, row] = nutritionCsv([{ sugarsG: null, saturatedFatG: 0, proteinG: 3 }], 'en').split('\r\n');
  const cell = (name: string) => row.split(',')[header.split(',').indexOf(name)];
  expect(['Sugars (g)', 'Saturated fat (g)', 'Protein (g)'].map(cell)).toEqual(['', '0', '3']);
});

test('keeps the measured 0 salt of a food of the Japanese table', () => {
  const [header, row] = nutritionCsv([{ sodiumMg: 0, food: { description: 'Gạo', source: 'MEXT:01088' } }], 'en').split('\r\n');
  expect(row.split(',')[header.split(',').indexOf('Salt (g)')]).toBe('0');
});

test('keeps the measured 0 salt of a shop food', () => {
  const [header, row] = nutritionCsv([{ sodiumMg: 0, food: { description: 'Apple', source: 'SHOP:apple' } }], 'en').split('\r\n');
  expect(row.split(',')[header.split(',').indexOf('Salt (g)')]).toBe('0');
});
