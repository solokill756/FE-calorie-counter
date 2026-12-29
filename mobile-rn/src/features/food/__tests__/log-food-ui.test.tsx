import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import SearchFood from '../../../app/food/search';

const mockLogFood = jest.fn().mockResolvedValue(undefined);
const mockSearchFoods = jest.fn(async (_query: string, page: number, filters?: object) => {
  if (filters) {
    return {
      total: 21,
      items: page === 1
        ? Array.from({ length: 20 }, (_, index) => ({ id: index + 1, description: index === 0 ? 'Oats' : `Oats ${index}` }))
        : [{ id: 21, description: 'Oat bran' }],
    };
  }
  return { items: [{ id: 1, description: 'Banana', calories: 100, servingSize: 120.34567, servingUnit: 'g' }] };
});

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
// Nutrient filters are set aside; the code stays and stays tested.
jest.mock('../../../lib/features', () => ({ features: { cooking: false, exercise: false, nutrientFilters: true } }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => unknown } }) => options.headerLeft?.() ?? null },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: () => ({ date: '2026-11-21', meal: 'breakfast' }),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: {}, profile: {} }) }));
jest.mock('../warning-dialog', () => ({ agreeOnce: async () => true }));
jest.mock('../../diary/api', () => ({
  ...jest.requireActual('../../diary/api'),
  createDiaryApi: () => ({
    searchFoods: (...args: Parameters<typeof mockSearchFoods>) => mockSearchFoods(...args),
    recentEntries: async () => [],
    getDiary: async () => ({ totalCalories: 0 }),
    getDashboard: async () => ({}),
    logFood: (...args: unknown[]) => mockLogFood(...args),
  }),
}));
jest.mock('../api', () => ({
  createFoodApi: () => ({ listMyFoods: async () => ({ items: [] }), listMeals: async () => ({ items: [{ id: 2, name: 'Breakfast plate', nutritionSummary: { calories: 7 * 0.1 } }] }) }),
}));

test('can switch the meal and log one portion with the row plus, then browse saved food in place', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } })}>
      <SearchFood />
    </QueryClientProvider>,
  );

  fireEvent.press(screen.getByRole('radio', { name: 'Lunch' }));
  fireEvent.press(await screen.findByRole('button', { name: 'Add Banana' }));
  await waitFor(() => expect(mockLogFood).toHaveBeenCalledWith(
    expect.objectContaining({ foodId: 1, meal: 'lunch', quantity: 1, servingSize: 120.34567 })));
  expect(await screen.findByText('Added Banana to lunch (Sat, Nov 21).')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
  expect(await screen.findByText('Breakfast plate')).toBeOnTheScreen();
  expect(router.push).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
  fireEvent.press(screen.getByRole('button', { name: 'Banana' }));
  fireEvent.changeText(screen.getByLabelText('Servings'), '2');
  expect(screen.getByLabelText('200 kcal')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Add to diary' }));
  await waitFor(() => expect(mockLogFood).toHaveBeenLastCalledWith(
    expect.objectContaining({ foodId: 1, meal: 'lunch', quantity: 2, servingSize: 120.34567 })));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Close food details' })).toBeNull());
});

test('rounds serving sizes and saved meal calories in list rows', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
      <SearchFood />
    </QueryClientProvider>,
  );

  expect(await screen.findByText(/120\.35 g/)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
  expect(await screen.findByText(/ 0\.7 kcal /)).toBeOnTheScreen();
});

test('combines nutrient filters with search and clears them', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } })}>
      <SearchFood />
    </QueryClientProvider>,
  );

  expect(await screen.findByRole('button', { name: 'Banana' })).toBeOnTheScreen();
  fireEvent.changeText(screen.getByLabelText('Search foods'), 'oats');
  fireEvent.press(screen.getByRole('button', { name: 'Nutrient filters' }));
  fireEvent.changeText(screen.getByLabelText('Minimum Protein (g)'), '20');
  fireEvent.changeText(screen.getByLabelText('Maximum Protein (g)'), '10');
  expect(screen.getByRole('button', { name: 'Apply filters' })).toBeDisabled();
  expect(screen.getByText('Protein minimum must be at most the maximum.')).toBeOnTheScreen();
  fireEvent.changeText(screen.getByLabelText('Maximum Protein (g)'), '');
  fireEvent.press(screen.getByRole('button', { name: 'Sugars' }));
  fireEvent.changeText(screen.getByLabelText('Maximum Sugars (g)'), '5,5');
  fireEvent.press(screen.getByRole('button', { name: 'Apply filters' }));

  expect(await screen.findByRole('button', { name: 'Oats' })).toBeOnTheScreen();
  expect(mockSearchFoods).toHaveBeenLastCalledWith('oats', 1, { proteinG: { min: 20 }, sugarsG: { max: 5.5 } }, undefined);
  expect(screen.queryByRole('button', { name: 'Banana' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
  expect(await screen.findByRole('button', { name: 'Oat bran' })).toBeOnTheScreen();
  expect(mockSearchFoods).toHaveBeenLastCalledWith('oats', 2, { proteinG: { min: 20 }, sugarsG: { max: 5.5 } }, undefined);
  expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();

  fireEvent.press(screen.getByRole('button', { name: 'Nutrient filters' }));
  fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
  expect(await screen.findByRole('button', { name: 'Banana' })).toBeOnTheScreen();
});
