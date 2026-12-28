import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import AdviceReasons from '../../../app/advice';
import type { AdviceView } from '../types';

const mockRequest = jest.fn();
let mockLanguage = 'vi';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../account/session', () => ({
  useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }),
}));
jest.mock('../../labels/language', () => ({ useLabelLanguage: () => ({ language: mockLanguage, ready: true }) }));

const advice: AdviceView = {
  id: 10, origin: 'ai', language: 'vi', dateKey: '2026-12-28', topic: 'salt', title: 'Muối đang cao',
  observation: 'Bạn ăn ít nhất 11 g muối mỗi ngày.', action: 'Để lại nước dùng.',
  figures: [{ kind: 'salt_avg', text: 'ít nhất 11 g muối mỗi ngày' }, { kind: 'salt_limit', text: 'mức khuyên là dưới 7,5 g muối mỗi ngày' }],
  foods: [
    { name: 'Mì ly', saltG: 5.2, saturatedFatG: 3, calories: 350 },
    { name: 'Cơm nhà nấu', saltG: null, saturatedFatG: null, calories: 200 },
  ],
  coverage: 0.854, limitSource: 'japan_2025',
  sources: [
    { title: 'Ăn mì ít muối', url: 'https://www.maff.go.jp/men' },
    { title: 'Tài liệu cũ', url: 'http://example.com/old' },
    { title: 'Tài liệu lạ', url: 'javascript:alert(1)' },
    { title: 'Không có link', url: null },
  ],
  daysNeeded: 0, hasAllergies: false, askDoctor: false, consent: true, aiAvailable: true, canGenerate: true, feedback: null,
};

function open(view: AdviceView | Error) {
  mockRequest.mockImplementation(() => (view instanceof Error ? Promise.reject(view) : Promise.resolve(view)));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>
      <AdviceReasons />
    </QueryClientProvider>,
  );
}

beforeEach(() => { jest.clearAllMocks(); mockLanguage = 'vi'; });
afterEach(() => { jest.restoreAllMocks(); });

test('loads by itself and explains the advice', async () => {
  open(advice);
  expect(screen.getByLabelText('Đang tải')).toBeOnTheScreen();
  expect(await screen.findByText('Muối đang cao')).toBeOnTheScreen();
  expect(screen.getByText('ít nhất 11 g muối mỗi ngày')).toBeOnTheScreen();
  expect(screen.getByText('Mì ly')).toBeOnTheScreen();
  expect(screen.getByText('Muối 5,2 g')).toBeOnTheScreen();
  expect(screen.getByText('Cơm nhà nấu')).toBeOnTheScreen();
  expect(screen.getByText('Muối —')).toBeOnTheScreen();
  expect(screen.getByText('Các món có số muối chiếm 85% năng lượng đã ghi.')).toBeOnTheScreen();
  expect(screen.getByText('Bộ Y tế Nhật, 2025')).toBeOnTheScreen();
  expect(screen.getByText('AI viết lời khuyên này. Không thay cho bác sĩ.')).toBeOnTheScreen();
  // Only the card asks the AI.
  expect(mockRequest.mock.calls).toEqual([['api/advice/today', { query: { language: 'vi' } }]]);
});

test.each([
  ['condition_rule', 'Mức theo bệnh bạn đã khai'], ['custom', 'Mức bạn tự đặt'],
] as const)('names the source %s of the limit', async (limitSource, text) => {
  open({ ...advice, limitSource });
  expect(await screen.findByText(text)).toBeOnTheScreen();
});

test('opens only https documents', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  open(advice);
  fireEvent.press(await screen.findByRole('link', { name: 'Ăn mì ít muối' }));
  expect(openURL).toHaveBeenCalledWith('https://www.maff.go.jp/men');
  expect(screen.getAllByRole('link')).toHaveLength(1);
  for (const title of ['Tài liệu cũ', 'Tài liệu lạ', 'Không có link']) expect(screen.getByText(title)).toBeOnTheScreen();
});

test('shows the saturated fat of each food when the advice is about it', async () => {
  open({ ...advice, topic: 'saturated_fat', coverage: 1 });
  expect(await screen.findByText('Muối 5,2 g · Chất béo bão hoà 3,0 g')).toBeOnTheScreen();
  expect(screen.getByText('Các món có số chất béo bão hoà chiếm 100% năng lượng đã ghi.')).toBeOnTheScreen();
});

test('shows the energy of each food when the advice is about it', async () => {
  open({ ...advice, topic: 'energy', coverage: null, foods: [{ name: 'Cơm chiên', saltG: null, saturatedFatG: null, calories: 1250 }] });
  expect(await screen.findByText('Muối — · 1.250 kcal')).toBeOnTheScreen();
});

test('leaves out what the server does not know', async () => {
  open({ ...advice, origin: 'fixed', topic: 'habit', coverage: null, limitSource: null, sources: [], figures: [], foods: [] });
  expect(await screen.findByText('Để lại nước dùng.')).toBeOnTheScreen();
  for (const text of [/%/, 'Nguồn mức khuyên', 'Tài liệu AI đã dùng', 'Món đã ghi', 'Số liệu của bạn', /^AI viết/]) {
    expect(screen.queryByText(text)).toBeNull();
  }
});

test('does not call a nearly complete diary complete', async () => {
  open({ ...advice, coverage: 0.998 });
  expect(await screen.findByText('Các món có số muối chiếm 99% năng lượng đã ghi.')).toBeOnTheScreen();
});

test('uses Japanese words and a decimal point', async () => {
  mockLanguage = 'ja';
  open({ ...advice, language: 'ja' });
  expect(await screen.findByText('食塩 5.2 g')).toBeOnTheScreen();
  expect(screen.getByText('厚生労働省（2025年）')).toBeOnTheScreen();
});

test('says when nothing could be loaded and tries again', async () => {
  open(new Error('Network request failed'));
  expect(await screen.findByText('Chưa tải được lời khuyên.')).toBeOnTheScreen();
  mockRequest.mockResolvedValue(advice);
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  await waitFor(() => expect(screen.getByText('Muối đang cao')).toBeOnTheScreen());
});
