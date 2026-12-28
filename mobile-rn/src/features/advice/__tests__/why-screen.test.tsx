import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';
import AdviceReasons from '../../../app/advice';
import type { LabelLanguage } from '../../labels/language';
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
  daysNeeded: 0, hasAllergies: false, askDoctor: false, consent: true, aiAvailable: true, canGenerate: true,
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
  expect(await screen.findByRole('header', { name: 'Để lại nước dùng.' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Bạn đang ăn, 11 g, muối mỗi ngày, ít nhất')).toBeOnTheScreen();
  expect(screen.getByLabelText('Mức khuyên, 7,5 g, nên dưới mức này')).toBeOnTheScreen();
  // The tiles say it.
  expect(screen.queryByText('Bạn ăn ít nhất 11 g muối mỗi ngày.')).toBeNull();
  expect(screen.queryByText('Số liệu của bạn')).toBeNull();
  expect(screen.getByText('Mì ly')).toBeOnTheScreen();
  expect(screen.getByText('5,2 g')).toBeOnTheScreen();
  expect(screen.getByLabelText('Mì ly, Muối 5,2 g')).toBeOnTheScreen();
  expect(screen.getByLabelText('Cơm nhà nấu, Muối chưa biết')).toBeOnTheScreen();
  expect(screen.getByText('Muối trung bình của mỗi lần ghi, ít nhất. Thanh đầy là hết mức cả ngày.')).toBeOnTheScreen();
  // Only the food with a known amount has a bar: 5.2 of 7.5 g.
  const bars = screen.getAllByTestId('bar-fill', { includeHiddenElements: true });
  expect(bars).toHaveLength(1);
  expect(parseFloat(StyleSheet.flatten(bars[0].props.style).width as string)).toBeCloseTo(69.33, 1);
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

const bars = () => screen.queryAllByTestId('bar-fill', { includeHiddenElements: true })
  .map(({ props }) => StyleSheet.flatten(props.style).width);

test('shows the saturated fat of each food when the advice is about it', async () => {
  open({ ...advice, topic: 'saturated_fat', coverage: 1, limitSource: 'custom', figures: [
    { kind: 'sat_fat_avg', text: 'ít nhất 20 g chất béo bão hoà mỗi ngày' },
    { kind: 'sat_fat_limit', text: 'mức bạn đặt là tối đa 12 g chất béo bão hoà mỗi ngày' },
  ] });
  expect(await screen.findByLabelText('Mì ly, Muối 5,2 g · Chất béo bão hoà 3,0 g')).toBeOnTheScreen();
  expect(screen.getByLabelText('Bạn đang ăn, 20 g, chất béo bão hoà mỗi ngày, ít nhất')).toBeOnTheScreen();
  expect(screen.getByLabelText('Mức bạn đặt, 12 g, không nên quá mức này')).toBeOnTheScreen();
  expect(bars()).toEqual(['25%']);
  expect(screen.getByText('Các món có số chất béo bão hoà chiếm 100% năng lượng đã ghi.')).toBeOnTheScreen();
});

test.each<[LabelLanguage, string, string, string, string]>([
  ['vi', 'ít nhất 2.400 kcal mỗi ngày', 'mục tiêu 2.000 kcal mỗi ngày', 'Bạn đang ăn, 2.400 kcal, mỗi ngày, ít nhất', 'Mục tiêu, 2.000 kcal, mỗi ngày'],
  ['ja', '1日あたり少なくとも2,400kcal', '目標は1日2,000kcal', 'とっている量, 2,400 kcal, 1日あたり、少なくとも', '目標, 2,000 kcal, 1日あたり'],
  ['en', 'at least 2,400 kcal a day', 'your target of 2,000 kcal a day', 'You eat, 2,400 kcal, a day, at least', 'Your target, 2,000 kcal, a day'],
])('shows the energy of each food when the advice is about it, in %s', async (language, eats, target, eaten, wanted) => {
  mockLanguage = language;
  open({ ...advice, language, topic: 'energy', coverage: null, limitSource: null,
    figures: [{ kind: 'energy_avg', text: eats }, { kind: 'energy_target', text: target }],
    foods: [{ name: 'Cơm chiên', saltG: null, saturatedFatG: null, calories: 1000 }] });
  expect(await screen.findByLabelText(eaten)).toBeOnTheScreen();
  expect(screen.getByLabelText(wanted)).toBeOnTheScreen();
  expect(screen.getByLabelText(/^Cơm chiên, .* · 1[.,]000 kcal$/)).toBeOnTheScreen();
  expect(bars()).toEqual(['50%']);
});

test('shows figures without a limit as sentences, and foods without bars', async () => {
  open({ ...advice, figures: [{ kind: 'salt_avg', text: 'ít nhất 11 g muối mỗi ngày' }] });
  expect(await screen.findByText('ít nhất 11 g muối mỗi ngày')).toBeOnTheScreen();
  expect(screen.getByText('Bạn ăn ít nhất 11 g muối mỗi ngày.')).toBeOnTheScreen();
  expect(screen.queryByLabelText(/^Bạn đang ăn/)).toBeNull();
  expect(screen.getByText('Lượng trung bình của mỗi lần ghi, ít nhất là:')).toBeOnTheScreen();
  expect(screen.getByText('Muối 5,2 g')).toBeOnTheScreen();
  expect(bars()).toEqual([]);
});

test('shows a figure it cannot read as the sentence of the server', async () => {
  open({ ...advice, figures: [{ kind: 'salt_avg', text: 'khá nhiều muối' }, { kind: 'salt_limit', text: 'mức khuyên là dưới 7,5 g muối mỗi ngày' }] });
  expect(await screen.findByText('khá nhiều muối')).toBeOnTheScreen();
  expect(screen.getByText('mức khuyên là dưới 7,5 g muối mỗi ngày')).toBeOnTheScreen();
  expect(bars()).toEqual([]);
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
  open({ ...advice, language: 'ja', figures: [
    { kind: 'salt_avg', text: '1日あたり少なくとも11gの食塩' }, { kind: 'salt_limit', text: '食塩は1日7.5g未満が目安' },
  ] });
  expect(await screen.findByLabelText('Mì ly, 食塩 5.2 g')).toBeOnTheScreen();
  expect(screen.getByLabelText('とっている量, 11 g, 食塩・1日あたり、少なくとも')).toBeOnTheScreen();
  expect(screen.getByLabelText('目安, 7.5 g, これ未満が目安')).toBeOnTheScreen();
  expect(screen.getByText('厚生労働省（2025年）')).toBeOnTheScreen();
});

test('says when nothing could be loaded and tries again', async () => {
  open(new Error('Network request failed'));
  expect(await screen.findByText('Chưa tải được lời khuyên.')).toBeOnTheScreen();
  mockRequest.mockResolvedValue(advice);
  fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
  await waitFor(() => expect(screen.getByText('Để lại nước dùng.')).toBeOnTheScreen());
});

test.each<[LabelLanguage, string, string, string, string]>([
  ['vi', 'ít nhất 11 g muối mỗi ngày', 'mức khuyên là dưới 7,5 g muối mỗi ngày',
    'Bạn đang ăn ít nhất 11 g muối mỗi ngày, mức khuyên là dưới 7,5 g muối mỗi ngày. ', 'Món góp nhiều nhất là Mì St. Ives 100 g.'],
  ['ja', '1日あたり少なくとも11gの食塩', '食塩は1日7.5g未満が目安',
    '1日あたり少なくとも11gの食塩をとっています。1日7.5g未満が目安です。', '最も多くとっているのは「カップ麺」からです。'],
  ['en', 'at least 11 g of salt a day', 'the advised level is under 7.5 g of salt a day',
    'You eat at least 11 g of salt a day, while the advised level is under 7.5 g of salt a day. ', 'The largest amount comes from Cup noodles.'],
])('keeps the sentence about the food when tiles say the rest, in %s', async (language, eats, limit, told, food) => {
  mockLanguage = language;
  open({ ...advice, language, observation: told + food, figures: [{ kind: 'salt_avg', text: eats }, { kind: 'salt_limit', text: limit }] });
  expect(await screen.findByText(food)).toBeOnTheScreen();
  expect(screen.queryByText(new RegExp(eats))).toBeNull();
});

test('lists the foods by what is shown of them, the unknown ones last', async () => {
  const foods = [
    { name: 'A', saltG: null, saturatedFatG: 9, calories: 100 }, { name: 'B', saltG: 1, saturatedFatG: null, calories: 300 },
    { name: 'C', saltG: 5, saturatedFatG: 2, calories: 200 },
  ];
  const names = () => screen.getAllByText(/^[ABC]$/).map(({ props }) => props.children);
  open({ ...advice, foods });
  await screen.findByText('A');
  expect(names()).toEqual(['C', 'B', 'A']);
  screen.unmount();
  open({ ...advice, foods, topic: 'saturated_fat', figures: [
    { kind: 'sat_fat_avg', text: 'ít nhất 20 g chất béo bão hoà mỗi ngày' },
    { kind: 'sat_fat_limit', text: 'mức khuyên là tối đa 12 g chất béo bão hoà mỗi ngày' }] });
  await screen.findByText('A');
  expect(names()).toEqual(['A', 'C', 'B']);
  screen.unmount();
  open({ ...advice, foods, topic: 'energy', figures: [
    { kind: 'energy_avg', text: 'ít nhất 2.400 kcal mỗi ngày' }, { kind: 'energy_target', text: 'mục tiêu 2.000 kcal mỗi ngày' }] });
  await screen.findByText('A');
  expect(names()).toEqual(['B', 'C', 'A']);
});
