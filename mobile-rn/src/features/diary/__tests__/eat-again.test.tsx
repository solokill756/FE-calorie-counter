import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import { Alert } from 'react-native';
import SearchFood from '../../../app/food/search';
import { ApiError } from '../../../lib/api-client';
import { resetLanguageForTests, type LabelLanguage } from '../../labels/language';
import { createDiaryApi } from '../api';
import { forgetRequests, runningRequests, sentRequests } from '../request-ids';
import { todayCopy } from '../today-copy';

const mockRequest = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: ({ options }: { options: { headerTitle?: () => unknown } }) => options.headerTitle?.() ?? null },
  useLocalSearchParams: () => ({ date: '2026-12-26', meal: 'breakfast' }),
}));
let mockProfile: object;
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: mockProfile }) }));

type Log = Record<string, unknown> & { id: number };
const rice: Log = {
  id: 40, foodId: 7, foodName: 'Cơm nắm', calories: 180, sodiumMg: 400, numberOfServings: 1.5, servingSize: 100, unit: 'g',
};
const tea: Log = { id: 39, foodId: null, foodName: 'Trà', calories: 90, sodiumMg: 0, numberOfServings: 1, servingSize: null };

let logs: Log[];
/** Breakfast of the day on screen, and whether that day can be read. */
let eaten: Log[];
let dayFails: boolean;
let answerCopy: () => Promise<unknown>;
let client: QueryClient;

const copies = () => mockRequest.mock.calls.filter(([path]) => path === 'api/LogFood/copy').map(([, options]) => options.body);
const again = (name = 'Cơm nắm') => screen.findByRole('button', { name: new RegExp(`^Ăn lại ${name}`) });
const ready = () => waitFor(() => expect(screen.getByRole('button', { name: /^Ăn lại Cơm nắm/ })).toBeEnabled());
const lostReply = () => new TypeError('Network request failed');

async function open(language: LabelLanguage = 'vi') {
  await AsyncStorage.setItem('label-language', language);
  client = new QueryClient({ defaultOptions: {
    queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity },
  } });
  render(<QueryClientProvider client={client}><SearchFood /></QueryClientProvider>);
}

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 27, 12) });
  jest.clearAllMocks();
  let made = 0;
  jest.mocked(randomUUID).mockImplementation(() => `request-${made += 1}`);
  await AsyncStorage.clear();
  resetLanguageForTests();
  logs = [rice, tea];
  eaten = [];
  dayFails = false;
  mockProfile = { id: 1 };
  forgetRequests();
  answerCopy = async () => ({ ids: [50] });
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string, options?: { query?: { page: number; pageSize: number } }) => {
    if (path === 'api/LogFood/copy') return answerCopy();
    if (path === 'api/LogFood') {
      const { page, pageSize } = options!.query!;
      return { items: logs.slice((page - 1) * pageSize, page * pageSize), total: logs.length };
    }
    if (path === 'api/Food') return { items: [] };
    if (path.startsWith('api/Diary/') && dayFails) throw lostReply();
    return { totalCalories: 0, mealGroups: [{ mealType: 'breakfast', logs: eaten }] };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('lists at most 20 different foods of the last 30 days, the newest first, quick entries too', async () => {
  const filler = Array.from({ length: 130 }, (_, index) => ({ ...rice, id: 300 - index, foodName: 'Cơm nắm' }));
  const others = Array.from({ length: 25 }, (_, index) => ({ ...rice, id: 100 - index, foodId: 100 + index, foodName: `Món ${index}` }));
  const request = jest.fn(async (_path: string, options: { query: { page: number; pageSize: number } }) => {
    const all = [...filler, tea, { ...tea, id: 38, foodName: 'trà ' }, ...others];
    const { page, pageSize } = options.query;
    return { items: all.slice((page - 1) * pageSize, page * pageSize), total: all.length };
  });
  const entries = await createDiaryApi({ request } as never).recentEntries('2026-12-27');
  expect(request).toHaveBeenCalledWith('api/LogFood', { query: {
    startDate: '2026-11-27', endDate: '2026-12-27', page: 1, pageSize: 100, includeQuickAdd: true,
  } });
  expect(request).toHaveBeenCalledTimes(2);
  expect(entries).toHaveLength(20);
  expect(entries.slice(0, 3)).toEqual([
    expect.objectContaining({ id: 300, name: 'Cơm nắm', calories: 180, saltG: 1, amount: { servings: 1.5, size: 100, unit: 'g' } }),
    expect.objectContaining({ id: 39, name: 'Trà', calories: 90, saltG: undefined, amount: { servings: 1, size: undefined, unit: undefined } }),
    expect.objectContaining({ id: 100, name: 'Món 0' }),
  ]);
});

test('keeps unnamed quick entries with different energy apart', async () => {
  const request = async () => ({ total: 3, items: [
    { ...tea, id: 3, foodName: 'Quick add' }, { ...tea, id: 2, foodName: 'Quick add', calories: 500 },
    { ...tea, id: 1, foodName: 'Quick add' },
  ] });
  const entries = await createDiaryApi({ request } as never).recentEntries('2026-12-27');
  expect(entries.map(({ id }) => id)).toEqual([3, 2]);
});

test('logs with one tap to the day and meal chosen, once for a double tap', async () => {
  let finish!: () => void;
  answerCopy = () => new Promise<void>((resolve) => { finish = resolve; });
  await open();
  expect(await screen.findByText('180 kcal · Muối 1,0 g · 1,5 × 100 g')).toBeOnTheScreen();
  expect(screen.getByText('90 kcal · Muối — · 1 phần')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Chọn bữa: Bữa sáng' }));
  fireEvent.press(screen.getByRole('button', { name: 'Bữa trưa' }));
  client.setQueryData(['advice', 1], 'old');
  fireEvent.press(await again());
  fireEvent.press(await again());
  await waitFor(() => expect(copies()).toHaveLength(1));
  expect(copies()).toEqual([{ ids: [40], loggedOn: '2026-12-26', meal: 'lunch', requestId: 'request-1' }]);
  await act(async () => { finish(); });
  expect(await screen.findByText('Đã thêm Cơm nắm vào bữa trưa (T7 26/12).')).toBeOnTheScreen();
  expect(copies()).toHaveLength(1);
  expect(client.getQueryState(['advice', 1])?.isInvalidated).toBe(true);
});

const unsure = 'Mất kết nối, chưa rõ đã thêm Cơm nắm vào bữa sáng (T7 26/12) hay chưa. Thử lại cũng chỉ thêm một lần.';
const failed = 'Chưa thêm được Cơm nắm vào bữa sáng (T7 26/12). Hãy thử lại.';
const done = 'Đã thêm Cơm nắm vào bữa sáng (T7 26/12).';
const there = 'Cơm nắm đã có trong bữa sáng (T7 26/12) từ lần bấm trước. Hãy thêm lại nếu bạn muốn một phần nữa.';
const requestIds = () => copies().map(({ requestId }) => requestId);
/** The copy reaches the diary and, as its newest entry, the list. */
function arrive() {
  const copy = { ...rice, id: 50 + eaten.length };
  eaten = [...eaten, copy];
  logs = [copy, ...logs];
  return { ids: [copy.id] };
}
async function tap() {
  const count = copies().length;
  await ready();
  fireEvent.press(await again());
  await waitFor(() => expect(copies()).toHaveLength(count + 1));
  await ready();
}

test('settles a lost reply at once, so a second portion on purpose is a second entry', async () => {
  // Eaten before in this meal: that one is not the copy.
  eaten = [rice];
  answerCopy = async () => { arrive(); throw lostReply(); };
  await open();
  await tap();
  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
  await tap();
  expect(requestIds()).toEqual(['request-1', 'request-2']);
  expect(eaten).toHaveLength(3);
});

test('says that it failed when the day does not have it, and keeps the id', async () => {
  eaten = [rice];
  answerCopy = async () => { throw lostReply(); };
  await open();
  await tap();
  expect(await screen.findByText(failed)).toBeOnTheScreen();
  expect(screen.queryByText('Network request failed')).toBeNull();
  answerCopy = async () => arrive();
  await tap();
  expect(await screen.findByText(done)).toBeOnTheScreen();
  await tap();
  expect(requestIds()).toEqual(['request-1', 'request-1', 'request-2']);
});

test('keeps the id of an unknown outcome when the screen is left and opened again', async () => {
  answerCopy = async () => { arrive(); dayFails = true; throw lostReply(); };
  await open();
  await tap();
  expect(await screen.findByText(unsure)).toBeOnTheScreen();
  screen.unmount();
  dayFails = false;
  answerCopy = async () => ({ ids: [50] });
  await open();
  await tap();
  expect(await screen.findByText(there)).toBeOnTheScreen();
  expect(requestIds()).toEqual(['request-1', 'request-1']);
  await tap();
  expect(requestIds()).toEqual(['request-1', 'request-1', 'request-2']);
});

test('says that the first try arrived when the day shows it, and the next tap is a new portion', async () => {
  answerCopy = async () => { arrive(); dayFails = true; throw lostReply(); };
  await open();
  await tap();
  screen.unmount();
  dayFails = false;
  answerCopy = async () => ({ ids: [50] });
  await open();
  await tap();
  expect(await screen.findByText(there)).toBeOnTheScreen();
  expect(screen.queryByText(done)).toBeNull();
  answerCopy = async () => arrive();
  await tap();
  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(requestIds()).toEqual(['request-1', 'request-1', 'request-2']);
  expect(eaten).toHaveLength(2);
});

test('says so too when only the answer of the server tells that the first try arrived', async () => {
  // The day could not be read before the first try, so the food in it may be older.
  dayFails = true;
  answerCopy = async () => { arrive(); throw lostReply(); };
  await open();
  await tap();
  expect(await screen.findByText(unsure)).toBeOnTheScreen();
  dayFails = false;
  answerCopy = async () => ({ ids: [50] });
  await tap();
  expect(await screen.findByText(there)).toBeOnTheScreen();
  expect(requestIds()).toEqual(['request-1', 'request-1']);
  expect(sentRequests.size).toBe(0);
});

test('drops a request that the server refused', async () => {
  answerCopy = async () => { throw new ApiError(500, 'Internal server error'); };
  await open();
  await tap();
  expect(await screen.findByText(failed)).toBeOnTheScreen();
  expect(sentRequests.size).toBe(0);
  answerCopy = async () => ({ ids: [50] });
  await tap();
  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(requestIds()).toEqual(['request-1', 'request-2']);
});

test('keeps the id when a repeat is refused, because the first try may have arrived', async () => {
  dayFails = true;
  answerCopy = async () => { arrive(); throw new ApiError(504, 'Gateway timeout'); };
  await open();
  await tap();
  dayFails = false;
  answerCopy = async () => { throw new ApiError(500, 'Internal server error'); };
  await tap();
  expect(await screen.findByText(unsure)).toBeOnTheScreen();
  answerCopy = async () => ({ ids: [50] });
  await tap();
  expect(await screen.findByText(there)).toBeOnTheScreen();
  expect(requestIds()).toEqual(['request-1', 'request-1', 'request-1']);
  expect(eaten).toHaveLength(1);
});

/** Holds back every reading of the day until it is called. */
function slowDay() {
  const waiting: (() => void)[] = [];
  const answer = mockRequest.getMockImplementation()!;
  mockRequest.mockImplementation(async (path: string, options?: object) => {
    if (path.startsWith('api/Diary/')) await new Promise<void>((resolve) => { waiting.push(resolve); });
    return answer(path, options);
  });
  return async () => {
    await waitFor(() => expect(waiting.length).toBeGreaterThan(0));
    await act(async () => { waiting.splice(0).forEach((go) => go()); });
  };
}
async function tapOnTwoScreens() {
  await open();
  await ready();
  fireEvent.press(await again());
  await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('api/Diary/2026-12-26', undefined));
  screen.unmount();
  await open();
  await ready();
  fireEvent.press(await again());
}

test('sends one request when the screen is opened again while the first tap still reads the day', async () => {
  const release = slowDay();
  await tapOnTwoScreens();
  await release();
  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(copies()).toHaveLength(1);
  // It is over: the next tap is a new one.
  await ready();
  fireEvent.press(await again());
  await release();
  await waitFor(() => expect(requestIds()).toEqual(['request-1', 'request-2']));
});

test('asks once for both screens, and leaves nothing behind when the answer is no', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  logs = [{ ...rice, sodiumMg: 4000 }];
  const release = slowDay();
  await tapOnTwoScreens();
  await release();
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
  act(() => alert.mock.calls[0][2]![0].onPress!());
  await ready();
  expect(alert).toHaveBeenCalledTimes(1);
  expect(copies()).toHaveLength(0);
  expect([sentRequests.size, runningRequests.size]).toEqual([0, 0]);
  fireEvent.press(await again());
  await release();
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
});

test('does not take the ids of another person', async () => {
  answerCopy = async () => { dayFails = true; throw lostReply(); };
  await open();
  await tap();
  screen.unmount();
  mockProfile = { id: 2 };
  await open();
  await tap();
  expect(requestIds()).toEqual(['request-1', 'request-2']);
});

test('does not call a gateway error a failure when the day does not tell', async () => {
  answerCopy = async () => { dayFails = true; throw new ApiError(504, 'Gateway timeout'); };
  await open();
  await tap();
  expect(await screen.findByText(unsure)).toBeOnTheScreen();
});

test('takes another meal after an error as a new request, and going back as the old one', async () => {
  answerCopy = async () => { throw lostReply(); };
  await open();
  const choose = (from: string, to: string) => {
    fireEvent.press(screen.getByRole('button', { name: `Chọn bữa: ${from}` }));
    fireEvent.press(screen.getByRole('button', { name: to }));
  };
  await tap();
  expect(await screen.findByText('Chưa thêm được Cơm nắm vào bữa sáng (T7 26/12). Hãy thử lại.')).toBeOnTheScreen();
  choose('Bữa sáng', 'Bữa trưa');
  await tap();
  choose('Bữa trưa', 'Bữa sáng');
  await tap();
  expect(copies().map(({ meal, requestId }) => [meal, requestId])).toEqual([
    ['breakfast', 'request-1'], ['lunch', 'request-2'], ['breakfast', 'request-1'],
  ]);
});

test('asks before going over a limit, but not again for a retry', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  logs = [{ ...rice, sodiumMg: 4000 }];
  answerCopy = async () => { throw lostReply(); };
  await open();
  fireEvent.press(await again());
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
  act(() => alert.mock.calls[0][2]![0].onPress!());
  await ready();
  expect(copies()).toHaveLength(0);
  fireEvent.press(await again());
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
  act(() => alert.mock.calls[1][2]![1].onPress!());
  await waitFor(() => expect(copies()).toHaveLength(1));
  await ready();
  fireEvent.press(await again());
  await waitFor(() => expect(copies()).toHaveLength(2));
  expect(alert).toHaveBeenCalledTimes(2);
});

/** From now on the day has this much sodium, whatever is in it. */
function fillDay(totalSodiumMg: number) {
  const answer = mockRequest.getMockImplementation()!;
  mockRequest.mockImplementation(async (path: string, options?: object) => {
    const day = await answer(path, options);
    return path.startsWith('api/Diary/') ? { ...day, totalSodiumMg } : day;
  });
}

test('asks for a retry when the same food came into the full day another way, and the first try never arrived', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  answerCopy = async () => { throw lostReply(); };
  await open();
  await tap();
  expect(alert).not.toHaveBeenCalled();
  // Added on the web meanwhile: it looks like the first try, but this one would be a second entry.
  arrive();
  fillDay(4000);
  answerCopy = async () => arrive();
  fireEvent.press(await again());
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
  expect(copies()).toHaveLength(1);
  await act(async () => alert.mock.calls[0][2]![0].onPress!());
  await ready();
  expect(copies()).toHaveLength(1);
  fireEvent.press(await again());
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
  act(() => alert.mock.calls[1][2]![1].onPress!());
  expect(await screen.findByText(done)).toBeOnTheScreen();
  expect(requestIds()).toEqual(['request-1', 'request-1']);
  expect(eaten).toHaveLength(2);
});

test('asks once for a retry whose first try did arrive, and then says that it is there', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  answerCopy = async () => { arrive(); dayFails = true; throw lostReply(); };
  await open();
  await tap();
  dayFails = false;
  fillDay(4000);
  answerCopy = async () => { dayFails = true; throw lostReply(); };
  fireEvent.press(await again());
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
  act(() => alert.mock.calls[0][2]![1].onPress!());
  await waitFor(() => expect(copies()).toHaveLength(2));
  await ready();
  dayFails = false;
  answerCopy = async () => ({ ids: [50] });
  await tap();
  expect(await screen.findByText(there)).toBeOnTheScreen();
  expect(alert).toHaveBeenCalledTimes(1);
  expect(eaten).toHaveLength(1);
});

test('asks on the next try when the day has filled up since the first one', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  answerCopy = async () => { throw lostReply(); };
  await open();
  await tap();
  expect(alert).not.toHaveBeenCalled();
  const answer = mockRequest.getMockImplementation()!;
  mockRequest.mockImplementation(async (path: string, options?: object) =>
    path.startsWith('api/Diary/') ? { totalSodiumMg: 4000, mealGroups: [] } : answer(path, options));
  fireEvent.press(await again());
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
  expect(copies()).toHaveLength(1);
});

test('still asks on the next try when the day could not be read the first time', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  logs = [{ ...rice, sodiumMg: 4000 }];
  dayFails = true;
  answerCopy = async () => { throw lostReply(); };
  await open();
  await tap();
  expect(alert).not.toHaveBeenCalled();
  dayFails = false;
  fireEvent.press(await again());
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
  expect(copies()).toHaveLength(1);
  act(() => alert.mock.calls[0][2]![1].onPress!());
  await waitFor(() => expect(copies()).toHaveLength(2));
  expect(requestIds()).toEqual(['request-1', 'request-1']);
});

test.each<LabelLanguage>(['vi', 'ja', 'en'])('says in %s when there is nothing or it cannot be loaded', async (language) => {
  const t = todayCopy[language];
  logs = [];
  await open(language);
  expect(await screen.findByText(t.againEmpty)).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: t.again })).toBeOnTheScreen();
  expect(screen.queryByText(/history|date range/i)).toBeNull();
  screen.unmount();
  const answer = mockRequest.getMockImplementation()!;
  mockRequest.mockImplementation(async (path: string, options?: object) => {
    if (path === 'api/LogFood') throw lostReply();
    return answer(path, options);
  });
  await open(language);
  expect(await screen.findByText(t.loadFailed)).toBeOnTheScreen();
  mockRequest.mockImplementation(answer);
  fireEvent.press(screen.getByRole('button', { name: t.retry }));
  expect(await screen.findByText(t.againEmpty)).toBeOnTheScreen();
});
