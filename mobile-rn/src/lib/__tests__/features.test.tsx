import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Pressable, Text } from 'react-native';
import Dashboard from '../../app/(tabs)/index';
import Diary from '../../app/(tabs)/diary';
import More from '../../app/(tabs)/more';
import Add from '../../app/add';
import SearchFood from '../../app/food/search';
import { createDiaryApi } from '../../features/diary/api';
import { HealthSection } from '../../features/profile/health-section';
import { RecipeJobProvider, useRecipeJob } from '../../features/recipes/jobs';
import { features } from '../features';

const mockRequest = jest.fn();
const mockProfile = {
  id: 7, displayName: 'Lan', isProfileComplete: true, age: 30, gender: 'female', heightCm: 165,
  conditionTypes: [], barriers: [],
};

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.mock('../../features/account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: mockProfile, account: {}, setProfile: jest.fn() }),
}));
jest.mock('../../features/diary/api', () => ({ ...jest.requireActual('../../features/diary/api'), createDiaryApi: jest.fn() }));
jest.mock('../../features/food/api', () => ({
  ...jest.requireActual('../../features/food/api'),
  createFoodApi: () => ({ listMyFoods: async () => ({ items: [] }), listMeals: async () => ({ items: [] }) }),
}));

const hidden = /recipe|pantry|exercise|workout|ingredient|nutrient filter|community|notification|meal calorie split/i;

function expectNothingHidden() {
  expect(screen.queryAllByText(hidden)).toHaveLength(0);
  expect(screen.queryAllByLabelText(hidden)).toHaveLength(0);
}

function show(element: ReactElement) {
  return render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  })}>{element}</QueryClientProvider>);
}

function diaryReturns(burned: number) {
  jest.mocked(createDiaryApi).mockReturnValue({
    getDashboard: async () => ({
      date: '2026-11-21', calories: { consumed: 800, target: 2000, remaining: 1200, burned },
      exercise: { minutes: 30, caloriesBurned: burned }, checklist: { exerciseLogged: true },
    }),
    getSuggestion: async () => null,
    getDiary: async () => ({
      totalCalories: 800, exercises: [{ id: 1, name: 'Walk', duration: 30, caloriesBurned: 100 }],
    }),
    searchFoods: async () => ({ items: [] }),
    recentFoods: async () => [],
  } as unknown as ReturnType<typeof createDiaryApi>);
}

beforeEach(() => diaryReturns(0));

test('sets cooking, exercise and nutrient filters aside', () => {
  expect(features).toEqual({ cooking: false, exercise: false, nutrientFilters: false });
});

test('the add sheet offers no recipes or exercise', () => {
  show(<Add />);
  expect(screen.getByRole('button', { name: 'Log Food' })).toBeOnTheScreen();
  expectNothingHidden();
});

test('the more tab links to no hidden screens', () => {
  show(<More />);
  expect(screen.getByRole('button', { name: 'Goal' })).toBeOnTheScreen();
  expectNothingHidden();
});

test('food search has no nutrient filters, recipes tab or community switch', async () => {
  show(<SearchFood />);
  expectNothingHidden();
  fireEvent.press(screen.getByRole('tab', { name: 'Mine' }));
  expect(await screen.findByText('No saved foods or meals.')).toBeOnTheScreen();
  expect(screen.queryByRole('switch')).toBeNull();
  expectNothingHidden();
});

test('the health profile does not ask for meal calorie splits', () => {
  show(<HealthSection profile={mockProfile} report={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Save health details' })).toBeOnTheScreen();
  expect(screen.queryByLabelText('Breakfast (%)')).toBeNull();
  expectNothingHidden();
});

test('the dashboard has no bell, exercise or burned line', async () => {
  show(<Dashboard />);
  expect(await screen.findByText('Calories budget')).toBeOnTheScreen();
  expect(screen.queryByText('Burned')).toBeNull();
  expectNothingHidden();
});

test('the dashboard keeps the burned line when the web logged exercise', async () => {
  diaryReturns(120);
  show(<Dashboard />);
  expect(await screen.findByText('Burned')).toBeOnTheScreen();
  expect(screen.getByText('120 kcal')).toBeOnTheScreen();
  expectNothingHidden();
});

test('the diary has no exercise card', async () => {
  show(<Diary />);
  expect(await screen.findByText('Water · 0 ml')).toBeOnTheScreen();
  expectNothingHidden();
});

test('the recipe job provider stays idle', async () => {
  // Earlier tests read the language here.
  const read = jest.spyOn(AsyncStorage, 'getItem').mockClear();
  function Consumer() {
    const job = useRecipeJob();
    return <Pressable onPress={() => job.generate({ foodIds: [1], meal: 'lunch', date: '2026-11-21' })}>
      <Text>generate</Text>
    </Pressable>;
  }
  show(<RecipeJobProvider><Consumer /></RecipeJobProvider>);
  fireEvent.press(screen.getByText('generate'));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(read).not.toHaveBeenCalled();
  expect(mockRequest).not.toHaveBeenCalled();
});
