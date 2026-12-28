import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen } from '@testing-library/react-native';
import { resetLanguageForTests } from '../../features/labels/language';
import { ApiError } from '../../lib/api-client';
import { Loading, Message } from '../ui';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);

let warn: jest.SpyInstance;
beforeEach(async () => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  warn.mockClear();
  await AsyncStorage.clear();
  resetLanguageForTests();
});

async function show(language: string, element: React.ReactElement) {
  await AsyncStorage.setItem('label-language', language);
  render(element);
  // Lets the saved language load.
  await act(async () => undefined);
}

it.each([
  ['vi', new TypeError('Network request failed'), 'Không kết nối được. Kiểm tra mạng rồi thử lại.'],
  ['ja', new TypeError('Network request failed'), '接続できません。ネットワークを確認して、もう一度お試しください。'],
  ['en', new TypeError('Network request failed'), 'Could not connect. Check your network and try again.'],
  ['vi', new ApiError(429, 'Too Many Requests'), 'Bạn đã thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.'],
  ['ja', new ApiError(429, 'Too Many Requests'), '試行回数が多すぎます。しばらく待ってから、もう一度お試しください。'],
  ['vi', new ApiError(500, 'Internal server error'), 'Có lỗi xảy ra. Hãy thử lại.'],
  ['ja', new Error('Something in a library broke'), 'エラーが発生しました。もう一度お試しください。'],
  ['en', new ApiError(400, 'email must be an email'), 'Something went wrong. Please try again.'],
])('says in %s what is behind %s', async (language, error, sentence) => {
  await show(language, <Message error={error} />);
  expect(screen.getByRole('alert')).toHaveTextContent(sentence, { exact: true });
});

it('shows a sentence of the screen as it is, and nothing without an error', async () => {
  await show('ja', <><Message error="体重を入力してください。" /><Message error={null} /></>);
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(screen.getByText('体重を入力してください。')).toBeOnTheScreen();
});

it('tells a developer, and nobody else, what is behind the sentence', async () => {
  const error = new Error('Set EXPO_PUBLIC_API_URL to connect.');
  await show('en', <><Message error={error} text="Could not log in." /><Message error="A sentence" /></>);
  expect(screen.getByText('Could not log in.')).toBeOnTheScreen();
  expect(warn.mock.calls).toEqual([[error]]);

  warn.mockClear();
  const scope = globalThis as unknown as { __DEV__: boolean };
  scope.__DEV__ = false;
  try {
    render(<Message error={new Error('private')} />);
    expect(warn).not.toHaveBeenCalled();
  } finally {
    scope.__DEV__ = true;
  }
});

it.each([['vi', 'Thử lại', 'Đang tải'], ['ja', 'もう一度試す', '読み込み中'], ['en', 'Try again', 'Loading']])(
  'names retry and loading in %s', async (language, retry, loading) => {
    await show(language, <><Message error="!" retry={jest.fn()} /><Loading /></>);
    expect(screen.getByRole('button', { name: retry })).toBeOnTheScreen();
    expect(screen.getByLabelText(loading)).toBeOnTheScreen();
  });
