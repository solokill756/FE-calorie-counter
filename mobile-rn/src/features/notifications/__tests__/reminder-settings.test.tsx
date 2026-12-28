import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, renderHook, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useSession } from '../../account/session';
import { syncMealReminders } from '../native';
import { clearReminder, useReminder } from '../reminder-settings';
import { NotificationRuntime } from '../runtime';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('../../account/session', () => ({ useSession: jest.fn() }));
jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(),
  clearLastNotificationResponse: jest.fn(),
}));

const defaults = { enabled: false, hour: 20, minute: 0 };
const evening = { enabled: true, hour: 19, minute: 30 };
const oldReminder = { identifier: 'meal-old', content: { data: { kind: 'meal', time: 1 } } };

function permission(granted: boolean, onRequest = granted) {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted, canAskAgain: true } as never);
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue({ granted: onRequest } as never);
}

function signedInAs(profile: object | null) {
  jest.mocked(useSession).mockReturnValue({ profile } as never);
}

beforeEach(() => {
  jest.clearAllMocks();
  permission(true);
  signedInAs({ id: 1, isProfileComplete: true });
  jest.mocked(Notifications.getAllScheduledNotificationsAsync).mockResolvedValue([]);
  jest.mocked(Notifications.getLastNotificationResponseAsync).mockResolvedValue(null);
});

// The first test sees the store before anything was loaded.
test('loads the stored time and shares later changes between screens', async () => {
  await AsyncStorage.setItem('meal-reminder', JSON.stringify(evening));
  const profile = renderHook(() => useReminder());
  const runtime = renderHook(() => useReminder());
  expect(profile.result.current.ready).toBe(false);
  await waitFor(() => expect(runtime.result.current.ready).toBe(true));
  expect(runtime.result.current.settings).toEqual(evening);

  await act(async () => { await profile.result.current.save({ ...evening, hour: 8 }); });
  expect(runtime.result.current.settings).toEqual({ ...evening, hour: 8 });
  expect(JSON.parse((await AsyncStorage.getItem('meal-reminder'))!)).toEqual({ ...evening, hour: 8 });
  await act(async () => { await clearReminder(); });
});

test('is off at 20:00 until someone turns it on', () => {
  expect(renderHook(() => useReminder()).result.current.settings).toEqual(defaults);
});

test('asks for permission only when the reminder is turned on', async () => {
  permission(false, true);
  const { result } = renderHook(() => useReminder());
  await act(async () => { await result.current.save(defaults); });
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();

  let outcome: string | undefined;
  await act(async () => { outcome = await result.current.save(evening); });
  expect(outcome).toBe('saved');
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(result.current.settings).toEqual(evening);
  await act(async () => { await clearReminder(); });
});

test('stays off when permission is refused', async () => {
  permission(false);
  const { result } = renderHook(() => useReminder());
  let outcome: string | undefined;
  await act(async () => { outcome = await result.current.save(evening); });
  expect(outcome).toBe('denied');
  expect(result.current.settings.enabled).toBe(false);
  await act(async () => { await clearReminder(); });
});

test('scheduling never prompts for permission', async () => {
  permission(false);
  await syncMealReminders(true, evening);
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('clearing turns it off, forgets it and cancels what was scheduled', async () => {
  const { result } = renderHook(() => useReminder());
  await act(async () => { await result.current.save(evening); });
  jest.mocked(Notifications.getAllScheduledNotificationsAsync).mockResolvedValue([oldReminder] as never);
  await act(async () => { await clearReminder(); });
  expect(result.current.settings).toEqual(defaults);
  expect(await AsyncStorage.getItem('meal-reminder')).toBeNull();
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('meal-old');
});

test('the first start removes an old midnight schedule without any settings being opened', async () => {
  permission(false);
  jest.mocked(Notifications.getAllScheduledNotificationsAsync).mockResolvedValue([oldReminder] as never);
  render(<NotificationRuntime />);
  await waitFor(() => expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('meal-old'));
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('the app reschedules when the setting changes and stops while signed out', async () => {
  const view = render(<NotificationRuntime />);
  const { result } = renderHook(() => useReminder());
  await act(async () => { await result.current.save(evening); });
  await waitFor(() => expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(6));

  jest.mocked(Notifications.scheduleNotificationAsync).mockClear();
  jest.mocked(Notifications.getAllScheduledNotificationsAsync).mockResolvedValue([oldReminder] as never);
  signedInAs(null);
  view.rerender(<NotificationRuntime />);
  await waitFor(() => expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('meal-old'));
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(result.current.settings).toEqual(evening);
  await act(async () => { await clearReminder(); });
});

test.each([
  ['meal', { kind: 'meal' }],
  ['old recipe', { kind: 'recipe', ownerId: 1, recipeId: 3 }],
  ['old pantry', { kind: 'pantry', ownerId: 1 }],
])('tapping a %s notification opens the home tab', async (name, data) => {
  jest.mocked(Notifications.getLastNotificationResponseAsync).mockResolvedValue({
    notification: { request: { identifier: name, content: { data } } },
  } as never);
  render(<NotificationRuntime />);
  await waitFor(() => expect(router.navigate).toHaveBeenCalledWith('/'));
});
