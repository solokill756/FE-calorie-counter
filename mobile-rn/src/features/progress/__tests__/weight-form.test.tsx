import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import WeightEditor from '../../../app/weight/form';
import { AppState } from 'react-native';
import { localDateKey } from '../../../lib/local-date';
import { weekCopy } from '../week-copy';

const mockRequest = jest.fn();
let mockParams: { id?: string; date?: string } = {};
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../../lib/media-upload', () => ({ pickImage: jest.fn(), uploadImage: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  Stack: { Screen: ({ options }: { options: { headerRight?: () => React.ReactNode } }) => options.headerRight?.() ?? null },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 }, restore: jest.fn() }),
}));

const today = localDateKey(new Date());
const writes = () => mockRequest.mock.calls.filter(([, options]) => options?.method);
let sameDay: object[] = [];

function show(id?: string, date?: string) {
  mockParams = { id, date };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: {
      queries: { gcTime: Infinity }, mutations: { gcTime: Infinity },
    } })}>
      <WeightEditor />
    </QueryClientProvider>,
  );
}

const old = { id: 7, weightKg: 61.5, recordedAt: '2026-11-02T03:04:05.000Z', photoUrl: 'https://x.test/a.jpg' };

beforeEach(() => {
  sameDay = [];
  mockRequest.mockReset();
  mockRequest.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (options?.method) return {};
    if (path === 'api/Weight/7') return old;
    return { items: sameDay, total: sameDay.length };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const saveButton = () => screen.getByRole('button', { name: 'Save weight' });

async function save() {
  await waitFor(() => expect(saveButton()).toBeEnabled());
  fireEvent.press(screen.getByRole('button', { name: 'Save weight' }));
  await waitFor(() => expect(writes()).toHaveLength(1));
  return writes()[0];
}

test('asks for one number, dated now, with date and photo behind More', async () => {
  show();
  expect(screen.queryByLabelText('Date (YYYY-MM-DD)')).not.toBeOnTheScreen();
  expect(screen.queryByText('Progress photo')).not.toBeOnTheScreen();
  const before = Date.now();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60,5');
  const [path, options] = await save();
  expect(path).toBe('api/Weight');
  expect(options.body.weightKg).toBe(60.5);
  expect(Math.abs(Date.parse(options.body.recordedAt) - before)).toBeLessThan(5000);
});

test('keeps what was typed when More is closed', async () => {
  show();
  fireEvent.press(screen.getByRole('button', { name: 'More' }));
  fireEvent.changeText(screen.getByLabelText('Date (YYYY-MM-DD)'), '2026-01-05');
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  fireEvent.press(screen.getByRole('button', { name: 'Less' }));
  fireEvent.press(screen.getByRole('button', { name: 'More' }));
  expect(screen.getByLabelText('Date (YYYY-MM-DD)')).toHaveDisplayValue('2026-01-05');
  fireEvent.press(screen.getByRole('button', { name: 'Less' }));
  const [, options] = await save();
  expect(localDateKey(new Date(options.body.recordedAt))).toBe('2026-01-05');
});

test('keeps the date and photo of an edited entry', async () => {
  show('7');
  fireEvent.changeText(await screen.findByLabelText('Weight (kg)'), '60');
  const [path, options] = await save();
  expect(path).toBe('api/Weight/7');
  expect(options.body).toEqual({ weightKg: 60, recordedAt: old.recordedAt, photoUrl: old.photoUrl });
  expect(screen.queryByText(/Saving replaces it/)).not.toBeOnTheScreen();
});

test('says so before replacing the weight already logged that day', async () => {
  sameDay = [{ id: 3, weightKg: 62, recordedAt: new Date().toISOString() }];
  show();
  expect(await screen.findByText(`You already logged 62 kg on ${today}. Saving replaces it.`)).toBeOnTheScreen();
  expect(mockRequest).toHaveBeenCalledWith('api/Weight', { query: { startDate: today, endDate: today, page: 1, pageSize: 1 } });
});

test('mentions that the photo of that day stays', async () => {
  sameDay = [{ id: 3, weightKg: 62, recordedAt: new Date().toISOString(), photoUrl: old.photoUrl }];
  show();
  expect(await screen.findByText(
    `You already logged 62 kg on ${today}. Saving replaces it. Its photo is kept unless you add a new one.`,
  )).toBeOnTheScreen();
});

test('saves once when Save is tapped twice', async () => {
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  await waitFor(() => expect(saveButton()).toBeEnabled());
  const button = saveButton();
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(writes()).toHaveLength(1);
});

const evening = new Date(2026, 11, 27, 22, 0);
const morning = new Date(2026, 11, 28, 7, 0);

test('dates a new entry at the moment of saving, not when the form opened', async () => {
  jest.useFakeTimers({ now: evening });
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  await waitFor(() => expect(saveButton()).toBeEnabled());
  jest.setSystemTime(morning);
  const [, options] = await save();
  expect(localDateKey(new Date(options.body.recordedAt))).toBe('2026-12-28');
});

test('looks up the new day when the app comes back after midnight', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  jest.useFakeTimers({ now: evening });
  show();
  await waitFor(() => expect(saveButton()).toBeDisabled());
  jest.setSystemTime(morning);
  await act(async () => { listen.mock.calls.forEach(([, handler]) => handler('active')); });
  await waitFor(() => expect(mockRequest).toHaveBeenCalledWith('api/Weight',
    { query: { startDate: '2026-12-28', endDate: '2026-12-28', page: 1, pageSize: 1 } }));
});

test('keeps a date the person typed, even after midnight', async () => {
  jest.useFakeTimers({ now: evening });
  show();
  fireEvent.press(screen.getByRole('button', { name: 'More' }));
  fireEvent.changeText(screen.getByLabelText('Date (YYYY-MM-DD)'), '2026-12-20');
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  jest.setSystemTime(morning);
  const [, options] = await save();
  expect(localDateKey(new Date(options.body.recordedAt))).toBe('2026-12-20');
});

test('keeps Save off while that day is still being checked', async () => {
  mockRequest.mockImplementation(() => new Promise(() => undefined));
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  expect(saveButton()).toBeDisabled();
  expect(screen.getByText('Checking that day…')).toBeOnTheScreen();
});

test('says when that day could not be checked, and still saves', async () => {
  mockRequest.mockImplementation(async (_path: string, options?: { method?: string }) => {
    if (options?.method) return {};
    throw new Error('No connection');
  });
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  expect(await screen.findByText(
    `Could not check whether ${today} already has a weight. If it does, saving replaces it.`,
  )).toBeOnTheScreen();
  const [path] = await save();
  expect(path).toBe('api/Weight');
});

test('says that both are kept when an edited entry moves to a day that has a weight', async () => {
  sameDay = [{ id: 3, weightKg: 62, recordedAt: '2026-11-05T03:00:00.000Z' }];
  show('7');
  fireEvent.press(await screen.findByRole('button', { name: 'More' }));
  expect(screen.queryByText(/You already logged/)).not.toBeOnTheScreen();
  fireEvent.changeText(screen.getByLabelText('Date (YYYY-MM-DD)'), '2026-11-05');
  expect(await screen.findByText(
    'You already logged 62 kg on 2026-11-05. Moving this entry there keeps both.',
  )).toBeOnTheScreen();
});

test('tells a screen reader whether More is open', () => {
  show();
  expect(screen.getByRole('button', { name: 'More' })).toBeCollapsed();
  fireEvent.press(screen.getByRole('button', { name: 'More' }));
  expect(screen.getByRole('button', { name: 'Less' })).toBeExpanded();
});

test('names another day it was opened for and saves to it', async () => {
  show(undefined, '2026-11-21');
  expect(screen.getByText('Sat, Nov 21')).toBeOnTheScreen();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
  const [, options] = await save();
  expect(localDateKey(new Date(options.body.recordedAt))).toBe('2026-11-21');
});

test('does not name today', () => {
  show(undefined, today);
  expect(screen.queryByText(/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d+$/)).toBeNull();
});

test.each(['6,5', '650', '19,9', '400,1', '0', 'abc', '6e1'])('refuses "%s" and names what it takes', async (text) => {
  show();
  fireEvent.changeText(screen.getByLabelText('Weight (kg)'), text);
  expect(await screen.findByText(weekCopy.en.weightRange)).toBeOnTheScreen();
  await act(async () => undefined);
  expect(saveButton()).toBeDisabled();
});

test('takes 20 to 400 kg, and says nothing while the first digit is typed', async () => {
  show();
  const field = screen.getByLabelText('Weight (kg)');
  expect(screen.queryByText(weekCopy.en.weightRange)).toBeNull();
  fireEvent(field, 'focus');
  fireEvent.changeText(field, '6');
  expect(screen.queryByText(weekCopy.en.weightRange)).toBeNull();
  expect(saveButton()).toBeDisabled();
  fireEvent(field, 'blur');
  expect(screen.getByText(weekCopy.en.weightRange)).toBeOnTheScreen();
  for (const text of ['20', '400', '60,5']) {
    fireEvent.changeText(field, text);
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(screen.queryByText(weekCopy.en.weightRange)).toBeNull();
  }
});
