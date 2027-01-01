import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ApiError } from '../../../lib/api-client';
import type { UserProfile } from '../../account/api';
import { useProfileSave } from '../use-profile-save';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockSession = { api: { request: jest.fn() }, setProfile: jest.fn() };
jest.mock('../../account/session', () => ({ useSession: () => mockSession }));

const answers = async () => ({ id: 7 }) as UserProfile;
const fails = (error: Error) => async () => { throw error; };

test.each<[string, () => Promise<UserProfile>, boolean]>([
  ['is saved', answers, true],
  // It may have been saved, with an allergy in it.
  ['may have been saved: no reply', fails(new TypeError('Network request failed')), true],
  ['may have been saved: a gateway', fails(new ApiError(504, 'Gateway timeout')), true],
  ['is refused', fails(new ApiError(422, 'No')), false],
  ['is not saved after a sign-out', fails(new ApiError(401, 'Session changed. Please sign in again.')), false],
])('whether the old suggestion goes at once when the profile %s', async (_name, send, goes) => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const queryKey = ['meal-suggestion', 7, '2026-12-27', 'lunch', 'vi'];
  const queryFn = jest.fn(() => new Promise<string>(() => undefined));
  client.setQueryData(queryKey, 'Old meal');
  const unsubscribe = new QueryObserver(client, { queryKey, queryFn, staleTime: Infinity }).subscribe(() => {});
  const onSaved = jest.fn();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result, unmount } = renderHook(() => useProfileSave(send, onSaved), { wrapper });

  await act(async () => result.current.save({}));
  await waitFor(() => expect(result.current.saved || result.current.error).toBeTruthy());
  expect(onSaved).toHaveBeenCalledTimes(send === answers ? 1 : 0);

  expect(client.getQueryData(queryKey)).toBe(goes ? undefined : 'Old meal');
  expect(queryFn).toHaveBeenCalledTimes(goes ? 1 : 0);
  unmount();
  unsubscribe();
  client.clear();
});
