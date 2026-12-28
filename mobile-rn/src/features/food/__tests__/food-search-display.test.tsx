import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import SearchFood from '../../../app/food/search';

const mockLogFood = jest.fn().mockResolvedValue(undefined);

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { back: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: () => ({ date: '2026-11-21', meal: 'breakfast' }),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: {}, profile: {} }) }));
jest.mock('../warning-dialog', () => ({ agreeOnce: async () => true }));
jest.mock('../../diary/api', () => ({
  ...jest.requireActual('../../diary/api'),
  createDiaryApi: () => ({
    searchFoods: async () => ({
      items: [{ id: 1, description: 'Banana', calories: 12.34567, proteinG: 0.1 + 0.2, servingSize: 120.34567, servingUnit: 'g' }],
    }),
    recentEntries: async () => [],
    getDiary: async () => ({ totalCalories: 0 }),
    getDashboard: async () => ({}),
    logFood: (...args: unknown[]) => mockLogFood(...args),
  }),
}));

test('rounds food labels while keeping full serving precision in the diary request', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  render(<QueryClientProvider client={client}><SearchFood /></QueryClientProvider>);

  expect(await screen.findByText(/12[.]35 kcal/)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Banana' }));
  expect(screen.getByText('0.3 g')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Add to diary' }));
  await waitFor(() => expect(mockLogFood).toHaveBeenCalledWith(
    expect.objectContaining({ foodId: 1, servingSize: 120.34567 })));
});
