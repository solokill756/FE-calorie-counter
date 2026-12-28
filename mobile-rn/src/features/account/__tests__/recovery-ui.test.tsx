import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { Alert, type AlertButton } from 'react-native';
import More from '../../../app/(tabs)/more';
import Recover from '../../../app/(auth)/recover';
import { resetLanguageForTests } from '../../labels/language';
import { SessionProvider } from '../session';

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
const server = { deleteStatus: 200, forgot: {} as object, resetStatus: 200, calls: [] as [string, string, unknown][] };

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
  mockStored.clear();
  delete mockParams.token;
  Object.assign(server, { deleteStatus: 200, forgot: { success: true }, resetStatus: 200, calls: [] });
  await AsyncStorage.clear();
  resetLanguageForTests();
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const path = url.replace('http://server.test/', '');
    server.calls.push([init.method!, path, init.body ? JSON.parse(init.body as string) : undefined]);
    if (path === 'auth/me') return respond(200, { id: 7, displayName: 'Lan', isProfileComplete: true });
    if (path === 'users/me') return respond(server.deleteStatus, server.deleteStatus < 400 ? { success: true }
      : { message: 'The account could not be deleted.' });
    if (path === 'auth/forgot-password') return respond(201, server.forgot);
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

describe('deleting the account', () => {
  const buttons = (alert: jest.SpyInstance, call: number) => alert.mock.calls[call][2] as AlertButton[];

  async function confirmTwice() {
    mockStored.set('calorie-counter.session', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const client = await open(<More />);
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
    const client = await confirmTwice();
    await waitFor(() => expect(SecureStore.deleteItemAsync).toHaveBeenCalled());
    expect(server.calls).toContainEqual(['DELETE', 'users/me', undefined]);
    expect(mockStored.size).toBe(0);
    expect(client.getQueryData(['private'])).toBeUndefined();
  });

  it('keeps everything and shows the error when the server cannot delete', async () => {
    server.deleteStatus = 500;
    const client = await confirmTwice();
    expect(await screen.findByText('The account could not be deleted.')).toBeOnTheScreen();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    expect(mockStored.size).toBe(1);
    expect(client.getQueryData(['private'])).toBe('diary');
  });
});
