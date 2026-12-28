import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import Progress from '../../../app/(tabs)/progress';
import { localDateKey, nextDate } from '../../../lib/local-date';
import { colors } from '../../../components/ui';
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

const levels = { calories: { target: 2100 }, healthNutrients: { sodium: { current: 0, max: 2362 as number | null } } };

function open(days: object[], limits: object = levels, items: object[] = [entry]) {
  const request = jest.fn(async (path: string) => {
    if (path === 'api/progress/trends') return { days, summary: { adherenceScore: 90, currentStreak: 6, bestStreak: 8 } };
    return path === 'api/dashboard/today' ? limits : { items, total: items.length };
  });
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
  expect(screen.getByLabelText('Energy, 2,000, kcal a day, at least')).toBeOnTheScreen();
  expect(screen.getByLabelText('Salt, 5.0 g, a day, at least')).toHaveStyle({ backgroundColor: colors.surface });
  expect(screen.getByText('Energy (kcal)')).toBeOnTheScreen();
  expect(screen.getByText('Salt (g)')).toBeOnTheScreen();
  expect(screen.queryByText(/adherence|streak|consistency|sodium|water/i)).toBeNull();
});

it('invites a meal instead of showing zeros', async () => {
  open([day(-1), day(0)]);
  fireEvent.press(await screen.findByRole('button', { name: 'Log a meal' }));
  expect(router.push).toHaveBeenCalledWith('/add');
  expect(screen.queryByText(/at least,|, at least/)).toBeNull();
  expect(screen.queryByText(/\b0\b/)).toBeNull();
  expect(screen.queryByRole('image')).toBeNull();
});

const chart = (title: 'salt' | 'energy') => screen.getAllByRole('image')[title === 'salt' ? 0 : 1].props.accessibilityLabel as string;

it('draws the seven days before today with the own limits, and says what is over', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 12) });
  const on = (date: string, change: object) => day(0, { date, loggedItems: 1, ...change });
  open([on('2026-12-20', { caloriesIn: 999, sodiumMg: 9999 }), on('2026-12-21', { caloriesIn: 2200, sodiumMg: 3000 }),
    on('2026-12-23', { caloriesIn: 1500 }), on('2026-12-27', { caloriesIn: 1801, sodiumMg: 2000 }),
    on('2026-12-28', { caloriesIn: 777, sodiumMg: 8888 })]);
  await screen.findAllByRole('image');
  await screen.findByText('best under 6.0 g');
  expect(chart('salt')).toBe('Mon, Dec 21: 7.6, over the limit. Tue, Dec 22: unknown. Wed, Dec 23: unknown. '
    + 'Thu, Dec 24: unknown. Fri, Dec 25: unknown. Sat, Dec 26: unknown. Sun, Dec 27: 5.1. best under 6.0 g');
  expect(chart('energy')).toBe('Mon, Dec 21: 2,200, over the limit. Tue, Dec 22: unknown. Wed, Dec 23: 1,500. '
    + 'Thu, Dec 24: unknown. Fri, Dec 25: unknown. Sat, Dec 26: unknown. Sun, Dec 27: 1,801. your goal 2,100 kcal');
  expect(screen.getAllByTestId('limit-line')).toHaveLength(2);
});

it('draws no line when there is no limit', async () => {
  open([food(-1, 1800)], { calories: {}, healthNutrients: { sodium: { max: null } } });
  await screen.findAllByRole('image');
  expect(screen.queryByTestId('limit-line')).toBeNull();
  expect(screen.queryByText(/best under|your goal/)).toBeNull();
  expect(screen.getByLabelText('Salt, 5.0 g, a day, at least')).toBeOnTheScreen();
});

it('says that the salt is over the limit, in words and in colour', async () => {
  open([day(-1, { caloriesIn: 1800, sodiumMg: 4000, loggedItems: 1 })]);
  expect(await screen.findByLabelText('Salt, 10.1 g, a day, at least, over the 6.0 g limit'))
    .toHaveStyle({ backgroundColor: colors.saltTile });
});

it('shows a dash and no chart of the salt when no food tells it', async () => {
  open([day(-1, { caloriesIn: 1800, loggedItems: 1 })]);
  expect(await screen.findByLabelText('Salt, unknown')).toBeOnTheScreen();
  expect(screen.getByText('No data yet.')).toBeOnTheScreen();
  expect(screen.getAllByRole('image')).toHaveLength(1);
});

it('writes Vietnamese numbers with Vietnamese separators', async () => {
  await AsyncStorage.setItem('label-language', 'vi');
  open([food(-1, 1800)]);
  expect(await screen.findByLabelText('Năng lượng, 1.800, kcal mỗi ngày, ít nhất')).toBeOnTheScreen();
  expect(screen.getByLabelText('Muối, 5,0 g, mỗi ngày, ít nhất')).toBeOnTheScreen();
  expect(screen.getByText('mức nên dưới 6,0 g')).toBeOnTheScreen();
  expect(screen.getByText('mức của bạn 2.100 kcal')).toBeOnTheScreen();
  expect(screen.getByText('1 trên 7 ngày có ghi')).toBeOnTheScreen();
});

it.each([
  ['vi', 'Cân nặng', 'CN 29/11', 'CN 27/12', '70,5 kg', 'T2'], ['ja', '体重', '11/29(日)', '12/27(日)', '70.5 kg', '月'],
  ['en', 'Weight', 'Sun, Nov 29', 'Sun, Dec 27', '70.5 kg', 'Mon'],
])('names the days of the charts in %s, and keeps the 30 days of the weight', async (language, tab, first, last, weight, monday) => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 12) });
  await AsyncStorage.setItem('label-language', language);
  open([day(0, { date: '2026-11-29', weightKg: 71 }),
    day(0, { date: '2026-12-27', caloriesIn: 1800.6, sodiumMg: 2000, loggedItems: 1, weightKg: 70.5 })]);
  expect(await screen.findAllByText(monday)).toHaveLength(2);
  expect(chart('energy')).toContain(last);
  fireEvent.press(screen.getByRole('tab', { name: tab }));
  expect(await screen.findByText(first)).toBeOnTheScreen();
  expect(screen.getByLabelText(new RegExp(`${last.replace(/[()]/g, '.')}: ${weight}`))).toBeOnTheScreen();
  expect(screen.queryByText(/2026-/)).toBeNull();
});

it.each([
  ['vi', 'Cân nặng', 'T7 26/12/2026', 'CN 3/1'], ['ja', '体重', '2026/12/26(土)', '1/3(日)'], ['en', 'Weight', 'Sat, Dec 26, 2026', 'Sun, Jan 3'],
])('gives the year of a day in another year in %s', async (language, tab, first, last) => {
  jest.useFakeTimers({ now: new Date(2027, 0, 3, 12) });
  await AsyncStorage.setItem('label-language', language);
  open([day(0, { date: '2026-12-26', weightKg: 70 }), day(0, { date: '2027-01-03', weightKg: 69 })]);
  fireEvent.press(await screen.findByRole('tab', { name: tab }));
  expect((await screen.findAllByText(first)).length).toBeGreaterThan(0);
  expect(screen.getAllByText(last).length).toBeGreaterThan(0);
  expect(screen.getByLabelText(new RegExp(`${first.replace(/[()]/g, '.')}: 70`))).toBeOnTheScreen();
});

it('says only once that no weight is recorded', async () => {
  open([], levels, []);
  fireEvent.press(await screen.findByRole('tab', { name: 'Weight' }));
  expect(await screen.findByText('No weights recorded.')).toBeOnTheScreen();
  expect(screen.queryByText('No data yet.')).toBeNull();
});

it('records a weight from both sections', async () => {
  open([day(-1)]);
  fireEvent.press(await screen.findByRole('button', { name: 'Record weight' }));
  fireEvent.press(screen.getByRole('tab', { name: 'Weight' }));
  fireEvent.press(screen.getByRole('button', { name: 'Record weight' }));
  expect(jest.mocked(router.push).mock.calls).toEqual([['/weight/form'], ['/weight/form']]);
});

it('lists weights that can still be edited', async () => {
  open([]);
  fireEvent.press(await screen.findByRole('tab', { name: 'Weight' }));
  expect(await screen.findByLabelText(`${todayCopy.en.day(new Date())}, 70.5 kg`)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Edit entry' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/weight/form', params: { id: '9' } });
});

it('does not tell someone who logged only today that nothing is logged', async () => {
  open([day(-1), food(0, 600)]);
  expect(await screen.findByText('Today is not counted here. Averages start tomorrow.')).toBeOnTheScreen();
  expect(screen.queryByText('No food logged in the last 7 days.')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Log a meal' })).toBeNull();
  expect(screen.queryByText(/, at least/)).toBeNull();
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
  expect(await screen.findByLabelText('エネルギー, 1,800, kcal/日（少なくとも）')).toBeOnTheScreen();
  expect(screen.getByLabelText('食塩相当量, 5.0 g, 1日あたり（少なくとも）')).toBeOnTheScreen();
  expect(screen.getByText('目標 2,100 kcal')).toBeOnTheScreen();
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

it('draws no 0 for a day with food whose energy is not known, and a known trace of salt as 0.0', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 12) });
  const on = (date: string, change: object) => day(0, { date, loggedItems: 1, ...change });
  open([on('2026-12-26', { caloriesIn: 0, sodiumMg: 2000 }), on('2026-12-27', { caloriesIn: 1801, sodiumMg: 1 })]);
  await screen.findAllByRole('image');
  expect(chart('energy')).toContain('Sat, Dec 26: unknown. Sun, Dec 27: 1,801.');
  expect(chart('salt')).toContain('Sat, Dec 26: 5.1. Sun, Dec 27: 0.0.');
});
