import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState } from 'react-native';
import { colors } from '../../../components/ui';
import type { RequestOptions } from '../../../lib/api-client';
import { localDateKey } from '../../../lib/local-date';
import type { LabelLanguage } from '../../labels/language';
import { AdviceCard } from '../advice-card';
import type { AdviceView } from '../types';

const mockRequest = jest.fn();
let mockProfile: { id: number } | null = { id: 1 };
let mockLanguage: { language: LabelLanguage; ready: boolean } = { language: 'vi', ready: true };

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
const mockIcon = jest.fn();
jest.mock('@expo/vector-icons/MaterialIcons', () => ({ name }: { name: string }) => { mockIcon(name); return null; });
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: mockProfile }),
}));
jest.mock('../../labels/language', () => ({ useLabelLanguage: () => mockLanguage }));

const advice: AdviceView = {
  id: 10, origin: 'ai', language: 'vi', dateKey: localDateKey(new Date()), topic: 'salt', title: 'Muối đang cao',
  observation: 'Bạn ăn ít nhất 11 g muối mỗi ngày.', action: 'Để lại nước dùng.', figures: [], foods: [], coverage: 0.85,
  limitSource: 'japan_2025', sources: [], daysNeeded: 0, hasAllergies: false, askDoctor: false, consent: true,
  aiAvailable: true, aiState: null,
};
const figure = 'ít nhất 11 g muối mỗi ngày';
/** There is no advice, and the AI is not to be asked. */
const figuresOnly: AdviceView = {
  ...advice, id: null, origin: 'figures_only', topic: null, title: null, observation: null, action: null, coverage: null, limitSource: null,
  figures: [{ kind: 'salt_avg', text: figure }],
};
const due: AdviceView = { ...figuresOnly, aiState: 'due' };
const failed: AdviceView = { ...figuresOnly, aiState: 'failed' };
const written: AdviceView = { ...advice, id: 11, action: 'Chọn mì ít muối.' };

const writing = 'AI đang viết lời khuyên hôm nay…';
const notWritten = 'AI chưa viết được lời khuyên.';
const retry = () => screen.getByRole('button', { name: 'Thử lại' });

let today: jest.Mock<Promise<AdviceView>, [LabelLanguage]>;
let generate: jest.Mock<Promise<AdviceView>, [LabelLanguage]>;
let setConsent: jest.Mock;
let queryClient: QueryClient;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

const tree = (shown = true) => (
  <QueryClientProvider client={queryClient}>{shown ? <AdviceCard /> : null}</QueryClientProvider>
);
// React Query tells the screen about a change a moment later.
const settle = (change?: () => void) => act(async () => {
  change?.();
  await new Promise((resolve) => setTimeout(resolve, 20));
});
const refetchToday = () => settle(() => { void queryClient.invalidateQueries({ queryKey: ['advice'] }); });

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile = { id: 1 };
  mockLanguage = { language: 'vi', ready: true };
  today = jest.fn().mockResolvedValue(advice);
  generate = jest.fn().mockResolvedValue(written);
  setConsent = jest.fn().mockResolvedValue({ ok: true });
  mockRequest.mockImplementation((path: string, options: RequestOptions = {}) => {
    const language = options.query?.language as LabelLanguage;
    if (path === 'api/advice/today') return options.method === 'POST' ? generate(language) : today(language);
    if (path !== 'api/advice/consent') throw new Error(`Not expected: ${path}`);
    return setConsent(options.body);
  });
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 15_000, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => { jest.restoreAllMocks(); });

test('shows the advice of today and opens the reasons', async () => {
  render(tree());
  // What to do is the heading; the title of the server would only repeat the sentence below.
  expect(await screen.findByRole('header', { name: 'Để lại nước dùng.' })).toBeOnTheScreen();
  expect(screen.getByText('Lời khuyên hôm nay')).toBeOnTheScreen();
  expect(screen.getByText('Bạn ăn ít nhất 11 g muối mỗi ngày.')).toBeOnTheScreen();
  expect(screen.queryByText('Muối đang cao')).toBeNull();
  expect(screen.getByText('AI viết lời khuyên này. Không thay cho bác sĩ.')).toBeOnTheScreen();
  expect(screen.queryByText('Luôn kiểm tra nhãn nếu bạn bị dị ứng.')).toBeNull();
  expect(screen.getByTestId('advice')).toHaveStyle({ backgroundColor: colors.advice });
  await settle();
  expect(generate).not.toHaveBeenCalled();
  expect(mockIcon).toHaveBeenCalledWith('auto-awesome');

  fireEvent.press(screen.getByRole('button', { name: 'Vì sao?' }));
  expect(router.push).toHaveBeenCalledWith('/advice');
});

describe('new advice', () => {
  test('is asked for by itself, with the figures to read meanwhile', async () => {
    const answer = deferred<AdviceView>();
    today.mockResolvedValue(due);
    generate.mockReturnValue(answer.promise);
    render(tree());
    expect(await screen.findByText(figure)).toBeOnTheScreen();
    await waitFor(() => expect(generate).toHaveBeenCalledWith('vi'));
    expect(screen.getByText(writing)).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();

    await settle(() => answer.resolve(written));
    expect(await screen.findByText('Chọn mì ít muối.')).toBeOnTheScreen();
    expect(screen.queryByText(writing)).toBeNull();
    expect(screen.queryByText(figure)).toBeNull();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  test('is asked for once across renders, remounts and refetches, also while it is being written', async () => {
    const answer = deferred<AdviceView>();
    today.mockResolvedValue(due);
    generate.mockReturnValue(answer.promise);
    const view = render(tree());
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
    view.rerender(tree());
    view.rerender(tree(false));
    view.rerender(tree());
    expect(screen.getByText(writing)).toBeOnTheScreen();
    await refetchToday();
    view.rerender(tree(false));
    today.mockResolvedValue(written);
    await settle(() => answer.resolve(written));
    view.rerender(tree());
    expect(await screen.findByText('Chọn mì ít muối.')).toBeOnTheScreen();
    await refetchToday();
    await settle();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  test('is asked for once more in another language', async () => {
    today.mockImplementation(async (language) => ({ ...due, language }));
    generate.mockRejectedValue(new Error('timeout'));
    const view = render(tree());
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
    mockLanguage = { language: 'ja', ready: true };
    view.rerender(tree());
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(2));
    mockLanguage = { language: 'vi', ready: true };
    view.rerender(tree());
    await settle();
    expect(generate.mock.calls).toEqual([['vi'], ['ja']]);
  });

  test('is asked for again when the advice of today no longer suits, such as with a new allergy', async () => {
    today.mockResolvedValue(due);
    render(tree());
    expect(await screen.findByText('Chọn mì ít muối.')).toBeOnTheScreen();
    generate.mockResolvedValue({ ...written, id: 12, action: 'Ăn thêm rau.' });
    await refetchToday();
    expect(await screen.findByText('Ăn thêm rau.')).toBeOnTheScreen();
    expect(generate).toHaveBeenCalledTimes(2);
  });

  test('is asked for again also when the first advice came while Today was not on screen', async () => {
    const answer = deferred<AdviceView>();
    today.mockResolvedValue(due);
    generate.mockReturnValueOnce(answer.promise).mockResolvedValue({ ...written, id: 12, action: 'Ăn thêm rau.' });
    const view = render(tree());
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
    view.rerender(tree(false));
    await settle(() => answer.resolve(written));
    // An allergy is added there.
    queryClient.setQueriesData({ queryKey: ['advice'] }, due);
    view.rerender(tree());
    expect(await screen.findByText('Ăn thêm rau.')).toBeOnTheScreen();
    expect(generate).toHaveBeenCalledTimes(2);
  });

  test('is not asked for from an old answer while a newer one is loading', async () => {
    queryClient.setQueryData(['advice', 1, localDateKey(new Date()), 'vi'], due, { updatedAt: Date.now() - 60_000 });
    const newer = deferred<AdviceView>();
    today.mockReturnValue(newer.promise);
    render(tree());
    await settle();
    expect(screen.getByText(figure)).toBeOnTheScreen();
    expect(generate).not.toHaveBeenCalled();
    await settle(() => newer.resolve(written));
    await settle();
    expect(generate).not.toHaveBeenCalled();
  });

  test('coming back from the background asks for today first', async () => {
    let onChange: ((state: 'active' | 'background') => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      onChange = listener as typeof onChange;
      return { remove: jest.fn() } as never;
    });
    render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    const next = deferred<AdviceView>();
    today.mockReturnValue(next.promise);
    act(() => onChange?.('background'));
    expect(today).toHaveBeenCalledTimes(1);
    act(() => onChange?.('active'));
    await waitFor(() => expect(today).toHaveBeenCalledTimes(2));
    expect(generate).not.toHaveBeenCalled();
    await settle(() => next.resolve(due));
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
  });

  test.each([null, false])('is never asked for with consent %s', async (consent) => {
    today.mockResolvedValue({ ...due, consent });
    render(tree());
    expect(await screen.findByText(figure)).toBeOnTheScreen();
    await settle();
    expect(generate).not.toHaveBeenCalled();
    expect(screen.queryByText(writing)).toBeNull();
  });

  test('is dropped when consent was withdrawn meanwhile', async () => {
    const answer = deferred<AdviceView>();
    today.mockResolvedValue(due);
    generate.mockReturnValue(answer.promise);
    render(tree());
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
    await settle(() => {
      queryClient.setQueriesData<AdviceView>({ queryKey: ['advice'] }, (view) => view && { ...view, consent: false });
    });
    await settle(() => answer.resolve(written));
    await settle();
    expect(screen.queryByText('Chọn mì ít muối.')).toBeNull();
  });

  test('waits for the saved language', async () => {
    mockLanguage = { language: 'en', ready: false };
    render(tree());
    await settle();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('when the AI could not write', () => {
  test('keeps the figures and asks again only when the person wants it', async () => {
    today.mockResolvedValue(due);
    generate.mockResolvedValue(failed);
    render(tree());
    expect(await screen.findByText(notWritten)).toBeOnTheScreen();
    expect(screen.getByText(figure)).toBeOnTheScreen();
    expect(screen.queryByText(writing)).toBeNull();
    today.mockResolvedValue(failed);
    await refetchToday();
    expect(generate).toHaveBeenCalledTimes(1);

    const answer = deferred<AdviceView>();
    generate.mockReturnValue(answer.promise);
    await settle(() => fireEvent.press(retry()));
    expect(generate).toHaveBeenCalledTimes(2);
    expect(screen.getByText(writing)).toBeOnTheScreen();
    expect(screen.queryByText(notWritten)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    await settle(() => answer.resolve(written));
    expect(screen.getByText('Chọn mì ít muối.')).toBeOnTheScreen();
  });

  test('takes two quick taps as one', async () => {
    const answer = deferred<AdviceView>();
    today.mockResolvedValue(failed);
    generate.mockReturnValue(answer.promise);
    render(tree());
    await screen.findByText(notWritten);
    const button = retry();
    await settle(() => { fireEvent.press(button); fireEvent.press(button); });
    expect(generate).toHaveBeenCalledTimes(1);
    await settle(() => answer.resolve(written));
  });

  test('says so too when the server was not reached, and does not ask by itself again', async () => {
    today.mockResolvedValue(due);
    generate.mockRejectedValue(new Error('Network request failed'));
    render(tree());
    expect(await screen.findByText(notWritten)).toBeOnTheScreen();
    await settle();
    await refetchToday();
    expect(generate).toHaveBeenCalledTimes(1);

    generate.mockResolvedValue(written);
    await settle(() => fireEvent.press(retry()));
    expect(await screen.findByText('Chọn mì ít muối.')).toBeOnTheScreen();
  });

  test('looks for advice that the server finished although no answer came', async () => {
    today.mockResolvedValueOnce(due).mockResolvedValue(written);
    generate.mockRejectedValue(new Error('timeout'));
    render(tree());
    expect(await screen.findByText('Chọn mì ít muối.')).toBeOnTheScreen();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  test('offers a retry also while the phone is offline', async () => {
    today.mockResolvedValueOnce(due).mockRejectedValue(new Error('Network request failed'));
    generate.mockRejectedValue(new Error('Network request failed'));
    onlineManager.setOnline(false);
    try {
      queryClient.setQueryData(['advice', 1, localDateKey(new Date()), 'vi'], due);
      render(tree());
      expect(await screen.findByText(notWritten)).toBeOnTheScreen();
      expect(retry()).toBeOnTheScreen();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  test('promises new advice for tomorrow when no turn is left', async () => {
    today.mockResolvedValue({ ...figuresOnly, aiState: 'used_up' });
    render(tree());
    expect(await screen.findByText('Ngày mai sẽ có lời khuyên mới.')).toBeOnTheScreen();
    expect(screen.getByText(figure)).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
    await settle();
    expect(generate).not.toHaveBeenCalled();
  });

  test('says nothing about the AI when there is nothing to ask it', async () => {
    today.mockResolvedValue(figuresOnly);
    render(tree());
    expect(await screen.findByText(figure)).toBeOnTheScreen();
    await settle();
    expect(screen.queryByText(/AI/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(generate).not.toHaveBeenCalled();
  });
});

test('waits for advice that is being written elsewhere, without asking for it', async () => {
  jest.useFakeTimers();
  try {
    today.mockResolvedValue({ ...figuresOnly, aiState: 'running' });
    render(tree());
    expect(await screen.findByText(writing)).toBeOnTheScreen();
    today.mockResolvedValue(written);
    await act(async () => { await jest.advanceTimersByTimeAsync(5_100); });
    expect(screen.getByText('Chọn mì ít muối.')).toBeOnTheScreen();
    expect(generate).not.toHaveBeenCalled();
    const reads = today.mock.calls.length;
    await act(async () => { await jest.advanceTimersByTimeAsync(60_000); });
    expect(today).toHaveBeenCalledTimes(reads);
  } finally {
    screen.unmount();
    jest.useRealTimers();
  }
});

describe('the question about AI', () => {
  const title = 'Cho phép AI viết lời khuyên cho bạn?';
  const unasked: AdviceView = { ...figuresOnly, consent: null };
  const turnOn = 'Bật lời khuyên từ AI trong Hồ sơ.';

  test('stands below the figures and says what is sent', async () => {
    today.mockResolvedValue(unasked);
    render(tree());
    expect(await screen.findByText(title)).toBeOnTheScreen();
    expect(screen.getByText(/^Để viết lời khuyên, app gửi tới dịch vụ AI bên ngoài/)).toBeOnTheScreen();
    const text = JSON.stringify(screen.toJSON());
    expect(text.indexOf(figure)).toBeLessThan(text.indexOf(title));
    await settle();
    expect(setConsent).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });

  test('is not asked again after "No, thanks"', async () => {
    today.mockResolvedValueOnce(unasked).mockResolvedValue({ ...figuresOnly, consent: false });
    const view = render(tree());
    fireEvent.press(await screen.findByRole('button', { name: 'Không, cảm ơn' }));
    await settle();
    expect(setConsent.mock.calls).toEqual([[{ allowed: false }]]);
    expect(screen.queryByText(title)).toBeNull();
    view.rerender(tree(false));
    view.rerender(tree());
    await settle();
    expect(screen.getByText(figure)).toBeOnTheScreen();
    expect(screen.queryByText(title)).toBeNull();
    // Where to find it later.
    expect(screen.getByText(turnOn)).toBeOnTheScreen();
    expect(generate).not.toHaveBeenCalled();
  });

  test('lets the AI write only once the yes was saved', async () => {
    const saved = deferred<unknown>();
    setConsent.mockReturnValue(saved.promise);
    today.mockResolvedValueOnce(unasked).mockResolvedValue(due);
    render(tree());
    const yes = await screen.findByRole('button', { name: 'Cho phép' });
    await settle(() => fireEvent.press(yes));
    expect(setConsent.mock.calls).toEqual([[{ allowed: true }]]);
    expect(generate).not.toHaveBeenCalled();
    await settle(() => saved.resolve({ ok: true }));
    expect(await screen.findByText('Chọn mì ít muối.')).toBeOnTheScreen();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  test('comes back when the choice could not be saved', async () => {
    setConsent.mockRejectedValue(new Error('Network request failed'));
    today.mockResolvedValue(unasked);
    render(tree());
    fireEvent.press(await screen.findByRole('button', { name: 'Cho phép' }));
    await settle();
    expect(screen.getByText(title)).toBeOnTheScreen();
    expect(screen.getByText('Chưa lưu được lựa chọn này. Hãy thử lại.')).toBeOnTheScreen();
    expect(generate).not.toHaveBeenCalled();
  });

  test.each<[string, Partial<AdviceView>]>([
    ['after a no', { consent: false }], ['after a yes', { consent: true }],
    ['when AI is not available', { consent: null, aiAvailable: false }],
  ])('is not asked %s', async (_name, change) => {
    today.mockResolvedValue({ ...figuresOnly, ...change });
    render(tree());
    expect(await screen.findByText(figure)).toBeOnTheScreen();
    expect(screen.queryByText(title)).toBeNull();
  });

  test.each<[string, Partial<AdviceView>]>([
    ['who agreed', { consent: true }], ['who cannot have AI advice', { consent: false, aiAvailable: false }],
  ])('does not point to Profile for a person %s', async (_name, change) => {
    today.mockResolvedValue({ ...figuresOnly, ...change });
    render(tree());
    expect(await screen.findByText(figure)).toBeOnTheScreen();
    expect(screen.queryByText(turnOn)).toBeNull();
  });
});

describe('without advice', () => {
  // Only advice has the green card and the drawing.
  const plain = () => {
    expect(screen.getByTestId('advice')).toHaveStyle({ backgroundColor: colors.surface });
    expect(screen.queryByTestId(/^art-/, { includeHiddenElements: true })).toBeNull();
  };

  test('says how many days are missing', async () => {
    today.mockResolvedValue({
      ...advice, id: null, origin: 'not_enough_data', topic: null, title: null, observation: null, action: null, daysNeeded: 2,
    });
    render(tree());
    expect(await screen.findByText('Ghi thêm 2 ngày để có lời khuyên đầu tiên.')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
    plain();
  });

  test('shows only the figures, and the doctor sentence when needed', async () => {
    today.mockResolvedValue({ ...figuresOnly, aiAvailable: false, askDoctor: true });
    render(tree());
    expect(await screen.findByText(figure)).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Số liệu của bạn' })).toBeOnTheScreen();
    plain();
    expect(screen.getByText('Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng về mức phù hợp với bạn.')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('never shows a sentence that the AI did not write', async () => {
    // As an earlier server would answer.
    today.mockResolvedValue({ ...advice, origin: 'fixed' as never, figures: figuresOnly.figures });
    render(tree());
    expect(await screen.findByText(figure)).toBeOnTheScreen();
    expect(screen.queryByText('Để lại nước dùng.')).toBeNull();
    plain();
  });

  test('has its own sentence when there are no figures', async () => {
    today.mockResolvedValue({ ...figuresOnly, figures: [] });
    render(tree());
    expect(await screen.findByText(/^Chưa có số liệu để hiện\./)).toBeOnTheScreen();
    expect(screen.queryByText(/Hãy hỏi bác sĩ/)).toBeNull();
  });

  test('shows nothing when the server has no advice or cannot be reached', async () => {
    today.mockRejectedValue(new Error('Request failed (404).'));
    render(tree());
    await waitFor(() => expect(today).toHaveBeenCalled());
    await settle();
    expect(screen.toJSON()).toBeNull();
  });

  test('keeps what it had when a refetch fails', async () => {
    render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    today.mockRejectedValue(new Error('Network request failed'));
    await refetchToday();
    expect(screen.getByText('Để lại nước dùng.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

test('asks for no opinion: "Vì sao?" is the only button', async () => {
  render(tree());
  await screen.findByText('Để lại nước dùng.');
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Vì sao?' })).toBeOnTheScreen();
  expect(screen.queryByText(/Hữu ích|Không hợp/)).toBeNull();
});

describe('the drawing', () => {
  const phone = (width: number, fontScale: number) => jest.spyOn(jest.requireActual<typeof import('react-native')>('react-native'),
    'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 2, fontScale });
  const long = 'Khi mua đồ đóng gói, so dòng 食塩相当量 (muối) tính trên cùng một lượng và chọn gói có số thấp hơn.';
  const hidden = { includeHiddenElements: true };
  const json = () => JSON.stringify(screen.toJSON());

  test.each(['salt', 'saturated_fat', 'energy', 'weight', 'water', 'habit'] as const)('follows the topic %s, silently', async (topic) => {
    today.mockResolvedValue({ ...advice, topic });
    render(tree());
    await screen.findByText('Để lại nước dùng.');
    expect(screen.getByTestId(`art-${topic}`, hidden)).toBeOnTheScreen();
    expect(screen.queryByTestId(`art-${topic}`)).toBeNull();
  });

  test.each<[string, number, number, string, boolean]>([
    ['beside a short sentence', 390, 1, 'Khi ăn món nước, để lại phần nước dùng.', true],
    ['beside a short sentence on a narrow phone', 320, 1, 'Khi ăn món nước, để lại phần nước dùng.', true],
    ['below a long sentence', 390, 1, long, false],
    ['below large text', 390, 2, 'Khi ăn món nước, để lại phần nước dùng.', false],
  ])('stands %s', async (_name, width, fontScale, action, beside) => {
    phone(width, fontScale);
    today.mockResolvedValue({ ...advice, action });
    render(tree());
    await screen.findByText(action);
    expect(json().indexOf('art-salt') < json().indexOf('Bạn ăn ít nhất')).toBe(beside);
  });

  test('is left out for a topic this app does not know', async () => {
    today.mockResolvedValue({ ...advice, topic: 'sleep' as never });
    render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    expect(screen.queryByTestId(/^art-/, hidden)).toBeNull();
  });
});

test('asks for the advice of the new day when midnight passes with the app open', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 23, 59) });
  try {
    render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    expect(today).toHaveBeenCalledTimes(1);
    today.mockResolvedValue({ ...advice, id: 12, dateKey: '2026-12-29', action: 'Lời khuyên của ngày mới.' });
    await act(async () => { await jest.advanceTimersByTimeAsync(61_000); });
    await act(async () => { await jest.advanceTimersByTimeAsync(20); });
    expect(screen.getByText('Lời khuyên của ngày mới.')).toBeOnTheScreen();
    expect(screen.queryByText('Để lại nước dùng.')).toBeNull();
    expect(today).toHaveBeenCalledTimes(2);
  } finally {
    screen.unmount();
    jest.useRealTimers();
  }
});

test('asks the AI again on the new day, also after a day without an answer', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 23, 59) });
  try {
    today.mockResolvedValue({ ...due, dateKey: '2026-12-28' });
    generate.mockRejectedValue(new Error('Network request failed'));
    render(tree());
    expect(await screen.findByText(notWritten)).toBeOnTheScreen();
    expect(generate).toHaveBeenCalledTimes(1);

    today.mockResolvedValue({ ...due, dateKey: '2026-12-29' });
    generate.mockResolvedValue({ ...written, dateKey: '2026-12-29' });
    await act(async () => { await jest.advanceTimersByTimeAsync(61_000); });
    await act(async () => { await jest.advanceTimersByTimeAsync(20); });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Chọn mì ít muối.')).toBeOnTheScreen();
  } finally {
    screen.unmount();
    jest.useRealTimers();
  }
});

test('looks again when the server was still on the day before', async () => {
  jest.useFakeTimers();
  try {
    today.mockResolvedValue({ ...advice, dateKey: '2020-01-01' });
    render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    today.mockResolvedValue({ ...written, dateKey: localDateKey(new Date()) });
    await act(async () => { await jest.advanceTimersByTimeAsync(60_100); });
    expect(screen.getByText('Chọn mì ít muối.')).toBeOnTheScreen();
    expect(today).toHaveBeenCalledTimes(2);
  } finally {
    screen.unmount();
    jest.useRealTimers();
  }
});

test('reminds people with an allergy to read the label', async () => {
  today.mockResolvedValue({ ...advice, hasAllergies: true });
  render(tree());
  expect(await screen.findByText('Luôn kiểm tra nhãn nếu bạn bị dị ứng.')).toBeOnTheScreen();
});

describe('another account', () => {
  const other: AdviceView = { ...advice, id: 20, action: 'Lời khuyên của người sau.' };

  test('never sees the advice of the previous person', async () => {
    const view = render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    mockProfile = null;
    view.rerender(tree());
    expect(screen.toJSON()).toBeNull();

    const answer = deferred<AdviceView>();
    today.mockReturnValue(answer.promise);
    mockProfile = { id: 2 };
    view.rerender(tree());
    expect(screen.queryByText('Để lại nước dùng.')).toBeNull();
    await settle(() => answer.resolve(other));
    expect(await screen.findByText('Lời khuyên của người sau.')).toBeOnTheScreen();
  });

  test('gets advice of its own when the AI could not write for the previous person', async () => {
    today.mockResolvedValue(due);
    generate.mockRejectedValue(new Error('Network request failed'));
    const view = render(tree());
    expect(await screen.findByText(notWritten)).toBeOnTheScreen();
    act(() => queryClient.clear());
    generate.mockResolvedValue(other);
    mockProfile = { id: 2 };
    view.rerender(tree());
    expect(await screen.findByText('Lời khuyên của người sau.')).toBeOnTheScreen();
    expect(generate).toHaveBeenCalledTimes(2);
  });

  test('does not receive a late answer meant for the previous person', async () => {
    const late = deferred<AdviceView>();
    today.mockResolvedValue(due);
    generate.mockReturnValue(late.promise);
    const view = render(tree());
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));

    act(() => queryClient.clear());
    today.mockResolvedValue(other);
    mockProfile = { id: 2 };
    view.rerender(tree());
    expect(await screen.findByText('Lời khuyên của người sau.')).toBeOnTheScreen();
    await settle(() => late.resolve(written));
    await settle();
    expect(screen.getByText('Lời khuyên của người sau.')).toBeOnTheScreen();
    expect(JSON.stringify(queryClient.getQueryCache().getAll().map(({ state }) => state.data))).not.toContain(written.action);
  });
});
