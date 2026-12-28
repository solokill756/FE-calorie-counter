import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import Progress from '../../../app/(tabs)/progress';
import { localDateKey, nextDate } from '../../../lib/local-date';
import { useSession } from '../../account/session';
import { resetLanguageForTests } from '../../labels/language';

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

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  resetLanguageForTests();
});

it('shows the averages of the logged days as lower bounds, without scores', async () => {
  open([food(-3, 1800), food(-2, 2000), food(-1, 2200), day(0)]);
  expect(await screen.findByText('3 of 7 days logged')).toBeOnTheScreen();
  expect(screen.getByText('At least 2,000 kcal')).toBeOnTheScreen();
  expect(screen.getByText('At least 5.1 g')).toBeOnTheScreen();
  expect(screen.getByText('—')).toBeOnTheScreen();
  expect(screen.getByText('Energy (kcal)')).toBeOnTheScreen();
  expect(screen.getByText('Salt (g)')).toBeOnTheScreen();
  expect(screen.getByText('Weight (kg)')).toBeOnTheScreen();
  expect(screen.queryByText(/adherence|streak|consistency|sodium|water/i)).toBeNull();
});

it('invites the first meal instead of showing zeros', async () => {
  open([day(-1), day(0)]);
  fireEvent.press(await screen.findByRole('button', { name: 'Log your first meal' }));
  expect(router.push).toHaveBeenCalledWith('/add');
  expect(screen.queryByText(/At least/)).toBeNull();
  expect(screen.queryByText(/\b0\b/)).toBeNull();
});

it('writes Vietnamese numbers with Vietnamese separators', async () => {
  await AsyncStorage.setItem('label-language', 'vi');
  open([food(-1, 1800)]);
  expect(await screen.findByText('Ít nhất 1.800 kcal')).toBeOnTheScreen();
  expect(screen.getByText('Ít nhất 5,1 g')).toBeOnTheScreen();
  expect(screen.getByText('1 trên 7 ngày có ghi')).toBeOnTheScreen();
});

it('lists weights that can still be edited', async () => {
  open([]);
  fireEvent.press(await screen.findByRole('tab', { name: 'Weight' }));
  expect(await screen.findByText(`${today} · 70.5 kg`)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Edit entry' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/weight/form', params: { id: '9' } });
});
