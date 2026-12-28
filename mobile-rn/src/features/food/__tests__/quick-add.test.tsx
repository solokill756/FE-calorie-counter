import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import QuickFood from '../../../app/food/quick';
import { ApiError } from '../../../lib/api-client';
import { todayCopy } from '../../diary/today-copy';

const mockRequest = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  Stack: { Screen: ({ options }: { options: { headerRight?: () => React.ReactNode } }) => options.headerRight?.() ?? null },
  useLocalSearchParams: () => ({ date: '2026-12-28', meal: 'lunch' }),
}));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: null }) }));

const posts = () => mockRequest.mock.calls.filter(([, options]) => options?.method === 'POST');

beforeEach(async () => {
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string) => (path.startsWith('api/Diary/') ? {} : undefined));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } })}>
      <QuickFood />
    </QueryClientProvider>,
  );
  // The saved language is read first.
  await act(async () => undefined);
  fireEvent.changeText(screen.getByLabelText('Energy (kcal)'), '250');
});

async function save() {
  fireEvent.press(screen.getByRole('button', { name: 'Add to diary' }));
  await waitFor(() => expect(posts()).toHaveLength(1));
  return posts()[0][1].body;
}

test('sends the name and turns grams of salt into sodium', async () => {
  fireEvent.changeText(screen.getByLabelText('Name'), '  Onigiri ');
  fireEvent.changeText(screen.getByLabelText('Salt (g)'), '1,1');
  expect(await save()).toMatchObject({ type: 'quickAdd', calories: 250, foodName: 'Onigiri', sodiumMg: 433 });
});

test('sends neither an empty name nor an empty salt', async () => {
  fireEvent.changeText(screen.getByLabelText('Name'), '   ');
  const body = await save();
  expect(body).not.toHaveProperty('foodName');
  expect(body).not.toHaveProperty('sodiumMg');
});

test('refuses salt that is not a number', () => {
  fireEvent.changeText(screen.getByLabelText('Salt (g)'), 'a lot');
  expect(screen.getByRole('button', { name: 'Add to diary' })).toBeDisabled();
});

test('adds one entry when Save is tapped twice', async () => {
  const button = screen.getByRole('button', { name: 'Add to diary' });
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  await waitFor(() => expect(posts().length).toBeGreaterThan(0));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
  expect(posts()).toHaveLength(1);
});

test('lets the person try again after a failed save', async () => {
  mockRequest.mockImplementation(async (path: string) => {
    if (path === 'api/LogFood') throw new ApiError(500, 'Internal server error');
    return {};
  });
  fireEvent.press(screen.getByRole('button', { name: 'Add to diary' }));
  expect(await screen.findByText(todayCopy.en.saveFailed)).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Add to diary' }));
  await waitFor(() => expect(posts()).toHaveLength(2));
});
