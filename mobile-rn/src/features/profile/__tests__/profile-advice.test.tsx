import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as RootLayout from '../../../app/_layout';
import Profile from '../../../app/profile/index';
import type { RequestOptions } from '../../../lib/api-client';
import { resetLanguageForTests } from '../../labels/language';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
// The advice is set aside; its switch stays tested for when it is turned on again.
jest.mock('../../../lib/features', () => {
  const actual = jest.requireActual('../../../lib/features');
  return { features: { ...actual.features, advice: true } };
});
jest.mock('../../notifications/runtime', () => ({ NotificationRuntime: () => null }));
jest.mock('../../notifications/native', () => ({ hasReminderPermission: async () => true }));

const mockRequest = jest.fn();
const mockSession = {
  api: { request: mockRequest }, setProfile: jest.fn(),
  // Conditions unknown: the switch has to be there also while the profile cannot be loaded.
  profile: { id: 7, displayName: 'Lan', isProfileComplete: true } as object,
};
jest.mock('../../account/session', () => ({
  SessionProvider: ({ children }: { children: unknown }) => children,
  useSession: () => mockSession,
}));

const full = { id: 7, displayName: 'Lan', isProfileComplete: true, conditionTypes: ['kidney_disease'], barriers: [] };
const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(50); });
const toggle = () => screen.getByRole('switch', { name: 'Lời khuyên từ AI' });
let consent: boolean | null;
let online: boolean;

beforeEach(async () => {
  // The router names every screen of the layout that these tests leave out.
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await AsyncStorage.setItem('label-language', 'vi');
  resetLanguageForTests();
  consent = true;
  online = true;
  mockRequest.mockReset().mockImplementation(async (path: string, options: RequestOptions = {}) => {
    if (path === 'auth/me') throw new Error('Unavailable');
    if (!online) throw new TypeError('Network request failed');
    if (path === 'api/advice/consent') { consent = (options.body as { allowed: boolean }).allowed; return { ok: true }; }
    return { id: 1, origin: 'figures_only', language: 'vi', consent, aiAvailable: false, aiState: null };
  });
});

async function open(profile: object) {
  mockSession.profile = profile;
  renderRouter({ _layout: RootLayout, 'profile/index': Profile }, { initialUrl: '/profile' });
  await settle();
}

test.each([
  ['a full profile', full], ['a profile that could not be completed', { ...full, conditionTypes: undefined }],
])('with %s the switch shows the saved choice and turns AI off', async (_, profile) => {
  await open(profile);
  expect(toggle().props.value).toBe(true);
  expect(screen.getByText(/Bạn có thể tắt trong Hồ sơ/)).toBeOnTheScreen();
  const reads = () => mockRequest.mock.calls.filter(([path]) => path === 'api/advice/today').length;
  const before = reads();
  fireEvent(toggle(), 'valueChange', false);
  await settle();
  expect(mockRequest).toHaveBeenCalledWith('api/advice/consent', expect.objectContaining({ method: 'PUT', body: { allowed: false } }));
  expect(reads()).toBe(before + 1);
  expect(toggle().props.value).toBe(false);
});

test('nobody who did not answer is shown as having agreed', async () => {
  consent = null;
  await open(full);
  expect(toggle().props.value).toBe(false);
});

test('goes back and says so when offline', async () => {
  await open(full);
  online = false;
  fireEvent(toggle(), 'valueChange', false);
  await settle();
  expect(toggle().props.value).toBe(true);
  expect(screen.getByText('Chưa lưu được lựa chọn này. Hãy thử lại.')).toBeOnTheScreen();
});
