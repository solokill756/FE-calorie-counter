import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { AccessibilityInfo, ActivityIndicator, AppState, type AppStateStatus, StyleSheet, Text } from 'react-native';
import { colors } from '../../../components/ui';
import { ApiError, type RequestOptions } from '../../../lib/api-client';
import { forgetRequests } from '../../diary/request-ids';
import type { LabelLanguage } from '../../labels/language';
import { MealSuggestionCard } from '../suggestion-card';
import type { MealSuggestionResponse, MealView, SuggestedItem, SuggestedMeal } from '../types';

const mockRequest = jest.fn();
let mockProfile: { id: number } | null = { id: 1 };
let mockLanguage: { language: LabelLanguage; ready: boolean } = { language: 'vi', ready: true };

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
const mockIcon = jest.fn();
jest.mock('@expo/vector-icons/MaterialIcons', () => ({ name }: { name: string }) => { mockIcon(name); return null; });
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: mockProfile }),
}));
jest.mock('../../labels/language', () => ({ useLabelLanguage: () => mockLanguage }));

const item = (foodId: number, name: string, nameJa: string, portion: string, servings: 1 | 2 = 1): SuggestedItem =>
  ({ code: `SHOP:${foodId}`, foodId, name, nameJa, portion, servings, scanned: false });
const salad = item(2, 'Salad cá ngừ trứng', 'ツナたまごサラダ', '1 hộp');
const mealA: SuggestedMeal = {
  key: 'a',
  items: [
    item(1, 'Bánh mì gà trứng', 'チキンたまごサンド', '1 gói'), salad,
    item(3, 'Sữa chua không đường', 'プレーンヨーグルト', '1 hộp'), item(4, 'Chuối', 'バナナ', '1 quả'),
  ],
  totals: { calories: 485, proteinG: 29, saltG: 2, saturatedFatG: null },
  reason: 'Bữa này nhiều đạm.', reasonBy: 'app',
};
const mealB: SuggestedMeal = {
  key: 'b',
  items: [item(5, 'Cơm nắm cá hồi', '鮭おにぎり', '1 cái', 2), salad],
  totals: { calories: 574, proteinG: 19, saltG: 2.6, saturatedFatG: null },
  reason: 'Bữa này ít muối.', reasonBy: 'app',
};
const lunch: MealView = {
  state: 'meal', id: 5, dateKey: '2026-12-27', meal: 'lunch', options: [mealA, mealB], selectedKey: 'a',
  notes: { saltUnknown: false, saturatedFatUnknown: false, checkLabels: false },
  ai: { enabled: false, consent: null, canAsk: false },
};
const dinner: MealView = { ...lunch, id: 6, meal: 'dinner' };

const never = () => new Promise<never>(() => undefined);
let get: jest.Mock<Promise<MealSuggestionResponse>, [LabelLanguage]>;
let select: jest.Mock<Promise<unknown>, [string, unknown]>;
let eat: jest.Mock<Promise<unknown>, [string, unknown]>;
let announce: jest.SpyInstance;
let queryClient: QueryClient;
let appListeners: Set<(state: AppStateStatus) => void>;

const tree = (shown = true) => (
  <QueryClientProvider client={queryClient}>{shown ? <MealSuggestionCard /> : null}</QueryClientProvider>
);
const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
// React Query tells the screen about a change a moment later.
const settle = () => wait(20);
async function show() {
  const view = render(tree());
  await settle();
  return view;
}
async function readAgain() {
  void queryClient.invalidateQueries({ queryKey: ['meal-suggestion'] });
  await settle();
}
async function appBecomes(state: AppStateStatus) {
  act(() => appListeners.forEach((listener) => listener(state)));
  await settle();
}
const another = () => screen.getByRole('button', { name: 'Bữa khác' });
const eatThis = () => screen.getByRole('button', { name: 'Tôi ăn bữa này' });
/** The closest view around it. */
function viewAround(node: ReturnType<typeof another>) {
  let around = node.parent;
  while (around && around.type !== ('View' as never)) around = around.parent;
  return around;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: new Date(2026, 11, 27, 12, 0) });
  mockProfile = { id: 1 };
  mockLanguage = { language: 'vi', ready: true };
  get = jest.fn().mockResolvedValue(lunch);
  select = jest.fn().mockResolvedValue({ ok: true });
  eat = jest.fn().mockResolvedValue({ ids: [8, 9], dateKey: '2026-12-27' });
  forgetRequests();
  let made = 0;
  jest.mocked(randomUUID).mockImplementation(() => `request-${made += 1}`);
  mockRequest.mockImplementation((path: string, options: RequestOptions = {}) => {
    if (path === 'api/MealSuggestion') return get(options.query?.language as LabelLanguage);
    if (path.endsWith('/select')) return select(path, options.body);
    if (path.endsWith('/eat')) return eat(path, options.body);
    throw new Error(`Not expected: ${path}`);
  });
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  appListeners = new Set();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appListeners.add(listener);
    return { remove: () => appListeners.delete(listener) } as never;
  });
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 15_000, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('shows the meal, its figures and the reason', async () => {
  await show();
  expect(screen.getByRole('header', { name: 'Gợi ý bữa trưa' })).toBeOnTheScreen();
  for (const { name, nameJa } of mealA.items) {
    expect(screen.getByText(name)).toBeOnTheScreen();
    expect(screen.getByText(nameJa)).toHaveProp('accessibilityLanguage', 'ja');
  }
  expect(screen.getByText('1 gói')).toBeOnTheScreen();
  expect(screen.getByText('1 quả')).toBeOnTheScreen();
  expect(screen.getAllByText('1 hộp')).toHaveLength(2);
  expect(screen.getByText('Khoảng 485 kcal · đạm 29 g · muối 2,0 g')).toBeOnTheScreen();
  expect(screen.getByText('Bữa này nhiều đạm.')).toBeOnTheScreen();
  expect(screen.getByText('Số thường gặp, gói thật có thể khác. Không thay cho bác sĩ.')).toBeOnTheScreen();
  expect(screen.getByTestId('meal-suggestion')).toHaveStyle({ backgroundColor: colors.advice });
  expect(mockIcon).toHaveBeenCalledWith('auto-awesome');
  expect(screen.queryByText(/AI/)).toBeNull();
  expect(screen.queryByText('Luôn kiểm tra nhãn nếu bạn bị dị ứng.')).toBeNull();
  expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
  expect(get.mock.calls).toEqual([['vi']]);
  expect(announce).not.toHaveBeenCalled();
});

test('Japanese shows only the Japanese names', async () => {
  mockLanguage = { language: 'ja', ready: true };
  await show();
  expect(get).toHaveBeenCalledWith('ja');
  expect(screen.getByRole('header', { name: '昼食のおすすめ' })).toBeOnTheScreen();
  expect(screen.queryByText('Bánh mì gà trứng')).toBeNull();
  expect(screen.getAllByText('チキンたまごサンド')).toHaveLength(1);

  fireEvent.press(screen.getByRole('button', { name: '別の食事' }));
  expect(announce).toHaveBeenLastCalledWith(
    '2件中2件目: 2 × 鮭おにぎり、ツナたまごサラダ. 約574 kcal · たんぱく質 19 g · 食塩相当量 2.6 g');
});

test('a name that is the same in both languages stands once', async () => {
  get.mockResolvedValue({ ...lunch, options: [{ ...mealA, items: [item(9, 'おかゆ', 'おかゆ', '1 gói'), salad] }] });
  await show();
  expect(screen.getAllByText('おかゆ')).toHaveLength(1);
  expect(screen.getByText('おかゆ')).toHaveProp('accessibilityLanguage', 'ja');
  expect(screen.getByText('Salad cá ngừ trứng')).not.toHaveProp('accessibilityLanguage', 'ja');
  expect(screen.getByText('ツナたまごサラダ')).toBeOnTheScreen();
});

describe('a food that the person scanned', () => {
  const scanned = { ...salad, code: 'SCAN:2', scanned: true };
  const withScan = { ...lunch, options: [{ ...mealA, items: [mealA.items[0], scanned, ...mealA.items.slice(2)] }, mealB] };

  test.each<[LabelLanguage, string]>([
    ['vi', 'món bạn đã quét'], ['ja', '読み取った食品'], ['en', 'you scanned this'],
  ])('marks a scanned food in %s', async (language, mark) => {
    mockLanguage = { language, ready: true };
    get.mockResolvedValue(withScan);
    await show();
    const marks = screen.getAllByText(mark, { includeHiddenElements: true });
    expect(marks).toHaveLength(1);
    // `muted` is too faint on this card.
    expect(marks[0]).toHaveStyle({ color: colors.adviceNote });

    get.mockResolvedValue(lunch);
    await readAgain();
    expect(screen.getByText(language === 'ja' ? salad.nameJa : salad.name)).toBeOnTheScreen();
    expect(screen.queryByText(mark, { includeHiddenElements: true })).toBeNull();
  });

  test.each<[LabelLanguage, string, string]>([
    ['vi', 'Bữa khác', '2 × Cơm nắm cá hồi, Salad cá ngừ trứng, món bạn đã quét. '],
    ['ja', '別の食事', '2 × 鮭おにぎり、ツナたまごサラダ、読み取った食品. '],
  ])('says the mark when another meal comes, in %s', async (language, button, names) => {
    mockLanguage = { language, ready: true };
    get.mockResolvedValue({ ...lunch, options: [mealA, { ...mealB, items: [mealB.items[0], scanned] }] });
    await show();
    fireEvent.press(screen.getByRole('button', { name: button }));
    expect(announce).toHaveBeenLastCalledWith(expect.stringContaining(names));
  });

  test('reads the mark together with the name', async () => {
    get.mockResolvedValue(withScan);
    await show();
    expect(screen.getByLabelText('Salad cá ngừ trứng, món bạn đã quét')).toBeOnTheScreen();
    // Not once more as a loose word, and the other names stay as they are.
    expect(screen.queryByText('món bạn đã quét')).toBeNull();
    // Also in a browser, which knows only this one.
    expect(screen.UNSAFE_getAllByProps({ 'aria-hidden': true }).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(/món bạn đã quét/)).toHaveLength(1);
    expect(screen.getByText('ツナたまごサラダ')).toHaveProp('accessibilityLanguage', 'ja');
  });
});

test('says which of its notes apply', async () => {
  get.mockResolvedValue({ ...lunch, notes: { saltUnknown: true, saturatedFatUnknown: true, checkLabels: true } });
  await show();
  const text = JSON.stringify(screen.toJSON());
  const places = [
    'Gợi ý bữa trưa', 'Bánh mì gà trứng', 'Khoảng 485 kcal', 'Bữa này nhiều đạm.', 'Tôi ăn bữa này',
    'Bữa khác', 'Luôn kiểm tra nhãn nếu bạn bị dị ứng.', 'Hôm nay có món chưa rõ lượng muối.', 'Hôm nay có món chưa rõ lượng béo bão hoà.',
    'Số thường gặp, gói thật có thể khác.',
  ].map((part) => text.indexOf(part));
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
});

test('says when AI wrote the reason', async () => {
  get.mockResolvedValue({ ...lunch, options: [{ ...mealA, reasonBy: 'ai' }, mealB] });
  await show();
  expect(screen.getByText('Số thường gặp, gói thật có thể khác. AI viết lý do. Không thay cho bác sĩ.')).toBeOnTheScreen();
  fireEvent.press(another());
  expect(screen.queryByText(/AI/)).toBeNull();
});

test('starts with the meal that the server has selected', async () => {
  get.mockResolvedValue({ ...lunch, selectedKey: 'b' });
  await show();
  expect(screen.getByText('2 × Cơm nắm cá hồi')).toBeOnTheScreen();
});

test('another meal comes at once, goes round, and is told to the server', async () => {
  select.mockImplementation(never);
  await show();
  fireEvent.press(another());
  expect(screen.getByText('2 × Cơm nắm cá hồi')).toBeOnTheScreen();
  expect(screen.getByText('1 cái')).toBeOnTheScreen();
  expect(screen.getByText('Bữa này ít muối.')).toBeOnTheScreen();
  expect(screen.queryByText('Bánh mì gà trứng')).toBeNull();
  expect(announce).toHaveBeenLastCalledWith(
    'Bữa 2 trên 2: 2 × Cơm nắm cá hồi, Salad cá ngừ trứng. Khoảng 574 kcal · đạm 19 g · muối 2,6 g');

  fireEvent.press(another());
  expect(screen.getByText('Bánh mì gà trứng')).toBeOnTheScreen();
  expect(announce).toHaveBeenCalledTimes(2);
  await settle();
  expect(select.mock.calls).toEqual([['api/MealSuggestion/5/select', { key: 'b' }]]);
});

test('choices reach the server in the order of the taps', async () => {
  let answer!: () => void;
  select.mockImplementationOnce(() => new Promise<void>((resolve) => { answer = resolve; }));
  await show();
  fireEvent.press(another());
  fireEvent.press(another());
  await settle();
  expect(select).toHaveBeenCalledTimes(1);
  answer();
  await settle();
  expect(select.mock.calls.map(([, body]) => body)).toEqual([{ key: 'b' }, { key: 'a' }]);
});

test('a failed choice is silent and stays on screen', async () => {
  select.mockRejectedValue(new TypeError('Network request failed'));
  await show();
  fireEvent.press(another());
  await settle();
  await readAgain();
  expect(get).toHaveBeenCalledTimes(2);
  expect(screen.getByText('2 × Cơm nắm cá hồi')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('the last choice is there at once after a look at another day, and stays', async () => {
  const mealC = { ...mealA, key: 'c', reason: 'Bữa này có đủ tinh bột, đạm và rau.' };
  get.mockResolvedValue({ ...lunch, options: [mealA, mealB, mealC] });
  const answers: (() => void)[] = [];
  select.mockImplementation(() => new Promise<void>((resolve) => { answers.push(resolve); }));
  const view = await show();
  fireEvent.press(another());
  fireEvent.press(another());
  await settle();
  view.rerender(tree(false));
  view.rerender(tree());
  expect(screen.getByText(mealC.reason)).toBeOnTheScreen();
  for (const count of [1, 2]) {
    expect(answers).toHaveLength(count);
    answers[count - 1]();
    await settle();
    expect(screen.getByText(mealC.reason)).toBeOnTheScreen();
  }
  expect(get).toHaveBeenCalledTimes(1);
});

test('a change in the diary while a choice is being saved is still read', async () => {
  let answer!: () => void;
  select.mockImplementation(() => new Promise<void>((resolve) => { answer = resolve; }));
  const view = await show();
  fireEvent.press(another());
  await settle();
  view.rerender(tree(false));
  await readAgain();
  answer();
  await settle();
  expect(get).toHaveBeenCalledTimes(1);
  view.rerender(tree());
  await settle();
  expect(get).toHaveBeenCalledTimes(2);
});

test('a choice does not carry over to another suggestion', async () => {
  await show();
  fireEvent.press(another());
  await settle();
  get.mockResolvedValue(dinner);
  await readAgain();
  expect(screen.getByRole('header', { name: 'Gợi ý bữa tối' })).toBeOnTheScreen();
  expect(screen.getByText('Bánh mì gà trứng')).toBeOnTheScreen();
});

test('a choice is not written into a newer suggestion that the screen does not show yet', async () => {
  await show();
  queryClient.setQueryData<MealSuggestionResponse>(['meal-suggestion', 1, '2026-12-27', 'lunch', 'vi'], dinner);
  fireEvent.press(another());
  await settle();
  expect(screen.getByRole('header', { name: 'Gợi ý bữa tối' })).toBeOnTheScreen();
  expect(screen.getByText('Bánh mì gà trứng')).toBeOnTheScreen();
});

test('one meal has no button for another', async () => {
  get.mockResolvedValue({ ...lunch, options: [mealA] });
  await show();
  expect(screen.getByText('Bánh mì gà trứng')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Bữa khác' })).toBeNull();
  expect(eatThis()).toBeEnabled();
});

test('a chosen meal that is gone gives way to the one of the server', async () => {
  await show();
  fireEvent.press(another());
  await settle();
  get.mockResolvedValue({ ...lunch, options: [mealA] });
  await readAgain();
  expect(screen.getByText('Bánh mì gà trứng')).toBeOnTheScreen();
  expect(screen.queryByText('2 × Cơm nắm cá hồi')).toBeNull();
});

test('shows the first meal when the selected one is not among them', async () => {
  get.mockResolvedValue({ ...lunch, selectedKey: 'gone' });
  await show();
  expect(screen.getByText('Bánh mì gà trứng')).toBeOnTheScreen();
});

test.each<[MealSuggestionResponse, string, string, { button: string; opens: unknown } | null]>([
  [{ state: 'none', meal: 'lunch' }, 'Gợi ý bữa trưa', 'Chưa có bữa nào hợp với bạn lúc này.',
    { button: 'Tìm món', opens: { pathname: '/food/search', params: { date: '2026-12-27', meal: 'lunch' } } }],
  [{ state: 'done_today' }, 'Gợi ý bữa ăn', 'Sáng mai sẽ có gợi ý mới.', null],
  [{ state: 'ineligible', reason: 'under_18' }, 'Gợi ý bữa ăn', 'App chỉ gợi ý món cho người từ 18 tuổi.', null],
  [{ state: 'ineligible', reason: 'age_unknown' }, 'Gợi ý bữa ăn', 'App chỉ gợi ý món cho người từ 18 tuổi.',
    { button: 'Mở Hồ sơ', opens: '/profile' }],
  [{ state: 'ineligible', reason: 'condition' }, 'Gợi ý bữa ăn',
    'Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng về bữa ăn phù hợp với bạn.', null],
  [{ state: 'ineligible', reason: 'allergy' }, 'Gợi ý bữa ăn',
    'App chưa kiểm tra được dị ứng bạn đã khai, nên chưa gợi ý món.', null],
])('says %j in words', async (answer, title, text, way) => {
  get.mockResolvedValue(answer);
  await show();
  expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
  expect(screen.getByText(text)).toBeOnTheScreen();
  expect(screen.getByTestId('meal-suggestion')).toHaveStyle({ backgroundColor: colors.surface });
  expect(screen.queryAllByRole('button')).toHaveLength(way ? 1 : 0);
  if (!way) return;
  fireEvent.press(screen.getByRole('button', { name: way.button }));
  expect(router.push).toHaveBeenCalledWith(way.opens);
});

test('shows nothing when it is off, still loading, or cannot be reached', async () => {
  for (const answer of [async () => ({ state: 'off' as const }), never, async () => { throw new ApiError(500, 'no'); }]) {
    queryClient.clear();
    get.mockClear();
    get.mockImplementation(answer);
    const view = await show();
    expect(get).toHaveBeenCalledTimes(1);
    expect(screen.toJSON()).toBeNull();
    view.unmount();
  }
});

test('waits for the saved language and for the person', async () => {
  mockLanguage = { language: 'en', ready: false };
  const view = await show();
  mockLanguage = { language: 'en', ready: true };
  mockProfile = null;
  view.rerender(tree());
  await settle();
  expect(mockRequest).not.toHaveBeenCalled();
});

test('never shows the meal of the previous person', async () => {
  const view = await show();
  get.mockImplementation(never);
  mockProfile = { id: 2 };
  view.rerender(tree());
  await settle();
  expect(get).toHaveBeenCalledTimes(2);
  expect(screen.toJSON()).toBeNull();
});

test('keeps the meal on screen when a later reading fails', async () => {
  await show();
  get.mockRejectedValue(new TypeError('Network request failed'));
  await readAgain();
  expect(get).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Bánh mì gà trứng')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('reads again when the app comes back', async () => {
  await show();
  await appBecomes('background');
  expect(get).toHaveBeenCalledTimes(1);
  await appBecomes('active');
  expect(get).toHaveBeenCalledTimes(2);
});

test('reads again on each return, also while the clock of the server is still before three', async () => {
  jest.setSystemTime(new Date(2026, 11, 27, 14, 59));
  await show();
  await appBecomes('background');
  jest.setSystemTime(new Date(2026, 11, 27, 15, 0, 1));
  await appBecomes('active');
  expect(screen.getByRole('header', { name: 'Gợi ý bữa trưa' })).toBeOnTheScreen();

  get.mockResolvedValue(dinner);
  const reads = get.mock.calls.length;
  await appBecomes('background');
  await appBecomes('active');
  expect(get).toHaveBeenCalledTimes(reads + 1);
  expect(screen.getByRole('header', { name: 'Gợi ý bữa tối' })).toBeOnTheScreen();
});

test('at three in the afternoon lunch is gone and dinner is read', async () => {
  jest.setSystemTime(new Date(2026, 11, 27, 14, 59));
  await show();
  expect(screen.getByText('Gợi ý bữa trưa')).toBeOnTheScreen();
  get.mockImplementation(never);
  await wait(65_000);
  expect(screen.queryByText('Gợi ý bữa trưa')).toBeNull();
  expect(get).toHaveBeenCalledTimes(2);
});

test('a new day at the same hour starts without the meal of the day before', async () => {
  await show();
  await appBecomes('background');
  jest.setSystemTime(new Date(2026, 11, 28, 12, 0));
  get.mockImplementation(never);
  await appBecomes('active');
  expect(screen.toJSON()).toBeNull();
});

test('has room for large text', async () => {
  get.mockResolvedValue({ ...lunch, notes: { saltUnknown: true, saturatedFatUnknown: true, checkLabels: true } });
  await show();
  const texts = screen.UNSAFE_getAllByType(Text);
  expect(texts.length).toBeGreaterThan(15);
  for (const { props } of texts) {
    expect(props.numberOfLines).toBeUndefined();
    expect(props.allowFontScaling).not.toBe(false);
  }
  for (const node of [screen.getByText('Bánh mì gà trứng'), another(), eatThis()]) {
    expect(StyleSheet.flatten(viewAround(node)?.props.style)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
  }
});

const lunchSaved = 'Đã ghi bữa trưa vào nhật ký.';
const notSaved = 'Chưa lưu được. Hãy thử lại.';
const lost = new TypeError('Network request failed');
/** Holds the replies back until the test gives them. */
function holdEat() {
  let reply!: { resolve(): void; reject(error: unknown): void };
  eat.mockImplementationOnce(() => new Promise((resolve, reject) => {
    reply = { resolve: () => resolve({ ids: [8, 9], dateKey: '2026-12-27' }), reject };
  }));
  return { resolve: () => reply.resolve(), reject: (error: unknown) => reply.reject(error) };
}
/** Until a tap on "I'll eat this" counts for the meal that came on screen. */
const pause = () => wait(700);
async function eatNow() {
  await pause();
  fireEvent.press(eatThis());
  await settle();
}

test('logs the meal on screen once, and moves on to the next', async () => {
  queryClient.setQueryData(['diary', '2026-12-27'], {});
  const reply = holdEat();
  await show();
  fireEvent.press(another());
  await pause();
  announce.mockClear();
  fireEvent.press(eatThis());
  fireEvent.press(eatThis());
  fireEvent.press(another());
  await settle();
  expect(eatThis()).toBeDisabled();
  expect(another()).toBeDisabled();
  expect(screen.getByText('2 × Cơm nắm cá hồi')).toBeOnTheScreen();
  expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
  expect(announce).not.toHaveBeenCalled();

  get.mockClear();
  get.mockResolvedValue(dinner);
  reply.resolve();
  await settle();
  expect(eat.mock.calls).toEqual([['api/MealSuggestion/5/eat', { key: 'b', requestId: 'request-1' }]]);
  expect(screen.getByRole('header', { name: 'Gợi ý bữa tối' })).toBeOnTheScreen();
  expect(screen.getByText('Bánh mì gà trứng')).toBeOnTheScreen();
  expect(eatThis()).toBeEnabled();
  const text = JSON.stringify(screen.toJSON());
  expect(text.indexOf(lunchSaved)).toBeGreaterThan(text.indexOf('Gợi ý bữa tối'));
  expect(text.indexOf(lunchSaved)).toBeLessThan(text.indexOf('Bánh mì gà trứng'));
  expect(announce.mock.calls).toEqual([[lunchSaved]]);
  expect(queryClient.getQueryState(['diary', '2026-12-27'])?.isInvalidated).toBe(true);
  expect(get).toHaveBeenCalledTimes(1);
});

test('the eaten meal is gone at once, while the next one is still being read', async () => {
  await show();
  get.mockImplementation(never);
  await eatNow();
  expect(screen.getByRole('header', { name: 'Gợi ý bữa ăn' })).toBeOnTheScreen();
  expect(screen.getByText(lunchSaved)).toBeOnTheScreen();
  expect(screen.getByTestId('meal-suggestion')).toHaveStyle({ backgroundColor: colors.surface });
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);
});

test('the eaten meal is gone even when the next one cannot be read', async () => {
  await show();
  get.mockRejectedValue(lost);
  await eatNow();
  expect(get).toHaveBeenCalledTimes(2);
  expect(screen.getByText(lunchSaved)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Tôi ăn bữa này' })).toBeNull();
});

test('a reading from before the save does not bring the eaten meal back', async () => {
  const reply = holdEat();
  await show();
  await eatNow();
  let old!: (view: MealSuggestionResponse) => void;
  get.mockImplementationOnce(() => new Promise((resolve) => { old = resolve; }));
  await readAgain();
  get.mockResolvedValue(dinner);
  reply.resolve();
  await settle();
  old(lunch);
  await settle();
  expect(screen.getByRole('header', { name: 'Gợi ý bữa tối' })).toBeOnTheScreen();
});

test('the next meal does not wait for the diary', async () => {
  const diary = new QueryObserver(queryClient, { queryKey: ['diary', '2026-12-27'], queryFn: never });
  const stop = diary.subscribe(() => undefined);
  await show();
  get.mockResolvedValue(dinner);
  await eatNow();
  expect(diary.getCurrentResult().isFetching).toBe(true);
  expect(screen.getByText('Gợi ý bữa tối')).toBeOnTheScreen();
  expect(eatThis()).toBeEnabled();
  stop();
});

test('the buttons stay off after a look at another day, and a failure is still told', async () => {
  const reply = holdEat();
  const view = await show();
  await eatNow();
  view.rerender(tree(false));
  view.rerender(tree());
  expect(eatThis()).toBeDisabled();
  expect(another()).toBeDisabled();
  fireEvent.press(eatThis());
  reply.reject(new ApiError(500, 'no'));
  await settle();
  expect(eat).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('alert')).toHaveTextContent(notSaved);
  expect(eatThis()).toBeEnabled();
});

test('says that it was not saved, and keeps the meal', async () => {
  queryClient.setQueryData(['diary', '2026-12-27'], {});
  eat.mockRejectedValueOnce(new ApiError(500, 'no'));
  await show();
  await eatNow();
  expect(screen.getByRole('alert')).toHaveTextContent(notSaved);
  expect(screen.getByRole('alert')).toHaveStyle({ color: colors.ink, fontWeight: '700' });
  const text = JSON.stringify(screen.toJSON());
  expect(text.indexOf(notSaved)).toBeGreaterThan(text.indexOf('Bữa này nhiều đạm.'));
  expect(text.indexOf(notSaved)).toBeLessThan(text.indexOf('Tôi ăn bữa này'));
  expect(screen.getByText('Bánh mì gà trứng')).toBeOnTheScreen();
  expect(another()).toBeEnabled();
  expect(eatThis()).toBeEnabled();
  expect(announce.mock.calls).toEqual([[notSaved]]);
  expect(queryClient.getQueryState(['diary', '2026-12-27'])?.isInvalidated).toBe(true);
  expect(get).toHaveBeenCalledTimes(2);

  await eatNow();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(eat).toHaveBeenLastCalledWith('api/MealSuggestion/5/eat', { key: 'a', requestId: 'request-2' });
});

test('says that it is not sure after a lost reply, and the next tap repeats it', async () => {
  eat.mockRejectedValue(lost);
  await show();
  await eatNow();
  expect(screen.getByRole('alert')).toHaveTextContent('Chưa rõ đã lưu chưa. Hãy kiểm tra lại.');
  expect(announce.mock.calls).toEqual([['Chưa rõ đã lưu chưa. Hãy kiểm tra lại.']]);
  await eatNow();
  expect(eat.mock.calls.map(([, body]) => body)).toEqual([
    { key: 'a', requestId: 'request-1' }, { key: 'a', requestId: 'request-1' },
  ]);
});

test('the error goes away with its meal', async () => {
  eat.mockRejectedValue(new ApiError(500, 'no'));
  await show();
  await eatNow();
  expect(screen.getByRole('alert')).toBeOnTheScreen();
  fireEvent.press(another());
  expect(screen.queryByRole('alert')).toBeNull();
});

test('the error does not pass to another suggestion with the same meal', async () => {
  eat.mockRejectedValue(new ApiError(500, 'no'));
  await show();
  get.mockResolvedValue(dinner);
  await eatNow();
  expect(screen.getByText('Gợi ý bữa tối')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test.each<[string, MealSuggestionResponse]>([
  ['a meal', lunch], ['no meal that fits', { state: 'none', meal: 'lunch' }],
])('a removed lunch is offered without the words that it was logged: %s', async (_name, again) => {
  await show();
  get.mockResolvedValue(dinner);
  await eatNow();
  expect(screen.getByText(lunchSaved)).toBeOnTheScreen();
  get.mockResolvedValue(again);
  await readAgain();
  expect(screen.getByRole('header', { name: 'Gợi ý bữa trưa' })).toBeOnTheScreen();
  expect(screen.queryByText(lunchSaved)).toBeNull();
});

test('says the last meal of the day was logged', async () => {
  get.mockResolvedValue(dinner);
  await show();
  get.mockResolvedValue({ state: 'done_today' });
  await eatNow();
  expect(screen.getByText('Đã ghi bữa tối vào nhật ký.')).toBeOnTheScreen();
  expect(screen.getByText('Sáng mai sẽ có gợi ý mới.')).toBeOnTheScreen();
});

test('shows nothing when suggestions were turned off meanwhile', async () => {
  await show();
  get.mockResolvedValue({ state: 'off' });
  await eatNow();
  expect(eat).toHaveBeenCalledTimes(1);
  expect(screen.toJSON()).toBeNull();
});

test.each<[string, (view: ReturnType<typeof render>) => unknown]>([
  ['another meal is asked for', () => fireEvent.press(another())],
  ['the app comes back', () => appBecomes('active')],
  ['the hour of the next meal comes', async () => { await wait(3 * 3_600_000 + 10_000); await settle(); }],
  ['another person is there', (view) => {
    mockProfile = { id: 2 };
    view.rerender(tree());
    return settle();
  }],
])('the words that it was logged go away when %s', async (_name, change) => {
  const view = await show();
  get.mockResolvedValue(dinner);
  await eatNow();
  expect(screen.getByText(lunchSaved)).toBeOnTheScreen();
  await change(view);
  expect(screen.getByText('Gợi ý bữa tối')).toBeOnTheScreen();
  expect(screen.queryByText(lunchSaved)).toBeNull();
});

test('the words that lunch was logged do not come back at lunch the next day', async () => {
  await show();
  get.mockResolvedValue(dinner);
  await eatNow();
  // The phone stays on, so the app never comes back.
  await wait(24 * 3_600_000);
  expect(screen.queryByText(lunchSaved)).toBeNull();
});

test.each([0, 300, 650])('a second tap does not log the next meal, %i ms after that came', async (ms) => {
  await show();
  get.mockResolvedValue(dinner);
  await eatNow();
  expect(screen.getByText('Gợi ý bữa tối')).toBeOnTheScreen();
  await wait(ms);
  fireEvent.press(eatThis());
  await settle();
  expect(eat).toHaveBeenCalledTimes(1);

  await eatNow();
  expect(eat.mock.calls.map(([path]) => path)).toEqual(['api/MealSuggestion/5/eat', 'api/MealSuggestion/6/eat']);
});

test('a second tap on "another meal" does not log it when the other button took its place', async () => {
  await show();
  await pause();
  fireEvent.press(another());
  fireEvent.press(eatThis());
  await wait(600);
  fireEvent.press(eatThis());
  await settle();
  expect(eat).not.toHaveBeenCalled();

  await eatNow();
  expect(eat.mock.calls).toEqual([['api/MealSuggestion/5/eat', { key: 'b', requestId: 'request-1' }]]);
});

test('a tap just when the card is drawn logs nothing', async () => {
  await show();
  fireEvent.press(eatThis());
  await settle();
  expect(eat).not.toHaveBeenCalled();
});

test('the same meal read again, also in another language, is no other meal', async () => {
  const view = await show();
  await pause();
  await readAgain();
  mockLanguage = { language: 'en', ready: true };
  view.rerender(tree());
  await settle();
  fireEvent.press(screen.getByRole('button', { name: "I'll eat this" }));
  await settle();
  expect(eat).toHaveBeenCalledTimes(1);
});

test.each([-3_600_000, 3_600_000])('a clock that is put %i ms on does not lengthen the pause', async (ms) => {
  await show();
  jest.setSystemTime(Date.now() + ms);
  await eatNow();
  expect(eat).toHaveBeenCalledTimes(1);
});

test('a save that fails after a sign-out says nothing to the next person', async () => {
  const reply = holdEat();
  const view = await show();
  await eatNow();
  view.rerender(tree(false));
  queryClient.clear();
  forgetRequests();
  mockProfile = { id: 2 };
  view.rerender(tree());
  await settle();
  const reads = get.mock.calls.length;
  reply.reject(new ApiError(401, 'Session changed. Please sign in again.'));
  await settle();
  expect(announce).not.toHaveBeenCalled();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(get).toHaveBeenCalledTimes(reads);
  expect(another()).toBeEnabled();
  await eatNow();
  expect(eat).toHaveBeenCalledTimes(2);
});
