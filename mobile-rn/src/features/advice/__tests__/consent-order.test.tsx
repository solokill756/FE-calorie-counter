import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { RequestOptions } from '../../../lib/api-client';
import { localDateKey } from '../../../lib/local-date';
import type { LabelLanguage } from '../../labels/language';
import { AdviceCard } from '../advice-card';
import { AdviceSwitch } from '../advice-switch';
import type { AdviceView } from '../types';

const mockRequest = jest.fn();
let mockLanguage: LabelLanguage = 'vi';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }),
}));
jest.mock('../../labels/language', () => ({ useLabelLanguage: () => ({ language: mockLanguage, ready: true }) }));

const written = 'AI viết câu này.';
/** The choice on the server. AI is always due once allowed. */
let saved: boolean | null;
let puts: { allowed: boolean; succeed(): void; loseReply(): void; fail(): void }[];
let generated: number;
let generatedView: Partial<AdviceView>;
let today: jest.Mock;
let queryClient: QueryClient;

const view = () => ({
  id: null, origin: 'figures_only', language: mockLanguage, dateKey: localDateKey(new Date()), topic: null, title: null, observation: null,
  action: null, figures: [], foods: [], coverage: null, limitSource: null, sources: [], daysNeeded: 0, hasAllergies: false,
  askDoctor: false, consent: saved, aiAvailable: true, aiState: saved === true ? 'due' : null,
}) satisfies AdviceView;

const settle = (change?: () => void) => act(async () => {
  change?.();
  await new Promise((resolve) => setTimeout(resolve, 20));
});
const refetch = () => settle(() => { void queryClient.invalidateQueries({ queryKey: ['advice'] }); });
const toggle = () => screen.getByRole('switch');
const choose = (allowed: boolean) => fireEvent(toggle(), 'valueChange', allowed);
const yes = () => screen.getByRole('button', { name: 'Cho phép' });
const failure = 'Chưa lưu được lựa chọn này. Hãy thử lại.';

const tree = () => <QueryClientProvider client={queryClient}><AdviceCard /><AdviceSwitch /></QueryClientProvider>;

async function open(consent: boolean | null) {
  saved = consent;
  render(tree());
  await waitFor(() => expect(toggle()).toBeOnTheScreen());
  await settle();
}

beforeEach(() => {
  puts = [];
  generated = 0;
  generatedView = {};
  mockLanguage = 'vi';
  today = jest.fn(async () => view());
  mockRequest.mockReset().mockImplementation((path: string, options: RequestOptions = {}) => {
    if (path === 'api/advice/today') {
      if (options.method !== 'POST') return today(options.query?.language);
      generated += 1;
      return Promise.resolve({ ...view(), action: written, id: 11, origin: 'ai', aiState: null, ...generatedView });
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
  today.mockResolvedValueOnce({ ...view(), aiState: null });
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
  today.mockResolvedValueOnce({ ...view(), aiState: null });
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
  today.mockResolvedValueOnce({ ...view(), aiState: null });
  await open(true);
  await settle(() => choose(false));
  await settle(() => puts[0].loseReply());
  expect(toggle().props.value).toBe(false);
  expect(screen.queryByText(failure)).toBeNull();
  expect(generated).toBe(0);
});

test.each([[true, false], [false, true]])('gives up on an answer that never arrives: from %s to %s', async (before, after) => {
  saved = before;
  today.mockResolvedValue({ ...view(), aiState: null });
  await open(before);
  jest.useFakeTimers();
  try {
    const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
    act(() => { choose(after); });
    await wait(14_900);
    expect(toggle().props).toMatchObject({ value: after, disabled: true });
    expect(screen.queryByText(failure)).toBeNull();
    today.mockResolvedValue(view());
    await wait(200);
    await wait(20);
    expect(toggle().props).toMatchObject({ value: before, disabled: false });
    expect(screen.getByText(failure)).toBeOnTheScreen();
    expect(generated).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});

test('asks again when the AI answer says that consent is gone', async () => {
  generatedView = { consent: false };
  today.mockImplementationOnce(async () => { const first = view(); saved = false; return first; });
  await open(true);
  expect(generated).toBe(1);
  expect(today).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(written)).toBeNull();
  expect(toggle().props.value).toBe(false);
});

test('an old answer in another language is not kept after an off', async () => {
  saved = true;
  today.mockResolvedValueOnce({ ...view(), aiState: null });
  await open(true);

  let arrive!: (late: AdviceView) => void;
  today.mockReturnValueOnce(new Promise((resolve) => { arrive = resolve; }));
  mockLanguage = 'ja';
  const old = view();
  screen.rerender(tree());
  await settle();
  mockLanguage = 'vi';
  screen.rerender(tree());
  await settle(() => choose(false));
  await settle(() => puts[0].succeed());
  await settle(() => arrive(old));

  const reads = () => today.mock.calls.filter(([language]) => language === 'ja').length;
  expect(reads()).toBe(1);
  mockLanguage = 'ja';
  screen.rerender(tree());
  await settle();
  expect(reads()).toBe(2);
  expect(toggle().props.value).toBe(false);
  expect(generated).toBe(0);
});

test('the choice is sent at once, also when the phone seems to be offline', async () => {
  await open(null);
  onlineManager.setOnline(false);
  try {
    await settle(() => choose(false));
    expect(puts).toHaveLength(1);
    await settle(() => puts[0].fail());
    expect(screen.getAllByText(failure)).not.toHaveLength(0);
  } finally {
    onlineManager.setOnline(true);
  }
});
