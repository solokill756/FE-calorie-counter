import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import Add from '../../../app/add';
import QuickAdd from '../../../app/food/quick';
import SearchFood from '../../../app/food/search';

// A fixed answer that no screen would pick by itself.
jest.mock('../meal-for-time', () => ({ mealForTime: () => 'dinner' }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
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
    searchFoods: async () => ({ items: [] }),
    recentEntries: async () => [],
  }),
}));

async function show(element: ReactElement, params: Record<string, string> = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  })}>{element}</QueryClientProvider>);
  // The saved language is read first.
  await act(async () => undefined);
}

test('the add sheet opens the meal for this time of day', async () => {
  await show(<Add />);
  fireEvent.press(screen.getByRole('button', { name: 'Log Food' }));
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/food/search', params: { date: expect.any(String), meal: 'dinner' },
  });
});

test('the add sheet keeps the day it was opened for, also past midnight', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 27, 23, 59) });
  await show(<Add />, { date: '2026-12-20' });
  fireEvent.press(screen.getByRole('button', { name: 'Log Food' }));
  expect(router.replace).toHaveBeenLastCalledWith({
    pathname: '/food/search', params: { date: '2026-12-20', meal: 'dinner' },
  });
  fireEvent.press(screen.getByRole('button', { name: 'Log Water' }));
  expect(router.replace).toHaveBeenLastCalledWith({ pathname: '/water', params: { date: '2026-12-20' } });
  screen.unmount();

  jest.mocked(useLocalSearchParams).mockReturnValue({});
  render(<Add />);
  jest.setSystemTime(new Date(2026, 11, 28, 0, 1));
  screen.rerender(<Add />);
  fireEvent.press(screen.getByRole('button', { name: 'Log Food' }));
  expect(router.replace).toHaveBeenLastCalledWith({
    pathname: '/food/search', params: { date: '2026-12-27', meal: 'dinner' },
  });
  jest.useRealTimers();
});

test('food search takes the meal from the time only when none was given', async () => {
  await show(<SearchFood />, { date: '2026-11-21' });
  expect(screen.getByRole('button', { name: 'Select meal: Dinner' })).toBeOnTheScreen();
  screen.unmount();
  await show(<SearchFood />, { date: '2026-11-21', meal: 'lunch' });
  expect(screen.getByRole('button', { name: 'Select meal: Lunch' })).toBeOnTheScreen();
  // Before the lists answer.
  screen.unmount();
});

test('quick add takes the meal from the time only when none was given', async () => {
  await show(<QuickAdd />, { date: '2026-11-21' });
  expect(screen.getByRole('button', { name: 'Select meal: Dinner' })).toBeOnTheScreen();
  screen.unmount();
  await show(<QuickAdd />, { date: '2026-11-21', meal: 'snack' });
  expect(screen.getByRole('button', { name: 'Select meal: Snacks' })).toBeOnTheScreen();
});

test.each([
  ['the add sheet', Add], ['food search', SearchFood], ['quick add', QuickAdd],
])('%s names the day only when it is not today', async (_, Form) => {
  jest.useFakeTimers({ now: new Date(2026, 11, 27, 12) });
  await show(<Form />, { date: '2026-12-26' });
  expect(screen.getByText('Sat, Dec 26')).toBeOnTheScreen();
  screen.unmount();
  await show(<Form />, { date: '2026-12-27' });
  expect(screen.queryByText('Sun, Dec 27')).toBeNull();
  jest.useRealTimers();
});

test('the add sheet hands its day to the weight form', async () => {
  await show(<Add />, { date: '2026-12-20' });
  fireEvent.press(screen.getByRole('button', { name: 'Weight' }));
  expect(router.replace).toHaveBeenLastCalledWith({ pathname: '/weight/form', params: { date: '2026-12-20' } });
});
