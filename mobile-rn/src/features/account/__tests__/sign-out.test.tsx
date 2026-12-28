import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import { runningRequests, sentRequests } from '../../diary/request-ids';
import { SessionProvider, useSession } from '../session';

const mockList = jest.fn();
jest.mock('expo-file-system', () => ({ Paths: { cache: { list: () => mockList() } } }));
const user = { id: 2, isProfileComplete: false };
jest.mock('../../../lib/session-store', () => ({
  createSessionStore: (onClear: () => void, onNewSession: () => void) => ({
    read: async () => null, write: async () => onNewSession(), clear: async () => onClear(), replace: async () => true,
  }),
}));

test.each([
  ['', () => undefined], [', also when the files cannot be deleted', () => { throw new Error('in use'); }],
])('forgets the exports and the copies that may still arrive when someone signs in or out%s', async (_, remove) => {
  const exported = { name: 'nutrition-2026-12-28-2026-12-28-1.csv', delete: jest.fn(remove) };
  const photo = { name: 'photo.jpg', delete: jest.fn() };
  mockList.mockReturnValue([exported, photo]);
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
    expect(exported.delete).toHaveBeenCalledTimes(1);
    sentRequests.set('x', { id: 'request-1' });
    runningRequests.set('x', new Promise(() => undefined));
    await act(() => session.signOut());
    expect(session.profile).toBeNull();
    expect([sentRequests.size, runningRequests.size]).toEqual([0, 0]);
    expect(exported.delete).toHaveBeenCalledTimes(2);
    expect(photo.delete).not.toHaveBeenCalled();
    // A folder that cannot be read keeps nobody out.
    mockList.mockImplementation(() => { throw new Error('no access'); });
    await act(() => session.signIn('a@example.test', 'secret'));
    expect(session.profile).toEqual(user);
  } finally {
    fetch.mockRestore();
    process.env.EXPO_PUBLIC_API_URL = before;
  }
});
