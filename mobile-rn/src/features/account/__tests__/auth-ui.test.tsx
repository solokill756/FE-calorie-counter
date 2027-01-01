import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { ScrollView } from 'react-native';
import Register from '../../../app/(auth)/register';
import SignIn from '../../../app/(auth)/sign-in';
import Welcome from '../../../app/(auth)/welcome';
import { resetLanguageForTests } from '../../labels/language';
import { SessionProvider } from '../session';
import { router } from 'expo-router';
import { googleToken } from '../social';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  Stack: { Screen: () => null },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
jest.mock('expo', () => ({ ...jest.requireActual('expo'), isRunningInExpoGo: () => false }));
jest.mock('../social', () => ({ googleToken: jest.fn(), appleToken: jest.fn() }));

let answer: () => Response;
const refuse = (status: number, errorKey?: string) => () => ({
  ok: false, status, text: async () => JSON.stringify({ errorKey, message: 'An English sentence of the server' }),
}) as Response;
const offline = () => { throw new TypeError('Network request failed'); };

const before = { ...process.env };
beforeAll(() => {
  process.env.EXPO_PUBLIC_API_URL = 'http://server.test';
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client';
});
afterAll(() => { process.env = before; });

beforeEach(async () => {
  // What is behind an error is written there, for developers.
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await AsyncStorage.clear();
  resetLanguageForTests();
  global.fetch = jest.fn(async () => answer()) as unknown as typeof fetch;
});

async function open(language: string, element: ReactElement) {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const view = render(<QueryClientProvider client={client}><SessionProvider>{element}</SessionProvider></QueryClientProvider>);
  // Lets the session and the saved language load.
  await act(async () => undefined);
  return view;
}

/** Everything a person can see or hear, the pictures included. */
function words() {
  const found = new Set<string>();
  const visit = (node: ReturnType<typeof screen.toJSON> | string) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (typeof node === 'string') found.add(node);
    else if (node) {
      for (const text of [node.props.accessibilityLabel, node.props.placeholder]) if (text) found.add(text);
      node.children?.forEach(visit);
    }
  };
  visit(screen.toJSON());
  return [...found].filter((text) => /\p{L}/u.test(text));
}

describe.each([['welcome', <Welcome key="w" />], ['sign-in', <SignIn key="s" />], ['register', <Register key="r" />]])(
  'the %s screen', (_, element) => {
    it.each(['vi', 'ja'])('leaves nothing in English in %s', async (language) => {
      const read = async (chosen: string) => {
        const view = await open(chosen, element);
        const texts = words();
        view.unmount();
        return texts;
      };
      const english = await read('en');
      const translated = await read(language);
      expect(translated.length).toBeGreaterThan(4);
      const sameInEveryLanguage = ['Tiếng Việt', '日本語', 'English', '4.9/7.5 g'];
      expect(translated.filter((text) => english.includes(text) && !sameInEveryLanguage.includes(text))).toEqual([]);
    });
  });

it('lets a person choose the language before signing in, and keeps it', async () => {
  await open('en', <Welcome />);
  expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Tiếng Việt' })).not.toBeChecked();
  fireEvent.press(screen.getByRole('radio', { name: '日本語' }));
  expect(screen.getByRole('radio', { name: '日本語' })).toBeChecked();
  expect(screen.getByRole('button', { name: 'ログイン' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '新規登録' })).toBeOnTheScreen();
  expect(await AsyncStorage.getItem('label-language')).toBe('ja');
});

describe.each([
  ['vi', 'Ăn gì ở Nhật cũng biết mình ăn bao nhiêu muối.', 'Đăng ký', 'Đăng nhập', '4,9/7,5 g',
    'Ghi món Việt, món Nhật và nhận gợi ý bữa ăn mua ở konbini.'],
  ['ja', '日本で何を食べても、塩分がすぐわかる。', '新規登録', 'ログイン', '4.9/7.5 g',
    'ベトナム料理も和食も記録して、コンビニで買える食事のおすすめを受け取れます。'],
  ['en', 'Whatever you eat in Japan, know how much salt is in it.', 'Register', 'Log In', '4.9/7.5 g',
    'Log Vietnamese and Japanese food, and get ideas for meals from the konbini.'],
])('the welcome screen in %s', (language, title, signUp, logIn, salt, note) => {
  it('says what the app is for and leads to both ways in', async () => {
    await open(language, <Welcome />);
    expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: signUp }));
    expect(router.push).toHaveBeenLastCalledWith('/register');
    fireEvent.press(screen.getByRole('button', { name: logIn }));
    expect(router.push).toHaveBeenLastCalledWith('/sign-in');
  });

  it('keeps both buttons out of what scrolls, so that no phone is too low for them', async () => {
    await open(language, <Welcome />);
    const scrolling = within(screen.UNSAFE_getByType(ScrollView));
    expect(scrolling.getByRole('header', { name: title })).toBeOnTheScreen();
    expect(scrolling.queryByRole('button')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('promises meal ideas, not advice', async () => {
    await open(language, <Welcome />);
    expect(screen.getByText(note)).toBeOnTheScreen();
    expect(screen.queryByText(/lời khuyên|アドバイス|advice/i, { includeHiddenElements: true })).toBeNull();
  });

  it('keeps the example in the picture from a screen reader', async () => {
    await open(language, <Welcome />);
    expect(screen.getByText(salt, { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByText(salt)).toBeNull();
  });
});

const signIn = {
  vi: { email: 'Địa chỉ email', password: 'Mật khẩu', submit: 'Đăng nhập' },
  ja: { email: 'メールアドレス', password: 'パスワード', submit: 'ログイン' },
  en: { email: 'Email address', password: 'Password', submit: 'Log In' },
};
const wrong = refuse(401, 'auth.errors.invalidCredentials');
const locked = refuse(401, 'auth.errors.accountTemporarilyLocked');

it.each([
  ['vi', 'a wrong password', wrong, 'Email hoặc mật khẩu không đúng.'],
  ['ja', 'a wrong password', wrong, 'メールアドレスまたはパスワードが正しくありません。'],
  ['en', 'a wrong password', wrong, 'The email or password is not right.'],
  ['vi', 'too many wrong passwords', locked, 'Bạn đã nhập sai quá nhiều lần. Hãy đợi khoảng 30 phút rồi thử lại, hoặc đặt lại mật khẩu.'],
  ['ja', 'too many wrong passwords', locked, 'パスワードの間違いが続いたため、ログインを一時的に停止しています。30分ほど待ってからもう一度試すか、パスワードを再設定してください。'],
  ['en', 'too many wrong passwords', locked, 'Too many wrong tries. Wait about 30 minutes, then try again, or reset your password.'],
  ['vi', 'an address that is none', refuse(400, 'validation.failed'), 'Địa chỉ email chưa đúng định dạng.'],
  ['vi', 'too many requests', refuse(429), 'Bạn đã thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.'],
  ['ja', 'no network', offline, '接続できません。ネットワークを確認して、もう一度お試しください。'],
  ['vi', 'a broken server', refuse(500), 'Có lỗi xảy ra. Hãy thử lại.'],
  // Not about the password: the session could not be opened.
  ['vi', 'a refusal of another kind', refuse(401), 'Có lỗi xảy ra. Hãy thử lại.'],
] as const)('sign-in explains in %s %s', async (language, _, reply, sentence) => {
  answer = reply;
  const t = signIn[language];
  await open(language, <SignIn />);
  fireEvent.changeText(screen.getByLabelText(t.email), 'user@example.com');
  fireEvent.changeText(screen.getByLabelText(t.password), 'secret');
  fireEvent.press(screen.getByRole('button', { name: t.submit }));
  expect(await screen.findByRole('alert')).toHaveTextContent(sentence, { exact: true });
});

it.each([
  ['a failure of Google', new Error('DEVELOPER_ERROR'), 'Chưa đăng nhập được bằng Google. Hãy thử lại hoặc dùng email.'],
  ['no network', Object.assign(new Error('A network error'), { code: 'auth/network-request-failed' }),
    'Không kết nối được. Kiểm tra mạng rồi thử lại.'],
  // What Google's own window says on Android.
  ['no network on Android', Object.assign(new Error('NETWORK_ERROR'), { code: '7' }),
    'Không kết nối được. Kiểm tra mạng rồi thử lại.'],
])('sign-in with Google explains %s', async (_, error, sentence) => {
  jest.mocked(googleToken).mockRejectedValueOnce(error);
  await open('vi', <SignIn />);
  fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục với Google' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(sentence, { exact: true });
});

const register = {
  vi: { name: 'Tên hiển thị', submit: 'Đăng ký' },
  ja: { name: '表示名', submit: '登録する' },
  en: { name: 'Display name', submit: 'Sign Up' },
};
const taken = refuse(409, 'auth.errors.emailAlreadyRegistered');
const invalid = refuse(400, 'validation.failed');

it.each([
  ['vi', 'an address already used', taken, 'Lan', 'Email này đã có tài khoản. Hãy đăng nhập.'],
  ['ja', 'an address already used', taken, 'Lan', 'このメールアドレスは登録済みです。ログインしてください。'],
  ['en', 'an address already used', taken, 'Lan', 'This email already has an account. Log in instead.'],
  ['vi', 'an address that is none', invalid, '', 'Địa chỉ email chưa đúng định dạng.', 'user@example'],
  // The address looks right, so it is not blamed.
  ['vi', 'a refusal without a reason', invalid, 'Lan', 'Chưa tạo được tài khoản. Hãy kiểm tra lại thông tin đã nhập.'],
  ['ja', 'a refusal without a reason', invalid, '葵', 'アカウントを作成できませんでした。入力内容を確認してください。'],
  ['en', 'a refusal without a reason', invalid, '🙂', 'Your account could not be created. Check what you entered.'],
  ['vi', 'no network', offline, '', 'Không kết nối được. Kiểm tra mạng rồi thử lại.'],
  ['ja', 'too many requests', refuse(429), '', '試行回数が多すぎます。しばらく待ってから、もう一度お試しください。'],
  ['en', 'a broken server', refuse(503), '', 'Something went wrong. Please try again.'],
] as const)('sign-up explains in %s %s', async (language, _, reply, name, sentence, email: string = 'user@example.com') => {
  answer = reply;
  const t = register[language];
  await open(language, <Register />);
  fireEvent.changeText(screen.getByLabelText(t.name), name);
  fireEvent.changeText(screen.getByLabelText(signIn[language].email), email);
  fireEvent.changeText(screen.getByLabelText(signIn[language].password), 'long-enough');
  fireEvent.press(screen.getByRole('button', { name: t.submit }));
  expect(await screen.findByRole('alert')).toHaveTextContent(sentence, { exact: true });
});

it.each([
  ['vi', 'Ít nhất 8 ký tự.'], ['ja', '8文字以上で入力してください。'], ['en', 'At least 8 characters.'],
] as const)('sign-up says in %s how long the password must be, before anything is typed', async (language, hint) => {
  await open(language, <Register />);
  expect(screen.getByText(hint)).toBeOnTheScreen();
  expect(screen.getByLabelText(signIn[language].password)).toHaveProp('accessibilityHint', hint);
});
