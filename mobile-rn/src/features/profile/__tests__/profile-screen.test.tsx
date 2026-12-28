import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Alert, Linking, ScrollView, Text } from 'react-native';
import * as TabLayout from '../../../app/(tabs)/_layout';
import More from '../../../app/(tabs)/more';
import * as RootLayout from '../../../app/_layout';
import Profile from '../../../app/profile/index';
import { ApiError, type RequestOptions } from '../../../lib/api-client';
import type { UserProfile } from '../../account/api';
import { resetLanguageForTests } from '../../labels/language';
import { clearReminder } from '../../notifications/reminder-settings';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  clearLastNotificationResponse: jest.fn(),
}));

const full: UserProfile = {
  id: 7, displayName: 'Lan', email: 'lan@example.com', isProfileComplete: true, age: 39, gender: 'female', heightCm: 165,
  currentWeightKg: 60.5, goalWeightKg: 55.5, activityLevel: 'light', goalType: 'maintenance',
  conditionTypes: ['legacy_condition'], barriers: ['mixed nuts, raw'],
  nutritionTargets: { targetCalories: 1850, customCalories: false, proteinG: 90.5, carbsG: 210, fatG: 60 },
  nutritionalThresholds: [
    { nutrient: 'calories', minAmount: 1665, maxAmount: 2035, unit: 'kcal' },
    { nutrient: 'sodium', minAmount: null, maxAmount: 2559, unit: 'mg' },
    { nutrient: 'fiber', minAmount: 25, maxAmount: null, unit: 'g' },
    { nutrient: 'vitaminD', minAmount: 15, maxAmount: null, unit: 'ug' },
  ],
};

let mockProfile: UserProfile;
const mockListeners = new Set<() => void>();
const mockSetProfile = jest.fn((next: UserProfile) => {
  mockProfile = next;
  mockListeners.forEach((listener) => listener());
});
const mockRequest = jest.fn();
jest.mock('../../account/session', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  const subscribe = (listener: () => void) => {
    mockListeners.add(listener);
    return () => { mockListeners.delete(listener); };
  };
  return {
    SessionProvider: ({ children }: { children: unknown }) => children,
    useSession: () => ({
      api: { request: mockRequest }, setProfile: mockSetProfile, account: {},
      profile: useSyncExternalStore(subscribe, () => mockProfile),
    }),
  };
});

/** What the server does with a change. */
function server(path: string, { method, body = {} }: RequestOptions = {}): UserProfile | object {
  if (method !== 'PATCH') return path === 'auth/me' ? full : {};
  const { allergies, targetCalories, ...rest } = body as Record<string, unknown>;
  return {
    ...mockProfile, ...rest, ...(allergies ? { barriers: allergies } : {}),
    ...(path === 'users/goal' && { nutritionTargets: {
      ...mockProfile.nutritionTargets, targetCalories: targetCalories ?? 1900, customCalories: targetCalories !== undefined,
    } }),
  };
}

const allowNotifications = (granted: boolean) => {
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted, canAskAgain: true } as never);
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue({ granted } as never);
};

beforeEach(async () => {
  // The router names every screen of the layout that these tests leave out.
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  allowNotifications(true);
  await clearReminder();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('label-language', 'vi');
  resetLanguageForTests();
  mockProfile = full;
  mockSetProfile.mockClear();
  mockRequest.mockReset().mockImplementation(async (path, options) => server(path, options));
});
afterEach(() => { jest.restoreAllMocks(); });

const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(50); });

async function open(change: Partial<UserProfile> = {}, url = '/profile') {
  mockProfile = { ...full, ...change };
  const app = renderRouter({
    _layout: RootLayout,
    '(tabs)/_layout': TabLayout,
    '(tabs)/index': () => <Text>home</Text>,
    '(tabs)/more': More,
    'profile/index': Profile,
  }, { initialUrl: '/' });
  await settle();
  act(() => router.push(url as '/profile'));
  await settle();
  return app;
}

const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);
const choose = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const tick = (name: string) => fireEvent.press(screen.getByRole('checkbox', { name }));
const button = (name: string) => screen.getByRole('button', { name });
const press = async (name: string) => { fireEvent.press(button(name)); await settle(); };
const alerts = () => screen.queryAllByRole('alert').map((item) => item.props.children);
const sent = () => mockRequest.mock.calls.filter(([, options]) => options?.method === 'PATCH')
  .map(([path, options]) => [path, options.body]);
const bodySave = 'Lưu phần cơ thể';
const goalSave = 'Lưu mục tiêu';
const healthSave = 'Lưu phần sức khoẻ';
const goalWeight = 'Cân nặng mục tiêu (kg, không bắt buộc)';
const invalidNumber = 'Kiểm tra lại: tuổi là số nguyên từ 1 đến 130, chiều cao từ 1 đến 300 cm, cân nặng từ 20 đến 400 kg.';
const saveError = 'Chưa lưu được hồ sơ. Kiểm tra kết nối rồi thử lại.';

describe('body', () => {
  test.each<[string, () => void, object]>([
    ['age', () => type('Tuổi', '40'), { age: 40 }],
    ['sex', () => choose('Nam'), { gender: 'male' }],
    ['height', () => type('Chiều cao (cm)', '167,5'), { heightCm: 167.5 }],
    ['activity', () => choose('Vận động nhiều'), { activityLevel: 'active' }],
    ['goal weight', () => type(goalWeight, '54.5'), { goalWeightKg: 54.5 }],
    ['no goal weight', () => type(goalWeight, ' '), { goalWeightKg: null }],
  ])('saves only the changed %s', async (_, change, patch) => {
    await open();
    expect(button(bodySave)).toBeDisabled();
    change();
    await press(bodySave);
    expect(sent()).toEqual([['users/health-profile', patch]]);
    expect(screen.getByText('Đã lưu.')).toBeOnTheScreen();
    expect(button(bodySave)).toBeDisabled();
  });

  test('shows stored numbers in the language, and unknown ones as empty or a dash', async () => {
    await open();
    expect(screen.getByText('60,5 kg')).toBeOnTheScreen();
    expect(screen.getByLabelText(goalWeight).props.value).toBe('55,5');
    act(() => mockSetProfile({ ...full, age: null, currentWeightKg: null, goalWeightKg: null, nutritionTargets: null }));
    expect(screen.getByLabelText('Tuổi').props.value).toBe('');
    expect(screen.getByLabelText(goalWeight).props.value).toBe('');
    expect(screen.queryByText(/^0/)).toBeNull();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(6);
  });

  test('typing the stored number again is no change', async () => {
    await open();
    type(goalWeight, '55.5');
    expect(button(bodySave)).toBeDisabled();
    expect(alerts()).toEqual([]);
  });

  test.each([
    ['Tuổi', '131'], ['Tuổi', '39,5'], ['Tuổi', ''], ['Chiều cao (cm)', '301'], [goalWeight, '19'], [goalWeight, 'abc'],
  ])('refuses %s "%s"', async (label, value) => {
    await open();
    type(label, value);
    expect(alerts()).toEqual([invalidNumber]);
    await press(bodySave);
    expect(sent()).toEqual([]);
  });

  test('keeps a sex and an activity level it does not offer', async () => {
    await open({ gender: 'legacy_value', activityLevel: 'beginner' });
    expect(screen.getByRole('radio', { name: 'legacy value' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'beginner' })).toBeChecked();
    type('Tuổi', '40');
    await press(bodySave);
    expect(sent()).toEqual([['users/health-profile', { age: 40 }]]);
  });
});

describe('under 18', () => {
  const lowGoal = 'Dưới 18 tuổi, app không nhận cân nặng mục tiêu thấp hơn cân nặng hiện tại, hãy sửa hoặc để trống.';
  const noLoss = 'Dưới 18 tuổi, app không đặt mục tiêu giảm cân. Hãy chọn mục tiêu khác ở phần Mục tiêu rồi lưu.';

  test('takes no goal weight below the current weight', async () => {
    await open({ age: 16, goalWeightKg: null });
    type(goalWeight, '60');
    expect(alerts()).toEqual([lowGoal]);
    await press(bodySave);
    expect(sent()).toEqual([]);
    type(goalWeight, '61');
    await press(bodySave);
    expect(sent()).toEqual([['users/health-profile', { goalWeightKg: 61 }]]);
  });

  test('an age under 18 is not saved next to a lower goal weight that is already stored', async () => {
    await open();
    type('Tuổi', '16');
    expect(alerts()).toEqual([lowGoal]);
    expect(button(bodySave)).toBeDisabled();
    type(goalWeight, '');
    await press(bodySave);
    expect(sent()).toEqual([['users/health-profile', { age: 16, goalWeightKg: null }]]);
  });

  test('an age under 18 is not saved while the goal is to lose weight', async () => {
    await open({ goalType: 'weight_loss', goalWeightKg: null });
    fireEvent(screen.getByLabelText('Tuổi'), 'focus');
    type('Tuổi', '1');
    expect(alerts()).toEqual([]);
    expect(button(bodySave)).toBeDisabled();
    type('Tuổi', '16');
    expect(alerts()).toEqual([noLoss]);
    expect(button(bodySave)).toBeDisabled();
    choose('Giữ cân');
    await press(goalSave);
    await press(bodySave);
    expect(sent()).toEqual([['users/goal', { goalType: 'maintenance' }], ['users/health-profile', { age: 16 }]]);
  });

  test('is offered no weight loss, and a stored one has to be replaced', async () => {
    await open({ age: 16, goalType: 'weight_loss', goalWeightKg: null });
    expect(screen.queryByRole('radio', { name: 'Giảm cân' })).toBeNull();
    expect(alerts()).toContain(noLoss);
    choose('Tự đặt');
    expect(button(goalSave)).toBeDisabled();
    choose('Để app tính');
    choose('Tăng cơ');
    await press(goalSave);
    expect(sent()).toEqual([['users/goal', { goalType: 'muscle_gain' }]]);
    expect(alerts()).toEqual([]);
  });
});

describe('goal and calories', () => {
  const calories = 'Calo tự đặt (kcal)';

  test('a goal of an earlier version is a fifth, chosen option and other parts leave it alone', async () => {
    await open({ goalType: 'plan_meals' });
    expect(screen.getByRole('radio', { name: 'Lên thực đơn' })).toBeChecked();
    for (const name of ['Giảm cân', 'Giữ cân', 'Tăng cân', 'Tăng cơ']) {
      expect(screen.getByRole('radio', { name })).not.toBeChecked();
    }
    expect(screen.queryByRole('radio', { name: 'Duy trì vận động' })).toBeNull();
    expect(button(goalSave)).toBeDisabled();
    type('Tuổi', '40');
    await press(bodySave);
    tick('Tiểu đường');
    await press(healthSave);
    expect(sent().map(([path]) => path)).toEqual(['users/health-profile', 'users/health-profile']);
    expect(screen.getByRole('radio', { name: 'Lên thực đơn' })).toBeChecked();
  });

  test('an earlier goal is not offered to anybody else', async () => {
    await open();
    expect(screen.queryByRole('radio', { name: 'Lên thực đơn' })).toBeNull();
  });

  test.each(['1199', '4001', '1200,5', '', '12'])('refuses %s calories', async (value) => {
    await open();
    choose('Tự đặt');
    type(calories, value);
    expect(alerts()).toEqual(['Nhập số nguyên từ 1200 đến 4000 kcal.']);
    await press(goalSave);
    expect(sent()).toEqual([]);
  });

  test.each([['1200', 1200], ['4000', 4000], ['1.800', 1800], ['1,800', 1800]])('takes %s calories', async (value, number) => {
    await open();
    choose('Tự đặt');
    expect(screen.getByLabelText(calories).props.value).toBe('1850');
    type(calories, value);
    await press(goalSave);
    expect(sent()).toEqual([['users/goal', { goalType: 'maintenance', targetCalories: number }]]);
  });

  test('another goal keeps own calories, and the app works them out again when asked to', async () => {
    await open({ nutritionTargets: { ...full.nutritionTargets!, targetCalories: 1700, customCalories: true } });
    expect(screen.getByRole('radio', { name: 'Tự đặt' })).toBeChecked();
    choose('Giảm cân');
    await press(goalSave);
    choose('Để app tính');
    await press(goalSave);
    expect(sent()).toEqual([
      ['users/goal', { goalType: 'weight_loss', targetCalories: 1700 }],
      ['users/goal', { goalType: 'weight_loss' }],
    ]);
    expect(screen.queryByLabelText(calories)).toBeNull();
    expect(screen.getByText('1900 kcal')).toBeOnTheScreen();
  });

  test('shows five levels, the others on request', async () => {
    await open();
    for (const text of ['Năng lượng', '1850 kcal', 'Đạm', '90,5 g', 'Béo', '60 g', 'Bột đường', '210 g', 'Muối', '≤ 6,5 g']) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.queryByText('Chất xơ')).toBeNull();
    await press('Xem thêm');
    expect(screen.getByText('Chất xơ')).toBeOnTheScreen();
    expect(screen.getByText('≥ 25 g')).toBeOnTheScreen();
    expect(screen.getByText('≥ 15 µg')).toBeOnTheScreen();
    expect(screen.queryByText(/sodium|natri/i)).toBeNull();
    expect(screen.getAllByText('1850 kcal')).toHaveLength(1);
  });
});

describe('health', () => {
  const other = 'Dị ứng khác (cách nhau bằng dấu phẩy)';

  test('keeps conditions and allergies it does not know', async () => {
    await open();
    expect(screen.getByRole('checkbox', { name: 'legacy condition' })).toBeChecked();
    tick('Tiểu đường');
    type(other, 'tôm、マンゴー');
    await press(healthSave);
    expect(sent()).toEqual([['users/health-profile', {
      conditionTypes: ['legacy_condition', 'diabetes'], allergies: ['mixed nuts, raw', 'Shellfish', 'マンゴー'],
    }]]);
    expect(screen.getByRole('checkbox', { name: 'マンゴー' })).toBeChecked();
    expect(screen.getByLabelText(other).props.value).toBe('');
  });

  test('typed seafood means fish and shellfish', async () => {
    await open({ barriers: [] });
    type(other, 'hải sản');
    expect(screen.getByRole('checkbox', { name: 'Cá' })).toBeChecked();
    await press(healthSave);
    expect(sent()).toEqual([['users/health-profile', { allergies: ['Fish', 'Shellfish'] }]]);
  });

  test('reads an older typed name as the listed ones, which can be unticked', async () => {
    await open({ barriers: ['hải sản', 'đậu phộng'] });
    for (const name of ['Cá', 'Tôm, cua, sò, ốc', 'Đậu phộng']) expect(screen.getByRole('checkbox', { name })).toBeChecked();
    expect(button(healthSave)).toBeDisabled();
    tick('Cá');
    await press(healthSave);
    expect(sent()).toEqual([['users/health-profile', { allergies: ['Shellfish', 'Peanuts'] }]]);
  });

  test('sends "none" as empty lists', async () => {
    await open();
    choose('Không có bệnh');
    choose('Không có dị ứng');
    await press(healthSave);
    expect(sent()).toEqual([['users/health-profile', { conditionTypes: [], allergies: [] }]]);
  });

  test('unticking the last one is "none" too', async () => {
    await open();
    tick('mixed nuts, raw');
    expect(screen.getByRole('radio', { name: 'Không có dị ứng' })).toBeChecked();
    await press(healthSave);
    expect(sent()).toEqual([['users/health-profile', { allergies: [] }]]);
  });

  test.each(['Bệnh thận', 'Bệnh tuyến giáp'])('says there is no level for %s', async (condition) => {
    await open();
    const sentence = 'App không có mức riêng cho bệnh này. Hãy hỏi bác sĩ.';
    expect(screen.queryByText(sentence)).toBeNull();
    tick(condition);
    expect(screen.getByText(sentence)).toBeOnTheScreen();
  });

  test('hides the meal calorie split', async () => {
    await open();
    expect(screen.queryByText('Chia calo theo bữa')).toBeNull();
  });
});

describe('saving', () => {
  test('one part leaves what is typed in another', async () => {
    await open();
    type('Tuổi', '40');
    tick('Tiểu đường');
    await press(healthSave);
    expect(sent()).toEqual([['users/health-profile', { conditionTypes: ['legacy_condition', 'diabetes'] }]]);
    expect(screen.getByLabelText('Tuổi').props.value).toBe('40');
    expect(button(bodySave)).toBeEnabled();
  });

  test('says in the current language that it failed, and keeps what was typed', async () => {
    await open();
    mockRequest.mockImplementation(async () => { throw new TypeError('Network request failed'); });
    type('Tuổi', '40');
    await press(bodySave);
    expect(alerts()).toEqual([saveError]);
    expect(screen.getByLabelText('Tuổi').props.value).toBe('40');
    mockRequest.mockImplementation(async (path, options) => server(path, options));
    await press(bodySave);
    expect(alerts()).toEqual([]);
    expect(mockProfile.age).toBe(40);
  });

  test('a double tap sends once, and no other part is saved before the answer', async () => {
    await open();
    let answer!: () => void;
    mockRequest.mockImplementation((path, options) => (options?.method === 'PATCH'
      ? new Promise((resolve) => { const reply = server(path, options); answer = () => resolve(reply); })
      : Promise.resolve({})));
    type('Tuổi', '40');
    choose('Tăng cân');
    // Both taps, and one on the other part, before the screen is drawn again.
    act(() => {
      const [body, goal] = [button(bodySave), button(goalSave)];
      fireEvent.press(body);
      fireEvent.press(body);
      fireEvent.press(goal);
    });
    await settle();
    expect(sent()).toEqual([['users/health-profile', { age: 40 }]]);
    expect(button(goalSave)).toBeDisabled();
    await act(async () => { answer(); });
    await settle();
    await press(goalSave);
    await act(async () => { answer(); });
    await settle();
    expect(mockProfile).toMatchObject({ age: 40, goalType: 'weight_gain' });
  });

  test.each<[string, () => void, string]>([
    ['health', () => tick('Tiểu đường'), healthSave],
    ['the goal', () => choose('Tăng cân'), goalSave],
  ])('reads the advice again after saving %s', async (_, change, save) => {
    await open();
    const reads = () => mockRequest.mock.calls.filter(([path]) => path === 'api/advice/today').length;
    const before = reads();
    change();
    await press(save);
    expect(before).toBeGreaterThan(0);
    expect(reads()).toBe(before + 1);
  });

  test('a short profile after signing in is completed before it can be edited', async () => {
    mockRequest.mockImplementationOnce(async () => ({})).mockImplementation(async (path) => {
      if (path === 'auth/me') throw new Error('Profile temporarily unavailable');
      return {};
    });
    await open({ conditionTypes: undefined, barriers: [] });
    expect(alerts()).toEqual(['Chưa tải được hồ sơ. Kiểm tra kết nối rồi thử lại.']);
    expect(screen.queryByRole('button', { name: healthSave })).toBeNull();
    // Another person's profile is refused too.
    mockRequest.mockImplementation(async (path) => (path === 'auth/me' ? { ...full, id: 99 } : {}));
    await press('Thử lại');
    expect(screen.queryByRole('button', { name: healthSave })).toBeNull();
    mockRequest.mockImplementation(async (path, options) => server(path, options));
    await press('Thử lại');
    expect(screen.getByRole('checkbox', { name: 'legacy condition' })).toBeChecked();
  });
});

describe('account', () => {
  test('sends only what changed', async () => {
    await open();
    await press('Sửa tài khoản');
    expect(button('Lưu tài khoản')).toBeDisabled();
    type('Tên của bạn', 'Lan Anh');
    await press('Lưu tài khoản');
    expect(sent()).toEqual([['users/profile', { displayName: 'Lan Anh' }]]);
    expect(screen.getByText('Lan Anh')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Tên của bạn')).toBeNull();
  });

  test('says when the email belongs to another account', async () => {
    await open();
    await press('Sửa tài khoản');
    type('Địa chỉ email', 'x');
    expect(alerts()).toEqual(['Địa chỉ email chưa đúng.']);
    type('Địa chỉ email', 'mai@example.com');
    mockRequest.mockImplementation(async () => { throw new ApiError(409, 'Email already registered'); });
    await press('Lưu tài khoản');
    expect(alerts()).toEqual(['Email này đã có tài khoản khác.']);
  });
});

describe('leaving', () => {
  const answer = (text: string) => {
    const buttons = jest.mocked(Alert.alert).mock.lastCall![2]!;
    return act(async () => { buttons.find((item) => item.text === text)!.onPress?.(); });
  };
  beforeEach(() => { jest.spyOn(Alert, 'alert').mockImplementation(() => undefined); });

  test('asks first when a number is not saved', async () => {
    const app = await open();
    type('Tuổi', '40');
    act(() => router.back());
    await settle();
    expect(Alert.alert).toHaveBeenCalledWith('Rời khỏi hồ sơ?', expect.any(String), expect.any(Array));
    await answer('Ở lại');
    expect(app.getPathname()).toBe('/profile');
    expect(screen.getByLabelText('Tuổi').props.value).toBe('40');
    act(() => router.back());
    await settle();
    await answer('Rời đi');
    await settle();
    expect(app.getPathname()).toBe('/');
  });

  test.each<[string, () => void | Promise<void>]>([
    ['a refused number', () => type('Tuổi', '999')],
    ['own calories', () => { choose('Tự đặt'); type('Calo tự đặt (kcal)', '1500'); }],
    ['an allergy', () => type('Dị ứng khác (cách nhau bằng dấu phẩy)', 'tôm')],
    ['a reminder time', () => type('Giờ (0–23)', '19')],
    ['a new name', async () => { await press('Sửa tài khoản'); type('Tên của bạn', 'Mai'); }],
  ])('asks for %s too', async (_, change) => {
    await open();
    await change();
    act(() => router.back());
    await settle();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  test('does not ask when nothing changed or all is saved', async () => {
    const app = await open();
    type('Tuổi', '40');
    await press(bodySave);
    act(() => router.back());
    await settle();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(app.getPathname()).toBe('/');
  });

  test('a tapped reminder asks first and then goes to the first screen', async () => {
    const app = await open();
    type('Tuổi', '40');
    const tap = jest.mocked(Notifications.addNotificationResponseReceivedListener).mock.lastCall![0];
    act(() => tap({ notification: { request: { identifier: 'tap', content: { data: { kind: 'meal' } } } } } as never));
    await settle();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(app.getPathname()).toBe('/profile');
    expect(screen.getByLabelText('Tuổi').props.value).toBe('40');
    await answer('Rời đi');
    await settle();
    expect(app.getPathname()).toBe('/');
    expect(screen.getByText('home')).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(false);
  });
});

describe('reminder', () => {
  const toggle = () => screen.getByRole('switch', { name: 'Nhắc tôi mỗi ngày' });
  const blocked = /^Điện thoại đang chặn thông báo/;

  test('is turned on and gets another time', async () => {
    await open();
    expect(toggle().props.value).toBe(false);
    fireEvent(toggle(), 'valueChange', true);
    await settle();
    expect(toggle().props.value).toBe(true);
    type('Giờ (0–23)', '7');
    type('Phút (0–59)', '5');
    await press('Lưu giờ nhắc');
    expect(JSON.parse((await AsyncStorage.getItem('meal-reminder'))!)).toEqual({ enabled: true, hour: 7, minute: 5 });
    expect(screen.getByLabelText('Phút (0–59)').props.value).toBe('05');
    expect(screen.queryByText(blocked)).toBeNull();
  });

  test('refuses a time that does not exist', async () => {
    await open();
    type('Giờ (0–23)', '24');
    expect(alerts()).toEqual(['Nhập giờ từ 0 đến 23 và phút từ 0 đến 59.']);
    expect(button('Lưu giờ nhắc')).toBeDisabled();
  });

  test('stays off when the phone refuses, and leads to the phone settings', async () => {
    allowNotifications(false);
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await open();
    expect(screen.queryByText(blocked)).toBeNull();
    fireEvent(toggle(), 'valueChange', true);
    await settle();
    expect(toggle().props.value).toBe(false);
    expect(screen.getByText(blocked)).toBeOnTheScreen();
    await press('Mở cài đặt điện thoại');
    expect(settings).toHaveBeenCalledTimes(1);
  });

  test('stays on while blocked when it was on', async () => {
    await open();
    fireEvent(toggle(), 'valueChange', true);
    await settle();
    allowNotifications(false);
    act(() => router.back());
    await settle();
    act(() => router.push('/profile'));
    await settle();
    expect(toggle().props.value).toBe(true);
    expect(screen.getByText(blocked)).toBeOnTheScreen();
  });

  test('says when it could not be saved', async () => {
    await open();
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));
    fireEvent(toggle(), 'valueChange', true);
    await settle();
    expect(alerts()).toEqual(['Chưa lưu được lời nhắc. Hãy thử lại.']);
    expect(toggle().props.value).toBe(false);
  });
});

test('the goal entry of the menu opens the screen at the goal', async () => {
  const app = await open({}, '/more');
  await press('Mục tiêu');
  expect(app.getPathnameWithParams()).toBe('/profile?section=goal');
  const [list] = screen.UNSAFE_getAllByType(ScrollView).slice(-1);
  const scrollTo = jest.spyOn(list.instance as ScrollView, 'scrollTo').mockImplementation(() => undefined);
  fireEvent(screen.getByRole('radio', { name: 'Tăng cơ' }), 'layout', { nativeEvent: { layout: { y: 640 } } });
  expect(scrollTo).toHaveBeenCalledWith({ y: 640, animated: false });
});

test('changes language at once and keeps what was typed', async () => {
  await open();
  type(goalWeight, '54,5');
  choose('日本語');
  expect(screen.getByRole('button', { name: '体の情報を保存' })).toBeEnabled();
  expect(screen.getByText('食塩')).toBeOnTheScreen();
  expect(screen.getByText('60.5 kg')).toBeOnTheScreen();
  await press('体の情報を保存');
  expect(sent()).toEqual([['users/health-profile', { goalWeightKg: 54.5 }]]);
  choose('English');
  expect(screen.getByRole('button', { name: 'Save goal' })).toBeOnTheScreen();
  expect(await AsyncStorage.getItem('label-language')).toBe('en');
});
