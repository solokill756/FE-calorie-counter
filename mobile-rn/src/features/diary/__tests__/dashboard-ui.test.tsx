import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import Dashboard from '../../../app/(tabs)/index';
import { createDiaryApi } from '../api';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: {}, profile: { displayName: 'Sam' } }),
}));
jest.mock('../../notifications/api', () => ({
  createNotificationsApi: () => ({ count: jest.fn().mockResolvedValue(2) }),
}));
jest.mock('../api', () => ({ createDiaryApi: jest.fn() }));

test('presents the calorie budget and opens the food search from quick actions', async () => {
  jest.mocked(createDiaryApi).mockReturnValue({
    getDashboard: jest.fn().mockResolvedValue({
      date: '2026-11-21',
      calories: { consumed: 800, target: 2000, remaining: 1200, burned: 50 },
      macros: {
        protein: { current: 40, target: 100 }, carbs: { current: 80, target: 220 },
        fat: { current: 20, target: 60 },
      },
    }),
    getSuggestion: jest.fn().mockResolvedValue(null),
  } as unknown as ReturnType<typeof createDiaryApi>);

  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
      <Dashboard />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('Calories budget')).toBeOnTheScreen();
  expect(screen.getByText('40g / 100g')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Food' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/food/search',
    params: { date: expect.any(String), meal: 'breakfast' },
  });
});
