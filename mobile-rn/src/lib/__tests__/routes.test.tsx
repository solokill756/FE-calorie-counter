import { act, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { Text } from 'react-native';
import * as AuthLayout from '../../app/(auth)/_layout';
import * as TabLayout from '../../app/(tabs)/_layout';
import * as NotFound from '../../app/+not-found';
import * as RootLayout from '../../app/_layout';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('../../features/account/session', () => ({
  SessionProvider: ({ children }: { children: unknown }) => children,
  useSession: () => ({ api: {}, profile: { id: 1, isProfileComplete: true } }),
}));
jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  clearLastNotificationResponse: jest.fn(),
}));

// Real layouts, stand-in screens.
function open(url: string) {
  const screens = [
    '(auth)/welcome', '(tabs)/diary', '(tabs)/actions', '(tabs)/progress', '(tabs)/more', 'add', 'onboarding',
    'profile/index', 'profile/health', 'profile/goal', 'exercise/index', 'exercise/history', 'weight/form',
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
  }, { initialUrl: url });
  settle();
  return app;
}

function settle() {
  act(() => { jest.runOnlyPendingTimers(); });
}

test.each([
  '/pantry', '/recipes', '/recipes/3', '/recipes/photo', '/exercise', '/exercise/history', '/notifications',
])('an old link to %s lands on the home tab', (url) => {
  const app = open(url);
  expect(app.getPathname()).toBe('/');
  expect(screen.getByText('home')).toBeOnTheScreen();
});

test.each([
  [['/profile']], [['/more']], [['/more', '/profile', '/water']],
])('tapping a reminder after %j returns home with nothing to go back to', (visited) => {
  open('/');
  for (const path of visited) {
    act(() => router.push(path as '/profile'));
    settle();
  }
  const tap = jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.lastCall![0];
  act(() => tap({ notification: { request: { identifier: 'tap-' + visited.join(), content: { data: { kind: 'meal' } } } } } as never));
  settle();
  expect(screen.getByText('home')).toBeOnTheScreen();
  expect(screen.queryByText(/^screen /)).toBeNull();
  expect(router.canGoBack()).toBe(false);
});
