import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import Dashboard from '../../../app/(tabs)/index';
import Add from '../../../app/add';
import QuickAdd from '../../../app/food/quick';
import SearchFood from '../../../app/food/search';

// A fixed answer that no screen would pick by itself.
jest.mock('../meal-for-time', () => ({ mealForTime: () => 'dinner' }));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn() },
  Stack: { Screen: ({ options }: { options: { headerTitle?: () => unknown } }) => options.headerTitle?.() ?? null },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: {}, profile: {} }) }));
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  createDiaryApi: () => ({
    getDashboard: async () => ({ calories: { consumed: 0, target: 2000, remaining: 2000, burned: 0 } }),
    getSuggestion: async () => null,
    searchFoods: async () => ({ items: [] }),
    recentFoods: async () => [],
  }),
}));

function show(element: ReactElement, params: Record<string, string> = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  })}>{element}</QueryClientProvider>);
}

test('the add sheet opens the meal for this time of day', () => {
  show(<Add />);
  fireEvent.press(screen.getByRole('button', { name: 'Log Food' }));
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/food/search', params: { date: expect.any(String), meal: 'dinner' },
  });
});

test('the dashboard food shortcut opens the meal for this time of day', () => {
  show(<Dashboard />);
  fireEvent.press(screen.getByRole('button', { name: 'Food' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/food/search', params: { date: expect.any(String), meal: 'dinner' },
  });
});

test('food search takes the meal from the time only when none was given', () => {
  show(<SearchFood />, { date: '2026-11-21' });
  expect(screen.getByRole('button', { name: 'Select meal: Dinner' })).toBeOnTheScreen();
  screen.unmount();
  show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
  expect(screen.getByRole('button', { name: 'Select meal: Lunch' })).toBeOnTheScreen();
});

test('quick add takes the meal from the time only when none was given', () => {
  show(<QuickAdd />, { date: '2026-11-21' });
  expect(screen.getByRole('button', { name: 'Select meal, Dinner' })).toBeOnTheScreen();
  screen.unmount();
  show(<QuickAdd />, { date: '2026-11-21', meal: 'snack' });
  expect(screen.getByRole('button', { name: 'Select meal, Snacks' })).toBeOnTheScreen();
});
