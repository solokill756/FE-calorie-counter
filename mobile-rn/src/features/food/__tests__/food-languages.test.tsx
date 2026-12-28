import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import { Alert } from 'react-native';
import Add from '../../../app/add';
import MyFood from '../../../app/food/my';
import QuickFood from '../../../app/food/quick';
import SearchFood from '../../../app/food/search';
import SavedMeals from '../../../app/meals';
import { ApiError } from '../../../lib/api-client';
import { amountText, todayCopy } from '../../diary/today-copy';
import { resetLanguageForTests, type LabelLanguage } from '../../labels/language';
import { foodCopy, foodNumber, sizeText, withUnit } from '../food-copy';
import { parseNutrientFilterDraft, toNutrientFilterDraft } from '../nutrient-filters';

type Options = { method?: string; body?: Record<string, unknown>; query?: Record<string, unknown> };
type Header = { title?: string; headerTitle?: () => ReactNode; headerLeft?: () => ReactNode; headerRight?: () => ReactNode };
const mockRequest = jest.fn();
const mockTitle = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../../lib/features', () => ({ features: { cooking: true, exercise: true, nutrientFilters: true } }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  Stack: { Screen: ({ options }: { options: Header }) => {
    mockTitle(options.title);
    return <>{options.headerTitle?.()}{options.headerLeft?.()}{options.headerRight?.()}</>;
  } },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: null }) }));

// Names from the server are not translated: digits, so that every Latin word left over is one of the app.
const rice = { id: 1, description: '101', brandName: '202', calories: 150.5, servingSize: 1, servingUnit: 'serving',
  servingsPerContainer: 1, proteinG: 2.5, totalFatG: 1, totalCarbohydratesG: 30, sodiumMg: 435, vitaminAUg: 3 };
const plain = { id: 2, description: '303', servingSize: 100, servingUnit: 'g' };
const saved = { id: 1, name: '404', items: [{ id: 9, foodId: 1, quantity: 1.5, unit: 'serving', food: rice }], nutritionSummary: { calories: 230 } };
let client: QueryClient;

function serve(before?: (path: string, options?: Options) => unknown) {
  mockRequest.mockImplementation(async (path: string, options?: Options) => {
    const answer = before?.(path, options);
    if (answer !== undefined) return answer;
    if (path === 'api/Food') return options?.method ? { ...rice, ...options.body } : { items: [rice, plain], total: 2 };
    if (path === 'api/Meal') return options?.method ? { ...saved, ...options.body } : { items: [saved], total: 1 };
    if (path.startsWith('api/Food/')) return rice;
    if (path.startsWith('api/Meal/')) return saved;
    if (path.startsWith('api/Diary/')) return { totalCalories: 0 };
    return { items: [] };
  });
}

async function show(language: LabelLanguage, element: ReactElement, params: Record<string, string> = {}) {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  jest.mocked(useLocalSearchParams).mockReturnValue({ date: '2026-11-21', meal: 'lunch', ...params });
  render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

/** What can be read or heard on the screen, the title in the header included. */
function words() {
  const texts: string[] = [mockTitle.mock.lastCall?.[0] ?? ''];
  const add = (value: unknown) => { if (typeof value === 'string') texts.push(value); };
  const nodes: { type: unknown; props: Record<string, any>; children: unknown[] }[] = screen.UNSAFE_root.findAll(() => true);
  nodes.filter(({ type }) => typeof type === 'string').forEach(({ props, children }) => {
    add(props.accessibilityLabel);
    add(props.accessibilityValue?.text);
    add(props.placeholder);
    add(props.value);
    children.forEach(add);
  });
  return texts;
}

// "Loading" and "Try again" belong to the shared components, which are translated on their own.
const kept = /kcal|\bLoading\b|\bTry again\b|\bAI\b|\b(?:mg|ml|mcg|g|DFE|A|C|D|E|K|B6|B12)\b/g;
const leftOver: Record<'vi' | 'ja', RegExp> = {
  vi: /\b(?:food|meals?|add|save|serving|search|select|create|copy|edit|delete|close|name|optional|salt|sodium|protein|fat|carbs?|energy|unknown|quantity|filters?|breakfast|lunch|dinner|snacks?|log|water|weight|load|more|photo|details|brand)\b/i,
  ja: /[A-Za-z]/,
};
function expectNoEnglish(language: 'vi' | 'ja') {
  expect(words().map((text) => text.replace(kept, '')).filter((text) => leftOver[language].test(text))).toEqual([]);
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const posts = () => mockRequest.mock.calls.filter(([, options]) => options?.method === 'POST');

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } } });
  serve();
});
afterEach(() => jest.restoreAllMocks());

describe.each(['vi', 'ja'] as const)('in %s nothing stays English', (language) => {
  const t = foodCopy[language];
  const today = todayCopy[language];

  test('on the add sheet', async () => {
    await show(language, <Add />);
    expect(screen.getByRole('button', { name: t.addSheet.food })).toBeOnTheScreen();
    expectNoEnglish(language);
  });

  test('in food search, the portion screen and the filters', async () => {
    await show(language, <SearchFood />);
    expect(await screen.findByRole('button', { name: '101' })).toBeOnTheScreen();
    expectNoEnglish(language);
    fireEvent.press(screen.getByRole('radio', { name: today.meals.dinner }));
    press(t.filters.title);
    press(today.salt);
    fireEvent.changeText(screen.getByLabelText(t.filters.min(today.salt, 'g')), '-');
    expectNoEnglish(language);
    press(today.close);
    press('101');
    // The first one is on the page behind the sheet.
    expect(screen.getAllByRole('radio', { name: today.meals.dinner }).at(-1)).toBeChecked();
    expectNoEnglish(language);
    expect(screen.getByText('1.1 g'.replace('.', language === 'vi' ? ',' : '.'))).toBeOnTheScreen();
  });

  test('when the foods cannot be loaded or are not there', async () => {
    serve((path) => { if (path === 'api/Food' || path === 'api/Meal') throw new ApiError(500, 'Internal server error'); });
    await show(language, <SearchFood />);
    expect(await screen.findByText(t.search.loadFailed)).toBeOnTheScreen();
    expectNoEnglish(language);
    fireEvent.press(screen.getByRole('button', { name: t.search.mine }));
    expect(await screen.findByText(t.mine.foodsFailed)).toBeOnTheScreen();
    expect(await screen.findByText(t.mine.mealsFailed)).toBeOnTheScreen();
    expectNoEnglish(language);
  });

  test('in the list of own foods and meals', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await show(language, <SearchFood />);
    fireEvent.press(screen.getByRole('button', { name: t.search.mine }));
    expect(await screen.findByRole('button', { name: t.mine.kinds.food.edit('101, 202') })).toBeOnTheScreen();
    expectNoEnglish(language);
    press(t.mine.kinds.meal.remove('404'));
    expect(alert.mock.calls[0][0]).toBe(t.mine.kinds.meal.removeQuestion);
    expect(alert.mock.calls[0][2]!.map(({ text }) => text)).toEqual([today.cancel, t.mine.remove]);
    press(t.mine.kinds.meal.add('404'));
    expectNoEnglish(language);
  });

  test('in quick add', async () => {
    await show(language, <QuickFood />);
    expect(mockTitle).toHaveBeenLastCalledWith(t.quick.title);
    expect(screen.getByRole('radio', { name: today.meals.lunch })).toBeChecked();
    expectNoEnglish(language);
    screen.unmount();
    await show(language, <QuickFood />, { date: 'x' });
    expect(screen.getByText(t.search.badDay)).toBeOnTheScreen();
    expectNoEnglish(language);
  });

  test('in the form of an own food', async () => {
    await show(language, <MyFood />, { edit: 'new' });
    press(t.food.more);
    fireEvent.changeText(screen.getByLabelText(t.food.perContainer), '0');
    fireEvent.changeText(screen.getByLabelText(withUnit(language, today.protein, 'g')), '-');
    fireEvent.changeText(screen.getByLabelText(withUnit(language, today.fat, 'g')), '3,5');
    expect(screen.getByText(t.food.needsCalories)).toBeOnTheScreen();
    expect(screen.getByText(t.food.notNumbers(today.protein))).toBeOnTheScreen();
    expectNoEnglish(language);
    screen.unmount();
    await show(language, <MyFood />, { edit: '1' });
    fireEvent.changeText(await screen.findByLabelText(withUnit(language, today.protein, 'g')), '');
    expect(screen.getByText(t.food.notRemoved(today.protein))).toBeOnTheScreen();
    expectNoEnglish(language);
  });

  test('in the form of a saved meal', async () => {
    await show(language, <SavedMeals />, { edit: '1' });
    fireEvent.changeText(await screen.findByLabelText(t.meal.find), '1');
    press(t.meal.search);
    expect(await screen.findByRole('button', { name: t.search.add('303') })).toBeOnTheScreen();
    expectNoEnglish(language);
    serve((_, options) => { if (options?.method) throw new ApiError(500, 'Internal server error'); });
    press(t.meal.updateQuantity);
    expect(await screen.findByText(t.meal.changeFailed)).toBeOnTheScreen();
    expectNoEnglish(language);
  });
});

test.each<LabelLanguage>(['vi', 'ja', 'en'])('says in %s which food went into which meal, or did not', async (language) => {
  await show(language, <SearchFood />);
  const t = todayCopy[language];
  const place = `${t.meals.lunch.toLowerCase()} (${t.day(new Date(2026, 10, 21))})`;
  const add = foodCopy[language].search.add('101');
  fireEvent.press(await screen.findByRole('button', { name: add }));
  expect(await screen.findByText(t.added('101', place))).toBeOnTheScreen();
  serve((_, options) => { if (options?.method) throw new ApiError(400, 'foodId is required for regular logs'); });
  press(add);
  expect(await screen.findByText(t.addFailed('101', place))).toBeOnTheScreen();
});

describe('a food that was not saved', () => {
  const t = foodCopy.ja;
  async function save(edit: string, failure: Error) {
    serve((_, options) => { if (options?.method) throw failure; });
    await show('ja', <MyFood />, { edit });
    fireEvent.changeText(await screen.findByLabelText(t.food.name), '505');
    press(t.food.save);
    return (await screen.findByRole('alert')).props.children;
  }
  const lost = new TypeError('Network request failed');

  test('may be there already when the reply for a new one was lost', async () => {
    expect(await save('new', lost)).toBe(t.form.saveUnknown);
  });
  test.each([['the reply was lost', lost], ['a gateway failed', new ApiError(502, 'Bad gateway')]])(
    'is not called unsaved after an edit when %s', async (_, failure) => {
      expect(await save('1', failure)).toBe(todayCopy.ja.saveUnknown);
    });
  test('can simply be saved again when the server failed', async () => {
    expect(await save('1', new ApiError(500, 'Internal server error'))).toBe(todayCopy.ja.saveFailed);
  });
  test('has to be changed when the server refused it', async () => {
    expect(await save('new', new ApiError(400, 'description is too long'))).toBe('保存できませんでした。入力した内容をご確認ください。');
  });
});

test.each([
  ['there is none', new ApiError(404, 'No previous meal found'), foodCopy.vi.mine.nothingToCopy],
  ['the server failed', new ApiError(500, 'Internal server error'), todayCopy.vi.copyFailed],
  ['the reply was lost', new TypeError('Network request failed'), foodCopy.vi.mine.copyUnknown],
])('says why the previous meal was not copied: %s', async (_, failure, text) => {
  serve((path) => { if (path === 'api/Meal/copy-previous') throw failure; });
  await show('vi', <SearchFood />);
  fireEvent.press(screen.getByRole('button', { name: 'Của tôi' }));
  press('Chép bữa đã lưu gần nhất');
  expect(await screen.findByText(text)).toBeOnTheScreen();
  expect(posts()[0][1].body).toEqual({ name: 'Bản sao bữa trưa' });
});

test.each([
  ['the reply was lost', new TypeError('Network request failed'), todayCopy.vi.removeUnknown],
  ['the server failed', new ApiError(500, 'Internal server error'), todayCopy.vi.removeFailed],
])('says what is known about a delete when %s, and reads the list again when it is not', async (_, failure, text) => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await show('vi', <SearchFood />);
  fireEvent.press(screen.getByRole('button', { name: 'Của tôi' }));
  await screen.findByRole('button', { name: 'Xoá bữa ăn: 404' });
  let gone = false;
  serve((path, options) => {
    if (options?.method) { gone = text === todayCopy.vi.removeUnknown; throw failure; }
    return path === 'api/Meal' && gone ? { items: [], total: 0 } : undefined;
  });
  press('Xoá bữa ăn: 404');
  await act(async () => alert.mock.calls[0][2]![1].onPress!());
  expect(await screen.findByText(text)).toBeOnTheScreen();
  await waitFor(() => expect(screen.queryAllByRole('button', { name: 'Xoá bữa ăn: 404' })).toHaveLength(gone ? 0 : 1));
});

test('an own food asks for salt in grams with a comma, and the server gets milligrams of sodium and one word for a serving', async () => {
  await show('vi', <MyFood />, { edit: '1' });
  expect((await screen.findByLabelText('Muối (g)')).props.value).toBe('1,1');
  expect(screen.getByLabelText('Đơn vị').props.value).toBe('phần');
  fireEvent.changeText(screen.getByLabelText('Muối (g)'), '2,54');
  press('Lưu món');
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  const [, options] = mockRequest.mock.calls.find(([, sent]) => sent?.method === 'PUT')!;
  expect(options.body).toMatchObject({ servingUnit: 'serving', sodiumMg: 1000, calories: 150.5 });
  expect(options.body).not.toHaveProperty('proteinG');
});

test('writes a serving in the language of the app and leaves other units alone', () => {
  expect((['vi', 'ja', 'en'] as const).map((language) => sizeText(language, 1.5, 'serving'))).toEqual(['1,5 phần', '1.5食分', '1.5 servings']);
  expect(sizeText('vi', 120.345, 'g')).toBe('120,35 g');
  expect(sizeText('ja', undefined, 'g')).toBe('g');
  expect(amountText('ja', { servings: 2, size: 1, unit: 'serving' })).toBe('2食分');
  expect(amountText('vi', { servings: 1.5, size: 1, unit: 'phần' })).toBe('1,5 phần');
  expect(amountText('ja', { servings: 2, size: 1.5, unit: 'serving' })).toBe('2 × 1.5食分');
  expect(amountText('ja', { servings: 2, size: 1, unit: 'g' })).toBe('2 × 1 g');
});

test('groups thousands like the diary, and puts units in the brackets of the language', () => {
  expect((['vi', 'ja', 'en'] as const).map((language) => foodNumber(language, 1200.456))).toEqual(['1.200,46', '1,200.46', '1,200.46']);
  expect(withUnit('ja', '食塩相当量', 'g')).toBe('食塩相当量（g）');
  expect(withUnit('vi', 'Muối', 'g')).toBe('Muối (g)');
});

test('leaves a typed unit as it is while typing, and saves any word for a serving as one', async () => {
  await show('vi', <MyFood />, { edit: '1' });
  fireEvent.changeText(await screen.findByLabelText('Đơn vị'), 'serving');
  expect(screen.getByLabelText('Đơn vị').props.value).toBe('serving');
  fireEvent.changeText(screen.getByLabelText('Đơn vị'), 'Phần');
  press('Lưu món');
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  expect(mockRequest.mock.calls.find(([, sent]) => sent?.method === 'PUT')![1].body.servingUnit).toBe('serving');
});

test('filters by grams of salt and sends milligrams of sodium', () => {
  const { filters } = parseNutrientFilterDraft('vi', { sodiumMg: { min: '0,5', max: '1.15' } });
  expect(filters).toEqual({ sodiumMg: { min: 197, max: 453 } });
  expect(toNutrientFilterDraft('vi', filters)).toEqual({ sodiumMg: { min: '0,5', max: '1,15' } });
  expect(parseNutrientFilterDraft('vi', { sodiumMg: { min: '2', max: '1' } }).error).toBe(foodCopy.vi.filters.minAboveMax('Muối'));
});
