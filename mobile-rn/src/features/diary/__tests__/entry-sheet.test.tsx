import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import { Alert, AppState, KeyboardAvoidingView, Modal } from 'react-native';
import Today from '../../../app/(tabs)/index';
import { colors } from '../../../components/ui';
import { uiCopy } from '../../../components/ui-copy';
import { ApiError, createApiClient } from '../../../lib/api-client';
import { resetLanguageForTests, type LabelLanguage } from '../../labels/language';
import { forgetRequests } from '../request-ids';
import { todayCopy } from '../today-copy';

const mockRequest = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }) }));
jest.mock('../../advice/advice-card', () => ({ AdviceCard: () => null }));
jest.mock('../../meal-suggestion/suggestion-card', () => ({ MealSuggestionCard: () => null }));

type Log = Record<string, unknown> & { id: number };
const rice: Log = {
  id: 5, foodName: 'Cơm nắm', calories: 200, sodiumMg: 500, numberOfServings: 1, servingSize: 100, unit: 'g',
};
const TODAY = '2026-12-27';
const YESTERDAY = '2026-12-26';

/** What the server holds: day → meal → entries. */
let days: Record<string, Record<string, Log[]>>;
let answerSave: (path: string, body: Record<string, unknown>) => Promise<unknown>;
let readsFail: boolean;
/** Of every day. */
let totals: object;
let client: QueryClient;

const lostReply = () => new TypeError('Network request failed');
const writes = () => mockRequest.mock.calls.filter(([, options]) => options?.method);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const query = (name: string) => screen.queryByRole('button', { name });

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
  forgetRequests();
  days = { [TODAY]: { breakfast: [rice] } };
  readsFail = false;
  totals = {};
  answerSave = async () => undefined;
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string, options?: { method?: string; body: Record<string, unknown> }) => {
    if (options?.method) return answerSave(path, options.body);
    if (readsFail) throw lostReply();
    if (path === 'api/dashboard/today') return { calories: {} };
    const date = path.replace('api/Diary/', '');
    const groups = days[date] ?? {};
    return {
      date, targetCalories: 2000, totalCalories: 0, waterLog: { amountMl: 0, targetMl: 2000 }, ...totals,
      mealGroups: ['breakfast', 'lunch', 'dinner', 'snacks'].map((mealType) => ({ mealType, logs: groups[mealType] ?? [] })),
    };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('editing an entry', () => {
  const servings = () => screen.getByLabelText('Số phần');
  const size = () => screen.getByLabelText('Lượng mỗi phần (g)');
  const openRice = async () => {
    await open();
    fireEvent.press(button(/^Cơm nắm, 200 kcal/));
  };

  test('shows the amount, the meal, Save and Remove, and the new energy and salt before saving', async () => {
    await openRice();
    expect(screen.getByRole('header', { name: 'Cơm nắm' })).toBeOnTheScreen();
    expect(servings().props.value).toBe('1');
    expect(size().props.value).toBe('100');
    expect(screen.getByRole('radio', { name: 'Bữa sáng' })).toBeChecked();
    expect(button('Xoá')).toBeEnabled();
    expect(button('Lưu')).toBeDisabled();
    expect(screen.getByLabelText('200 kcal · Muối 1,3 g')).toBeOnTheScreen();
    fireEvent.changeText(servings(), '1,5');
    expect(screen.getByLabelText('300 kcal · Muối 1,9 g')).toBeOnTheScreen();
    fireEvent.changeText(size(), '50');
    expect(screen.getByLabelText('150 kcal · Muối 1,0 g')).toBeOnTheScreen();
  });

  const withLimit = (max: number | null) => {
    const answer = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation(async (path: string, options?: object) => (path === 'api/dashboard/today'
      ? { calories: {}, healthNutrients: { sodium: { current: 0, max } } } : answer(path, options)));
  };

  test('says how much of the salt limit of the day it is, and when it is over that alone', async () => {
    withLimit(2953);
    await openRice();
    expect(await screen.findByText('Bằng 17% mức muối cả ngày')).toBeOnTheScreen();
    expect(screen.getByLabelText('200 kcal · Muối 1,3 g. Bằng 17% mức muối cả ngày')).toBeOnTheScreen();
    expect(screen.getByText('Muối 1,3 g')).toHaveStyle({ color: colors.ink });
    fireEvent.changeText(servings(), '3');
    expect(screen.getByText('Muối 3,8 g')).toHaveStyle({ color: colors.saltText });
    fireEvent.changeText(servings(), '6');
    expect(screen.getByText('Riêng món này đã vượt mức muối cả ngày (7,5 g)')).toBeOnTheScreen();
    fireEvent.changeText(servings(), '');
    expect(screen.queryByText(/mức muối cả ngày/)).toBeNull();
  });

  test.each([
    ['the limit', null, 500], ['the salt', 2953, 0],
  ])('says nothing about the limit when %s is not known', async (_name, max, sodiumMg) => {
    withLimit(max);
    days[TODAY] = { breakfast: [{ ...rice, sodiumMg }] };
    await openRice();
    await act(async () => undefined);
    expect(screen.queryByText(/mức muối cả ngày/)).toBeNull();
    expect(screen.queryByTestId('bar-fill', { includeHiddenElements: true })).toBeNull();
  });

  test('takes half a portion more or less, and never none', async () => {
    await openRice();
    fireEvent.press(button('Thêm nửa phần'));
    expect(servings().props.value).toBe('1,5');
    expect(screen.getByLabelText('300 kcal · Muối 1,9 g')).toBeOnTheScreen();
    fireEvent.press(button('Bớt nửa phần'));
    // As it was: nothing to save.
    expect(button('Lưu')).toBeDisabled();
    fireEvent.press(button('Bớt nửa phần'));
    expect(servings().props.value).toBe('0,5');
    expect(button('Bớt nửa phần')).toBeDisabled();
    fireEvent.changeText(servings(), '999,8');
    expect(button('Thêm nửa phần')).toBeDisabled();
    fireEvent.changeText(servings(), 'abc');
    for (const name of ['Bớt nửa phần', 'Thêm nửa phần']) expect(button(name)).toBeDisabled();
  });

  test('does not show the English unit of a food counted in servings', async () => {
    days[TODAY] = { breakfast: [{ ...rice, servingSize: 1, unit: 'serving' }] };
    await openRice();
    expect(screen.getByLabelText('Lượng mỗi phần').props.value).toBe('1');
    expect(screen.queryByText(/serving/)).toBeNull();
  });

  test('sends 1,5 as 1.5, once for a double tap, and closes', async () => {
    let finish!: () => void;
    answerSave = () => new Promise<void>((resolve) => { finish = resolve; });
    await openRice();
    client.setQueryData(['advice', 1], 'old');
    fireEvent.changeText(servings(), '1,5');
    fireEvent.press(button('Lưu'));
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()).toEqual([['api/LogFood/5', { method: 'PATCH', body: { numberOfServings: 1.5, servingSize: 100 } }]]);
    days[TODAY] = { breakfast: [{ ...rice, calories: 300, numberOfServings: 1.5 }] };
    await act(async () => { finish(); });
    expect(await screen.findByRole('button', { name: /^Cơm nắm, 300 kcal/ })).toBeOnTheScreen();
    expect(screen.queryByLabelText('Số phần')).toBeNull();
    expect(client.getQueryState(['advice', 1])?.isInvalidated).toBe(true);
  });

  test.each(['0', '', 'abc', '-1', '1001', '0,004', '1,2,3'])('cannot save the amount "%s"', async (text) => {
    await openRice();
    fireEvent.changeText(servings(), text);
    expect(button('Lưu')).toBeDisabled();
    expect(screen.getByLabelText('chưa biết kcal · Muối chưa biết')).toBeOnTheScreen();
    fireEvent.changeText(servings(), '2');
    expect(button('Lưu')).toBeEnabled();
    fireEvent.changeText(size(), text === '1001' ? '100001' : text);
    expect(button('Lưu')).toBeDisabled();
  });

  test('moves the entry to another meal', async () => {
    answerSave = async () => { days[TODAY] = { lunch: [rice] }; };
    await openRice();
    fireEvent.press(screen.getByRole('radio', { name: 'Bữa trưa' }));
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(writes()).toEqual([['api/LogFood/5', { method: 'PATCH', body: { meal: 'lunch' } }]]));
    await waitFor(() => expect(query('Đóng')).toBeNull());
    await waitFor(() => expect(client.getQueryData(['diary', TODAY])).toMatchObject({
      mealGroups: [{ logs: [] }, { logs: [rice] }, { logs: [] }, { logs: [] }],
    }));
  });

  test('asks before a raised amount goes over a limit, for what is added only', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    totals = { totalCalories: 1900 };
    await openRice();
    // 1,900 + 300, and 2,300 is the limit: with the whole new amount it would be over.
    fireEvent.changeText(servings(), '2,5');
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(alert).not.toHaveBeenCalled();
    screen.unmount();
    await openRice();
    fireEvent.changeText(servings(), '3,5');
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert.mock.calls[0].slice(0, 2)).toEqual(['Vượt mức trong ngày', 'Năng lượng · 2.400 kcal, mức là 2.300 kcal']);
    await act(async () => { alert.mock.calls[0][2]![0].onPress!(); });
    expect(writes()).toHaveLength(1);
    expect(servings().props.value).toBe('3,5');
    await waitFor(() => expect(button('Lưu')).toBeEnabled());
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    await act(async () => { alert.mock.calls[1][2]![1].onPress!(); });
    await waitFor(() => expect(writes()).toHaveLength(2));
  });

  test('asks nothing for a smaller amount or another meal on a day that is over already', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    totals = { totalCalories: 2500 };
    await openRice();
    fireEvent.changeText(servings(), '0,5');
    fireEvent.press(screen.getByRole('radio', { name: 'Bữa tối' }));
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(alert).not.toHaveBeenCalled();
  });

  test('stays open with what was typed when saving failed', async () => {
    answerSave = async () => { throw new ApiError(500, 'Internal server error'); };
    await openRice();
    fireEvent.changeText(servings(), '1,5');
    fireEvent.press(button('Lưu'));
    expect(await screen.findByText('Chưa lưu được. Hãy thử lại.')).toBeOnTheScreen();
    expect(screen.queryByText('Internal server error')).toBeNull();
    expect(servings().props.value).toBe('1,5');
    await waitFor(() => expect(button('Lưu')).toBeEnabled());
    answerSave = async () => undefined;
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(screen.queryByLabelText('Số phần')).toBeNull());
  });

  test('closes when only the reply was lost', async () => {
    answerSave = async () => {
      days[TODAY] = { breakfast: [{ ...rice, calories: 300, numberOfServings: 1.5 }] };
      throw lostReply();
    };
    await openRice();
    fireEvent.changeText(servings(), '1,5');
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(screen.queryByLabelText('Số phần')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('can be saved again or closed when neither the save nor the day gets an answer', async () => {
    await openRice();
    const answer = mockRequest.getMockImplementation()!;
    mockRequest.mockImplementation((_path: string, options?: { method?: string }) =>
      options?.method ? Promise.reject(lostReply()) : new Promise(() => undefined));
    fireEvent.changeText(servings(), '1,5');
    fireEvent.press(button('Lưu'));
    await act(async () => { await jest.advanceTimersByTimeAsync(11_000); });
    expect(screen.getByText('Chưa rõ đã lưu chưa. Hãy kiểm tra lại.')).toBeOnTheScreen();
    expect(button('Huỷ')).toBeEnabled();
    mockRequest.mockImplementation(answer);
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(screen.queryByLabelText('Số phần')).toBeNull());
  });

  test('can be closed again after a save that never gets an answer', async () => {
    await openRice();
    const store = { read: async () => null, write: async () => undefined, clear: async () => undefined, replace: async () => true };
    const silent = createApiClient('https://example.test', store, () => new Promise(() => undefined));
    mockRequest.mockImplementation(silent.request);
    fireEvent.changeText(servings(), '1,5');
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(button('Huỷ')).toBeDisabled());
    await act(async () => { await jest.advanceTimersByTimeAsync(41_000); });
    expect(screen.getByText('Chưa rõ đã lưu chưa. Hãy kiểm tra lại.')).toBeOnTheScreen();
    fireEvent.press(button('Huỷ'));
    expect(screen.queryByLabelText('Số phần')).toBeNull();
  });

  test('follows a change made elsewhere without touching what is being typed', async () => {
    await openRice();
    fireEvent.changeText(servings(), '2');
    days[TODAY] = { lunch: [{ ...rice, calories: 100, sodiumMg: 250, servingSize: 50 }] };
    await act(async () => { await client.invalidateQueries({ queryKey: ['diary', TODAY] }); });
    await waitFor(() => expect(size().props.value).toBe('50'));
    expect(servings().props.value).toBe('2');
    expect(screen.getByRole('radio', { name: 'Bữa trưa' })).toBeChecked();
    expect(screen.getByLabelText('200 kcal · Muối 1,3 g')).toBeOnTheScreen();
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(writes()[0][1].body).toEqual({ numberOfServings: 2, servingSize: 50 }));
  });

  test('finds a changed amount also when the entry was moved to another meal elsewhere', async () => {
    answerSave = async () => {
      days[TODAY] = { dinner: [{ ...rice, calories: 300, numberOfServings: 1.5 }] };
      throw lostReply();
    };
    await openRice();
    fireEvent.changeText(servings(), '1,5');
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(screen.queryByLabelText('Số phần')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('announces the new figures and names an unnamed quick entry in the current language', async () => {
    days[TODAY] = { breakfast: [{ id: 7, foodName: 'Quick add', calories: 90, numberOfServings: 1, servingSize: null }] };
    await open();
    fireEvent.press(button('Món không tên, 90 kcal, 1 phần'));
    expect(screen.getByRole('header', { name: 'Món không tên' })).toBeOnTheScreen();
    expect(screen.getByLabelText('90 kcal · Muối chưa biết').props.accessibilityLiveRegion).toBe('polite');
  });

  test('says that the entry is gone instead of asking to try again', async () => {
    answerSave = async () => { days[TODAY] = {}; throw new ApiError(404, 'Log entry not found'); };
    await openRice();
    fireEvent.changeText(servings(), '2');
    fireEvent.press(button('Lưu'));
    expect(await screen.findByText('Món này không còn trong nhật ký.')).toBeOnTheScreen();
    expect(button('Lưu')).toBeDisabled();
    fireEvent.press(button('Huỷ'));
    expect(screen.queryByLabelText('Số phần')).toBeNull();
  });

  test('offers no serving size for a quick entry and does not call its salt 0', async () => {
    days[TODAY] = { snacks: [{ id: 6, foodName: 'Trà', calories: 90, sodiumMg: 0, numberOfServings: 1, servingSize: null }] };
    await open();
    fireEvent.press(button('Trà, 90 kcal, 1 phần'));
    expect(screen.queryByLabelText(/Lượng mỗi phần/)).toBeNull();
    expect(screen.getByRole('radio', { name: 'Bữa phụ' })).toBeChecked();
    fireEvent.changeText(servings(), '2');
    expect(screen.getByLabelText('180 kcal · Muối chưa biết')).toBeOnTheScreen();
    expect(screen.getByLabelText('180 kcal · Muối chưa biết')).toBeOnTheScreen();
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(writes()).toEqual([['api/LogFood/6', { method: 'PATCH', body: { numberOfServings: 2 } }]]));
  });

  test('rounds like the server: the amounts first, then the figures', async () => {
    days[TODAY] = { breakfast: [{ ...rice, calories: 100, sodiumMg: null, numberOfServings: 3, servingSize: 33.33 }] };
    await open();
    fireEvent.press(button(/^Cơm nắm, 100 kcal/));
    expect(size().props.value).toBe('33,33');
    // 0.015 is stored as 0.02 servings: 100 * 0.02 / 3 = 0.67.
    fireEvent.changeText(servings(), '0,015');
    expect(screen.getByLabelText('1 kcal · Muối chưa biết')).toBeOnTheScreen();
  });

  test('keeps the day it was opened for past midnight', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    await openRice();
    jest.setSystemTime(new Date(2026, 11, 28, 0, 1));
    act(() => { listen.mock.calls.forEach(([, listener]) => listener('active')); });
    await screen.findByText('Hôm nay · T2 28/12', { includeHiddenElements: true });
    expect(screen.getByText('CN 27/12')).toBeOnTheScreen();
    fireEvent.changeText(servings(), '2');
    mockRequest.mockClear();
    fireEvent.press(button('Lưu'));
    await waitFor(() => expect(writes()).toHaveLength(1));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledWith(`api/Diary/${TODAY}`, undefined));
  });

  test('removes the entry from the sheet, after asking', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await openRice();
    fireEvent.press(button('Xoá'));
    expect(writes()).toHaveLength(0);
    expect(alert.mock.calls[0].slice(0, 2)).toEqual(['Xoá món này?', 'Cơm nắm']);
    act(() => alert.mock.calls[0][2]![1].onPress!());
    expect(screen.queryByLabelText('Số phần')).toBeNull();
    await waitFor(() => expect(writes()).toEqual([['api/LogFood/5', { method: 'DELETE' }]]));
  });

  test.each<[LabelLanguage, string[], string]>([
    ['vi', ['Số phần', 'Lượng mỗi phần (g)'], '1,5'],
    ['ja', ['数量（食分）', '1食分の量（g）'], '1.5'],
    ['en', ['Servings', 'Serving size (g)'], '1.5'],
  ])('is labelled in %s and keeps the screen behind it out of reach', async (language, labels, typed) => {
    const t = todayCopy[language];
    days[TODAY] = { breakfast: [{ ...rice, numberOfServings: 1.5 }] };
    await open(language);
    fireEvent.press(button(/^Cơm nắm, 200 kcal/));
    expect(screen.getByLabelText(labels[0]).props.value).toBe(typed);
    expect(screen.getByLabelText(labels[1]).props.value).toBe('100');
    expect(screen.getByLabelText(t.meal)).toBeOnTheScreen();
    const sheet = screen.UNSAFE_getByType(Modal).findByType(KeyboardAvoidingView);
    expect(sheet.props.accessibilityViewIsModal).toBe(true);
    fireEvent.press(button(t.close));
    expect(screen.queryByLabelText(labels[0])).toBeNull();
  });
});

describe('copying a meal from the day before', () => {
  const copyLunch = 'Bữa trưa: Chép từ hôm qua';
  const noodles: Log[] = [{ ...rice, id: 11, foodName: 'Phở' }, { ...rice, id: 12, foodName: 'Trà' }];
  beforeEach(() => { days[YESTERDAY] = { breakfast: [{ ...rice, id: 10 }], lunch: noodles }; });

  test('is offered only for an empty meal that had food the day before', async () => {
    await open();
    expect(await screen.findByRole('button', { name: copyLunch })).toBeOnTheScreen();
    expect(screen.getAllByText('Chép từ hôm qua')).toHaveLength(1);
  });

  test('copies once for a double tap, to the day and meal on screen', async () => {
    let finish!: () => void;
    answerSave = () => new Promise<void>((resolve) => { finish = resolve; });
    await open();
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    fireEvent.press(button(copyLunch));
    await waitFor(() => expect(button(copyLunch)).toBeDisabled());
    expect(writes()).toEqual([['api/LogFood/copy', { method: 'POST', body: {
      ids: [11, 12], loggedOn: TODAY, meal: 'lunch', requestId: 'request-1',
    } }]]);
    expect(randomUUID).toHaveBeenCalledTimes(1);
    days[TODAY] = { ...days[TODAY], lunch: noodles };
    await act(async () => { finish(); });
    expect(await screen.findByRole('button', { name: /^Phở, 200 kcal/ })).toBeOnTheScreen();
    expect(query(copyLunch)).toBeNull();
  });

  test('tries again with the same id, also after another day was opened, and uses a new one after success', async () => {
    answerSave = async () => { throw lostReply(); };
    await open();
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    expect(await screen.findByText('Chưa chép được. Hãy thử lại.')).toBeOnTheScreen();
    await waitFor(() => expect(button(copyLunch)).toBeEnabled());
    fireEvent.press(button('Ngày trước'));
    await screen.findByRole('button', { name: /^Phở, 200 kcal/ });
    fireEvent.press(button('Ngày sau'));
    answerSave = async () => { days[TODAY] = { ...days[TODAY], lunch: noodles }; };
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    await screen.findByRole('button', { name: /^Phở, 200 kcal/ });
    // Emptied again: this copy is a new one.
    days[TODAY] = { breakfast: [rice] };
    await act(async () => { await client.invalidateQueries({ queryKey: ['diary', TODAY] }); });
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    await waitFor(() => expect(writes()).toHaveLength(3));
    expect(writes().map(([, options]) => options.body.requestId)).toEqual(['request-1', 'request-1', 'request-2']);
  });

  test.each([
    ['the copy was refused', new ApiError(400, 'No'), 'Chưa chép được. Hãy thử lại.'],
    ['the id was used for something else', new ApiError(409, 'Used', 'common.errors.requestIdReused'), uiCopy.vi.reused],
  ])('takes a new id after %s', async (_name, error, sentence) => {
    answerSave = async () => { throw error; };
    await open();
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    expect(await screen.findByText(sentence)).toBeOnTheScreen();
    await waitFor(() => expect(button(copyLunch)).toBeEnabled());
    fireEvent.press(button(copyLunch));
    await waitFor(() => expect(writes().map(([, options]) => options.body.requestId)).toEqual(['request-1', 'request-2']));
  });

  test('copies again when the copy of an unanswered try was removed elsewhere', async () => {
    answerSave = async () => { throw lostReply(); };
    await open();
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    await screen.findByText('Chưa chép được. Hãy thử lại.');
    await waitFor(() => expect(button(copyLunch)).toBeEnabled());
    answerSave = async () => {
      if (writes().length === 2) return { ids: [98, 99] };
      days[TODAY] = { ...days[TODAY], lunch: noodles };
      return { ids: [11, 12] };
    };
    fireEvent.press(button(copyLunch));
    expect(await screen.findByRole('button', { name: /^Phở, 200 kcal/ })).toBeOnTheScreen();
    expect(writes().map(([, options]) => options.body.requestId)).toEqual(['request-1', 'request-1', 'request-2']);
  });

  test('asks once about the limits for the whole meal, and not again for a retry', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    // Each of the two would stay under the limit of 2,300 kcal.
    totals = { totalCalories: 2000 };
    answerSave = async () => { throw lostReply(); };
    await open();
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert.mock.calls[0][1]).toBe('Năng lượng · 2.400 kcal, mức là 2.300 kcal');
    await act(async () => { alert.mock.calls[0][2]![0].onPress!(); });
    await waitFor(() => expect(button(copyLunch)).toBeEnabled());
    expect(writes()).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.press(button(copyLunch));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    await act(async () => { alert.mock.calls[1][2]![1].onPress!(); });
    await screen.findByText('Chưa chép được. Hãy thử lại.');
    await waitFor(() => expect(button(copyLunch)).toBeEnabled());
    fireEvent.press(button(copyLunch));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(alert).toHaveBeenCalledTimes(2);
  });

  test('forgets the id once the diary shows food in the meal', async () => {
    answerSave = async () => { throw lostReply(); };
    await open();
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    await screen.findByText('Chưa chép được. Hãy thử lại.');
    const reload = () => act(async () => { await client.invalidateQueries({ queryKey: ['diary', TODAY] }); });
    days[TODAY] = { breakfast: [rice], lunch: noodles };
    await reload();
    await screen.findByRole('button', { name: /^Phở, 200 kcal/ });
    days[TODAY] = { breakfast: [rice] };
    await reload();
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes().map(([, options]) => options.body.requestId)).toEqual(['request-1', 'request-2']);
  });

  test.each<LabelLanguage>(['vi', 'ja', 'en'])('says in %s that nothing is left to copy', async (language) => {
    const t = todayCopy[language];
    answerSave = async () => { days[YESTERDAY] = {}; throw new ApiError(404, 'Log entry not found'); };
    await open(language);
    fireEvent.press(await screen.findByRole('button', { name: `${t.meals.lunch}: ${t.copyYesterday}` }));
    expect(await screen.findByText(t.copyNothing)).toBeOnTheScreen();
    expect(screen.queryByText(t.copyYesterday)).toBeNull();
  });

  test('shows the copied food without an error when only the reply was lost', async () => {
    answerSave = async () => { days[TODAY] = { ...days[TODAY], lunch: noodles }; throw lostReply(); };
    await open();
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    expect(await screen.findByRole('button', { name: /^Phở, 200 kcal/ })).toBeOnTheScreen();
    await act(async () => undefined);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('does not claim either way when the day cannot be read after a lost reply', async () => {
    answerSave = async () => { readsFail = true; throw lostReply(); };
    await open();
    fireEvent.press(await screen.findByRole('button', { name: copyLunch }));
    expect(await screen.findByText(todayCopy.vi.copyUnknown)).toBeOnTheScreen();
    expect(screen.queryByText('Chưa chép được. Hãy thử lại.')).toBeNull();
  });

  test.each<[LabelLanguage, string, string]>([
    ['vi', 'Chép từ hôm qua', 'Chép từ T7 26/12'],
    ['ja', '昨日からコピー', '12/26(土)からコピー'],
    ['en', 'Copy from yesterday', 'Copy from Sat, Dec 26'],
  ])('names the day before when the day on screen is not today, in %s', async (language, onToday, onOther) => {
    const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    await open(language);
    expect(await screen.findByText(onToday)).toBeOnTheScreen();
    jest.setSystemTime(new Date(2026, 11, 28, 7));
    act(() => { listen.mock.calls.forEach(([, listener]) => listener('active')); });
    fireEvent.press(await screen.findByRole('button', { name: todayCopy[language].previousDay }));
    expect(await screen.findByText(onOther)).toBeOnTheScreen();
    expect(screen.queryByText(onToday)).toBeNull();
    fireEvent.press(screen.getByText(onOther));
    await waitFor(() => expect(writes()[0][1].body).toMatchObject({ loggedOn: TODAY, ids: [11, 12] }));
  });
});
