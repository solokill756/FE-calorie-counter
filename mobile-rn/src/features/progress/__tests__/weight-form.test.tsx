import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import WeightEditor from '../../../app/weight/form';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { localDateKey } from '../../../lib/local-date';
import { weekCopy } from '../week-copy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { todayCopy } from '../../diary/today-copy';
import { resetLanguageForTests, useLabelLanguage } from '../../labels/language';
import { ApiError } from '../../../lib/api-client';
import { CameraAccessError, pickImage, uploadImage } from '../../../lib/media-upload';

const mockRequest = jest.fn();
let mockParams: { id?: string; date?: string } = {};
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../../lib/media-upload', () => ({
  ...jest.requireActual('../../../lib/media-upload'), pickImage: jest.fn(), uploadImage: jest.fn(),
}));
let mockTitle: string | undefined;
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  Stack: { Screen: ({ options }: { options: { title?: string; headerRight?: () => React.ReactNode } }) => {
    mockTitle = options.title;
    return options.headerRight?.() ?? null;
  } },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: mockProfile, restore: jest.fn() }),
}));

const today = localDateKey(new Date());
const writes = () => mockRequest.mock.calls.filter(([, options]) => options?.method);
let sameDay: object[] = [];
/** The latest weight, whatever day it is of. */
let latest: object[] = [];
let mockProfile: object;

function show(id?: string, date?: string) {
  mockParams = { id, date };
  const client = new QueryClient({ defaultOptions: {
    queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity },
  } });
  render(
    <QueryClientProvider client={client}>
      <WeightEditor />
    </QueryClientProvider>,
  );
  return client;
}

const old = { id: 7, weightKg: 61.5, recordedAt: '2026-11-02T03:04:05.000Z', photoUrl: 'https://x.test/a.jpg' };

/** Loaded before the screen opens, as in the app. */
async function speak(language: string) {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const { result, unmount } = renderHook(() => useLabelLanguage());
  await waitFor(() => expect(result.current.ready).toBe(true));
  unmount();
}

beforeEach(async () => {
  await speak('en');
  jest.mocked(uploadImage).mockReset().mockResolvedValue('https://x.test/new.jpg');
  jest.mocked(pickImage).mockReset();
  sameDay = [];
  latest = [];
  mockProfile = { id: 1 };
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string, options?: { method?: string; query?: { startDate?: string } }) => {
    if (options?.method) return {};
    if (path === 'api/Weight/7') return old;
    const items = options?.query?.startDate ? sameDay : latest;
    return { items, total: items.length };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const saveButton = () => screen.getByRole('button', { name: 'Save weight' });

async function save() {
  await waitFor(() => expect(saveButton()).toBeEnabled());
  fireEvent.press(screen.getByRole('button', { name: 'Save weight' }));
  await waitFor(() => expect(writes()).toHaveLength(1));
  return writes()[0];
}

test('asks for one number, dated now, with date and photo behind More', async () => {
  show();
  expect(screen.queryByLabelText('Date (YYYY-MM-DD)')).not.toBeOnTheScreen();
  expect(screen.queryByText('Progress photo')).not.toBeOnTheScreen();
  const before = Date.now();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60,5');
  const [path, options] = await save();
  expect(path).toBe('api/Weight');
  expect(options.body.weightKg).toBe(60.5);
  expect(Math.abs(Date.parse(options.body.recordedAt) - before)).toBeLessThan(5000);
});

test('keeps what was typed when More is closed', async () => {
  show();
  fireEvent.press(screen.getByRole('button', { name: 'More' }));
  fireEvent.changeText(screen.getByLabelText('Date (YYYY-MM-DD)'), '2026-01-05');
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  fireEvent.press(screen.getByRole('button', { name: 'Less' }));
  fireEvent.press(screen.getByRole('button', { name: 'More' }));
  expect(screen.getByLabelText('Date (YYYY-MM-DD)')).toHaveDisplayValue('2026-01-05');
  fireEvent.press(screen.getByRole('button', { name: 'Less' }));
  const [, options] = await save();
  expect(localDateKey(new Date(options.body.recordedAt))).toBe('2026-01-05');
});

test('keeps the date and photo of an edited entry', async () => {
  show('7');
  fireEvent.changeText(await screen.findByLabelText('Weight (kg)'), '60');
  const [path, options] = await save();
  expect(path).toBe('api/Weight/7');
  expect(options.body).toEqual({ weightKg: 60, recordedAt: old.recordedAt, photoUrl: old.photoUrl });
  expect(screen.queryByText(/Saving replaces it/)).not.toBeOnTheScreen();
});

test('says so before replacing the weight already logged that day', async () => {
  sameDay = [{ id: 3, weightKg: 62, recordedAt: new Date().toISOString() }];
  show();
  expect(await screen.findByText(`You already logged 62 kg on ${todayCopy.en.day(new Date())}. Saving replaces it.`)).toBeOnTheScreen();
  expect(mockRequest).toHaveBeenCalledWith('api/Weight', { query: { startDate: today, endDate: today, page: 1, pageSize: 1 } });
});

test('mentions that the photo of that day stays', async () => {
  sameDay = [{ id: 3, weightKg: 62, recordedAt: new Date().toISOString(), photoUrl: old.photoUrl }];
  show();
  expect(await screen.findByText(
    `You already logged 62 kg on ${todayCopy.en.day(new Date())}. Saving replaces it. Its photo is kept unless you add a new one.`,
  )).toBeOnTheScreen();
});

test('saves once when Save is tapped twice', async () => {
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  await waitFor(() => expect(saveButton()).toBeEnabled());
  const button = saveButton();
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(writes()).toHaveLength(1);
});

test('goes back without waiting for a new suggestion', async () => {
  jest.mocked(router.back).mockClear();
  const client = show();
  const queryFn = jest.fn(() => new Promise<never>(() => undefined));
  client.setQueryData(['meal-suggestion', 1], 'Old meal');
  const unsubscribe = new QueryObserver(client, { queryKey: ['meal-suggestion', 1], queryFn, staleTime: Infinity })
    .subscribe(() => {});
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  expect(queryFn).not.toHaveBeenCalled();
  await save();
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(queryFn).toHaveBeenCalledTimes(1);
  unsubscribe();
});

const evening = new Date(2026, 11, 27, 22, 0);
const morning = new Date(2026, 11, 28, 7, 0);

test('dates a new entry at the moment of saving, not when the form opened', async () => {
  jest.useFakeTimers({ now: evening });
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  await waitFor(() => expect(saveButton()).toBeEnabled());
  jest.setSystemTime(morning);
  const [, options] = await save();
  expect(localDateKey(new Date(options.body.recordedAt))).toBe('2026-12-28');
});

test('looks up the new day when the app comes back after midnight', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  jest.useFakeTimers({ now: evening });
  show();
  await waitFor(() => expect(saveButton()).toBeDisabled());
  jest.setSystemTime(morning);
  await act(async () => { listen.mock.calls.forEach(([, handler]) => handler('active')); });
  await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('api/Weight',
    { query: { startDate: '2026-12-28', endDate: '2026-12-28', page: 1, pageSize: 1 } }));
});

test('keeps a date the person typed, even after midnight', async () => {
  jest.useFakeTimers({ now: evening });
  show();
  fireEvent.press(screen.getByRole('button', { name: 'More' }));
  fireEvent.changeText(screen.getByLabelText('Date (YYYY-MM-DD)'), '2026-12-20');
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  jest.setSystemTime(morning);
  const [, options] = await save();
  expect(localDateKey(new Date(options.body.recordedAt))).toBe('2026-12-20');
});

test('keeps Save off while that day is still being checked', async () => {
  mockRequest.mockImplementation(() => new Promise(() => undefined));
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  expect(saveButton()).toBeDisabled();
  expect(screen.getByText('Checking that day…')).toBeOnTheScreen();
});

test('says when that day could not be checked, and still saves', async () => {
  mockRequest.mockImplementation(async (_path: string, options?: { method?: string }) => {
    if (options?.method) return {};
    throw new Error('No connection');
  });
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  expect(await screen.findByText(
    `Could not check whether ${todayCopy.en.day(new Date())} already has a weight. If it does, saving replaces it.`,
  )).toBeOnTheScreen();
  const [path] = await save();
  expect(path).toBe('api/Weight');
});

test('says that both are kept when an edited entry moves to a day that has a weight', async () => {
  jest.useFakeTimers({ now: evening });
  sameDay = [{ id: 3, weightKg: 62, recordedAt: '2026-11-05T03:00:00.000Z' }];
  show('7');
  fireEvent.press(await screen.findByRole('button', { name: 'More' }));
  expect(screen.queryByText(/You already logged/)).not.toBeOnTheScreen();
  fireEvent.changeText(screen.getByLabelText('Date (YYYY-MM-DD)'), '2026-11-05');
  expect(await screen.findByText(
    'You already logged 62 kg on Thu, Nov 5. Moving this entry there keeps both.',
  )).toBeOnTheScreen();
});

test('tells a screen reader whether More is open', () => {
  show();
  expect(screen.getByRole('button', { name: 'More' })).toBeCollapsed();
  fireEvent.press(screen.getByRole('button', { name: 'More' }));
  expect(screen.getByRole('button', { name: 'Less' })).toBeExpanded();
});

test('names another day it was opened for and saves to it', async () => {
  show(undefined, '2026-11-21');
  expect(screen.getByText('Sat, Nov 21')).toBeOnTheScreen();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  const [, options] = await save();
  expect(localDateKey(new Date(options.body.recordedAt))).toBe('2026-11-21');
});

test('does not name today', () => {
  show(undefined, today);
  expect(screen.queryByText(/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d+$/)).toBeNull();
});

test.each(['6,5', '650', '19,9', '400,1', '0', 'abc', '6e1'])('refuses "%s" and names what it takes', async (text) => {
  show();
  // The day is looked up first, so that its answer does not arrive in the middle of the typing.
  await waitFor(() => expect(screen.queryByText('Checking that day…')).toBeNull());
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), text);
  expect(await screen.findByText(weekCopy.en.weightRange)).toBeOnTheScreen();
  await act(async () => undefined);
  expect(saveButton()).toBeDisabled();
});

test('takes 20 to 400 kg, and says nothing while the first digit is typed', async () => {
  show();
  const field = screen.getByLabelText('Weight (kg)');
  expect(screen.queryByText(weekCopy.en.weightRange)).toBeNull();
  fireEvent(field, 'focus');
  fireEvent.changeText(field, '6');
  expect(screen.queryByText(weekCopy.en.weightRange)).toBeNull();
  expect(saveButton()).toBeDisabled();
  fireEvent(field, 'blur');
  expect(screen.getByText(weekCopy.en.weightRange)).toBeOnTheScreen();
  for (const text of ['20', '400', '60,5']) {
    fireEvent.changeText(field, text);
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(screen.queryByText(weekCopy.en.weightRange)).toBeNull();
  }
});

test.each([
  ['vi', 'Ghi cân nặng', 'Cân nặng (kg)', 'Lưu cân nặng', 'Xem thêm', 'Ngày (năm-tháng-ngày)', 'Ảnh vóc dáng',
    'Không bắt buộc', 'Máy ảnh', 'Thư viện ảnh', 'Ngày không hợp lệ. Nhập năm-tháng-ngày, ví dụ 2026-12-28.'],
  ['ja', '体重を記録', '体重 (kg)', '体重を保存', 'もっと見る', '日付 (年-月-日)', '体型の記録写真',
    '任意', 'カメラ', 'アルバム', '正しい日付を「2026-12-28」の形で入力してください。'],
])('is fully in %s', async (language, title, field, saveLabel, more, dateField, photo, optional, camera, library, badDate) => {
  await speak(language);
  show();
  expect(await screen.findByLabelText(field)).toBeOnTheScreen();
  await waitFor(() => expect(mockTitle).toBe(title));
  expect(screen.getByRole('button', { name: saveLabel })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: more }));
  expect(screen.getByText(photo)).toBeOnTheScreen();
  expect(screen.getByText(optional)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: camera })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: library })).toBeOnTheScreen();
  fireEvent.changeText(screen.getByLabelText(dateField), '2026-13-01');
  expect(screen.getByText(badDate)).toBeOnTheScreen();
});

test('shows a stored weight with the decimal comma of Vietnamese, and names the other one the same way', async () => {
  jest.useFakeTimers({ now: evening });
  await speak('vi');
  sameDay = [{ id: 3, weightKg: 62.5, recordedAt: '2026-11-05T03:00:00.000Z', photoUrl: 'https://x.test/b.jpg' }];
  show(undefined, '2026-11-05');
  expect(await screen.findByText(
    'Bạn đã ghi 62,5 kg cho T5 5/11. Nếu lưu, số mới sẽ thay số cũ. Ảnh cũ được giữ nếu bạn không thêm ảnh mới.',
  )).toBeOnTheScreen();
  screen.unmount();
  show('7');
  expect(await screen.findByDisplayValue('61,5')).toBeOnTheScreen();
});

test.each([
  ['camera', new CameraAccessError(), 'アプリにカメラの使用が許可されていません。スマートフォンの設定で許可してください。'],
  ['library', new Error('User rejected permissions'), '写真を開けませんでした。もう一度お試しください。'],
])('says in Japanese why no photo came from the %s', async (source, error, sentence) => {
  await speak('ja');
  jest.mocked(pickImage).mockRejectedValueOnce(error);
  show();
  fireEvent.press(await screen.findByRole('button', { name: 'もっと見る' }));
  fireEvent.press(screen.getByRole('button', { name: source === 'camera' ? 'カメラ' : 'アルバム' }));
  expect(await screen.findByText(sentence)).toBeOnTheScreen();
});

test.each([
  ['the photo did not upload', () => jest.mocked(uploadImage).mockRejectedValueOnce(new Error('storage/unauthorized')),
    'Chưa tải được ảnh lên nên cân nặng cũng chưa được lưu. Hãy thử lại.'],
  ['the server refused', () => mockRequest.mockImplementation(async (_path: string, options?: { method?: string }) => {
    if (options?.method) throw new ApiError(400, 'weightKg must be a number');
    return { items: [], total: 0 };
  }), 'Chưa lưu được. Hãy thử lại.'],
  ['the reply was lost', () => mockRequest.mockImplementation(async (_path: string, options?: { method?: string }) => {
    if (options?.method) throw new TypeError('Network request failed');
    return { items: [], total: 0 };
  }), 'Chưa rõ đã lưu chưa. Hãy kiểm tra lại.'],
])('says in Vietnamese that %s', async (_, arrange, sentence) => {
  await speak('vi');
  arrange();
  jest.mocked(pickImage).mockResolvedValueOnce({ uri: 'file://p.jpg' } as never);
  show();
  fireEvent.changeText(await screen.findByLabelText('Cân nặng (kg)'), '60');
  fireEvent.press(screen.getByRole('button', { name: 'Xem thêm' }));
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Thư viện ảnh' })); });
  const button = screen.getByRole('button', { name: 'Lưu cân nặng' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.press(button);
  expect(await screen.findByText(sentence)).toBeOnTheScreen();
});

test('does not show the server\'s English when the entry cannot be loaded', async () => {
  await speak('ja');
  mockRequest.mockRejectedValue(new ApiError(404, 'Weight log not found'));
  show('7');
  expect(await screen.findByText('最新のデータを読み込めませんでした。')).toBeOnTheScreen();
  expect(screen.queryByText('Weight log not found')).toBeNull();
  expect(mockTitle).toBe('体重を編集');
});

test('shows why saving failed after a photo could not be opened', async () => {
  mockRequest.mockImplementation(async (_path: string, options?: { method?: string }) => {
    if (options?.method) throw new ApiError(400, 'weightKg must be a number');
    return { items: [], total: 0 };
  });
  jest.mocked(pickImage).mockRejectedValueOnce(new CameraAccessError());
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  fireEvent.press(screen.getByRole('button', { name: 'More' }));
  fireEvent.press(screen.getByRole('button', { name: 'Camera' }));
  expect(await screen.findByText('The app may not use the camera. Allow it in the phone settings.')).toBeOnTheScreen();
  await waitFor(() => expect(saveButton()).toBeEnabled());
  fireEvent.press(saveButton());
  expect(await screen.findByText('Could not save. Please try again.')).toBeOnTheScreen();
});

describe('the two tiles', () => {
  beforeEach(() => { latest = [{ id: 3, weightKg: 70.5, recordedAt: new Date().toISOString() }]; });
  const day = () => todayCopy.en.day(new Date());

  test('show the last weight and the goal, with what is left', async () => {
    mockProfile = { id: 1, goalWeightKg: 66, goalType: 'weight_loss' };
    show();
    expect(await screen.findByLabelText(`Last weight, 70.5 kg, ${day()}`)).toBeOnTheScreen();
    expect(screen.getByLabelText('Goal, 66 kg, 4.5 kg to go')).toBeOnTheScreen();
  });

  test.each([
    ['weight_loss', 72, false], ['weight_gain', 72, true], ['muscle_gain', 72, true], ['weight_gain', 70, false],
    ['maintenance', 72, false], ['weight_loss', 70.5, false],
  ])('with %s and a goal of %s kg, there is something left: %s', async (goalType, goalWeightKg, left) => {
    mockProfile = { id: 1, goalWeightKg, goalType };
    show();
    await screen.findByLabelText(/^Last weight/);
    expect(screen.getByLabelText(new RegExp(`^Goal, ${goalWeightKg} kg`))).toBeOnTheScreen();
    expect(screen.queryAllByText(/to go/)).toHaveLength(left ? 1 : 0);
  });

  test.each([
    ['under 18', { age: 16 }], ['at a low weight', { heightCm: 165, currentWeightKg: 49, goalWeightKg: 45 }],
  ])('do not hold up a goal weight that the app refuses %s', async (_, change) => {
    mockProfile = { id: 1, age: 39, currentWeightKg: 70.5, goalWeightKg: 66, goalType: 'weight_loss', ...change };
    show();
    expect(await screen.findByLabelText(/^Last weight/)).toBeOnTheScreen();
    expect(screen.queryByText('Goal')).toBeNull();
    expect(screen.queryByText(/to go/)).toBeNull();
  });

  test('are there only when they are known', async () => {
    latest = [];
    show();
    await waitFor(() => expect(screen.queryByText('Checking that day…')).toBeNull());
    expect(screen.queryByText('Last weight')).toBeNull();
    expect(screen.queryByText('Goal')).toBeNull();
    screen.unmount();
    mockProfile = { id: 1, goalWeightKg: 66, goalType: 'weight_loss' };
    show();
    expect(screen.getByLabelText('Goal, 66 kg')).toBeOnTheScreen();
  });

  test.each([
    ['vi', 'Lần gần nhất, 70,5 kg', 'Mục tiêu, 66 kg, còn 4,5 kg'], ['ja', '前回の体重, 70.5 kg', '目標, 66 kg, あと 4.5 kg'],
  ])('are in %s', async (language, last, goal) => {
    await speak(language);
    mockProfile = { id: 1, goalWeightKg: 66, goalType: 'weight_loss' };
    show();
    expect(await screen.findByLabelText(new RegExp(`^${last}`))).toBeOnTheScreen();
    expect(screen.getByLabelText(goal)).toBeOnTheScreen();
  });
});
