import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState } from 'react-native';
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

const fixed: AdviceView = {
  id: 10, origin: 'fixed', language: 'vi', dateKey: '2026-12-28', topic: 'salt', title: 'Muối đang cao',
  observation: 'Bạn ăn ít nhất 11 g muối mỗi ngày.', action: 'Để lại nước dùng.', figures: [], foods: [], coverage: 0.85,
  limitSource: 'japan_2025', sources: [], daysNeeded: 0, hasAllergies: false, askDoctor: false, consent: true,
  aiAvailable: true, canGenerate: false, feedback: null,
};
const waiting: AdviceView = { ...fixed, canGenerate: true };
const written: AdviceView = { ...fixed, id: 11, origin: 'ai', action: 'Chọn mì ít muối.' };

let today: jest.Mock<Promise<AdviceView>, [LabelLanguage]>;
let generate: jest.Mock<Promise<AdviceView>, [LabelLanguage]>;
let feedback: jest.Mock;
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
  today = jest.fn().mockResolvedValue(fixed);
  generate = jest.fn().mockResolvedValue(written);
  feedback = jest.fn().mockResolvedValue({ ok: true });
  setConsent = jest.fn().mockResolvedValue({ ok: true });
  mockRequest.mockImplementation((path: string, options: RequestOptions = {}) => {
    const language = options.query?.language as LabelLanguage;
    if (path === 'api/advice/today') return options.method === 'POST' ? generate(language) : today(language);
    return path === 'api/advice/consent' ? setConsent(options.body) : feedback(path, options);
  });
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 15_000, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => { jest.restoreAllMocks(); });

test('shows the advice of today and opens the reasons', async () => {
  render(tree());
  expect(await screen.findByText('Muối đang cao')).toBeOnTheScreen();
  expect(screen.getByText('Bạn ăn ít nhất 11 g muối mỗi ngày.')).toBeOnTheScreen();
  expect(screen.getByText('Để lại nước dùng.')).toBeOnTheScreen();
  expect(screen.queryByText('AI viết lời khuyên này. Không thay cho bác sĩ.')).toBeNull();
  expect(screen.queryByText('Luôn kiểm tra nhãn nếu bạn bị dị ứng.')).toBeNull();
  await settle();
  expect(generate).not.toHaveBeenCalled();
  // The AI symbol belongs to advice the AI wrote.
  expect(mockIcon).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole('button', { name: 'Vì sao?' }));
  expect(router.push).toHaveBeenCalledWith('/advice');
});

describe('new advice', () => {
  test('replaces the old advice, which stays readable while waiting', async () => {
    const answer = deferred<AdviceView>();
    today.mockResolvedValue(waiting);
    generate.mockReturnValue(answer.promise);
    render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    await waitFor(() => expect(generate).toHaveBeenCalledWith('vi'));
    expect(screen.getByText('Để lại nước dùng.')).toBeOnTheScreen();

    await settle(() => answer.resolve(written));
    expect(await screen.findByText('Chọn mì ít muối.')).toBeOnTheScreen();
    expect(screen.getByText('AI viết lời khuyên này. Không thay cho bác sĩ.')).toBeOnTheScreen();
    expect(mockIcon).toHaveBeenCalledWith('auto-awesome');
    expect(generate).toHaveBeenCalledTimes(1);
  });

  test('keeps the old advice quietly when it fails, and does not ask again', async () => {
    today.mockResolvedValue(waiting);
    generate.mockRejectedValue(new Error('Network request failed'));
    render(tree());
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
    await settle();
    await refetchToday();
    await settle();
    expect(screen.getByText('Để lại nước dùng.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  test('is asked for once across renders, remounts and refetches, also while it is being written', async () => {
    const answer = deferred<AdviceView>();
    today.mockResolvedValue(waiting);
    generate.mockReturnValue(answer.promise);
    const view = render(tree());
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
    view.rerender(tree());
    view.rerender(tree(false));
    view.rerender(tree());
    await refetchToday();
    view.rerender(tree(false));
    await settle(() => answer.resolve({ ...waiting, action: 'Vẫn câu soạn sẵn.' }));
    view.rerender(tree());
    expect(await screen.findByText('Vẫn câu soạn sẵn.')).toBeOnTheScreen();
    await refetchToday();
    await settle();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  test('is asked for once more in another language', async () => {
    today.mockImplementation(async (language) => ({ ...waiting, language, id: 10 }));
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

  test('is not asked for from an old answer while a newer one is loading', async () => {
    queryClient.setQueryData(['advice', 1, localDateKey(new Date()), 'vi'], waiting, { updatedAt: Date.now() - 60_000 });
    const newer = deferred<AdviceView>();
    today.mockReturnValue(newer.promise);
    render(tree());
    await settle();
    expect(screen.getByText('Để lại nước dùng.')).toBeOnTheScreen();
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
    await settle(() => next.resolve(waiting));
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
  });

  test.each([null, false])('is never asked for with consent %s', async (consent) => {
    today.mockResolvedValue({ ...waiting, consent });
    render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    await settle();
    expect(generate).not.toHaveBeenCalled();
  });

  test('is dropped when consent was withdrawn meanwhile', async () => {
    const answer = deferred<AdviceView>();
    today.mockResolvedValue(waiting);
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

describe('the question about AI', () => {
  const title = 'Cho phép AI viết lời khuyên cho bạn?';
  const unasked: AdviceView = { ...fixed, consent: null };

  test('stands below the prepared advice and says what is sent', async () => {
    today.mockResolvedValue(unasked);
    render(tree());
    expect(await screen.findByText(title)).toBeOnTheScreen();
    expect(screen.getByText(/^Để viết lời khuyên, app gửi tới dịch vụ AI bên ngoài/)).toBeOnTheScreen();
    const text = JSON.stringify(screen.toJSON());
    expect(text.indexOf('Để lại nước dùng.')).toBeLessThan(text.indexOf(title));
    await settle();
    expect(setConsent).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
  });

  test('is not asked again after "No, thanks"', async () => {
    today.mockResolvedValueOnce(unasked).mockResolvedValue({ ...fixed, consent: false });
    const view = render(tree());
    fireEvent.press(await screen.findByRole('button', { name: 'Không, cảm ơn' }));
    await settle();
    expect(setConsent.mock.calls).toEqual([[{ allowed: false }]]);
    expect(screen.queryByText(title)).toBeNull();
    view.rerender(tree(false));
    view.rerender(tree());
    await settle();
    expect(screen.getByText('Để lại nước dùng.')).toBeOnTheScreen();
    expect(screen.queryByText(title)).toBeNull();
    expect(generate).not.toHaveBeenCalled();
  });

  test('lets the AI write only once the yes was saved', async () => {
    const saved = deferred<unknown>();
    setConsent.mockReturnValue(saved.promise);
    today.mockResolvedValueOnce({ ...unasked, canGenerate: true }).mockResolvedValue(waiting);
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
    today.mockResolvedValue({ ...fixed, ...change });
    render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    expect(screen.queryByText(title)).toBeNull();
  });
});

describe('without advice', () => {
  test('says how many days are missing', async () => {
    today.mockResolvedValue({
      ...fixed, id: null, origin: 'not_enough_data', topic: null, title: null, observation: null, action: null, daysNeeded: 2,
    });
    render(tree());
    expect(await screen.findByText('Ghi thêm 2 ngày để có lời khuyên đầu tiên.')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  const figuresOnly: AdviceView = {
    ...fixed, id: null, origin: 'figures_only', topic: null, title: null, observation: null, action: null, aiAvailable: false,
    figures: [{ kind: 'salt_avg', text: 'ít nhất 9 g muối mỗi ngày' }],
  };

  test('shows only the figures, and the doctor sentence when needed', async () => {
    today.mockResolvedValue({ ...figuresOnly, askDoctor: true });
    render(tree());
    expect(await screen.findByText('ít nhất 9 g muối mỗi ngày')).toBeOnTheScreen();
    expect(screen.getByText('Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng về mức phù hợp với bạn.')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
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

describe('feedback', () => {
  test.each([['Hữu ích', 'helpful'], ['Không hợp', 'not_for_me']])('sends %s and shows the choice', async (name, value) => {
    render(tree());
    const button = await screen.findByRole('button', { name });
    expect(button).not.toBeSelected();
    today.mockResolvedValue({ ...fixed, feedback: value as AdviceView['feedback'] });
    fireEvent.press(button);
    await waitFor(() => expect(screen.getByRole('button', { name })).toBeSelected());
    expect(feedback).toHaveBeenCalledWith('api/advice/10/feedback', { method: 'POST', body: { value } });
    await settle();
    expect(screen.getByRole('button', { name })).toBeSelected();
  });

  test('takes the choice back when it could not be saved', async () => {
    feedback.mockRejectedValue(new Error('Network request failed'));
    render(tree());
    fireEvent.press(await screen.findByRole('button', { name: 'Hữu ích' }));
    await waitFor(() => expect(feedback).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hữu ích' })).not.toBeSelected());
    expect(await screen.findByText('Chưa lưu được đánh giá của bạn. Hãy thử lại.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();

    feedback.mockResolvedValue({ ok: true });
    today.mockResolvedValue({ ...fixed, feedback: 'helpful' });
    fireEvent.press(screen.getByRole('button', { name: 'Hữu ích' }));
    await settle();
    expect(screen.queryByText(/^Chưa lưu được đánh giá/)).toBeNull();
  });

  test('is not offered for advice without an id', async () => {
    today.mockResolvedValue({ ...fixed, id: null });
    render(tree());
    expect(await screen.findByRole('button', { name: 'Vì sao?' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Hữu ích' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Không hợp' })).toBeNull();
  });
});

test('asks for the advice of the new day when midnight passes with the app open', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 23, 59) });
  try {
    render(tree());
    expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
    expect(today).toHaveBeenCalledTimes(1);
    today.mockResolvedValue({ ...fixed, id: 12, dateKey: '2026-12-29', action: 'Lời khuyên của ngày mới.' });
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

test('reminds people with an allergy to read the label', async () => {
  today.mockResolvedValue({ ...fixed, hasAllergies: true });
  render(tree());
  expect(await screen.findByText('Luôn kiểm tra nhãn nếu bạn bị dị ứng.')).toBeOnTheScreen();
});

describe('another account', () => {
  const other: AdviceView = { ...fixed, id: 20, action: 'Lời khuyên của người sau.' };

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

  test('does not receive a late answer meant for the previous person', async () => {
    const late = deferred<AdviceView>();
    today.mockResolvedValue(waiting);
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
