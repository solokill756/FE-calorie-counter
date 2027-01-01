import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Pressable, Text } from 'react-native';
import Today from '../../app/(tabs)/index';
import More from '../../app/(tabs)/more';
import Welcome from '../../app/(auth)/welcome';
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
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useLocalSearchParams: () => ({}),
}));
jest.mock('../../features/account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: mockProfile, account: {}, setProfile: jest.fn() }),
}));
jest.mock('../../features/diary/api', () => ({ ...jest.requireActual('../../features/diary/api'), createDiaryApi: jest.fn() }));
jest.mock('../../features/advice/advice-card', () => {
  const { Text } = jest.requireActual('react-native');
  return { AdviceCard: () => <Text>advice card</Text> };
});
jest.mock('../../features/meal-suggestion/suggestion-card', () => ({ MealSuggestionCard: () => null }));
jest.mock('../../features/food/api', () => ({
  ...jest.requireActual('../../features/food/api'),
  createFoodApi: () => ({ listMyFoods: async () => ({ items: [] }), listMeals: async () => ({ items: [] }) }),
}));

// "Ingredients" alone is a button of the food search.
const hidden = /recipe|pantry|exercise|workout|(?!^ingredients$)ingredient|nutrient filter|community|notification|meal calorie split/i;

function expectNothingHidden() {
  expect(screen.queryAllByText(hidden)).toHaveLength(0);
  expect(screen.queryAllByLabelText(hidden)).toHaveLength(0);
}

function show(element: ReactElement) {
  return render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  })}>{element}</QueryClientProvider>);
}

beforeEach(() => {
  jest.mocked(createDiaryApi).mockReturnValue({
    getDashboard: async () => ({
      calories: { consumed: 800, target: 2000, remaining: 1320, burned: 120 },
      exercise: { minutes: 30, caloriesBurned: 120, workoutCount: 1 },
    }),
    getDiary: async () => ({
      totalCalories: 800, targetCalories: 2000, exercises: [{ id: 1, name: 'Walk', duration: 30, caloriesBurned: 120 }],
    }),
    searchFoods: async () => ({ items: [] }),
    recentEntries: async () => [],
  } as unknown as ReturnType<typeof createDiaryApi>);
});

test('sets cooking, exercise, nutrient filters and the daily advice aside', () => {
  expect(features).toEqual({ cooking: false, exercise: false, nutrientFilters: false, labelScan: true, advice: false });
});

test('the add sheet offers no recipes or exercise', async () => {
  show(<Add />);
  // The saved language is read first.
  await act(async () => undefined);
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
  await act(async () => undefined);
  expectNothingHidden();
  fireEvent.press(screen.getByRole('button', { name: 'Mine' }));
  expect(await screen.findByText('No saved foods or meals.')).toBeOnTheScreen();
  expect(screen.queryByRole('switch')).toBeNull();
  expectNothingHidden();
});

test('the health profile does not ask for meal calorie splits', () => {
  show(<HealthSection profile={mockProfile} report={jest.fn()} startOpen />);
  expect(screen.getByRole('button', { name: 'Save health details' })).toBeOnTheScreen();
  expect(screen.queryByLabelText('Breakfast (%)')).toBeNull();
  expectNothingHidden();
});

test('Today has no bell or exercise, also when the web logged some', async () => {
  show(<Today />);
  expect(await screen.findByRole('button', { name: /800 \/ 2,000 kcal, 1,200 kcal left/ })).toBeOnTheScreen();
  expect(screen.queryByText(/burned|walk/i)).toBeNull();
  expect(screen.queryByText('advice card')).toBeNull();
  expectNothingHidden();
});

test('the welcome pictures show nothing the app does not have', () => {
  show(<Welcome />);
  // Pictures are kept from screen readers, so they have to be asked for.
  const pictures = { includeHiddenElements: true };
  expect(screen.getByText('kcal left', pictures)).toBeOnTheScreen();
  expect(screen.queryByText(hidden, pictures)).toBeNull();
  expect(screen.queryByText(/advice/i, pictures)).toBeNull();
  expect(screen.getByText('Lunch idea', pictures)).toBeOnTheScreen();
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
