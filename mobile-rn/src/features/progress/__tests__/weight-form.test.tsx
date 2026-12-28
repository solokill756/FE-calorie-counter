import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import WeightEditor from '../../../app/weight/form';
import { localDateKey } from '../../../lib/local-date';

const mockRequest = jest.fn();
let mockParams: { id?: string } = {};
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

function show(id?: string) {
  mockParams = { id };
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

async function save() {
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
  const button = screen.getByRole('button', { name: 'Save weight' });
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(writes()).toHaveLength(1);
});
