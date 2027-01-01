import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import SearchFood from '../../../app/food/search';
import { colors } from '../../../components/ui';
import { ApiError } from '../../../lib/api-client';
import { resetLanguageForTests, type LabelLanguage } from '../../labels/language';
import { foodCopy } from '../food-copy';

type Options = { method?: string; body: Record<string, unknown> };
const mockRequest = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => 'MaterialIcons');
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: () => ({ date: '2026-12-26', meal: 'lunch' }),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }) }));

const tofu = { id: 1, description: 'Đậu phụ non chiên dày (kinu atsuage) (厚揚げ 絹生揚げ)', calories: 140, sodiumMg: 1476, servingSize: 100, servingUnit: 'g' };
const bread = { id: 2, description: 'Bánh mì', calories: 430, sodiumMg: 984, servingSize: 200, servingUnit: 'g' };
const noodles = { id: 9, foodId: 5, foodName: 'Mì ly', calories: 351, sodiumMg: 1929, numberOfServings: 1, servingSize: 78, unit: 'g' };
/** 7.5 g of salt. */
let maxSodium: number | null;
let extra: object[];
let answerSave: () => Promise<unknown>;

beforeEach(async () => {
  await AsyncStorage.clear();
  maxSodium = 2953;
  extra = [];
  answerSave = async () => ({ id: 50, ids: [50] });
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string, options?: Options) => {
    if (options?.method) return answerSave();
    if (path === 'api/dashboard/today') return { healthNutrients: { sodium: { current: 0, max: maxSodium } } };
    if (path === 'api/LogFood') return { items: [noodles], total: 1 };
    if (path === 'api/Food') return { items: [tofu, bread, ...extra] };
    return { totalCalories: 0 };
  });
});

async function open(language: LabelLanguage = 'vi') {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  })}><SearchFood /></QueryClientProvider>);
  await screen.findByRole('button', { name: tofu.description });
  await act(async () => undefined);
}
const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style) ?? {};
const icons = (name: string) => screen.UNSAFE_queryAllByProps({ name }).filter(({ type }) => typeof type === 'string');
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

test('marks half of the salt for a day or more, to see and to hear', async () => {
  await open();
  expect(styleOf('muối 4,9 g')).toMatchObject({ color: colors.saltText, fontWeight: '600' });
  for (const lower of ['muối 3,7 g', 'muối 2,5 g']) expect(styleOf(lower).color).toBeUndefined();
  expect(screen.getByRole('button', { name: /^Ăn lại Mì ly/ }).props.accessibilityLabel)
    .toBe('Ăn lại Mì ly, 351 kcal · 78 g · muối 4,9 g, nhiều muối');
  expect(screen.getByRole('button', { name: 'Bánh mì' }).props.accessibilityValue).toEqual({ text: '430 kcal · 200 g · muối 2,5 g' });
});

test('marks nothing while the limit is not known', async () => {
  maxSodium = null;
  await open();
  expect(styleOf('muối 4,9 g').color).toBeUndefined();
  expect(screen.queryByLabelText(/nhiều muối/)).toBeNull();
});

test('keeps a long name on two lines, and the "+" beside it', async () => {
  await open();
  expect(screen.getByText(tofu.description).props.numberOfLines).toBe(2);
  expect(StyleSheet.flatten(screen.getByRole('button', { name: tofu.description }).props.style)).toMatchObject({ flex: 1 });
  expect(screen.getByRole('button', { name: `Thêm ${tofu.description}` })).toBeEnabled();
});

test('shows the tick only once the food is stored, and none after a failure', async () => {
  let finish!: (failed?: Error) => void;
  answerSave = () => new Promise((resolve, reject) => { finish = (failed) => (failed ? reject(failed) : resolve({ id: 50, ids: [50] })); });
  await open();
  for (const name of ['Thêm Bánh mì', 'Ăn lại Mì ly, 351 kcal · 78 g · muối 4,9 g, nhiều muối']) {
    for (const failed of [new ApiError(400, 'No'), undefined]) {
      press(name);
      await waitFor(() => expect(finish).toBeDefined());
      expect(icons('check')).toHaveLength(0);
      await act(async () => finish(failed));
      await waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());
      expect(icons('check')).toHaveLength(failed ? 0 : 1);
      finish = undefined!;
    }
  }
});

describe('the portion sheet', () => {
  async function openPortion(language: LabelLanguage = 'vi', name = tofu.description) {
    await open(language);
    press(name);
  }

  test('steps by a half, takes typed amounts, and never goes below a half', async () => {
    await openPortion();
    const amount = () => screen.getByLabelText('Số phần').props.value;
    press('Thêm nửa phần');
    expect(amount()).toBe('1,5');
    expect(screen.getByLabelText('210 kcal')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByLabelText('Số phần'), '0,75');
    press('Bớt nửa phần');
    expect(amount()).toBe('0,5');
    expect(screen.getByRole('button', { name: 'Bớt nửa phần' })).toBeDisabled();
    fireEvent.changeText(screen.getByLabelText('Số phần'), 'x');
    expect(screen.getByLabelText('chưa biết kcal')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Thêm vào nhật ký' })).toBeDisabled();
  });

  test.each<LabelLanguage>(['vi', 'ja', 'en'])('says in %s what the salt is of the whole day, and when it is over', async (language) => {
    const { saltShare, saltOver, more } = foodCopy[language].portion;
    await openPortion(language);
    expect(screen.getByText(saltShare('50'))).toBeOnTheScreen();
    press(more);
    press(more);
    press(more);
    expect(screen.getByText(saltOver(language === 'vi' ? '7,5' : '7.5'))).toBeOnTheScreen();
  });

  test('says nothing about the day without a limit', async () => {
    maxSodium = null;
    await openPortion();
    expect(screen.getByText('Muối 3,7 g')).toBeOnTheScreen();
    expect(screen.queryByText(/cả ngày/)).toBeNull();
    expect(screen.queryByTestId('bar-fill', { includeHiddenElements: true })).toBeNull();
  });

  test('saves to the meal that is chosen in it, and closes with Cancel', async () => {
    await openPortion();
    press('Huỷ');
    expect(screen.queryByLabelText('Số phần')).toBeNull();
    press(tofu.description);
    fireEvent.press(screen.getAllByRole('radio', { name: 'Bữa tối' }).at(-1)!);
    press('Thêm vào nhật ký');
    await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('api/LogFood', expect.objectContaining({
      method: 'POST', body: expect.objectContaining({ foodId: 1, meal: 'dinner', numberOfServings: 1 }) })));
    expect(await screen.findByText(/^Đã thêm Đậu phụ.* vào bữa tối/)).toBeOnTheScreen();
  });
});

describe('salt of a food', () => {
  const portionSalt = () => screen.getAllByText(/^Muối (—|\d)/).map(({ props }) => props.children);
  test.each([
    ['a trace that rounds to 0', { sodiumMg: 1 }, '0,0 g'],
    ['a measured 0', { sodiumMg: 0, source: 'MEXT:01088' }, '0,0 g'],
    ['a 0 of any other source', { sodiumMg: 0, source: null }, undefined],
    ['a 0 of an older server', { sodiumMg: 0 }, undefined],
    ['none', { sodiumMg: null, source: 'MEXT:01088' }, undefined],
    ['a 0 of a shop food', { sodiumMg: 0, source: 'SHOP:apple' }, '0,0 g'],
    ['none of a shop food', { sodiumMg: null, source: 'SHOP:apple' }, undefined],
  ])('is the same in the list and in the portion sheet for %s', async (_, figures, salt) => {
    extra = [{ id: 3, description: 'Cơm trắng', calories: 156, servingSize: 100, servingUnit: 'g', ...figures }];
    await open();
    const row = screen.getByRole('button', { name: 'Cơm trắng' });
    expect(row.props.accessibilityValue).toEqual({ text: `156 kcal · 100 g · muối ${salt ?? 'chưa biết'}` });
    press('Cơm trắng');
    expect(portionSalt()).toEqual([`Muối ${salt ?? '—'}`]);
    // And among all the figures below.
    expect(screen.getByLabelText(`Muối, ${salt ?? 'chưa biết'}`)).toBeOnTheScreen();
  });
});

test('shows a dash for a main nutrient that nobody measured, never 0', async () => {
  extra = [{ id: 3, description: 'Cơm trắng', calories: 156, sugarsG: null, saturatedFatG: null, dietaryFibersG: 0, calciumMg: null,
    servingSize: 100, servingUnit: 'g' }];
  await open();
  press('Cơm trắng');
  for (const label of ['Đường, chưa biết', 'Chất béo bão hoà, chưa biết', 'Chất xơ, 0 g']) {
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  }
  expect(screen.queryByText('Canxi')).toBeNull();
});

test.each<[LabelLanguage, string]>([
  ['vi', 'Nguồn: Bảng thành phần thực phẩm Nhật Bản (MEXT)'], ['ja', '出典：日本食品標準成分表'],
  ['en', 'Source: Standard Tables of Food Composition in Japan (MEXT)'],
])('names the Japanese table in %s as the source of its foods only', async (language, text) => {
  extra = [{ id: 3, description: 'Cơm trắng', calories: 156, servingSize: 100, servingUnit: 'g', source: 'MEXT:01088' }];
  await open(language);
  press('Bánh mì');
  expect(screen.queryByText(text)).toBeNull();
  expect(screen.queryByText(foodCopy[language].portion.shopSource)).toBeNull();
  press(foodCopy[language].portion.close);
  press('Cơm trắng');
  expect(screen.getByText(text)).toBeOnTheScreen();
  expect(screen.queryByText(foodCopy[language].portion.shopSource)).toBeNull();
});

test.each<[LabelLanguage, string, string]>([
  ['vi', 'Nguồn: tính từ Bảng thành phần thực phẩm Nhật Bản (MEXT)', 'Nguồn: Bảng thành phần thực phẩm Nhật Bản (MEXT)'],
  ['ja', '出典：日本食品標準成分表をもとに計算', '出典：日本食品標準成分表'],
  ['en', 'Source: calculated from the Standard Tables of Food Composition in Japan (MEXT)',
    'Source: Standard Tables of Food Composition in Japan (MEXT)'],
])('names the table in %s as the source of a shop food', async (language, text, ofItsOwnFoods) => {
  extra = [{ id: 3, description: 'Cơm trắng', calories: 156, servingSize: 100, servingUnit: 'g', source: 'SHOP:apple' }];
  await open(language);
  press('Cơm trắng');
  expect(screen.getByText(text)).toBeOnTheScreen();
  expect(screen.queryByText(ofItsOwnFoods)).toBeNull();
});
