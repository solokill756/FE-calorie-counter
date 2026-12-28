import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import QuickFood from '../../../app/food/quick';
import SearchFood from '../../../app/food/search';
import { uiCopy } from '../../../components/ui-copy';
import { ApiError } from '../../../lib/api-client';
import { forgetRequests } from '../../diary/request-ids';
import { resetLanguageForTests, type LabelLanguage } from '../../labels/language';
import { todayCopy } from '../../diary/today-copy';
import { nutrientNames } from '../../nutrition/nutrient-names';
import { foodCopy, withUnit } from '../food-copy';

type Options = { method?: string; body: Record<string, unknown> };
const mockRequest = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }) }));

const DAY = '2026-12-26';
const banana = { id: 7, description: 'Banana', calories: 90, servingSize: 120.345, servingUnit: 'g' };
let bento: { id: number; name: string; items: []; nutritionSummary: { calories: number } };
/** Lunch as the server has it. */
let lunch: Record<string, unknown>[];
let stored: Map<unknown, number>;
let dayFails: boolean;
let offline: boolean;
let afterStore: () => void;
let client: QueryClient;

const posts = () => mockRequest.mock.calls.filter(([, options]) => options?.method === 'POST');
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const hundredths = (value: unknown) => Math.round(Number(value) * 100) / 100;
const lost = () => { throw new TypeError('Network request failed'); };
const refreshed = () => client.getQueryState(['diary', DAY])?.isInvalidated;

/** Stores like `create` in log-food.service.ts, once for each request id. */
function store({ requestId, type, foodId = null, mealId = null, foodName, numberOfServings = 1, servingSize, calories = 90 }: Options['body']) {
  const quick = type === 'quickAdd';
  const known = stored.get(requestId);
  if (known) return { id: known };
  const id = 100 + stored.size;
  stored.set(requestId, id);
  lunch = [...lunch, {
    id, foodId, mealId, foodName: foodName ?? (quick ? 'Quick add' : 'Banana'), calories: hundredths(calories),
    numberOfServings: quick ? 1 : hundredths(numberOfServings), servingSize: quick ? null : hundredths(servingSize),
  }];
  return { id };
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('label-language', 'vi');
  resetLanguageForTests();
  forgetRequests();
  let made = 0;
  jest.mocked(randomUUID).mockImplementation(() => `request-${made += 1}`);
  lunch = [];
  stored = new Map();
  dayFails = false;
  offline = false;
  bento = { id: 7, name: 'Bento', items: [], nutritionSummary: { calories: 500 } };
  afterStore = () => undefined;
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string, options?: Options) => {
    if (offline && options?.method) lost();
    if (options?.method) { const answer = store(options.body); afterStore(); return answer; }
    if (path.startsWith('api/Diary/')) {
      if (dayFails) lost();
      return { totalCalories: 0, mealGroups: [{ mealType: 'lunch', logs: lunch }] };
    }
    if (path === 'api/Food') return { items: [banana], total: 1 };
    if (path === 'api/Meal') return { items: [bento], total: 1 };
    return { items: [] };
  });
});
afterEach(async () => {
  // The last save may still be ending.
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
  jest.restoreAllMocks();
});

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
    fireEvent.press(screen.getByRole('button', { name: 'Của tôi' }));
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

const unsure = (name: string) => (name === 'the row plus'
  ? /^Mất kết nối, chưa rõ đã thêm Banana vào bữa trưa.*Thử lại cũng chỉ thêm một lần\.$/ : todayCopy.vi.saveUnknown);
/** Presses the button of the open screen once more. */
async function again(name: string) {
  const button = name === 'the row plus' ? 'Thêm Banana' : 'Thêm vào nhật ký';
  await waitFor(() => expect(screen.getByRole('button', { name: button })).toBeEnabled());
  press(button);
}
const bodies = () => posts().map(([, options]) => options.body);
const ids = () => bodies().map(({ requestId }) => requestId);

describe.each(ways)('%s', (name, add, added) => {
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
    expect(await screen.findByText(unsure(name))).toBeOnTheScreen();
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
    expect(await screen.findByText(unsure(name))).toBeOnTheScreen();
  });

  test('says that it failed when the day does not have it, and refreshes the diary', async () => {
    afterStore = () => { lunch = []; lost(); };
    await add();
    expect(await screen.findByText(/^Chưa (thêm|lưu) được/)).toBeOnTheScreen();
    expect(refreshed()).toBe(true);
  });

  test('sends the same id and body again after an unknown outcome, and a new id for the next one', async () => {
    // Every reading of the clock is a second later, so a body made again would differ.
    let second = 0;
    offline = true;
    dayFails = true;
    jest.spyOn(Date.prototype, 'getSeconds').mockImplementation(() => second += 1);
    await add();
    await screen.findByText(unsure(name));
    offline = false;
    dayFails = false;
    await again(name);
    await added();
    expect(posts()).toHaveLength(2);
    expect(bodies()[1]).toEqual(bodies()[0]);
    expect(lunch).toHaveLength(1);
    screen.unmount();
    jest.mocked(router.back).mockClear();
    await add();
    await added();
    expect(ids()).toEqual(['request-1', 'request-1', 'request-2']);
    expect(lunch).toHaveLength(2);
  });

  /** Stored, but neither the reply nor the day came back. */
  async function addUnanswered() {
    afterStore = () => { dayFails = true; lost(); };
    await add();
    await screen.findByText(unsure(name));
    afterStore = () => undefined;
    dayFails = false;
  }

  test('is stored once when the first try had arrived, and never says that this one was added', async () => {
    await addUnanswered();
    await again(name);
    if (name.startsWith('quick')) await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    else {
      expect(await screen.findByText(/^(Banana|Bento) đã có trong bữa trưa.* từ lần bấm trước\. Hãy thêm lại nếu/)).toBeOnTheScreen();
      expect(screen.queryByText(/^Đã thêm/)).toBeNull();
      expect(screen.UNSAFE_queryAllByProps({ name: 'check' })).toHaveLength(0);
    }
    expect(ids()).toEqual(['request-1', 'request-1']);
    expect(lunch).toHaveLength(1);
  });

  test('is added again when the first one was removed or moved meanwhile', async () => {
    await addUnanswered();
    lunch = [];
    await again(name);
    await added();
    expect(ids()).toEqual(['request-1', 'request-1', 'request-2']);
    expect(lunch).toHaveLength(1);
  });

  test('stays unsure while the day cannot be read, and is stored once after that', async () => {
    await addUnanswered();
    lunch = [];
    dayFails = true;
    await again(name);
    await again(name);
    expect(await screen.findByText(unsure(name))).toBeOnTheScreen();
    dayFails = false;
    afterStore = () => { dayFails = true; };
    await again(name);
    // Answered, but nobody can see whether that was a new one.
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(await screen.findByText(unsure(name))).toBeOnTheScreen();
    expect(screen.queryByText(/^Đã thêm/)).toBeNull();
    dayFails = false;
    afterStore = () => undefined;
    await again(name);
    await added();
    expect(lunch).toHaveLength(1);
  });

  test('says so when the server knows the id from something else, and then takes a new one', async () => {
    afterStore = () => { throw new ApiError(409, 'Already used', 'common.errors.requestIdReused'); };
    await add();
    expect(await screen.findByText(uiCopy.vi.reused)).toBeOnTheScreen();
    await again(name);
    await waitFor(() => expect(ids()).toEqual(['request-1', 'request-2']));
  });
});

test.each([
  ['the portion editor', 'Số phần', '2'], ['a saved meal', 'Số phần', '2'],
  ['quick add', 'Năng lượng (kcal)', '300'], ['quick add with a name', 'Tên', 'Trà sữa'],
])('%s: a changed form is a new request', async (name, label, value) => {
  const [, add] = ways.find(([way]) => way === name)!;
  afterStore = () => { dayFails = true; lost(); };
  await add();
  await screen.findByText(unsure(name));
  fireEvent.changeText(screen.getByLabelText(label), value);
  await again(name);
  await waitFor(() => expect(ids()).toEqual(['request-1', 'request-2']));
});

test.each([1, 0])('a portion added later on purpose is said to be there or is added, never lost (%#)', async (index) => {
  const [name, add, added] = ways[index];
  afterStore = () => { dayFails = true; lost(); };
  await add();
  await screen.findByText(unsure(name));
  screen.unmount();
  afterStore = () => undefined;
  dayFails = false;
  await add();
  expect(await screen.findByText(/^Banana đã có trong bữa trưa/)).toBeOnTheScreen();
  // Longer than the sentence after a normal save.
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 2700)); });
  expect(screen.getByText(/^Banana đã có trong bữa trưa/)).toBeOnTheScreen();
  screen.unmount();
  await add();
  await added();
  expect(lunch).toHaveLength(2);
});

test('a saved meal that was changed after a failed try goes with its new numbers and a new id', async () => {
  const [name, add, added] = ways[2];
  afterStore = () => { lunch = []; dayFails = true; lost(); };
  await add();
  await screen.findByText(unsure(name));
  screen.unmount();
  afterStore = () => undefined;
  dayFails = false;
  bento = { ...bento, nutritionSummary: { calories: 700 } };
  await add();
  await added();
  expect(bodies().map(({ requestId, calories }) => [requestId, calories])).toEqual([['request-1', 750], ['request-2', 1050]]);
});

test('a quick entry in a form opened again is a new one, also with the same content', async () => {
  const [, add] = ways[3];
  afterStore = () => { dayFails = true; lost(); };
  await add();
  await screen.findByText(todayCopy.vi.saveUnknown);
  screen.unmount();
  dayFails = false;
  afterStore = () => undefined;
  await add();
  await waitFor(() => expect(ids()).toEqual(['request-1', 'request-2']));
  expect(lunch).toHaveLength(2);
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
