import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Water from '../../../app/water';

const mockRequest = jest.fn();
let mockParams: { date?: string };
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest } }) }));

const writes = () => mockRequest.mock.calls.filter(([, options]) => options?.method);

function show(params: { date?: string } = {}) {
  mockParams = params;
  render(<QueryClientProvider client={new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity, retry: false }, mutations: { gcTime: Infinity } },
  })}><Water /></QueryClientProvider>);
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 27, 23, 59) });
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string) =>
    path === 'api/water-log/history' ? [] : { amountMl: 600, targetMl: 2000 });
});

afterEach(() => { jest.useRealTimers(); });

test('shows and changes the day it was opened for', async () => {
  show({ date: '2026-12-26' });
  expect(await screen.findByText('Dec 26, 2026')).toBeOnTheScreen();
  expect(mockRequest).toHaveBeenCalledWith('api/water-log/day/2026-12-26');
  fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  fireEvent.press(screen.getByRole('button', { name: 'Custom amount' }));
  fireEvent.changeText(screen.getByLabelText('Water (ml)'), '900');
  fireEvent.press(screen.getByRole('button', { name: "Set the day's total" }));
  await waitFor(() => expect(writes()).toEqual([
    ['api/water-log/day/2026-12-26', { method: 'PUT', body: { amountMl: 900 } }],
  ]));
});

test('saves to the day on which the form was opened, also past midnight', async () => {
  show();
  expect(await screen.findByText('Today')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Log water' }));
  jest.setSystemTime(new Date(2026, 11, 28, 0, 1));
  fireEvent.press(screen.getByRole('button', { name: '+250 ml' }));
  await waitFor(() => expect(writes()).toEqual([
    ['api/water-log/add', { method: 'POST', body: { amountMl: 250, date: '2026-12-27' } }],
  ]));
});
