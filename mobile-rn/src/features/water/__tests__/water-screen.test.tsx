import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Water from '../../../app/water';
import { resetLanguageForTests } from '../../labels/language';

const mockRequest = jest.fn();
let mockParams: { date?: string };
let mockProfile: object | null;
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: mockProfile }) }));

const writes = () => mockRequest.mock.calls.filter(([, options]) => options?.method);

function show(params: { date?: string } = {}) {
  mockParams = params;
  render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  })}><Water /></QueryClientProvider>);
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 27, 23, 59) });
  mockRequest.mockReset();
  mockProfile = null;
  mockRequest.mockImplementation(async (path: string) =>
    path === 'api/water-log/history' ? [] : { amountMl: 600, targetMl: 2000 });
});

afterEach(() => { jest.useRealTimers(); });

test('shows and changes the day it was opened for', async () => {
  show({ date: '2026-12-26' });
  expect(await screen.findByText('Dec 26, 2026')).toBeOnTheScreen();
  expect(mockRequest).toHaveBeenCalledWith('api/water-log/day/2026-12-26');
  fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  expect(screen.getByText('Add water · Dec 26, 2026')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Custom amount' }));
  fireEvent.changeText(screen.getByLabelText('Water (ml)'), '900');
  fireEvent.press(screen.getByRole('button', { name: "Set the day's total" }));
  await waitFor(() => expect(writes()).toEqual([
    ['api/water-log/day/2026-12-26', { method: 'PUT', body: { amountMl: 900 } }],
  ]));
});

test('saves to the day on which the form was opened, also past midnight', async () => {
  show();
  expect(await screen.findByText('Today')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  jest.setSystemTime(new Date(2026, 11, 28, 0, 1));
  fireEvent.press(screen.getByRole('button', { name: '+250 ml' }));
  await waitFor(() => expect(writes()).toEqual([
    ['api/water-log/add', { method: 'POST', body: { amountMl: 250, date: '2026-12-27' } }],
  ]));
});

test('names the day while its amount cannot be loaded', async () => {
  mockRequest.mockRejectedValue(new Error('No connection'));
  show({ date: '2026-12-26' });
  expect((await screen.findAllByText('No connection')).length).toBeGreaterThan(0);
  expect(screen.getByText('Dec 26, 2026')).toBeOnTheScreen();
});

test('adds once when an amount is tapped twice, and reads the day again after an error', async () => {
  show();
  await screen.findByText('Today');
  fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  const reads = () => mockRequest.mock.calls.filter(([path, options]) => path.includes('/day/') && !options).length;
  const before = reads();
  mockRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (options?.method) throw new Error('No connection');
    return path === 'api/water-log/history' ? [] : { amountMl: 850, targetMl: 2000 };
  });
  const add = screen.getByRole('button', { name: '+250 ml' });
  await act(async () => {
    fireEvent.press(add);
    fireEvent.press(add);
  });
  await waitFor(() => expect(reads()).toBeGreaterThan(before));
  expect(writes()).toHaveLength(1);
  await waitFor(() => expect(screen.getByRole('button', { name: '+250 ml' })).toBeEnabled());
  fireEvent.press(screen.getByRole('button', { name: '+250 ml' }));
  await waitFor(() => expect(writes()).toHaveLength(2));
});

test.each([
  ['+250 ml', 850], ["Set the day's total", 900],
])('closes the form after %s when only the reply was lost', async (name, amountMl) => {
  show();
  await screen.findByText(/^600/);
  mockRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (options?.method) throw new TypeError('Network request failed');
    if (path === 'api/water-log/history') return [];
    return path.startsWith('api/Diary/') ? { waterLog: { amountMl, targetMl: 2000 } } : { amountMl, targetMl: 2000 };
  });
  fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  fireEvent.press(screen.getByRole('button', { name: 'Custom amount' }));
  fireEvent.changeText(screen.getByLabelText('Water (ml)'), '900');
  fireEvent.press(screen.getByRole('button', { name }));
  await waitFor(() => expect(screen.queryByText('Add water')).toBeNull());
  expect(screen.queryByRole('alert')).toBeNull();
});

test.each([
  ['+250 ml', 600, 'Network request failed'],
  ['+250 ml', 1000, 'Not sure whether it was saved. Please check.'],
  ["Set the day's total", 600, 'Network request failed'],
  ["Set the day's total", 1000, 'Not sure whether it was saved. Please check.'],
])('after %s, a lost reply and a total of %s ml says what is known', async (name, amountMl, text) => {
  show();
  await screen.findByText(/^600/);
  mockRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (options?.method) throw new TypeError('Network request failed');
    if (path === 'api/water-log/history') return [];
    return path.startsWith('api/Diary/') ? { waterLog: { amountMl, targetMl: 2000 } } : { amountMl, targetMl: 2000 };
  });
  fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  fireEvent.press(screen.getByRole('button', { name: 'Custom amount' }));
  fireEvent.changeText(screen.getByLabelText('Water (ml)'), '900');
  fireEvent.press(screen.getByRole('button', { name }));
  expect(await screen.findByText(text)).toBeOnTheScreen();
  expect(screen.getByText('Add water')).toBeOnTheScreen();
});

test('gives the form back when neither the save nor the day gets an answer', async () => {
  show();
  await screen.findByText(/^600/);
  jest.useFakeTimers();
  try {
    mockRequest.mockImplementation((_path: string, options?: { method?: string }) =>
      options?.method ? Promise.reject(new TypeError('Network request failed')) : new Promise(() => undefined));
    fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
    fireEvent.press(screen.getByRole('button', { name: '+250 ml' }));
    await act(async () => { await jest.advanceTimersByTimeAsync(11_000); });
    expect(screen.getByText('Not sure whether it was saved. Please check.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '+250 ml' })).toBeEnabled();
  } finally {
    jest.useRealTimers();
  }
});

test('shows no target to someone with a condition', async () => {
  show();
  expect(await screen.findByText('600 / 2000 ml')).toBeOnTheScreen();
  screen.unmount();
  mockProfile = { id: 1, conditionTypes: ['heart_disease'] };
  show();
  expect(await screen.findByText('600 ml')).toBeOnTheScreen();
  expect(screen.queryByText(/2000/)).toBeNull();
});

test.each([
  ['vi', 'Mỗi lần thêm được từ 50 đến 3.000 ml.'],
  ['ja', '1回に追加できるのは50〜3,000 mlです。'],
  ['en', 'You can add 50 to 3,000 ml at a time.'],
])('adds only what the server takes, and says so in %s', async (language, text) => {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  show();
  fireEvent.press(await screen.findByRole('button', { name: 'Log water' }));
  fireEvent.press(screen.getByRole('button', { name: 'Custom amount' }));
  expect(await screen.findByText(text)).toBeOnTheScreen();
  const add = () => screen.getByRole('button', { name: 'Add amount' });
  for (const amount of ['0', '49', '3001', '50.5']) {
    fireEvent.changeText(screen.getByLabelText('Water (ml)'), amount);
    expect(add()).toBeDisabled();
  }
  // The total of the day has other limits.
  fireEvent.changeText(screen.getByLabelText('Water (ml)'), '0');
  expect(screen.getByRole('button', { name: "Set the day's total" })).toBeEnabled();
  for (const amount of ['3000', '50']) {
    fireEvent.changeText(screen.getByLabelText('Water (ml)'), amount);
    expect(add()).toBeEnabled();
  }
  fireEvent.press(add());
  await waitFor(() => expect(writes()).toEqual([
    ['api/water-log/add', { method: 'POST', body: { amountMl: 50, date: '2026-12-27' } }],
  ]));
  await AsyncStorage.clear();
  resetLanguageForTests();
});
