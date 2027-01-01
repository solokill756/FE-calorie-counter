import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { suggestionsOn } from '../../labels/kind';
import { useMealSuggestion } from '../use-meal-suggestion';

const mockRequest = jest.fn();
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn() }));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: mockRequest }, profile: { id: 1 } }) }));
jest.mock('../../labels/language', () => ({ useLabelLanguage: () => ({ language: 'vi', ready: true }) }));

const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });

beforeEach(() => { jest.useFakeTimers({ now: new Date(2026, 11, 27, 12, 0) }); });
afterEach(() => { jest.useRealTimers(); });

test('the answer is still known long after the card left the screen', async () => {
  mockRequest.mockResolvedValue({ state: 'none', meal: 'lunch' });
  const client = new QueryClient();
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { unmount } = renderHook(() => useMealSuggestion(), { wrapper });
  await wait(20);
  expect(suggestionsOn(client)).toBe(true);
  unmount();
  await wait(60 * 60_000);
  expect(suggestionsOn(client)).toBe(true);
  client.clear();
});
