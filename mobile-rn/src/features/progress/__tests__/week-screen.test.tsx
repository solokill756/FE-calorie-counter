import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import Progress from '../../../app/(tabs)/progress';
import { localDateKey, nextDate } from '../../../lib/local-date';
import { useSession } from '../../account/session';
import { resetLanguageForTests } from '../../labels/language';
import { todayCopy } from '../../diary/today-copy';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../account/session');

const today = localDateKey(new Date());
const day = (offset: number, change: object = {}) => ({
  date: nextDate(today, offset), weightKg: null, caloriesIn: 0, sodiumMg: 0, loggedItems: 0, ...change,
});
const food = (offset: number, caloriesIn: number) => day(offset, { caloriesIn, sodiumMg: 2000, loggedItems: 2 });
const entry = { id: 9, recordedAt: new Date().toISOString(), weightKg: 70.5 };

function open(days: object[]) {
  const request = jest.fn(async (path: string) => path === 'api/progress/trends'
    ? { days, summary: { adherenceScore: 90, currentStreak: 6, bestStreak: 8 } }
    : { items: [entry], total: 1 });
  jest.mocked(useSession).mockReturnValue({ api: { request } } as unknown as ReturnType<typeof useSession>);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } })}>
      <Progress />
    </QueryClientProvider>,
  );
}

afterEach(() => { jest.useRealTimers(); });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  resetLanguageForTests();
});

it('shows the averages of the logged days as lower bounds, without scores', async () => {
  open([food(-3, 1800), food(-2, 2000), food(-1, 2200), day(0)]);
  expect(await screen.findByText('3 of 7 days logged')).toBeOnTheScreen();
  expect(screen.getByText('At least 2,000 kcal')).toBeOnTheScreen();
  expect(screen.getByText('At least 5.0 g')).toBeOnTheScreen();
  expect(screen.getByText('—')).toBeOnTheScreen();
  expect(screen.getByText('Energy (kcal)')).toBeOnTheScreen();
  expect(screen.getByText('Salt (g)')).toBeOnTheScreen();
  expect(screen.getByText('Weight (kg)')).toBeOnTheScreen();
  expect(screen.queryByText(/adherence|streak|consistency|sodium|water/i)).toBeNull();
});

it('invites a meal instead of showing zeros', async () => {
  open([day(-1), day(0)]);
  fireEvent.press(await screen.findByRole('button', { name: 'Log a meal' }));
  expect(router.push).toHaveBeenCalledWith('/add');
  expect(screen.queryByText(/At least/)).toBeNull();
  expect(screen.queryByText(/\b0\b/)).toBeNull();
});

it('writes Vietnamese numbers with Vietnamese separators', async () => {
  await AsyncStorage.setItem('label-language', 'vi');
  open([food(-1, 1800)]);
  expect(await screen.findByText('Ít nhất 1.800 kcal')).toBeOnTheScreen();
  expect(screen.getByText('Ít nhất 5,0 g')).toBeOnTheScreen();
  expect(screen.getByText('1 trên 7 ngày có ghi')).toBeOnTheScreen();
});

it.each([
  ['vi', 'T7 28/11', 'CN 27/12', '1.801 kcal'], ['ja', '11/28(土)', '12/27(日)', '1,801 kcal'], ['en', 'Sat, Nov 28', 'Sun, Dec 27', '1,801 kcal'],
])('names the days under the charts and for a screen reader in %s', async (language, first, last, energy) => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 12) });
  await AsyncStorage.setItem('label-language', language);
  const logged = { caloriesIn: 1800.6, sodiumMg: 2000, loggedItems: 1, weightKg: 70 };
  open([day(0, { date: '2026-11-28' }), day(0, { date: '2026-12-27', ...logged })]);
  expect(await screen.findAllByText(first)).toHaveLength(3);
  expect(screen.getAllByText(last)).toHaveLength(3);
  expect(screen.getByLabelText(`${last}: ${energy}`)).toBeOnTheScreen();
  expect(screen.queryByText(/2026-/)).toBeNull();
});

it.each([
  ['vi', 'T7 26/12/2026', 'CN 3/1'], ['ja', '2026/12/26(土)', '1/3(日)'], ['en', 'Sat, Dec 26, 2026', 'Sun, Jan 3'],
])('gives the year of a day in another year in %s', async (language, first, last) => {
  jest.useFakeTimers({ now: new Date(2027, 0, 3, 12) });
  await AsyncStorage.setItem('label-language', language);
  open([day(0, { date: '2026-12-26', weightKg: 70 }), day(0, { date: '2027-01-03', weightKg: 69 })]);
  expect((await screen.findAllByText(first)).length).toBeGreaterThan(0);
  expect(screen.getAllByText(last).length).toBeGreaterThan(0);
  expect(screen.getByLabelText(new RegExp(`${first.replace(/[()]/g, '.')}: 70`))).toBeOnTheScreen();
});

it('lists weights that can still be edited', async () => {
  open([]);
  fireEvent.press(await screen.findByRole('tab', { name: 'Weight' }));
  expect(await screen.findByText(`${todayCopy.en.day(new Date())} · 70.5 kg`)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Edit entry' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/weight/form', params: { id: '9' } });
});

it('does not tell someone who logged only today that nothing is logged', async () => {
  open([day(-1), food(0, 600)]);
  expect(await screen.findByText('Today is not counted here. Averages start tomorrow.')).toBeOnTheScreen();
  expect(screen.queryByText('No food logged in the last 7 days.')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Log a meal' })).toBeNull();
  expect(screen.queryByText(/At least/)).toBeNull();
});

it('says why there is no weight change yet', async () => {
  const hint = 'Needs at least two weigh-ins in these 7 days.';
  open([day(-1, { weightKg: 70 })]);
  expect(await screen.findByText(hint)).toBeOnTheScreen();
});

it('drops that sentence once there are two weigh-ins', async () => {
  open([day(-3, { weightKg: 70 }), day(-1, { weightKg: 69 })]);
  expect(await screen.findByText('-1 kg')).toBeOnTheScreen();
  expect(screen.queryByText('Needs at least two weigh-ins in these 7 days.')).toBeNull();
});

it('renders the week in Japanese', async () => {
  await AsyncStorage.setItem('label-language', 'ja');
  open([food(-1, 1800)]);
  expect(await screen.findByText('少なくとも1,800 kcal')).toBeOnTheScreen();
  expect(screen.getByText('今日を除く直近7日間です。')).toBeOnTheScreen();
  expect(screen.getByText('7日中1日記録')).toBeOnTheScreen();
  expect(screen.getByText('記録した分だけを集計し、食塩のデータがない食品は含めていないため、「少なくとも」と表示しています。'))
    .toBeOnTheScreen();
  expect(screen.getByText('この7日間に体重の記録が2回以上必要です。')).toBeOnTheScreen();
});

it.each([
  ['vi', 'Cân nặng', 'Chưa tải được số liệu mới nhất.'], ['ja', '体重', '最新のデータを読み込めませんでした。'],
])('says in %s that the figures did not load, not what the server answered', async (language, weightTab, sentence) => {
  await AsyncStorage.setItem('label-language', language);
  const request = jest.fn(async () => { throw new Error('Internal server error'); });
  jest.mocked(useSession).mockReturnValue({ api: { request } } as unknown as ReturnType<typeof useSession>);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } })}>
      <Progress />
    </QueryClientProvider>,
  );
  expect(await screen.findByText(sentence)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: weightTab }));
  expect(await screen.findByText(sentence)).toBeOnTheScreen();
  expect(screen.queryByText('Internal server error')).toBeNull();
});
