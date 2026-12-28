import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import { runningRequests, sentRequests } from '../../diary/request-ids';
import { SessionProvider, useSession } from '../session';

const user = { id: 2, isProfileComplete: false };
jest.mock('../../../lib/session-store', () => ({
  createSessionStore: (onClear: () => void, onNewSession: () => void) => ({
    read: async () => null, write: async () => onNewSession(), clear: async () => onClear(), replace: async () => true,
  }),
}));

test('forgets the copies that may still arrive when someone signs in or out', async () => {
  const before = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'https://example.test';
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async () =>
    ({ ok: true, status: 200, text: async () => JSON.stringify({ accessToken: 'a', refreshToken: 'b', user }) }) as Response);
  let session!: ReturnType<typeof useSession>;
  function Consumer() {
    session = useSession();
    return null;
  }
  render(<QueryClientProvider client={new QueryClient()}><SessionProvider><Consumer /></SessionProvider></QueryClientProvider>);
  await act(async () => undefined);
  try {
    sentRequests.set('x', { id: 'request-1' });
    runningRequests.set('x', new Promise(() => undefined));
    await act(() => session.signIn('a@example.test', 'secret'));
    expect(session.profile).toEqual(user);
    expect([sentRequests.size, runningRequests.size]).toEqual([0, 0]);
    sentRequests.set('x', { id: 'request-1' });
    runningRequests.set('x', new Promise(() => undefined));
    await act(() => session.signOut());
    expect(session.profile).toBeNull();
    expect([sentRequests.size, runningRequests.size]).toEqual([0, 0]);
  } finally {
    fetch.mockRestore();
    process.env.EXPO_PUBLIC_API_URL = before;
  }
});
