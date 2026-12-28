import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderHook, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { useState, type ReactElement } from 'react';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { StyleSheet, Text } from 'react-native';
import * as AuthLayout from '../../app/(auth)/_layout';
import * as TabLayout from '../../app/(tabs)/_layout';
import * as NotFound from '../../app/+not-found';
import * as RootLayout from '../../app/_layout';
import { showDay, useShownDay } from '../../features/diary/shown-day';
import { resetLanguageForTests, useLabelLanguage } from '../../features/labels/language';
import { useReminder } from '../../features/notifications/reminder-settings';
import { localDateKey } from '../local-date';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
const signedIn = { id: 1, isProfileComplete: true };
let mockProfile: object | null | undefined;
let mockError: Error | null = null;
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
    useSession: () => ({ api: {}, profile: useSyncExternalStore(subscribe, () => mockProfile), error: mockError, restore: jest.fn() }),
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

// Both are read from the phone once, which would otherwise end in the middle of a test.
beforeAll(async () => {
  renderHook(() => [useLabelLanguage(), useReminder()]);
  await act(async () => undefined);
});

beforeEach(() => { mockProfile = signedIn; });

// Real layouts, stand-in screens.
function open(url: string, standIns: Record<string, () => ReactElement | null> = {}) {
  const screens = [
    '(auth)/welcome', '(auth)/sign-in', '(auth)/register', '(auth)/recover', '(tabs)/actions', '(tabs)/progress', '(tabs)/more', 'add', 'onboarding',
    'profile/index', 'exercise/index', 'exercise/history', 'weight/form',
    'recipes/index', 'recipes/[id]', 'recipes/photo', 'pantry', 'nutrition', 'water', 'food/quick', 'food/my',
    'meals/index', 'food/search', 'advice', 'sources', 'labels/index',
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
  '/pantry', '/recipes', '/recipes/3', '/recipes/photo', '/exercise', '/exercise/history', '/notifications', '/diary',
  '/profile/goal', '/profile/health',
])('an old link to %s lands on the home tab', (url) => {
  const app = open(url);
  expect(app.getPathname()).toBe('/');
  expect(screen.getByText('home')).toBeOnTheScreen();
});

function sendMealTap(identifier: string) {
  const tap = jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.lastCall![0];
  tap({ notification: { request: { identifier, content: { data: { kind: 'meal' } } } } } as never);
}

function tapMealReminder(identifier: string) {
  act(() => sendMealTap(identifier));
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

const otherDay = '2026-01-05';

function ShownDay() {
  return <Text>{'day ' + useShownDay().date}</Text>;
}

test('the add button takes the day on screen along, and today from another tab', () => {
  const app = open('/', { '(tabs)/index': ShownDay });
  act(() => showDay(otherDay));
  fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  settle();
  expect(app.getPathnameWithParams()).toBe('/add?date=' + otherDay);
  act(() => router.back());
  settle();
  act(() => router.navigate('/progress'));
  settle();
  fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  settle();
  expect(app.getPathnameWithParams()).toBe('/add');
});

test('tapping a reminder leaves another day for today', () => {
  open('/', { '(tabs)/index': ShownDay });
  act(() => showDay(otherDay));
  expect(screen.getByText('day ' + otherDay)).toBeOnTheScreen();
  tapMealReminder('tap-day');
  // Read now: settling runs the midnight timer, which moves the clock.
  expect(screen.getByText('day ' + localDateKey(new Date()))).toBeOnTheScreen();
});

test('the tab bar has Today, This week and More in the chosen language', async () => {
  await AsyncStorage.setItem('label-language', 'vi');
  resetLanguageForTests();
  open('/');
  await act(async () => undefined);
  settle();
  const bar = screen.getAllByRole('button').map((item) => item.props.accessibilityLabel as string);
  expect(bar.map((label) => label.split(',')[0])).toEqual(['Hôm nay', 'Thêm', 'Tuần này', 'Thêm nữa']);
  const familyOf = (text: string) => StyleSheet.flatten(screen.getAllByText(text)[0].props.style).fontFamily;
  expect([familyOf('Hôm nay'), familyOf('Tuần này')]).toEqual(['BeVietnamPro_700Bold', 'BeVietnamPro_500Medium']);
  act(() => router.navigate('/progress'));
  settle();
  expect(familyOf('Hôm nay')).toBe('BeVietnamPro_500Medium');
  await AsyncStorage.clear();
  resetLanguageForTests();
});

// As on a phone: React renders when it wants to, not before the tap handler returns.
test('a reminder tapped outside act, with real timers, reaches home every time', async () => {
  const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const app = open('/');
  jest.useRealTimers();
  environment.IS_REACT_ACT_ENVIRONMENT = false;
  const wait = () => new Promise((resolve) => setTimeout(resolve, 20));
  try {
    const landed: string[] = [];
    for (let round = 0; round < 5; round += 1) {
      router.push('/more');
      await wait();
      router.push('/add');
      await wait();
      expect(app.getPathname()).toBe('/add');
      await new Promise((resolve) => setImmediate(resolve));
      sendMealTap('real-' + round);
      // A busy phone: a timer set by the tap is due before React has rendered.
      const busyUntil = Date.now() + 5;
      while (Date.now() < busyUntil);
      await wait();
      landed.push(app.getPathname());
    }
    expect(landed).toEqual(Array(5).fill('/'));
    expect(router.canGoBack()).toBe(false);
  } finally {
    environment.IS_REACT_ACT_ENVIRONMENT = true;
  }
});

describe('the font of the app', () => {
  const titleStyles = () => screen.UNSAFE_getAllByProps({ title: 'Water' }).map(({ props }) => props.titleFontFamily).filter(Boolean);
  afterEach(() => { jest.mocked(useFonts).mockImplementation(() => [true, null]); });

  test('nothing is written before it is there', () => {
    let arrive = () => {};
    jest.mocked(useFonts).mockImplementation(() => {
      const [loaded, setLoaded] = useState(false);
      arrive = () => setLoaded(true);
      return [loaded, null];
    });
    open('/water');
    expect(screen.queryByText('screen water')).toBeNull();
    expect(screen.getByText('CALORIE COUNTER')).toHaveStyle({ opacity: 0 });
    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();

    act(() => arrive());
    settle();
    expect(screen.getByText('screen water')).toBeOnTheScreen();
    expect(titleStyles()).toContain('BeVietnamPro_600SemiBold');
  });

  test('the app starts in the font of the phone when it cannot be loaded', () => {
    jest.mocked(useFonts).mockImplementation(() => [false, new Error('no such file')]);
    open('/water');
    expect(screen.getByText('screen water')).toBeOnTheScreen();
    expect(titleStyles().join()).not.toMatch(/BeVietnam/);
  });

  test('Japanese is written in the font of the phone', async () => {
    await AsyncStorage.setItem('label-language', 'ja');
    resetLanguageForTests();
    open('/');
    await act(async () => undefined);
    settle();
    const { fontFamily, fontWeight } = StyleSheet.flatten(screen.getAllByText('今日')[0].props.style);
    expect(fontFamily).not.toMatch(/BeVietnam/);
    expect(fontWeight).toBe('700');
    await AsyncStorage.clear();
    resetLanguageForTests();
  });
});

describe.each([
  ['vi', { '/water': 'Nước', '/nutrition': 'Dinh dưỡng', '/food/search': 'Tìm món', '/food/quick': 'Thêm nhanh',
    '/food/my': 'Tạo món', '/food/my?edit=new': 'Tạo món', '/food/my?edit=3': 'Sửa món', '/meals': 'Tạo bữa ăn',
    '/meals?edit=3': 'Sửa bữa ăn', '/weight/form': 'Ghi cân nặng', '/weight/form?id=3': 'Sửa cân nặng', '/advice': 'Vì sao?',
    '/profile': 'Hồ sơ', '/sources': 'Nguồn dữ liệu' },
  { '/sign-in': 'Đăng nhập', '/register': 'Tạo tài khoản', '/recover': 'Quên mật khẩu', '/recover?token=x': 'Đặt lại mật khẩu' }, 'Đang tải', 'Không kết nối được. Kiểm tra mạng rồi thử lại.'],
  ['ja', { '/water': '水分', '/nutrition': '栄養', '/food/search': '食品を探す', '/food/quick': 'クイック追加',
    '/food/my': '食品を作成', '/food/my?edit=new': '食品を作成', '/food/my?edit=3': '食品を編集', '/meals': '食事セットを作成',
    '/meals?edit=3': '食事セットを編集', '/weight/form': '体重を記録', '/weight/form?id=3': '体重を編集', '/advice': '理由',
    '/profile': 'プロフィール', '/sources': 'データの出典' },
  { '/sign-in': 'ログイン', '/register': 'アカウントを作成', '/recover': 'パスワードを忘れた場合', '/recover?token=x': 'パスワードの再設定' }, '読み込み中',
  '接続できません。ネットワークを確認して、もう一度お試しください。'],
])('in %s', (language, titles, authTitles, loading, offline) => {
  beforeEach(async () => {
    await AsyncStorage.setItem('label-language', language);
    resetLanguageForTests();
  });
  afterEach(async () => {
    mockError = null;
    await AsyncStorage.clear();
    resetLanguageForTests();
  });
  const languageLoads = () => act(async () => undefined);

  test.each([[signedIn, titles], [null, authTitles]])('names the screens (%j)', async (profile, expected) => {
    mockProfile = profile;
    open('/');
    await languageLoads();
    for (const [path, title] of Object.entries(expected)) {
      act(() => router.push(path as '/water'));
      settle();
      expect(screen.UNSAFE_getAllByProps({ title }).length).toBeGreaterThan(0);
      act(() => router.back());
      settle();
    }
  });

  test('says that it is loading, and why it cannot', async () => {
    mockProfile = undefined;
    open('/');
    await languageLoads();
    expect(screen.getByLabelText(loading)).toBeOnTheScreen();
    expect(screen.queryByText('AI NUTRITION COACH')).toBeNull();
    mockError = new TypeError('Network request failed');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    act(() => sessionBecomes(undefined));
    screen.unmount();
    open('/');
    expect(screen.getByText(offline)).toBeOnTheScreen();
    warn.mockRestore();
  });
});
