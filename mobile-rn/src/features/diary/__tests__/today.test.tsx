import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { Alert, AppState, StyleSheet } from 'react-native';
import Today from '../../../app/(tabs)/index';
import { colors } from '../../../components/ui';
import { ApiError } from '../../../lib/api-client';
import { resetLanguageForTests, type LabelLanguage } from '../../labels/language';
import { showDay, shownDay } from '../shown-day';
import { todayCopy } from '../today-copy';

const mockRequest = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
let mockProfile: object;
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: mockProfile }) }));
jest.mock('../../advice/advice-card', () => {
  const { Text } = jest.requireActual('react-native');
  return { AdviceCard: () => <Text>advice card</Text> };
});

const rice = { id: 5, foodName: 'Cơm nắm cá hồi', calories: 180 };
const eaten = {
  targetCalories: 2000, totalCalories: 1240, totalProtein: 48, totalFat: 30, totalCarbs: 160, totalSodiumMg: 2047,
  note: null, isCompleted: false, waterLog: { amountMl: 600, targetMl: 2000 },
  mealGroups: [{ mealType: 'breakfast', logs: [rice] }, { mealType: 'lunch', logs: [] }],
};
const limits = {
  calories: { consumed: 1240, target: 2000, remaining: 760, burned: 0 },
  macros: {
    protein: { current: 48, target: 100 }, fat: { current: 30, target: 60 }, carbs: { current: 160, target: 220 },
  },
  healthNutrients: { sodium: { current: 2047, min: null, max: 2953, unit: 'mg' } },
};

let diaries: Record<string, object>;
let dashboard: object;
let offline: boolean;
let client: QueryClient;
/** Answers a save; replaced by tests that need it slow or broken. */
let answerSave: () => Promise<unknown>;

const writes = () => mockRequest.mock.calls.filter(([, options]) => options?.method);
const button = (name: string) => screen.getByRole('button', { name });
/** Removing is in the sheet of the entry. */
function pressRemove(language: LabelLanguage = 'vi') {
  fireEvent.press(button('Cơm nắm cá hồi, 180 kcal'));
  fireEvent.press(button(todayCopy[language].remove));
}

async function open(language: LabelLanguage = 'vi') {
  await AsyncStorage.setItem('label-language', language);
  client = new QueryClient({ defaultOptions: {
    queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity },
  } });
  render(<QueryClientProvider client={client}><Today /></QueryClientProvider>);
  await screen.findByText(todayCopy[language].meals.breakfast);
}

beforeEach(async () => {
  // A Sunday.
  jest.useFakeTimers({ now: new Date(2026, 11, 27, 12) });
  jest.clearAllMocks();
  let made = 0;
  jest.mocked(randomUUID).mockImplementation(() => `request-${made += 1}`);
  await AsyncStorage.clear();
  resetLanguageForTests();
  diaries = { '2026-12-27': eaten };
  dashboard = limits;
  offline = false;
  mockProfile = { id: 1 };
  answerSave = async () => undefined;
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (offline) throw new TypeError('Network request failed');
    if (options?.method) return answerSave();
    if (path === 'api/dashboard/today') return dashboard;
    const date = path.replace('api/Diary/', '');
    return { targetCalories: 2000, totalCalories: 0, totalSodiumMg: 0, waterLog: { amountMl: 0, targetMl: 2000 },
      ...diaries[date], date };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test.each<[LabelLanguage, string[]]>([
  ['vi', ['Hôm nay · CN 27/12', '1.240 / 2.000 kcal', 'còn 760 kcal', 'Đạm 48/100 g · Béo 30/60 g · Bột đường 160/220 g',
    'Muối 5,2 g · mức nên dưới 7,5 g', 'Bữa sáng', 'Bữa trưa', 'Bữa tối', 'Bữa phụ', 'Cơm nắm cá hồi · 180 kcal',
    'Nước', '600 / 2.000 ml', '+200 ml', 'Ghi chú']],
  ['ja', ['今日 · 12/27(日)', '1,240 / 2,000 kcal', '残り 760 kcal', 'たんぱく質 48/100 g · 脂質 30/60 g · 炭水化物 160/220 g',
    '食塩相当量 5.2 g · 目安 7.5 g 未満', '朝食', '昼食', '夕食', '間食', 'Cơm nắm cá hồi · 180 kcal',
    '水分', '600 / 2,000 ml', '+200 ml', 'メモ']],
  ['en', ['Today · Sun, Dec 27', '1,240 / 2,000 kcal', '760 kcal left', 'Protein 48/100 g · Fat 30/60 g · Carbs 160/220 g',
    'Salt 5.2 g · best under 7.5 g', 'Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Cơm nắm cá hồi · 180 kcal',
    'Water', '600 / 2,000 ml', '+200 ml', 'Notes']],
])('shows the day in %s', async (language, texts) => {
  await open(language);
  await screen.findByText(texts[4]);
  for (const text of texts) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  expect(screen.getByText('advice card')).toBeOnTheScreen();
  expect(screen.queryByText(/sodium|natri|ナトリウム/i)).toBeNull();
});

test('has every text in every language', () => {
  const keys = (value: object): string[] => Object.entries(value).flatMap(([key, item]) =>
    typeof item === 'object' ? keys(item).map((inner) => `${key}.${inner}`) : item === '' ? [] : [key]);
  expect(keys(todayCopy.ja)).toEqual(keys(todayCopy.vi));
  expect(keys(todayCopy.en)).toEqual(keys(todayCopy.vi));
});

const colorOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).color;

test('marks what is over from the numbers, never with a negative one or the English text of the server', async () => {
  diaries['2026-12-27'] = { ...eaten, totalCalories: 2120, totalSodiumMg: 3150 };
  dashboard = { ...limits, alerts: [{ id: 'x', title: 'High Sodium', message: 'Sodium exceeded your daily limit' }] };
  await open();
  const salt = 'Muối 8,0 g · vượt mức 7,5 g';
  await screen.findByText(salt);
  expect(screen.getByText('vượt 120 kcal')).toBeOnTheScreen();
  expect(screen.queryByText(/-|còn|High|exceeded/)).toBeNull();
  expect(colorOf(salt)).toBe(colors.error);
});

test('leaves the salt line unmarked up to the limit', async () => {
  diaries['2026-12-27'] = { ...eaten, totalSodiumMg: 2953 };
  await open();
  const salt = 'Muối 7,5 g · mức nên dưới 7,5 g';
  await screen.findByText(salt);
  expect(colorOf(salt)).not.toBe(colors.error);
});

test('shows only what was eaten when there is no limit', async () => {
  diaries['2026-12-27'] = { ...eaten, targetCalories: undefined };
  dashboard = { calories: limits.calories, healthNutrients: { sodium: { current: 2047, min: null, max: null, unit: 'mg' } } };
  await open();
  expect(screen.getByText('1.240 kcal')).toBeOnTheScreen();
  expect(screen.getByText('Đạm 48 g · Béo 30 g · Bột đường 160 g')).toBeOnTheScreen();
  expect(screen.getByText('Muối 5,2 g')).toBeOnTheScreen();
  expect(screen.queryByText(/còn|vượt|NaN|undefined/)).toBeNull();
});

test.each([
  ['kidney_disease', 'Đạm 48 g'], ['thyroid', 'Đạm 48 g'], ['diabetes', 'Đạm 48/100 g'],
])('with %s shows no water target, and the protein goal only when it is an own one', async (condition, protein) => {
  mockProfile = { id: 1, conditionTypes: [condition] };
  await open();
  expect(await screen.findByText(`${protein} · Béo 30/60 g · Bột đường 160/220 g`)).toBeOnTheScreen();
  expect(screen.getByText('600 ml')).toBeOnTheScreen();
  expect(screen.queryByText(/2\.000 ml/)).toBeNull();
});

test('keeps the water target when no condition is declared', async () => {
  mockProfile = { id: 1, conditionTypes: ['', ' '] };
  await open();
  expect(screen.getByText('600 / 2.000 ml')).toBeOnTheScreen();
});

test('does not call an unknown amount 0', async () => {
  // Quick add with calories only: the server stores the rest as 0.
  diaries['2026-12-27'] = { ...eaten, totalProtein: 0, totalFat: 0, totalCarbs: 0, totalSodiumMg: 0,
    waterLog: undefined, mealGroups: [{ mealType: 'snacks', logs: [{ id: 6, foodName: 'Trà', calories: null }] }] };
  await open();
  expect(await screen.findByText('Đạm —/100 g · Béo —/60 g · Bột đường —/220 g')).toBeOnTheScreen();
  expect(screen.getByText('Muối — · mức nên dưới 7,5 g')).toBeOnTheScreen();
  expect(screen.getByText('Trà · — kcal')).toBeOnTheScreen();
  expect(screen.getByText('— ml')).toBeOnTheScreen();
});

test('shows 0 on a day without food, because that is known', async () => {
  diaries['2026-12-27'] = { ...eaten, totalCalories: 0, totalProtein: 0, totalFat: 0, totalCarbs: 0, totalSodiumMg: 0,
    mealGroups: [] };
  await open();
  expect(await screen.findByText('Muối 0,0 g · mức nên dưới 7,5 g')).toBeOnTheScreen();
  expect(screen.getByText('0 / 2.000 kcal')).toBeOnTheScreen();
});

test('goes to yesterday with its figures, foods and add buttons, without advice', async () => {
  diaries['2026-12-26'] = { ...eaten, totalCalories: 900, mealGroups: [{ mealType: 'dinner', logs: [{ ...rice, foodName: 'Phở' }] }] };
  await open();
  fireEvent.press(button('Ngày trước'));
  expect(await screen.findByText('Phở · 180 kcal')).toBeOnTheScreen();
  expect(screen.getByText('T7 26/12')).toBeOnTheScreen();
  expect(screen.getByText('900 / 2.000 kcal')).toBeOnTheScreen();
  expect(screen.queryByText('Cơm nắm cá hồi · 180 kcal')).toBeNull();
  expect(screen.queryByText('advice card')).toBeNull();
  expect(mockRequest).toHaveBeenCalledWith('api/dashboard/today', { query: { date: '2026-12-26' } });
  fireEvent.press(button('Thêm vào bữa trưa'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/food/search', params: { date: '2026-12-26', meal: 'lunch' } });
  fireEvent.press(button('Ngày sau'));
  expect(await screen.findByText('Hôm nay · CN 27/12')).toBeOnTheScreen();
  expect(screen.getByText('advice card')).toBeOnTheScreen();
});

function reopenApp(listen: jest.SpyInstance) {
  act(() => { listen.mock.calls.forEach(([, listener]) => listener('active')); });
}

test('moves to the new day when the app is opened again', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
  await open();
  jest.setSystemTime(new Date(2026, 11, 28, 7));
  reopenApp(listen);
  expect(await screen.findByText('Hôm nay · T2 28/12')).toBeOnTheScreen();
  await screen.findByText('Bữa sáng');
  fireEvent.press(button('Thêm vào bữa sáng'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/food/search', params: { date: '2026-12-28', meal: 'breakfast' } });
});

test('stays on another day when the app is opened again', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
  await open();
  fireEvent.press(button('Ngày trước'));
  jest.setSystemTime(new Date(2026, 11, 28, 7));
  reopenApp(listen);
  expect(await screen.findByText('T7 26/12')).toBeOnTheScreen();
});

test('follows today again once a day picked ahead has become today', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
  await open();
  fireEvent.press(button('Ngày sau'));
  expect(await screen.findByText('T2 28/12')).toBeOnTheScreen();
  jest.setSystemTime(new Date(2026, 11, 28, 7));
  reopenApp(listen);
  expect(await screen.findByText('Hôm nay · T2 28/12')).toBeOnTheScreen();
  jest.setSystemTime(new Date(2026, 11, 29, 7));
  reopenApp(listen);
  expect(await screen.findByText('Hôm nay · T3 29/12')).toBeOnTheScreen();
});

test('adds 200 ml to the day on screen, once, and opens the water history', async () => {
  let finish!: () => void;
  answerSave = () => new Promise<void>((resolve) => { finish = resolve; });
  await open();
  fireEvent.press(button('Ngày trước'));
  await screen.findByText('0 / 2.000 ml');
  client.setQueryData(['advice', 1], 'old');
  fireEvent.press(button('Thêm 200 ml nước'));
  fireEvent.press(button('Thêm 200 ml nước'));
  await waitFor(() => expect(button('Thêm 200 ml nước')).toBeDisabled());
  expect(writes()).toEqual([['api/water-log/add', { method: 'POST', body: { amountMl: 200, date: '2026-12-26', requestId: 'request-1' } }]]);
  diaries['2026-12-26'] = { waterLog: { amountMl: 200, targetMl: 2000 } };
  await act(async () => { finish(); });
  expect(await screen.findByText('200 / 2.000 ml')).toBeOnTheScreen();
  await waitFor(() => expect(button('Thêm 200 ml nước')).toBeEnabled());
  expect(client.getQueryState(['advice', 1])?.isInvalidated).toBe(true);

  fireEvent.press(button('Nước, 200 / 2.000 ml'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/water', params: { date: '2026-12-26' } });
});

test('says so when water could not be saved, and lets it be tried again', async () => {
  answerSave = async () => { throw new Error('Internal server error'); };
  await open();
  fireEvent.press(button('Thêm 200 ml nước'));
  expect(await screen.findByText('Chưa lưu được. Hãy thử lại.')).toBeOnTheScreen();
  expect(screen.queryByText('Internal server error')).toBeNull();
  await waitFor(() => expect(button('Thêm 200 ml nước')).toBeEnabled());
  fireEvent.press(button('Thêm 200 ml nước'));
  await waitFor(() => expect(writes()).toHaveLength(2));
  // Nobody knows whether the first one arrived, so it is the same request.
  expect(writes()[1]).toEqual(writes()[0]);
});

test('water with a lost answer and an unknown total is counted once, says so, and the next tap adds more', async () => {
  let total = 600;
  const seen = new Set<unknown>();
  answerSave = async () => {
    const { requestId } = mockRequest.mock.lastCall![1].body;
    if (!seen.has(requestId)) total += 200;
    seen.add(requestId);
    diaries['2026-12-27'] = { ...eaten, waterLog: { amountMl: total, targetMl: 2000 } };
    if (writes().length === 1) throw new TypeError('Network request failed');
  };
  diaries['2026-12-27'] = { ...eaten, waterLog: null };
  await open();
  const tap = async (count: number) => {
    fireEvent.press(button('Thêm 200 ml nước'));
    await waitFor(() => expect(writes()).toHaveLength(count));
    await waitFor(() => expect(button('Thêm 200 ml nước')).toBeEnabled());
  };
  const counted = 'Nước của lần bấm trước đã được tính một lần. Bấm lại nếu bạn muốn thêm nữa.';
  await tap(1);
  expect(await screen.findByText(todayCopy.vi.saveUnknown)).toBeOnTheScreen();
  await tap(2);
  expect(await screen.findByText(counted)).toBeOnTheScreen();
  expect(total).toBe(800);
  await tap(3);
  expect(await screen.findByText('1.000 / 2.000 ml')).toBeOnTheScreen();
  expect(screen.queryByText(counted)).toBeNull();
});

test('has no button to complete the day and still edits the note of a completed one', async () => {
  diaries['2026-12-27'] = { ...eaten, isCompleted: true, note: 'cũ' };
  await open();
  expect(screen.queryByText(/complete|hoàn thành/i)).toBeNull();
  const note = screen.getByLabelText('Ghi chú');
  expect(note.props.value).toBe('cũ');
  expect(button('Lưu ghi chú')).toBeDisabled();
  fireEvent.changeText(note, ' ăn ngoài ');
  fireEvent.press(button('Lưu ghi chú'));
  await waitFor(() => expect(writes()).toEqual([
    ['api/Diary/note', { method: 'PUT', body: { date: '2026-12-27', note: 'ăn ngoài' } }],
  ]));
});

test('keeps an unsaved note with its own day', async () => {
  await open();
  fireEvent.changeText(screen.getByLabelText('Ghi chú'), 'nửa câu');
  fireEvent.press(button('Ngày trước'));
  await screen.findByText('0 / 2.000 ml');
  expect(screen.getByLabelText('Ghi chú').props.value).toBe('');
  fireEvent.press(button('Ngày sau'));
  expect((await screen.findByLabelText('Ghi chú')).props.value).toBe('nửa câu');
});

test('keeps a note that could not be saved', async () => {
  answerSave = async () => { throw new Error('Internal server error'); };
  await open();
  fireEvent.changeText(screen.getByLabelText('Ghi chú'), 'ăn ngoài');
  fireEvent.press(button('Lưu ghi chú'));
  expect(await screen.findByText('Chưa lưu được. Hãy thử lại.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Ghi chú').props.value).toBe('ăn ngoài');
  await waitFor(() => expect(button('Lưu ghi chú')).toBeEnabled());
});

test('keeps the loaded figures without a network and offers to try again', async () => {
  await open();
  await screen.findByText('Muối 5,2 g · mức nên dưới 7,5 g');
  offline = true;
  await act(async () => { await client.invalidateQueries(); });
  expect(await screen.findByText('Chưa tải được số liệu mới nhất.')).toBeOnTheScreen();
  expect(screen.queryByText('Network request failed')).toBeNull();
  expect(screen.getByText('1.240 / 2.000 kcal')).toBeOnTheScreen();
  expect(screen.getByText('Muối 5,2 g · mức nên dưới 7,5 g')).toBeOnTheScreen();
  offline = false;
  fireEvent.press(button('Thử lại'));
  await waitFor(() => expect(screen.queryByText('Chưa tải được số liệu mới nhất.')).toBeNull());
});

test('removes an entry only after asking', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await open();
  pressRemove();
  expect(writes()).toHaveLength(0);
  const [title, name, choices] = alert.mock.calls[0];
  expect([title, name]).toEqual(['Xoá món này?', 'Cơm nắm cá hồi']);
  act(() => choices![1].onPress!());
  await waitFor(() => expect(writes()).toEqual([['api/LogFood/5', { method: 'DELETE' }]]));
});

test('opens the nutrition details of the day on screen', async () => {
  await open();
  fireEvent.press(button('Ngày trước'));
  await screen.findByText('0 / 2.000 ml');
  fireEvent.press(screen.getByRole('button', { name: /còn 2.000 kcal/ }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/nutrition', params: { date: '2026-12-26' } });
});

const removeQuestion = () => jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
function answerQuestion(alert: jest.SpyInstance, choice: number) {
  act(() => alert.mock.calls.at(-1)![2][choice].onPress());
}
const listed = () => screen.queryByText('Cơm nắm cá hồi · 180 kcal');

test('takes an entry that is already gone as deleted', async () => {
  const alert = removeQuestion();
  answerSave = async () => {
    diaries['2026-12-27'] = { ...eaten, mealGroups: [] };
    throw new ApiError(404, 'Not found');
  };
  await open();
  pressRemove();
  answerQuestion(alert, 1);
  await waitFor(() => expect(listed()).toBeNull());
  expect(screen.queryByRole('alert')).toBeNull();
});

test('shows what the server has after the reply to a deletion was lost', async () => {
  const alert = removeQuestion();
  answerSave = async () => {
    diaries['2026-12-27'] = { ...eaten, mealGroups: [] };
    throw new TypeError('Network request failed');
  };
  await open();
  pressRemove();
  answerQuestion(alert, 1);
  await waitFor(() => expect(listed()).toBeNull());
  await act(async () => undefined);
  expect(screen.queryByRole('alert')).toBeNull();
});

test('says that a deletion failed, and asks only one question at a time', async () => {
  const alert = removeQuestion();
  answerSave = async () => { throw new Error('Internal server error'); };
  await open();
  pressRemove();
  fireEvent.press(button('Xoá'));
  expect(alert).toHaveBeenCalledTimes(1);
  answerQuestion(alert, 0);
  fireEvent.press(button('Xoá'));
  expect(alert).toHaveBeenCalledTimes(2);
  answerQuestion(alert, 1);
  expect(await screen.findByText('Chưa xoá được. Hãy thử lại.')).toBeOnTheScreen();
  expect(listed()).toBeOnTheScreen();
  fireEvent.press(button('Cơm nắm cá hồi, 180 kcal'));
  await waitFor(() => expect(button('Xoá')).toBeEnabled());
  fireEvent.press(button('Xoá'));
  expect(alert).toHaveBeenCalledTimes(3);
});

test('keeps the water button off on every day while water is being saved, and names the day that failed', async () => {
  let fail!: () => void;
  answerSave = () => new Promise((_, reject) => { fail = () => reject(new Error('Internal server error')); });
  await open();
  fireEvent.press(button('Thêm 200 ml nước'));
  fireEvent.press(button('Ngày trước'));
  await screen.findByText('0 / 2.000 ml');
  expect(button('Thêm 200 ml nước')).toBeDisabled();
  fireEvent.press(button('Thêm 200 ml nước'));
  await act(async () => { fail(); });
  expect(await screen.findByText('CN 27/12: Chưa lưu được. Hãy thử lại.')).toBeOnTheScreen();
  expect(writes()).toHaveLength(1);
  fireEvent.press(button('Ngày sau'));
  expect(await screen.findByText('Chưa lưu được. Hãy thử lại.')).toBeOnTheScreen();
});

test('does not ask to add water again when only the reply was lost', async () => {
  answerSave = async () => {
    diaries['2026-12-27'] = { ...eaten, waterLog: { amountMl: 800, targetMl: 2000 } };
    throw new TypeError('Network request failed');
  };
  await open();
  fireEvent.press(button('Thêm 200 ml nước'));
  expect(await screen.findByText('800 / 2.000 ml')).toBeOnTheScreen();
  await waitFor(() => expect(button('Thêm 200 ml nước')).toBeEnabled());
  expect(screen.queryByRole('alert')).toBeNull();
});

test('does not ask to save a note again when only the reply was lost', async () => {
  answerSave = async () => {
    diaries['2026-12-27'] = { ...eaten, note: 'ăn ngoài' };
    throw new TypeError('Network request failed');
  };
  await open();
  fireEvent.changeText(screen.getByLabelText('Ghi chú'), 'ăn ngoài');
  fireEvent.press(button('Lưu ghi chú'));
  await waitFor(() => expect(client.getQueryData(['diary', '2026-12-27'])).toMatchObject({ note: 'ăn ngoài' }));
  await act(async () => undefined);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(button('Lưu ghi chú')).toBeDisabled();
});

test.each<[LabelLanguage, string]>([
  ['vi', 'Muối 7,5 g · nhỉnh hơn mức 7,5 g'],
  ['ja', '食塩相当量 7.5 g · 目安の 7.5 g をわずかに超過'],
  ['en', 'Salt 7.5 g · just over the 7.5 g limit'],
])('says just over when rounding hides the excess in %s', async (language, text) => {
  diaries['2026-12-27'] = { ...eaten, totalSodiumMg: 2960 };
  await open(language);
  await screen.findByText(text);
  expect(colorOf(text)).toBe(colors.error);
});

test('stays on the day of a note being typed at midnight until it is saved', async () => {
  jest.setSystemTime(new Date(2026, 11, 27, 23, 59));
  await open();
  const field = () => screen.getByLabelText('Ghi chú');
  fireEvent.changeText(field(), 'ăn');
  await act(async () => { jest.advanceTimersByTime(90_000); });
  expect(new Date().getDate()).toBe(28);
  expect(screen.getByText('CN 27/12')).toBeOnTheScreen();
  expect(field().props.value).toBe('ăn');
  fireEvent.changeText(field(), 'ăn ngoài');
  expect(field().props.value).toBe('ăn ngoài');
  expect(shownDay()).toBe('2026-12-27');
  fireEvent.press(button('Lưu ghi chú'));
  expect(await screen.findByText('Hôm nay · T2 28/12')).toBeOnTheScreen();
  expect(writes()).toEqual([['api/Diary/note', { method: 'PUT', body: { date: '2026-12-27', note: 'ăn ngoài' } }]]);
});

test('can leave the day of an unsaved note, which stays there', async () => {
  jest.setSystemTime(new Date(2026, 11, 27, 23, 59));
  await open();
  fireEvent.changeText(screen.getByLabelText('Ghi chú'), 'ăn');
  await act(async () => { jest.advanceTimersByTime(90_000); });
  fireEvent.press(button('Ngày sau'));
  expect(await screen.findByText('Hôm nay · T2 28/12')).toBeOnTheScreen();
  expect((await screen.findByLabelText('Ghi chú')).props.value).toBe('');
  fireEvent.press(button('Ngày trước'));
  expect((await screen.findByLabelText('Ghi chú')).props.value).toBe('ăn');
});

test.each<[LabelLanguage, string, string]>([
  ['vi', 'Đang tải', 'chưa biết'], ['ja', '読み込み中', '不明'], ['en', 'Loading', 'unknown'],
])('speaks %s while loading and for unknown figures', async (language, loading, unknown) => {
  diaries['2026-12-27'] = { ...eaten, totalSodiumMg: 0 };
  await open(language);
  const name = todayCopy[language].salt + ' ' + unknown;
  const card = await screen.findByRole('button', { name: new RegExp(name) });
  expect(card.props.accessibilityLabel).not.toContain('—');
  mockRequest.mockImplementation(() => new Promise(() => undefined));
  // The day before is already loaded, for copying a meal from it.
  fireEvent.press(button(todayCopy[language].nextDay));
  expect(screen.getByLabelText(loading)).toBeOnTheScreen();
});

const lostReply = () => new TypeError('Network request failed');
const settled = () => act(async () => { await jest.advanceTimersByTimeAsync(50); });

test('shows a refused glass although the server had more water than this phone knew', async () => {
  await open();
  answerSave = async () => {
    diaries['2026-12-27'] = { ...eaten, waterLog: { amountMl: 1000, targetMl: 2000 } };
    throw new ApiError(500, 'Internal server error');
  };
  fireEvent.press(button('Thêm 200 ml nước'));
  expect(await screen.findByText('1.000 / 2.000 ml')).toBeOnTheScreen();
  expect(await screen.findByText('Chưa lưu được. Hãy thử lại.')).toBeOnTheScreen();
});

test('knows that a change arrived on a day that is no longer on screen', async () => {
  let lose!: () => void;
  answerSave = () => new Promise((_, reject) => { lose = () => reject(lostReply()); });
  await open();
  fireEvent.press(button('Thêm 200 ml nước'));
  fireEvent.press(button('Ngày trước'));
  await screen.findByText('0 / 2.000 ml');
  diaries['2026-12-27'] = { ...eaten, waterLog: { amountMl: 800, targetMl: 2000 } };
  await act(async () => { lose(); });
  await settled();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(button('Thêm 200 ml nước')).toBeEnabled();
});

test('does not bring an error back when the day is forgotten or changes later', async () => {
  const alert = removeQuestion();
  await open();
  answerSave = async () => {
    diaries['2026-12-27'] = { ...eaten, waterLog: { amountMl: 800, targetMl: 2000 } };
    throw lostReply();
  };
  fireEvent.press(button('Thêm 200 ml nước'));
  expect(await screen.findByText('800 / 2.000 ml')).toBeOnTheScreen();
  answerSave = async () => {
    diaries['2026-12-27'] = { ...diaries['2026-12-27'], mealGroups: [] };
    throw lostReply();
  };
  pressRemove();
  answerQuestion(alert, 1);
  await waitFor(() => expect(listed()).toBeNull());
  // Set lower on the web.
  diaries['2026-12-27'] = { ...diaries['2026-12-27'], waterLog: { amountMl: 100, targetMl: 2000 } };
  await act(async () => { await client.invalidateQueries({ queryKey: ['diary'] }); });
  expect(await screen.findByText('100 / 2.000 ml')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.press(button('Ngày trước'));
  await screen.findByText('0 / 2.000 ml');
  act(() => client.removeQueries({ queryKey: ['diary', '2026-12-27'] }));
  fireEvent.press(button('Ngày sau'));
  await settled();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('shows a newer note from the web after a save whose reply was lost', async () => {
  await open();
  answerSave = async () => {
    diaries['2026-12-27'] = { ...eaten, note: 'ăn ngoài' };
    throw lostReply();
  };
  fireEvent.changeText(screen.getByLabelText('Ghi chú'), 'ăn ngoài');
  fireEvent.press(button('Lưu ghi chú'));
  await settled();
  diaries['2026-12-27'] = { ...eaten, note: 'sửa trên web' };
  await act(async () => { await client.invalidateQueries({ queryKey: ['diary'] }); });
  await waitFor(() => expect(screen.getByLabelText('Ghi chú').props.value).toBe('sửa trên web'));
});

test('does not trust a reading of the day that started before the save', async () => {
  await open();
  const answer = mockRequest.getMockImplementation()!;
  let oldReading!: (value: object) => void;
  let readings = 0;
  mockRequest.mockImplementation((path: string, options?: object) => {
    if (path !== 'api/Diary/2026-12-27') return answer(path, options);
    readings += 1;
    return readings === 1 ? new Promise((resolve) => { oldReading = resolve; }) : answer(path, options);
  });
  act(() => { void client.invalidateQueries({ queryKey: ['diary'] }); });
  answerSave = async () => {
    diaries['2026-12-27'] = { ...eaten, waterLog: { amountMl: 800, targetMl: 2000 } };
    throw lostReply();
  };
  fireEvent.press(button('Thêm 200 ml nước'));
  await waitFor(() => expect(readings).toBeGreaterThan(1));
  await act(async () => { oldReading(eaten); });
  await settled();
  expect(screen.getByText('800 / 2.000 ml')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

test.each<[LabelLanguage, string, string]>([
  ['vi', 'Chưa rõ đã lưu chưa. Hãy kiểm tra lại.', 'Chưa rõ đã xoá chưa. Hãy kiểm tra lại.'],
  ['ja', '保存できたか確認できません。もう一度ご確認ください。', '削除できたか確認できません。もう一度ご確認ください。'],
  ['en', 'Not sure whether it was saved. Please check.', 'Not sure whether it was removed. Please check.'],
])('says in %s that the outcome is unknown when the day cannot be read either', async (language, saved, removed) => {
  const alert = removeQuestion();
  const t = todayCopy[language];
  await open(language);
  offline = true;
  fireEvent.press(button(t.addWater(200)));
  expect(await screen.findByText(saved)).toBeOnTheScreen();
  pressRemove(language);
  answerQuestion(alert, 1);
  expect(await screen.findByText(removed)).toBeOnTheScreen();
});

test('keeps holding the day of an unsaved note when a reminder is tapped before midnight', async () => {
  jest.setSystemTime(new Date(2026, 11, 27, 23, 58));
  await open();
  fireEvent.changeText(screen.getByLabelText('Ghi chú'), 'ăn');
  act(() => showDay());
  await act(async () => { jest.advanceTimersByTime(150_000); });
  expect(screen.getByText('CN 27/12')).toBeOnTheScreen();
  expect(screen.getByLabelText('Ghi chú').props.value).toBe('ăn');
  act(() => showDay());
  expect(await screen.findByText('Hôm nay · T2 28/12')).toBeOnTheScreen();
});

test('forgets a held day when the screen closes', async () => {
  await open();
  fireEvent.changeText(screen.getByLabelText('Ghi chú'), 'ăn');
  screen.unmount();
  jest.setSystemTime(new Date(2026, 11, 28, 7));
  expect(shownDay()).toBe('2026-12-28');
});

test.each<[LabelLanguage, string]>([
  ['vi', 'Ghi chú của ngày này chưa lưu.'],
  ['ja', 'この日のメモはまだ保存されていません。'],
  ['en', 'The note for this day is not saved yet.'],
])('says in %s why it stays on an earlier day', async (language, text) => {
  jest.setSystemTime(new Date(2026, 11, 27, 23, 59));
  const t = todayCopy[language];
  await open(language);
  fireEvent.changeText(screen.getByLabelText(t.notes), 'x');
  expect(screen.queryByText(text)).toBeNull();
  await act(async () => { jest.advanceTimersByTime(90_000); });
  expect(screen.getByText(text)).toBeOnTheScreen();
  fireEvent.press(button(t.nextDay));
  await screen.findByText(new RegExp('^' + t.tabs.today + ' · '));
  expect(screen.queryByText(text)).toBeNull();
});

test.each([
  [600, 'Chưa lưu được. Hãy thử lại.'],
  [900, 'Chưa rõ đã lưu chưa. Hãy kiểm tra lại.'],
  [1000, 'Chưa rõ đã lưu chưa. Hãy kiểm tra lại.'],
])('after a lost reply and a total of %s ml says what is known about the glass', async (amountMl, text) => {
  await open();
  answerSave = async () => {
    diaries['2026-12-27'] = { ...eaten, waterLog: { amountMl, targetMl: 2000 } };
    throw lostReply();
  };
  fireEvent.press(button('Thêm 200 ml nước'));
  expect(await screen.findByText(text)).toBeOnTheScreen();
});

test('confirms two saves of one day that both lose their reply', async () => {
  await open();
  const answer = mockRequest.getMockImplementation()!;
  mockRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (!options?.method) await new Promise((resolve) => { setTimeout(resolve, 100); });
    return answer(path, options);
  });
  const lose: (() => void)[] = [];
  answerSave = () => new Promise((_, reject) => { lose.push(() => reject(lostReply())); });
  fireEvent.press(button('Thêm 200 ml nước'));
  fireEvent.changeText(screen.getByLabelText('Ghi chú'), 'ăn ngoài');
  fireEvent.press(button('Lưu ghi chú'));
  await waitFor(() => expect(lose).toHaveLength(2));
  diaries['2026-12-27'] = { ...eaten, note: 'ăn ngoài', waterLog: { amountMl: 800, targetMl: 2000 } };
  await act(async () => { lose[0](); await jest.advanceTimersByTimeAsync(20); });
  await act(async () => { lose[1](); await jest.advanceTimersByTimeAsync(1000); });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('800 / 2.000 ml')).toBeOnTheScreen();
});

test('gives the buttons back when neither the save nor the day gets an answer', async () => {
  const alert = removeQuestion();
  await open();
  mockRequest.mockImplementation((_path: string, options?: { method?: string }) =>
    options?.method ? Promise.reject(lostReply()) : new Promise(() => undefined));
  fireEvent.press(button('Thêm 200 ml nước'));
  fireEvent.changeText(screen.getByLabelText('Ghi chú'), 'ăn ngoài');
  fireEvent.press(button('Lưu ghi chú'));
  pressRemove();
  answerQuestion(alert, 1);
  await act(async () => { await jest.advanceTimersByTimeAsync(11_000); });
  expect(screen.getAllByText('Chưa rõ đã lưu chưa. Hãy kiểm tra lại.')).toHaveLength(2);
  expect(screen.getByText('Chưa rõ đã xoá chưa. Hãy kiểm tra lại.')).toBeOnTheScreen();
  for (const name of ['Thêm 200 ml nước', 'Lưu ghi chú']) expect(button(name)).toBeEnabled();
  fireEvent.press(button('Cơm nắm cá hồi, 180 kcal'));
  expect(button('Xoá')).toBeEnabled();
});

test('a glass that was seen to have arrived stays counted when the total changes later', async () => {
  const counted = todayCopy.vi.waterCounted;
  const readDay = (amountMl: number) => act(async () => {
    diaries['2026-12-27'] = { ...eaten, waterLog: { amountMl, targetMl: 2000 } };
    await client.invalidateQueries({ queryKey: ['diary'] });
  });
  await open();
  offline = true;
  fireEvent.press(button('Thêm 200 ml nước'));
  expect(await screen.findByText(todayCopy.vi.saveUnknown)).toBeOnTheScreen();
  offline = false;
  await readDay(800);
  expect(await screen.findByText(counted)).toBeOnTheScreen();
  // Added on the web.
  await readDay(1000);
  expect(await screen.findByText('1.000 / 2.000 ml')).toBeOnTheScreen();
  expect(screen.getByText(counted)).toBeOnTheScreen();
  expect(screen.queryByText(todayCopy.vi.saveUnknown)).toBeNull();

  fireEvent.press(button('Ngày trước'));
  await screen.findByText('0 / 2.000 ml');
  expect(screen.queryByText(new RegExp(todayCopy.vi.saveUnknown))).toBeNull();
  fireEvent.press(button('Ngày sau'));
  expect(await screen.findByText(counted)).toBeOnTheScreen();

  fireEvent.press(button('Thêm 200 ml nước'));
  await waitFor(() => expect(writes()).toHaveLength(2));
  expect(writes()[1][1].body.requestId).not.toBe(writes()[0][1].body.requestId);
});
