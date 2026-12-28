import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, AppState, StyleSheet } from 'react-native';
import Today from '../../../app/(tabs)/index';
import { colors } from '../../../components/ui';
import { resetLanguageForTests, type LabelLanguage } from '../../labels/language';
import { todayCopy } from '../today-copy';

const mockRequest = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }) }));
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
  await AsyncStorage.clear();
  resetLanguageForTests();
  diaries = { '2026-12-27': eaten };
  dashboard = limits;
  offline = false;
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
  expect(writes()).toEqual([['api/water-log/add', { method: 'POST', body: { amountMl: 200, date: '2026-12-26' } }]]);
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
  fireEvent.press(button('Xoá Cơm nắm cá hồi'));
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
