import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError, type RequestOptions } from '../../../lib/api-client';
import { AdviceSwitch } from '../advice-switch';
import type { AdviceView } from '../types';

const mockRequest = jest.fn();

jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }),
}));
jest.mock('../../labels/language', () => ({ useLabelLanguage: () => ({ language: 'vi', ready: true }) }));

const view = (consent: boolean | null, aiAvailable = true) => ({
  id: 10, origin: 'fixed', language: 'vi', consent, aiAvailable, canGenerate: false,
}) as AdviceView;

let today: jest.Mock;
let setConsent: jest.Mock;

const settle = (change?: () => void) => act(async () => {
  change?.();
  await new Promise((resolve) => setTimeout(resolve, 20));
});

function open() {
  render(
    <QueryClientProvider client={new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
    })}>
      <AdviceSwitch />
    </QueryClientProvider>,
  );
}
const toggle = () => screen.getByRole('switch', { name: 'Lời khuyên từ AI' });

beforeEach(() => {
  today = jest.fn();
  setConsent = jest.fn().mockResolvedValue({ ok: true });
  mockRequest.mockReset().mockImplementation((path: string, options: RequestOptions = {}) =>
    (path === 'api/advice/consent' ? setConsent(options.body) : today()));
});

test.each([[true, true], [false, false], [null, false]])('with consent %s it is %s', async (consent, value) => {
  today.mockResolvedValue(view(consent));
  open();
  await waitFor(() => expect(toggle().props.value).toBe(value));
  expect(screen.getByText(/^Để viết lời khuyên, app gửi tới dịch vụ AI bên ngoài/)).toBeOnTheScreen();
});

test('turns AI on', async () => {
  today.mockResolvedValueOnce(view(null)).mockResolvedValue(view(true));
  open();
  await waitFor(() => expect(toggle().props.value).toBe(false));
  await settle(() => fireEvent(toggle(), 'valueChange', true));
  expect(setConsent).toHaveBeenCalledWith({ allowed: true });
  expect(toggle().props.value).toBe(true);
});

test('turns AI off, also when AI is not available, and refreshes the advice', async () => {
  today.mockResolvedValueOnce(view(true, false)).mockResolvedValue(view(false, false));
  open();
  await waitFor(() => expect(toggle().props.value).toBe(true));
  await settle(() => fireEvent(toggle(), 'valueChange', false));
  expect(setConsent).toHaveBeenCalledWith({ allowed: false });
  expect(today).toHaveBeenCalledTimes(2);
  expect(toggle().props.value).toBe(false);
  expect(screen.queryByRole('alert')).toBeNull();
});

test('goes back and says so when the choice could not be saved', async () => {
  let fail!: (error: Error) => void;
  setConsent.mockReturnValue(new Promise((_resolve, reject) => { fail = reject; }));
  today.mockResolvedValue(view(true));
  open();
  await waitFor(() => expect(toggle().props.value).toBe(true));
  await settle(() => fireEvent(toggle(), 'valueChange', false));
  expect(toggle().props.value).toBe(false);
  await settle(() => fail(new Error('Network request failed')));
  expect(toggle().props.value).toBe(true);
  expect(screen.getByRole('alert')).toHaveTextContent('Chưa lưu được lựa chọn này. Hãy thử lại.');
});

test.each([[false, true], [true, false]])('with aiAvailable %s it says so: %s', async (aiAvailable, says) => {
  today.mockResolvedValue(view(true, aiAvailable));
  open();
  await waitFor(() => expect(toggle()).toBeOnTheScreen());
  expect(screen.queryAllByText('Hiện chưa có lời khuyên từ AI cho bạn. Lựa chọn này vẫn được lưu.')).toHaveLength(says ? 1 : 0);
});

test('is left out when the server has no advice', async () => {
  today.mockRejectedValue(new ApiError(404, 'Not found'));
  open();
  await settle();
  expect(screen.toJSON()).toBeNull();
});

test('offers another try when the choice could not be read', async () => {
  today.mockRejectedValueOnce(new Error('Network request failed')).mockResolvedValue(view(true));
  open();
  fireEvent.press(await screen.findByRole('button', { name: 'Thử lại' }));
  await waitFor(() => expect(toggle().props.value).toBe(true));
});
