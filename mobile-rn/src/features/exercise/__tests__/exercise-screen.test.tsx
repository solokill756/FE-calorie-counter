import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'expo-crypto';
import ExerciseCatalog from '../../../app/exercise';

const mockRequest = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest } }) }));

const walk = { id: 4, name: 'Walk', type: 'cardio' };
let fails: boolean;
const bodies = (path: string) => mockRequest.mock.calls
  .filter(([at, options]) => at === path && options?.method === 'POST').map(([, options]) => options.body);
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(async () => {
  // The screen shows an error, which is also written to the console in development.
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  let made = 0;
  jest.mocked(randomUUID).mockImplementation(() => `request-${made += 1}`);
  fails = true;
  mockRequest.mockReset().mockImplementation(async (path: string, options?: { method?: string }) => {
    if (options?.method && fails) throw new TypeError('Network request failed');
    return path === 'api/exercises' ? { items: [walk], total: 1 } : {};
  });
  render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  })}><ExerciseCatalog /></QueryClientProvider>);
  await screen.findByText('Walk');
});
afterEach(() => jest.restoreAllMocks());

test.each([
  ['a workout', 'api/exercise-logs', 'Minutes', '30', '45', () => fireEvent.press(button('Log workout')), 'Log workout'],
  ['an own exercise', 'api/exercises', 'Exercise name', 'Yoga', 'Yoga 2', () => fireEvent.press(button('Create exercise')), 'Save exercise'],
])('sends %s once for a double tap, again with the same id, and changed with a new one', async (
  _name, path, label, value, other, open, save,
) => {
  open();
  fireEvent.changeText(screen.getByLabelText(label), value);
  const press = async (count: number) => {
    // The form comes before the list, which has a button of the same name for each exercise.
    const [first] = screen.getAllByRole('button', { name: save });
    await act(async () => { fireEvent.press(first); fireEvent.press(first); });
    await waitFor(() => expect(bodies(path)).toHaveLength(count));
    await waitFor(() => expect(screen.getAllByRole('button', { name: save })[0]).toBeEnabled());
  };
  await press(1);
  await press(2);
  expect(bodies(path)[1]).toEqual(bodies(path)[0]);
  expect(bodies(path)[0].requestId).toBe('request-1');
  fireEvent.changeText(screen.getByLabelText(label), other);
  fails = false;
  await act(async () => { fireEvent.press(screen.getAllByRole('button', { name: save })[0]); });
  await waitFor(() => expect(bodies(path)).toHaveLength(3));
  expect(bodies(path)[2].requestId).toBe('request-2');
});
