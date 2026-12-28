import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import QuickFood from '../../../app/food/quick';
import SearchFood from '../../../app/food/search';
import { resetLanguageForTests, type LabelLanguage } from '../../labels/language';
import { todayCopy } from '../../diary/today-copy';
import { nutrientNames } from '../../nutrition/nutrient-names';
import { foodCopy, withUnit } from '../food-copy';

type Options = { method?: string; body: Record<string, unknown> };
const mockRequest = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  Stack: { Screen: ({ options }: { options: { headerRight?: () => React.ReactNode } }) => options.headerRight?.() ?? null },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }) }));

const DAY = '2026-12-26';
const banana = { id: 7, description: 'Banana', calories: 90, servingSize: 120.345, servingUnit: 'g' };
const bento = { id: 7, name: 'Bento', items: [], nutritionSummary: { calories: 500 } };
/** Lunch as the server has it. */
let lunch: Record<string, unknown>[];
let dayFails: boolean;
let afterStore: () => void;
let client: QueryClient;

const posts = () => mockRequest.mock.calls.filter(([, options]) => options?.method === 'POST');
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const hundredths = (value: unknown) => Math.round(Number(value) * 100) / 100;
const lost = () => { throw new TypeError('Network request failed'); };
const refreshed = () => client.getQueryState(['diary', DAY])?.isInvalidated;

/** Stores like `create` in log-food.service.ts. */
function store({ type, foodId = null, mealId = null, foodName, numberOfServings = 1, servingSize, calories = 90 }: Options['body']) {
  const quick = type === 'quickAdd';
  lunch = [...lunch, {
    id: 100 + lunch.length, foodId, mealId, foodName: foodName ?? (quick ? 'Quick add' : 'Banana'), calories: hundredths(calories),
    numberOfServings: quick ? 1 : hundredths(numberOfServings), servingSize: quick ? null : hundredths(servingSize),
  }];
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('label-language', 'vi');
  resetLanguageForTests();
  lunch = [];
  dayFails = false;
  afterStore = () => undefined;
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string, options?: Options) => {
    if (options?.method) { store(options.body); return afterStore(); }
    if (path.startsWith('api/Diary/')) {
      if (dayFails) lost();
      return { totalCalories: 0, mealGroups: [{ mealType: 'lunch', logs: lunch }] };
    }
    if (path === 'api/Food') return { items: [banana], total: 1 };
    if (path === 'api/Meal') return { items: [bento], total: 1 };
    return { items: [] };
  });
});
afterEach(() => jest.restoreAllMocks());

async function show(element: ReactElement) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ date: DAY, meal: 'lunch' });
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } } });
  client.setQueryData(['diary', DAY], { totalCalories: 0 });
  render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  // The saved language is read first.
  await act(async () => undefined);
}

const ways: [string, () => Promise<void>, () => Promise<unknown>][] = [
  ['the row plus', async () => { await show(<SearchFood />); await screen.findByRole('button', { name: 'Thêm Banana' }); press('Thêm Banana'); },
    () => screen.findByText(/^Đã thêm Banana vào bữa trưa/)],
  ['the portion editor', async () => {
    await show(<SearchFood />);
    fireEvent.press(await screen.findByRole('button', { name: 'Banana' }));
    fireEvent.changeText(screen.getByLabelText('Số phần'), '1,337');
    press('Thêm vào nhật ký');
  }, () => screen.findByText(/^Đã thêm Banana vào bữa trưa/)],
  ['a saved meal', async () => {
    await show(<SearchFood />);
    fireEvent.press(screen.getByRole('tab', { name: 'Của tôi' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Thêm bữa ăn: Bento' }));
    fireEvent.changeText(screen.getByLabelText('Số phần'), '1,5');
    press('Thêm vào nhật ký');
  }, () => screen.findByText(/^Đã thêm Bento vào bữa trưa/)],
  ['quick add', async () => {
    await show(<QuickFood />);
    fireEvent.changeText(screen.getByLabelText('Năng lượng (kcal)'), '250,555');
    press('Thêm vào nhật ký');
  }, () => waitFor(() => expect(router.back).toHaveBeenCalledTimes(1))],
  ['quick add with a name', async () => {
    await show(<QuickFood />);
    fireEvent.changeText(screen.getByLabelText('Năng lượng (kcal)'), '250');
    fireEvent.changeText(screen.getByLabelText('Tên'), 'Trà');
    press('Thêm vào nhật ký');
  }, () => waitFor(() => expect(router.back).toHaveBeenCalledTimes(1))],
];

describe.each(ways)('%s', (_name, add, added) => {
  test('counts as added when only the reply was lost, next to an older one of the same', async () => {
    await add();
    await added();
    screen.unmount();
    jest.mocked(router.back).mockClear();
    afterStore = lost;
    await add();
    await added();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(posts()).toHaveLength(2);
    expect(refreshed()).toBe(true);
  });

  test('says that it is not sure when the day cannot be read, and refreshes the diary', async () => {
    afterStore = () => { dayFails = true; lost(); };
    await add();
    expect(await screen.findByText(todayCopy.vi.saveUnknown)).toBeOnTheScreen();
    expect(refreshed()).toBe(true);
    expect(router.back).not.toHaveBeenCalled();
  });

  test('does not take an older one for the new one when the day could not be read before', async () => {
    await add();
    await added();
    screen.unmount();
    jest.mocked(router.back).mockClear();
    dayFails = true;
    afterStore = () => { dayFails = false; lost(); };
    await add();
    expect(await screen.findByText(todayCopy.vi.saveUnknown)).toBeOnTheScreen();
  });

  test('says that it failed when the day does not have it, and refreshes the diary', async () => {
    afterStore = () => { lunch = []; lost(); };
    await add();
    expect(await screen.findByText(/^Chưa (thêm|lưu) được/)).toBeOnTheScreen();
    expect(refreshed()).toBe(true);
  });
});

test.each<LabelLanguage>(['vi', 'ja', 'en'])('asks in %s before going over a limit, and sends nothing after Cancel', async (language) => {
  await AsyncStorage.setItem('label-language', language);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const t = todayCopy[language];
  const { add } = foodCopy[language].portion;
  await show(<QuickFood />);
  fireEvent.changeText(screen.getByLabelText(withUnit(language, nutrientNames[language].calories, 'kcal')), '2500');
  press(add);
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
  const [title, text, buttons] = alert.mock.calls[0];
  expect(title).toBe(t.overLimits);
  expect(text).toBe({
    vi: 'Năng lượng · 2.500 kcal, mức là 2.300 kcal', ja: 'エネルギー · 2,500 kcal（目安 2,300 kcal）', en: 'Energy · 2,500 of 2,300 kcal',
  }[language]);
  expect(buttons!.map((button) => button.text)).toEqual([t.cancel, t.addAnyway]);
  await act(async () => buttons![0].onPress!());
  expect(posts()).toHaveLength(0);
  await waitFor(() => expect(screen.getByRole('button', { name: add })).toBeEnabled());
  press(add);
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
  await act(async () => alert.mock.calls[1][2]![1].onPress!());
  await waitFor(() => expect(posts()).toHaveLength(1));
});
