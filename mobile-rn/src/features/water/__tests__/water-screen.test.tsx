import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import Water from '../../../app/water';
import { ApiError } from '../../../lib/api-client';
import { resetLanguageForTests } from '../../labels/language';
import { waterCopy } from '../water-copy';

const mockRequest = jest.fn();
let mockParams: { date?: string };
let mockProfile: object | null;
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
let mockTitle: string | undefined;
jest.mock('expo-router', () => ({
  Stack: { Screen: ({ options }: { options: { title?: string } }) => { mockTitle = options.title; return null; } },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: mockProfile }) }));

const writes = () => mockRequest.mock.calls.filter(([, options]) => options?.method);

function show(params: { date?: string } = {}) {
  mockParams = params;
  render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  })}><Water /></QueryClientProvider>);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  resetLanguageForTests();
  jest.useFakeTimers({ now: new Date(2026, 11, 27, 23, 59) });
  mockRequest.mockReset();
  mockProfile = null;
  let made = 0;
  jest.mocked(randomUUID).mockImplementation(() => `request-${made += 1}`);
  mockRequest.mockImplementation(async (path: string) =>
    path === 'api/water-log/history' ? [] : { amountMl: 600, targetMl: 2000 });
});

afterEach(() => { jest.useRealTimers(); });

test('shows and changes the day it was opened for', async () => {
  show({ date: '2026-12-26' });
  expect(await screen.findByText('Sat, Dec 26')).toBeOnTheScreen();
  expect(mockRequest).toHaveBeenCalledWith('api/water-log/day/2026-12-26');
  fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  expect(screen.getByText('Add water · Sat, Dec 26')).toBeOnTheScreen();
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
    ['api/water-log/add', { method: 'POST', body: { amountMl: 250, date: '2026-12-27', requestId: 'request-1' } }],
  ]));
});

test('names the day while its amount cannot be loaded', async () => {
  mockRequest.mockRejectedValue(new Error('No connection'));
  show({ date: '2026-12-26' });
  expect((await screen.findAllByText('Could not load the latest figures.')).length).toBeGreaterThan(0);
  expect(screen.getByText('Sat, Dec 26')).toBeOnTheScreen();
});

test('adds once when an amount is tapped twice, and reads the day again after an error', async () => {
  show();
  await screen.findByText('Today');
  fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  const reads = () => mockRequest.mock.calls.filter(([path, options]) => path.includes('/day/') && !options).length;
  const before = reads();
  mockRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (options?.method) throw new Error('No connection');
    return path === 'api/water-log/history' ? [] : { amountMl: 700, targetMl: 2000, waterLog: { amountMl: 700 } };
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
  ['+250 ml', 600, 'Could not save. Please try again.'],
  ['+250 ml', 1000, 'Not sure whether it was saved. Please check.'],
  ["Set the day's total", 600, 'Could not save. Please try again.'],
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
  expect(await screen.findByText('600 / 2,000 ml')).toBeOnTheScreen();
  screen.unmount();
  mockProfile = { id: 1, conditionTypes: ['heart_disease'] };
  show();
  expect(await screen.findByText('600 ml')).toBeOnTheScreen();
  expect(screen.queryByText(/2,000/)).toBeNull();
});

test.each([
  ['vi', 'Mỗi lần thêm được từ 50 đến 3.000 ml.'],
  ['ja', '1回に追加できるのは50〜3,000 mlです。'],
  ['en', 'You can add 50 to 3,000 ml at a time.'],
])('adds only what the server takes, and says so in %s', async (language, text) => {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const t = waterCopy[language as 'vi' | 'ja' | 'en'];
  show();
  fireEvent.press(await screen.findByRole('button', { name: t.log }));
  fireEvent.press(screen.getByRole('button', { name: t.custom }));
  expect(await screen.findByText(text)).toBeOnTheScreen();
  const add = () => screen.getByRole('button', { name: t.addAmount });
  for (const amount of ['0', '49', '3001', '50.5']) {
    fireEvent.changeText(screen.getByLabelText(t.field), amount);
    expect(add()).toBeDisabled();
  }
  // The total of the day has other limits.
  fireEvent.changeText(screen.getByLabelText(t.field), '0');
  expect(screen.getByRole('button', { name: t.setTotal })).toBeEnabled();
  for (const amount of ['3000', '50']) {
    fireEvent.changeText(screen.getByLabelText(t.field), amount);
    expect(add()).toBeEnabled();
  }
  fireEvent.press(add());
  await waitFor(() => expect(writes()).toEqual([
    ['api/water-log/add', { method: 'POST', body: { amountMl: 50, date: '2026-12-27', requestId: 'request-1' } }],
  ]));
  await AsyncStorage.clear();
  resetLanguageForTests();
});

test.each([
  ['vi', 'Lịch sử nước', 'Hôm nay', '14 ngày qua', 'T7 26/12', '1.500 ml', 'Ghi nước', 'Thêm nước', 'Lượng khác',
    'Nước (ml)', 'Cộng thêm', 'Đặt làm tổng của ngày', 'Đóng'],
  ['ja', '水分の履歴', '今日', '過去14日間', '12/26(土)', '1,500 ml', '水分を記録', '水を追加', '量を入力',
    '水の量 (ml)', 'この量を追加', 'この日の合計にする', '閉じる'],
])('is fully in %s', async (language, title, today, history, past, amount, log, add, custom, field, addAmount, set, close) => {
  await AsyncStorage.setItem('label-language', language);
  mockRequest.mockImplementation(async (path: string) =>
    path === 'api/water-log/history' ? [{ date: '2026-12-26', amountMl: 1500 }] : { amountMl: 600, targetMl: 2000 });
  show();
  expect(await screen.findByText(today)).toBeOnTheScreen();
  expect(mockTitle).toBe(title);
  expect(screen.getByText(history)).toBeOnTheScreen();
  expect(await screen.findByText(past)).toBeOnTheScreen();
  expect(screen.getByText(amount)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: log }));
  expect(screen.getByText(add)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: close })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: custom }));
  expect(screen.getByLabelText(field)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: addAmount })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: set })).toBeOnTheScreen();
});

test('says in the chosen language that saving failed, not what the server answered', async () => {
  await AsyncStorage.setItem('label-language', 'ja');
  mockRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (options?.method) throw new ApiError(400, 'amountMl must not be less than 50');
    return path === 'api/water-log/history' ? [] : { amountMl: 600, targetMl: 2000 };
  });
  show();
  fireEvent.press(await screen.findByRole('button', { name: '水分を記録' }));
  fireEvent.press(screen.getByRole('button', { name: '+250 ml' }));
  expect(await screen.findByText('保存できませんでした。もう一度お試しください。')).toBeOnTheScreen();
  expect(screen.queryByText(/amountMl/)).toBeNull();
});

describe('adding again after an unknown outcome', () => {
  const ids = () => writes().map(([, options]) => options.body.requestId);
  const unsure = 'Not sure whether it was saved. Please check.';
  const counted = 'The water from your earlier tap has been counted once. Tap again to add more.';
  let total: number;
  let readable: boolean;
  let stored: unknown[];
  /** Whether a save reaches the server, and whether its answer comes back. */
  let network: 'up' | 'no answer' | 'down';

  async function open() {
    total = 600;
    readable = true;
    stored = [];
    network = 'up';
    mockRequest.mockImplementation(async (path: string, options?: { method?: string; body: { amountMl: number; requestId?: string } }) => {
      if (options?.method) {
        const { amountMl, requestId } = options.body;
        if (network !== 'down' && !stored.includes(requestId)) {
          stored.push(requestId);
          total += amountMl;
        }
        if (network === 'up') return { success: true };
        readable = false;
        throw new TypeError('Network request failed');
      }
      if (!readable) throw new TypeError('Network request failed');
      return path === 'api/water-log/history' ? [] : { amountMl: total, targetMl: 2000, waterLog: { amountMl: total } };
    });
    show();
    await screen.findByText(/^600/);
    fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  }
  async function add(name = '+250 ml') {
    await act(async () => { fireEvent.press(screen.getByRole('button', { name })); });
    // It ends with the form closed, or open with a sentence.
    await waitFor(() => expect(screen.queryAllByRole('button', { name, disabled: true })).toHaveLength(0));
  }
  async function lose(how: 'no answer' | 'down') {
    network = how;
    await add();
    await screen.findByText(unsure);
    network = 'up';
    readable = true;
  }
  const reload = async () => {
    fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]);
    await screen.findByText(new RegExp(`^${total.toLocaleString('en')}`));
  };
  const sheetOpen = () => screen.queryByRole('button', { name: '+250 ml' }) !== null;

  test('is added by the same request when the first try never arrived', async () => {
    await open();
    await lose('down');
    await add();
    expect(ids()).toEqual(['request-1', 'request-1']);
    expect(total).toBe(850);
    expect(sheetOpen()).toBe(false);
  });

  test('is counted once when the first try had arrived, and says so; the next tap is another glass', async () => {
    await open();
    await lose('no answer');
    await add();
    expect(await screen.findByText(counted)).toBeOnTheScreen();
    expect(total).toBe(850);
    await add();
    expect(ids()).toEqual(['request-1', 'request-1', 'request-2']);
    expect(total).toBe(1100);
    expect(sheetOpen()).toBe(false);
  });

  test('says so too when the total was changed elsewhere meanwhile, or set to less', async () => {
    for (const other of [1300, 300]) {
      await open();
      await lose('no answer');
      total = other;
      await reload();
      expect(screen.getByText(unsure)).toBeOnTheScreen();
      await add();
      expect(await screen.findByText(counted)).toBeOnTheScreen();
      await add();
      expect(total).toBe(other + 250);
      screen.unmount();
    }
  });

  test('says that it was counted once the total on screen has it, and then the next tap is another glass', async () => {
    await open();
    await lose('no answer');
    await reload();
    expect(screen.getByText(counted)).toBeOnTheScreen();
    expect(screen.queryByText(unsure)).toBeNull();
    await add();
    expect(ids()).toEqual(['request-1', 'request-2']);
    expect(total).toBe(1100);
  });

  test('stays unsure while the day cannot be read', async () => {
    await open();
    await lose('no answer');
    readable = false;
    await add();
    expect(await screen.findByText(unsure)).toBeOnTheScreen();
    expect(writes()).toHaveLength(1);
  });

  test('another amount is a new request', async () => {
    await open();
    await lose('down');
    await add('+500 ml');
    expect(ids()).toEqual(['request-1', 'request-2']);
  });
});
