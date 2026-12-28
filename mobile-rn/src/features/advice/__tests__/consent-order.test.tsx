import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { RequestOptions } from '../../../lib/api-client';
import { AdviceCard } from '../advice-card';
import { AdviceSwitch } from '../advice-switch';
import type { AdviceView } from '../types';

const mockRequest = jest.fn();

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }),
}));
jest.mock('../../labels/language', () => ({ useLabelLanguage: () => ({ language: 'vi', ready: true }) }));

const written = 'AI viết câu này.';
/** The choice on the server. AI is always due once allowed. */
let saved: boolean | null;
let puts: { allowed: boolean; succeed(): void; loseReply(): void; fail(): void }[];
let generated: number;
let today: jest.Mock;
let queryClient: QueryClient;

const view = (action = 'Để lại nước dùng.') => ({
  id: 10, origin: 'fixed', language: 'vi', dateKey: '2026-12-28', topic: 'salt', title: 'Muối đang cao', observation: null,
  action, figures: [], foods: [], coverage: null, limitSource: null, sources: [], daysNeeded: 0, hasAllergies: false,
  askDoctor: false, consent: saved, aiAvailable: true, canGenerate: saved === true, feedback: null,
}) satisfies AdviceView;

const settle = (change?: () => void) => act(async () => {
  change?.();
  await new Promise((resolve) => setTimeout(resolve, 20));
});
const refetch = () => settle(() => { void queryClient.invalidateQueries({ queryKey: ['advice'] }); });
const toggle = () => screen.getByRole('switch', { name: 'Lời khuyên từ AI' });
const choose = (allowed: boolean) => fireEvent(toggle(), 'valueChange', allowed);
const yes = () => screen.getByRole('button', { name: 'Cho phép' });
const failure = 'Chưa lưu được lựa chọn này. Hãy thử lại.';

async function open(consent: boolean | null) {
  saved = consent;
  render(<QueryClientProvider client={queryClient}><AdviceCard /><AdviceSwitch /></QueryClientProvider>);
  await waitFor(() => expect(toggle()).toBeOnTheScreen());
  await settle();
}

beforeEach(() => {
  puts = [];
  generated = 0;
  today = jest.fn(async () => view());
  mockRequest.mockReset().mockImplementation((path: string, options: RequestOptions = {}) => {
    if (path === 'api/advice/today') {
      if (options.method !== 'POST') return today();
      generated += 1;
      return Promise.resolve({ ...view(written), id: 11, origin: 'ai', canGenerate: false });
    }
    const { allowed } = options.body as { allowed: boolean };
    return new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Network request failed'));
      puts.push({
        allowed, fail,
        succeed: () => { saved = allowed; resolve({ ok: true }); },
        loseReply: () => { saved = allowed; fail(); },
      });
    });
  });
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 15_000, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

test('both controls wait while an answer is being saved', async () => {
  await open(null);
  await settle(() => fireEvent.press(yes()));
  expect(toggle().props.disabled).toBe(true);
  expect(toggle().props.value).toBe(true);
  expect(screen.queryByRole('button', { name: 'Cho phép' })).toBeNull();
  await settle(() => puts[0].succeed());
  expect(toggle().props.disabled).toBe(false);
  expect(generated).toBe(1);
});

test('a slow yes on the card followed by off on the switch ends off', async () => {
  await open(null);
  // Both before the screen could be drawn again.
  await settle(() => { fireEvent.press(yes()); choose(false); });
  expect(puts.map(({ allowed }) => allowed)).toEqual([true]);
  expect(toggle().props.value).toBe(false);

  const reads = today.mock.calls.length;
  await settle(() => puts[0].succeed());
  expect(puts.map(({ allowed }) => allowed)).toEqual([true, false]);
  expect(today).toHaveBeenCalledTimes(reads);
  expect(toggle().props.value).toBe(false);
  await settle(() => puts[1].succeed());
  expect(today).toHaveBeenCalledTimes(reads + 1);
  expect(toggle().props.value).toBe(false);
  expect(generated).toBe(0);
});

test('a refetch during a slow off neither turns it back on nor asks the AI', async () => {
  saved = true;
  today.mockResolvedValueOnce({ ...view(), canGenerate: false });
  await open(true);
  expect(generated).toBe(0);
  await settle(() => choose(false));
  await refetch();
  expect(toggle().props.value).toBe(false);
  expect(generated).toBe(0);

  // This one was read before the answer was saved, and arrives after it.
  let arrive!: (late: AdviceView) => void;
  today.mockReturnValueOnce(new Promise((resolve) => { arrive = resolve; }));
  const old = view();
  await refetch();
  await settle(() => puts[0].succeed());
  await settle(() => arrive(old));
  expect(toggle().props.value).toBe(false);
  expect(generated).toBe(0);
});

test('a failed off is not followed by an AI request until the person chooses again', async () => {
  saved = true;
  today.mockResolvedValueOnce({ ...view(), canGenerate: false });
  await open(true);
  await settle(() => choose(false));
  await settle(() => puts[0].fail());
  expect(toggle().props.value).toBe(true);
  expect(screen.getByText(failure)).toBeOnTheScreen();
  await refetch();
  expect(generated).toBe(0);

  await settle(() => choose(true));
  await settle(() => puts[1].succeed());
  expect(generated).toBe(1);
});

test('the failure is not named when the choice was saved after all', async () => {
  saved = true;
  today.mockResolvedValueOnce({ ...view(), canGenerate: false });
  await open(true);
  await settle(() => choose(false));
  await settle(() => puts[0].loseReply());
  expect(toggle().props.value).toBe(false);
  expect(screen.queryByText(failure)).toBeNull();
  expect(generated).toBe(0);
});
