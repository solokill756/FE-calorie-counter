import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import SearchFood from '../../../app/food/search';
import { createDiaryApi, type FoodKind } from '../../diary/api';

const mockLanguage = jest.fn(() => 'en');
const mockSearchFoods = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { push: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: () => ({ date: '2026-11-21', meal: 'breakfast' }),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: {}, profile: {} }) }));
jest.mock('../../labels/language', () => ({
  ...jest.requireActual('../../labels/language'), useLabelLanguage: () => ({ language: mockLanguage() }),
}));
jest.mock('../../diary/api', () => {
  const actual = jest.requireActual('../../diary/api');
  return {
    ...actual,
    createDiaryApi: (api: { request?: unknown }) => api.request ? actual.createDiaryApi(api) : {
      searchFoods: (...args: unknown[]) => mockSearchFoods(...args),
      recentEntries: async () => [],
      getDiary: async () => ({ totalCalories: 0 }),
      getDashboard: async () => ({}),
    },
  };
});

const named = (...names: string[]) => ({ items: names.map((description, index) => ({ id: index + 1, description })) });
const names: Record<string, string> = { all: 'Rice', ready: 'Cooked rice', ingredient: 'Raw rice' };

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  render(<QueryClientProvider client={client}><SearchFood /></QueryClientProvider>);
}
const choose = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const food = (name: string) => screen.findByRole('button', { name });

beforeEach(() => {
  mockLanguage.mockReturnValue('en');
  mockSearchFoods.mockReset();
  mockSearchFoods.mockImplementation(async (_query: string, _page: number, _filters?: object, kind?: FoodKind) => named(names[kind ?? 'none']));
});

test('shows all foods first, and follows the button that is chosen', async () => {
  show();
  expect(await food('Rice')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();

  choose('Ingredients');
  expect(await food('Raw rice')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Rice' })).toBeNull();
  expect(screen.getByRole('radio', { name: 'Ingredients' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'All' })).not.toBeChecked();

  choose('Ready to eat');
  expect(await food('Cooked rice')).toBeOnTheScreen();
  choose('All');
  expect(await food('Rice')).toBeOnTheScreen();
});

test('keeps the kind while typing and on the next page', async () => {
  mockSearchFoods.mockImplementation(async (query: string, page: number) => page === 1
    ? named(...Array.from({ length: 20 }, (_, index) => `${query || 'any'} ${index}`)) : named('last'));
  show();
  choose('Ingredients');
  fireEvent.changeText(screen.getByLabelText('Search foods'), 'rice');
  expect(await food('rice 0')).toBeOnTheScreen();
  expect(mockSearchFoods).toHaveBeenLastCalledWith('rice', 1, undefined, 'ingredient');
  fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
  await waitFor(() => expect(mockSearchFoods).toHaveBeenLastCalledWith('rice', 2, undefined, 'ingredient'));
});

test('does not show a late answer under another button', async () => {
  let answer: (page: object) => void = () => undefined;
  mockSearchFoods.mockImplementation((_query: string, _page: number, _filters?: object, kind?: FoodKind) =>
    kind === 'ingredient' ? new Promise((resolve) => { answer = resolve; }) : Promise.resolve(named(names[kind ?? 'none'])));
  show();
  expect(await food('Rice')).toBeOnTheScreen();
  choose('Ingredients');
  expect(screen.queryByRole('button', { name: 'Rice' })).toBeNull();
  choose('Ready to eat');
  expect(await food('Cooked rice')).toBeOnTheScreen();
  await act(async () => answer(named('Raw rice')));
  expect(screen.getByRole('button', { name: 'Cooked rice' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Raw rice' })).toBeNull();
});

test('offers all foods when the chosen kind has none', async () => {
  mockSearchFoods.mockImplementation(async (_query: string, _page: number, _filters?: object, kind?: FoodKind) =>
    kind === 'all' ? named('Rice') : named());
  show();
  choose('Ingredients');
  expect(await screen.findByText('Nothing in this group')).toBeOnTheScreen();
  expect(screen.queryByText('No results found')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'See all' }));
  expect(await food('Rice')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();
});

test('says so when no food at all matches', async () => {
  mockSearchFoods.mockImplementation(async () => named());
  show();
  expect(await screen.findByText('No results found')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'See all' })).toBeNull();
});

test.each([
  ['vi', ['Tất cả', 'Ăn ngay', 'Nguyên liệu'], 'Không có kết quả trong nhóm này', 'Xem tất cả'],
  ['ja', ['すべて', 'そのまま食べる', '食材'], 'このグループには見つかりませんでした', 'すべて表示'],
])('has its words in %s', async (language, buttons, empty, all) => {
  mockLanguage.mockReturnValue(language);
  mockSearchFoods.mockImplementation(async () => named());
  show();
  for (const name of buttons) expect(screen.getByRole('radio', { name })).toBeOnTheScreen();
  choose(buttons[2]);
  expect(await screen.findByText(empty)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: all })).toBeOnTheScreen();
});

test('sends the kind to the server, and none for the searches without buttons', async () => {
  const request = jest.fn().mockResolvedValue({ items: [] });
  const api = createDiaryApi({ request });
  await api.searchFoods('rice', 1, undefined, 'ingredient');
  expect(request).toHaveBeenLastCalledWith('api/Food', { query: expect.objectContaining({ search: 'rice', kind: 'ingredient' }) });
  await api.searchFoods('rice', 1);
  expect(request.mock.lastCall[1].query.kind).toBeUndefined();
});
