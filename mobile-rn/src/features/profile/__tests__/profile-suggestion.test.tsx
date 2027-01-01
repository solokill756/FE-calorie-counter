import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import type { UserProfile } from '../../account/api';
import { useProfileSave } from '../use-profile-save';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockSession = { api: { request: jest.fn() }, setProfile: jest.fn() };
jest.mock('../../account/session', () => ({ useSession: () => mockSession }));

test('takes the old suggestion away as soon as the profile is saved', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  const queryKey = ['meal-suggestion', 7, '2026-12-27', 'lunch', 'vi'];
  const queryFn = jest.fn(() => new Promise<string>(() => undefined));
  client.setQueryData(queryKey, 'Old meal');
  const unsubscribe = new QueryObserver(client, { queryKey, queryFn, staleTime: Infinity }).subscribe(() => {});
  const onSaved = jest.fn();
  const send = async () => ({ id: 7 }) as UserProfile;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result, unmount } = renderHook(() => useProfileSave(send, onSaved), { wrapper });

  await act(async () => result.current.save({}));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());

  expect(client.getQueryData(queryKey)).toBeUndefined();
  expect(queryFn).toHaveBeenCalledTimes(1);
  unmount();
  unsubscribe();
  client.clear();
});
