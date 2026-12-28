import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Alert, type AlertButton } from 'react-native';
import More from '../../../app/(tabs)/more';
import Recover from '../../../app/(auth)/recover';
import { resetLanguageForTests } from '../../labels/language';
import { SessionProvider, useSession } from '../session';

const mockParams: { token?: string } = {};
const mockStored = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStored.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => { mockStored.set(key, value); }),
  deleteItemAsync: jest.fn(async (key: string) => { mockStored.delete(key); }),
}));

const notice = 'If this email has an account, you will get a code in a few minutes';
const server = { deleteStatus: 200, forgot: {} as object, resetStatus: 200, calls: [] as [string, string, unknown][],
  deleteHeld: undefined as Promise<void> | undefined, deleteLost: false, offline: false, forgotStatus: 201 };

function respond(status: number, body: object) {
  return { ok: status < 400, status, text: async () => JSON.stringify(body) } as Response;
}

async function open(screenElement: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  render(<QueryClientProvider client={client}><SessionProvider>{screenElement}</SessionProvider></QueryClientProvider>);
  // Lets the session and the saved language load.
  await act(async () => undefined);
  return client;
}

beforeAll(() => { process.env.EXPO_PUBLIC_API_URL = 'http://server.test'; });

beforeEach(async () => {
  jest.clearAllMocks();
  // What is behind an error is written there, for developers.
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  mockStored.clear();
  delete mockParams.token;
  Object.assign(server, { deleteStatus: 200, forgot: { success: true }, resetStatus: 200, calls: [],
    deleteHeld: undefined, deleteLost: false, offline: false, forgotStatus: 201 });
  await AsyncStorage.clear();
  resetLanguageForTests();
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const path = url.replace('http://server.test/', '');
    server.calls.push([init.method!, path, init.body ? JSON.parse(init.body as string) : undefined]);
    if (server.offline && path.startsWith('auth/')) {
      if (path !== 'auth/me') throw new TypeError('Network request failed');
    }
    if (path === 'auth/me') {
      const token = (init.headers as Headers).get('Authorization');
      return respond(200, { id: 7, displayName: token === 'Bearer b' ? 'Minh' : 'Lan', isProfileComplete: true });
    }
    if (path === 'auth/login') {
      return respond(201, { accessToken: 'b', refreshToken: 'b2', user: { id: 8, displayName: 'Minh', isProfileComplete: true } });
    }
    if (path === 'api/other' || path === 'auth/refresh') return respond(401, { message: 'Unauthorized' });
    if (path === 'auth/logout-all') return new Promise(() => undefined);
    if (path === 'users/me') await server.deleteHeld;
    if (path === 'users/me' && server.deleteLost) throw new TypeError('Network request failed');
    if (path === 'users/me') return respond(server.deleteStatus, server.deleteStatus < 400 ? { success: true }
      : { message: 'The account could not be deleted.' });
    if (path === 'auth/forgot-password') {
      return respond(server.forgotStatus, server.forgotStatus < 400 ? server.forgot : { message: ['email must be an email'] });
    }
    return respond(server.resetStatus, server.resetStatus < 400 ? { success: true }
      : { message: 'Invalid or expired reset token.' });
  }) as unknown as typeof fetch;
});

const requestCode = () => {
  fireEvent.changeText(screen.getByLabelText('Email address'), 'user@example.com');
  fireEvent.press(screen.getByRole('button', { name: 'Send code' }));
};

describe('forgotten password', () => {
  it('says the same neutral thing and opens the code field when the server sends no code', async () => {
    await open(<Recover />);
    requestCode();
    expect(await screen.findByText(notice)).toBeOnTheScreen();
    expect(screen.getByLabelText('Reset code').props.value).toBe('');
    expect(server.calls).toContainEqual(['POST', 'auth/forgot-password', { email: 'user@example.com', language: 'en' }]);
  });

  it('fills in a code that only a developer server returns, under the same sentence', async () => {
    server.forgot = { success: true, resetToken: 'developer-code' };
    await open(<Recover />);
    requestCode();
    expect(await screen.findByText(notice)).toBeOnTheScreen();
    expect(screen.getByLabelText('Reset code').props.value).toBe('developer-code');
  });

  it('speaks Vietnamese', async () => {
    await AsyncStorage.setItem('label-language', 'vi');
    await open(<Recover />);
    fireEvent.changeText(await screen.findByLabelText('Địa chỉ email'), 'user@example.com');
    fireEvent.press(screen.getByRole('button', { name: 'Gửi mã' }));
    expect(await screen.findByText('Nếu email này có tài khoản, bạn sẽ nhận được mã trong vài phút')).toBeOnTheScreen();
  });

  it('fills the code from the mail link', async () => {
    mockParams.token = 'code-from-mail';
    await open(<Recover />);
    expect(screen.getByLabelText('Reset code').props.value).toBe('code-from-mail');
  });

  it('offers to send again when the code has expired', async () => {
    server.resetStatus = 400;
    await open(<Recover />);
    requestCode();
    fireEvent.changeText(await screen.findByLabelText('Reset code'), 'an-old-code');
    fireEvent.changeText(screen.getByLabelText('New password'), 'long-enough');
    fireEvent.press(screen.getByRole('button', { name: 'Set new password' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Send a new code' }));
    await waitFor(() => expect(server.calls.filter(([, path]) => path === 'auth/forgot-password')).toHaveLength(2));
    expect(screen.getByLabelText('Reset code').props.value).toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('asks for the email again when an expired code came from a link', async () => {
    server.resetStatus = 400;
    mockParams.token = 'code-from-mail';
    await open(<Recover />);
    fireEvent.changeText(screen.getByLabelText('New password'), 'long-enough');
    fireEvent.press(screen.getByRole('button', { name: 'Set new password' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Send a new code' }));
    expect(screen.getByLabelText('Email address')).toBeOnTheScreen();
  });
});

describe('forgotten password, the fine print', () => {
  const minute = 'A new code can be asked once a minute. If you asked just now, the last code you received still works.';
  const wrong = 'The code is wrong or has expired.';

  async function submitWrongCode() {
    fireEvent.changeText(screen.getByLabelText('Reset code'), 'an-old-code');
    fireEvent.changeText(screen.getByLabelText('New password'), 'long-enough');
    fireEvent.press(screen.getByRole('button', { name: 'Set new password' }));
    expect(await screen.findByText(wrong)).toBeOnTheScreen();
  }

  it('does not promise a second mail within a minute', async () => {
    await open(<Recover />);
    requestCode();
    expect(await screen.findByText(minute)).toBeOnTheScreen();
  });

  it('does not carry a failed send over to the code field', async () => {
    server.offline = true;
    await open(<Recover />);
    requestCode();
    const failed = 'Could not connect. Check your network and try again.';
    expect(await screen.findByText(failed)).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'I already have a code' }));
    expect(await screen.findByLabelText('Reset code')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText(failed)).toBeNull());
  });

  it('drops the wrong-code error when the code is typed again', async () => {
    server.resetStatus = 400;
    mockParams.token = 'code-from-mail';
    await open(<Recover />);
    await submitWrongCode();
    fireEvent.changeText(screen.getByLabelText('Reset code'), 'another-code');
    expect(screen.queryByText(wrong)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Send a new code' })).toBeNull();
  });

  it('drops it too when a mail link fills in a new code', async () => {
    server.resetStatus = 400;
    await open(<Recover />);
    fireEvent.press(screen.getByRole('button', { name: 'I already have a code' }));
    await submitWrongCode();
    mockParams.token = 'code-from-a-newer-mail';
    fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Reset code').props.value).toBe('code-from-a-newer-mail');
    expect(screen.queryByText(wrong)).toBeNull();
  });

  it.each([
    ['an address the server refuses', { forgotStatus: 400 }, 'Địa chỉ email chưa đúng định dạng.'],
    ['no network', { offline: true }, 'Không kết nối được. Kiểm tra mạng rồi thử lại.'],
  ])('explains %s in the chosen language', async (_, state, sentence) => {
    await AsyncStorage.setItem('label-language', 'vi');
    Object.assign(server, state);
    await open(<Recover />);
    fireEvent.changeText(screen.getByLabelText('Địa chỉ email'), 'user@example');
    fireEvent.press(screen.getByRole('button', { name: 'Gửi mã' }));
    expect(await screen.findByText(sentence)).toBeOnTheScreen();
  });

  it('explains a lost network while setting the password', async () => {
    mockParams.token = 'code-from-mail';
    await open(<Recover />);
    server.offline = true;
    fireEvent.changeText(screen.getByLabelText('New password'), 'long-enough');
    fireEvent.press(screen.getByRole('button', { name: 'Set new password' }));
    expect(await screen.findByText('Could not connect. Check your network and try again.')).toBeOnTheScreen();
  });
});

describe('deleting the account', () => {
  const buttons = (alert: jest.SpyInstance, call: number) => alert.mock.calls[call][2] as AlertButton[];

  let session: ReturnType<typeof useSession>;

  function Probe() {
    const value = useSession();
    useEffect(() => { session = value; });
    return null;
  }

  const signedIn = () => mockStored.set('calorie-counter.session', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  const deletions = () => server.calls.filter(([method]) => method === 'DELETE');

  function holdDeletion() {
    let release = () => undefined as void;
    server.deleteHeld = new Promise<void>((resolve) => { release = () => resolve(); });
    return () => release();
  }

  /** Starts the deletion, then lets another request find the session dead before the server's reply arrives. */
  async function loseSessionWhileDeleting() {
    signedIn();
    await open(<Probe />);
    await waitFor(() => expect(session.profile?.id).toBe(7));
    const release = holdDeletion();
    const outcome = session.account.deleteAccount().then(() => 'deleted', (error: Error) => error.message);
    await waitFor(() => expect(deletions()).toHaveLength(1));
    await act(async () => { await session.api.request('api/other').catch(() => undefined); });
    expect(session.profile).toBeNull();
    return { release, outcome };
  }

  it('counts a late success when the session ended meanwhile', async () => {
    const { release, outcome } = await loseSessionWhileDeleting();
    release();
    await act(async () => { expect(await outcome).toBe('deleted'); });
    expect(session.profile).toBeNull();
  });

  it('never clears the session of the next person with a late reply', async () => {
    const { release, outcome } = await loseSessionWhileDeleting();
    await act(async () => { await session.signIn('minh@example.com', 'password'); });
    release();
    await act(async () => { expect(await outcome).toBe('deleted'); });
    expect(session.profile?.displayName).toBe('Minh');
    expect(mockStored.get('calorie-counter.session')).toContain('"b"');
  });

  it('never deletes with the token of someone who is just signing in', async () => {
    signedIn();
    await open(<Probe />);
    await waitFor(() => expect(session.profile?.id).toBe(7));
    const lan = session.account;
    let finishWriting = () => undefined as void;
    jest.mocked(SecureStore.setItemAsync).mockImplementationOnce((key, value) => new Promise<void>((resolve) => {
      finishWriting = () => { mockStored.set(key, value); resolve(); };
    }));
    let signingIn = Promise.resolve();
    await act(async () => { signingIn = session.signIn('minh@example.com', 'password'); });
    expect(SecureStore.setItemAsync).toHaveBeenCalled();

    const outcome = lan.deleteAccount().then(() => 'deleted', (error: Error) => error.message);
    await act(async () => { finishWriting(); await signingIn; });

    expect(await outcome).toContain('Session changed');
    expect(deletions()).toHaveLength(0);
    expect(mockStored.get('calorie-counter.session')).toContain('"b"');
  });

  it('does not send a deletion for a session that is already over', async () => {
    signedIn();
    await open(<Probe />);
    await waitFor(() => expect(session.profile?.id).toBe(7));
    const before = session.account;
    await act(async () => { await session.api.request('api/other').catch(() => undefined); });
    await expect(before.deleteAccount()).rejects.toThrow('Session changed');
    expect(deletions()).toHaveLength(0);
  });

  it('leaves the app signed out', async () => {
    await confirmTwice(<><Probe /><More /></>);
    await waitFor(() => expect(session.profile).toBeNull());
  });

  it('says it is deleting and keeps sign out off meanwhile', async () => {
    const release = holdDeletion();
    await confirmTwice();
    expect(await screen.findByText('Deleting your account…')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeDisabled();
    await act(async () => release());
  });

  async function confirmTwice(tree = <More />) {
    signedIn();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const client = await open(tree);
    client.setQueryData(['private'], 'diary');
    await screen.findByText('Lan');
    client.setQueryData(['private'], 'diary');

    fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    const [title, message] = alert.mock.calls[0];
    expect(title).toBe('Delete your account?');
    for (const word of [/diary/, /weight/, /health profile/, /photos/, /cannot be undone/]) expect(message).toMatch(word);
    act(() => buttons(alert, 0)[1].onPress!());
    // The second question comes late, so a double tap on the first cannot answer it.
    expect(alert).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    expect(server.calls.some(([method]) => method === 'DELETE')).toBe(false);
    await act(async () => buttons(alert, 1)[1].onPress!());
    return client;
  }

  it('signs out and forgets the cached data after both confirmations', async () => {
    await AsyncStorage.setItem('meal-reminder', JSON.stringify({ enabled: true, hour: 8, minute: 0 }));
    const client = await confirmTwice();
    await waitFor(async () => expect(await AsyncStorage.getItem('meal-reminder')).toBeNull());
    await waitFor(() => expect(SecureStore.deleteItemAsync).toHaveBeenCalled());
    expect(server.calls).toContainEqual(['DELETE', 'users/me', undefined]);
    expect(mockStored.size).toBe(0);
    expect(client.getQueryData(['private'])).toBeUndefined();
  });

  it('keeps everything and shows the error when the server cannot delete', async () => {
    server.deleteStatus = 500;
    await AsyncStorage.setItem('meal-reminder', '{"enabled":true,"hour":8,"minute":0}');
    const client = await confirmTwice();
    expect(await screen.findByText('Your account could not be deleted. Please try again.')).toBeOnTheScreen();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    expect(mockStored.size).toBe(1);
    expect(client.getQueryData(['private'])).toBe('diary');
    expect(await AsyncStorage.getItem('meal-reminder')).not.toBeNull();
  });
});

describe('a deletion that did not work out', () => {
  const failed = {
    vi: 'Chưa xoá được tài khoản. Hãy thử lại.',
    ja: 'アカウントを削除できませんでした。もう一度お試しください。',
    en: 'Your account could not be deleted. Please try again.',
  };
  const unknown = {
    vi: 'Mất kết nối, chưa rõ tài khoản đã xoá hay chưa. Hãy thử lại.',
    ja: '通信が切れたため、アカウントを削除できたか確認できません。もう一度お試しください。',
    en: 'The connection was lost, so your account may already be deleted. Please try again.',
  };
  const remove = { vi: 'Xoá tài khoản', ja: 'アカウントを削除', en: 'Delete account' };

  it.each([
    ['vi', 500, failed.vi], ['ja', 409, failed.ja], ['en', 429, failed.en],
    ['vi', 502, unknown.vi], ['ja', 503, unknown.ja], ['en', 504, unknown.en],
    ['vi', 'no answer', unknown.vi], ['ja', 'no answer', unknown.ja],
  ] as const)('tells in %s what is known after %s', async (language, outcome, sentence) => {
    await AsyncStorage.setItem('label-language', language);
    mockStored.set('calorie-counter.session', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    if (outcome === 'no answer') server.deleteLost = true;
    else server.deleteStatus = outcome;
    // The person answers yes to both questions.
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _body, buttons) => { buttons![1].onPress!(); });
    await open(<More />);
    await screen.findByText('Lan');
    fireEvent.press(screen.getByRole('button', { name: remove[language] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(sentence, { exact: true });
    expect(mockStored.size).toBe(1);
  });
});

describe('signing out', () => {
  afterEach(() => { jest.useRealTimers(); });

  it.each([
    ['vi', 'Đăng xuất', 'Đang đăng xuất…', 'Xoá tài khoản'],
    ['ja', 'ログアウト', 'ログアウトしています…', 'アカウントを削除'],
    ['en', 'Sign out', 'Signing out…', 'Delete account'],
  ])('says that it is working in %s and waits 5 seconds for the server at most', async (language, signOut, working, remove) => {
    await AsyncStorage.setItem('label-language', language);
    mockStored.set('calorie-counter.session', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    await open(<More />);
    await screen.findByText('Lan');
    jest.useFakeTimers();
    fireEvent.press(await screen.findByRole('button', { name: signOut }));
    await act(async () => { await jest.advanceTimersByTimeAsync(4900); });
    expect(screen.getByText(working)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: signOut })).toBeDisabled();
    expect(screen.getByRole('button', { name: remove })).toBeDisabled();
    expect(mockStored.size).toBe(1);
    await act(async () => { await jest.advanceTimersByTimeAsync(200); });
    expect(mockStored.size).toBe(0);
    expect(server.calls.filter(([, path]) => path === 'auth/logout-all')).toHaveLength(1);
    // The phone is signed out, so there is nothing to complain about.
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(working)).toBeNull();
    expect(await AsyncStorage.getItem('label-language')).toBe(language);
  });
});
