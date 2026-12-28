import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { AppState, Linking, Platform } from 'react-native';
import { useSession } from '../../account/session';
import { resetLanguageForTests, useLabelLanguage } from '../../labels/language';
import { syncMealReminders } from '../native';
import { clearReminder, useReminder } from '../reminder-settings';
import { NotificationRuntime } from '../runtime';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), canDismiss: () => false },
  useNavigationContainerRef: () => ({ getRootState: () => undefined }),
}));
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
  expect(result.current.blocked).toBe(true);
  await act(async () => { await result.current.save(defaults); });
  expect(result.current.blocked).toBe(false);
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

test('is removed at once while the profile is still unknown, unless the person turned it on', async () => {
  signedInAs(undefined as never);
  jest.mocked(Notifications.getAllScheduledNotificationsAsync).mockResolvedValue([oldReminder] as never);
  render(<NotificationRuntime />);
  await waitFor(() => expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('meal-old'));
  screen.unmount();

  const { result } = renderHook(() => useReminder());
  await act(async () => { await result.current.save(evening); });
  jest.mocked(Notifications.cancelScheduledNotificationAsync).mockClear();
  render(<NotificationRuntime />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  await act(async () => { await clearReminder(); });
});

// A permission prompt that stays open until the person answers it.
function openPrompt() {
  let answer!: () => void;
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as never);
  jest.mocked(Notifications.requestPermissionsAsync).mockReturnValue(new Promise((resolve) => {
    answer = () => resolve({ granted: true } as never);
  }));
  return async () => {
    await waitFor(() => expect(Notifications.requestPermissionsAsync).toHaveBeenCalled());
    answer();
  };
}

const stored = () => AsyncStorage.getItem('meal-reminder');

test.each([
  ['on then off', evening, defaults],
  ['off then on', defaults, evening],
])('the last choice wins: %s', async (_, first, last) => {
  const answer = openPrompt();
  const { result } = renderHook(() => useReminder());
  await act(async () => {
    const calls = [result.current.save(first), result.current.save(last)];
    await answer();
    await Promise.all(calls);
  });
  expect(result.current.settings).toEqual(last);
  expect(JSON.parse((await stored())!)).toEqual(last);
  await act(async () => { await clearReminder(); });
});

test('clearing while a save is still waiting stays cleared', async () => {
  const answer = openPrompt();
  const { result } = renderHook(() => useReminder());
  await act(async () => {
    const calls = [result.current.save(evening), clearReminder()];
    await answer();
    await Promise.all(calls);
  });
  expect(result.current.settings).toEqual(defaults);
  expect(await stored()).toBeNull();
});

test('a save made after clearing is kept', async () => {
  const { result } = renderHook(() => useReminder());
  await act(async () => { await Promise.all([clearReminder(), result.current.save(evening)]); });
  expect(result.current.settings).toEqual(evening);
  expect(JSON.parse((await stored())!)).toEqual(evening);
  await act(async () => { await clearReminder(); });
});

test('says when the phone has withdrawn permission and keeps the choice', async () => {
  const comeBack = () => act(async () => {
    jest.mocked(AppState.addEventListener).mock.calls.forEach(([, listener]) => listener('active'));
  });
  const { result } = renderHook(() => useReminder());
  await act(async () => { await result.current.save(evening); });
  expect(result.current.blocked).toBe(false);

  permission(false);
  await comeBack();
  expect(result.current.blocked).toBe(true);
  expect(result.current.settings).toEqual(evening);

  let outcome: string | undefined;
  await act(async () => { outcome = await result.current.save({ ...evening, hour: 8 }); });
  expect(outcome).toBe('denied');
  expect(result.current.settings).toEqual({ ...evening, hour: 8 });
  expect(result.current.blocked).toBe(true);

  permission(true);
  await comeBack();
  expect(result.current.blocked).toBe(false);
  await act(async () => { await clearReminder(); });
});

test('forgets a refusal once permission is granted', async () => {
  const comeBack = () => act(async () => {
    jest.mocked(AppState.addEventListener).mock.calls.forEach(([, listener]) => listener('active'));
  });
  permission(false);
  const { result } = renderHook(() => useReminder());
  await act(async () => { await result.current.save(evening); });
  expect(result.current.blocked).toBe(true);

  permission(true);
  await comeBack();
  permission(false);
  await comeBack();
  expect(result.current.blocked).toBe(false);
  await act(async () => { await clearReminder(); });
});

test('opens the phone settings', async () => {
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  const { result } = renderHook(() => useReminder());
  await act(async () => { await result.current.openSettings(); });
  expect(open).toHaveBeenCalled();
});

test('clearing stores the defaults when the value cannot be removed', async () => {
  const { result } = renderHook(() => useReminder());
  await act(async () => { await result.current.save(evening); });
  jest.mocked(AsyncStorage.removeItem).mockRejectedValueOnce(new Error('full'));
  await act(async () => { await clearReminder(); });
  expect(JSON.parse((await stored())!)).toEqual(defaults);
});

describe('language', () => {
  type Planned = { identifier: string; content: { title: string; body: string; data: object } };
  /** A phone that keeps what is scheduled. */
  function phone(planned: Planned[] = []) {
    jest.mocked(Notifications.getAllScheduledNotificationsAsync).mockImplementation(async () => [...planned] as never);
    jest.mocked(Notifications.scheduleNotificationAsync).mockImplementation(async (item) => {
      planned.push(item as never);
      return '';
    });
    jest.mocked(Notifications.cancelScheduledNotificationAsync).mockImplementation(async (identifier) => {
      planned.splice(0, planned.length, ...planned.filter((item) => item.identifier !== identifier));
    });
    return planned;
  }
  const texts = (planned: Planned[]) => [...new Set(planned.map(({ content }) => `${content.title} / ${content.body}`))];
  const idle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

  // Only Android has channels.
  beforeEach(() => { jest.replaceProperty(Platform, 'OS', 'android'); });

  afterEach(async () => {
    jest.restoreAllMocks();
    await act(async () => { await clearReminder(); });
    await AsyncStorage.removeItem('label-language');
    resetLanguageForTests();
  });

  test.each([
    ['vi', 'Ghi món đã ăn / Thêm những gì bạn đã ăn hôm nay.', 'Nhắc ghi món'],
    ['ja', '食事の記録 / 今日食べたものを追加しましょう。', '記録のお知らせ'],
    ['en', 'Log your meals / Add what you ate today.', 'Meal reminder'],
  ])('the reminder speaks %s', async (language, text, channelName) => {
    await AsyncStorage.setItem('label-language', language);
    resetLanguageForTests();
    const planned = phone();
    const { result } = renderHook(() => useReminder());
    await act(async () => { await result.current.save(evening); });
    render(<NotificationRuntime />);
    await waitFor(() => expect(planned).toHaveLength(6));
    expect(texts(planned)).toEqual([text]);
    expect(Notifications.setNotificationChannelAsync).toHaveBeenLastCalledWith('meal_log_reminders',
      expect.objectContaining({ name: channelName }));
  });

  test('it is scheduled again when the language changes, and only then', async () => {
    await AsyncStorage.setItem('label-language', 'vi');
    resetLanguageForTests();
    const planned = phone();
    const { result } = renderHook(() => ({ ...useReminder(), ...useLabelLanguage() }));
    await act(async () => { await result.current.save(evening); });
    render(<NotificationRuntime />);
    await waitFor(() => expect(planned).toHaveLength(6));
    await act(async () => { result.current.setLanguage('ja'); });
    await waitFor(() => expect(texts(planned)).toEqual(['食事の記録 / 今日食べたものを追加しましょう。']));
    await idle();
    expect(planned).toHaveLength(6);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(12);
    await syncMealReminders(true, evening);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(12);
  });
});
