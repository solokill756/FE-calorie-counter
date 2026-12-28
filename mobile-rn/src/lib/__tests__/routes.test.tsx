import { act, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import type { ReactElement } from 'react';
import * as Notifications from 'expo-notifications';
import { Text } from 'react-native';
import * as AuthLayout from '../../app/(auth)/_layout';
import * as TabLayout from '../../app/(tabs)/_layout';
import * as NotFound from '../../app/+not-found';
import * as RootLayout from '../../app/_layout';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
const signedIn = { id: 1, isProfileComplete: true };
let mockProfile: object | null | undefined;
const mockSessionListeners = new Set<() => void>();

function sessionBecomes(profile: object | null | undefined) {
  mockProfile = profile;
  mockSessionListeners.forEach((listener) => listener());
}

jest.mock('../../features/account/session', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  const subscribe = (listener: () => void) => {
    mockSessionListeners.add(listener);
    return () => { mockSessionListeners.delete(listener); };
  };
  return {
    SessionProvider: ({ children }: { children: unknown }) => children,
    useSession: () => ({ api: {}, profile: useSyncExternalStore(subscribe, () => mockProfile) }),
  };
});
jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  clearLastNotificationResponse: jest.fn(),
}));

beforeEach(() => { mockProfile = signedIn; });

// Real layouts, stand-in screens.
function open(url: string, standIns: Record<string, () => ReactElement | null> = {}) {
  const screens = [
    '(auth)/welcome', '(tabs)/diary', '(tabs)/actions', '(tabs)/progress', '(tabs)/more', 'add', 'onboarding',
    'profile/index', 'exercise/index', 'exercise/history', 'weight/form',
    'recipes/index', 'recipes/[id]', 'recipes/photo', 'pantry', 'nutrition', 'water', 'food/quick', 'food/my',
    'meals/index', 'food/search',
  ];
  const app = renderRouter({
    _layout: RootLayout,
    '(auth)/_layout': AuthLayout,
    '(tabs)/_layout': TabLayout,
    '+not-found': NotFound,
    '(tabs)/index': () => <Text>home</Text>,
    ...Object.fromEntries(screens.map((name) => [name, () => <Text>{'screen ' + name}</Text>])),
    ...standIns,
  }, { initialUrl: url });
  settle();
  return app;
}

function settle() {
  act(() => { jest.runOnlyPendingTimers(); });
}

test.each([
  '/pantry', '/recipes', '/recipes/3', '/recipes/photo', '/exercise', '/exercise/history', '/notifications',
  '/profile/goal', '/profile/health',
])('an old link to %s lands on the home tab', (url) => {
  const app = open(url);
  expect(app.getPathname()).toBe('/');
  expect(screen.getByText('home')).toBeOnTheScreen();
});

function tapMealReminder(identifier: string) {
  const tap = jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.lastCall![0];
  act(() => tap({ notification: { request: { identifier, content: { data: { kind: 'meal' } } } } } as never));
  settle();
  settle();
}

describe.each([
  ['signed out', null, 'screen (auth)/welcome'],
  ['setting up', { id: 1, isProfileComplete: false }, 'screen onboarding'],
])('while %s', (_, profile, first) => {
  test('a cold unknown link shows the first screen', () => {
    mockProfile = profile;
    open('/notifications');
    expect(screen.getByText(first)).toBeOnTheScreen();
  });

  test('the same after the session has loaded', () => {
    mockProfile = undefined;
    open('/notifications');
    act(() => sessionBecomes(profile));
    settle();
    expect(screen.getByText(first)).toBeOnTheScreen();
  });
});

test('a reminder leaves a screen that asks before closing where it is', () => {
  const asked = jest.fn();
  function Blocking() {
    usePreventRemove(true, asked);
    return <Text>unsaved changes</Text>;
  }
  const app = open('/', { 'profile/index': Blocking });
  act(() => router.push('/profile'));
  settle();
  tapMealReminder('tap-blocked');
  expect(asked).toHaveBeenCalledTimes(1);
  expect(app.getRouterState()?.routes[0].state?.routes.map((route) => route.name)).toEqual(['(tabs)', 'profile/index']);
});

test.each([
  [['/profile']], [['/more']], [['/more', '/profile', '/water']],
])('tapping a reminder after %j returns home with nothing to go back to', (visited) => {
  open('/');
  for (const path of visited) {
    act(() => router.push(path as '/profile'));
    settle();
  }
  tapMealReminder('tap-' + visited.join());
  expect(screen.getByText('home')).toBeOnTheScreen();
  expect(screen.queryByText(/^screen /)).toBeNull();
  expect(router.canGoBack()).toBe(false);
});
