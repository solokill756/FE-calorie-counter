import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Nutrition from '../../../app/nutrition';

jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: {}, profile: {
    nutritionTargets: { targetCalories: 2000, proteinG: 100, carbsG: 225, fatG: 60 },
    nutritionalThresholds: [{ nutrient: 'sodium', maxAmount: 1500, unit: 'mg' }],
  } }),
}));
jest.mock('../api', () => ({
  createNutritionApi: () => ({
    day: async () => ({ totalCalories: 800, totalProtein: 40, totalCarbs: 90, totalFat: 25, totalSodiumMg: 350 }),
  }),
}));

test('switches from the calorie summary to nutrients and macros without leaving the report', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}>
      <Nutrition />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('800 kcal')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Nutrients' }));
  expect(screen.getByText('350 mg')).toBeOnTheScreen();
  expect(screen.getByText('≤1500 mg')).toBeOnTheScreen();
  expect(screen.getByText('1150 mg')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('tab', { name: 'Macros' }));
  expect(screen.getByText('40 g')).toBeOnTheScreen();
});
