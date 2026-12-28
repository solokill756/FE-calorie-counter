import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Alert, AppState, Linking, ScrollView, Text } from 'react-native';
import * as AuthLayout from '../../../app/(auth)/_layout';
import * as TabLayout from '../../../app/(tabs)/_layout';
import More from '../../../app/(tabs)/more';
import * as RootLayout from '../../../app/_layout';
import Profile from '../../../app/profile/index';
import { ApiError, type RequestOptions } from '../../../lib/api-client';
import type { UserProfile } from '../../account/api';
import { resetLanguageForTests } from '../../labels/language';
import { clearReminder } from '../../notifications/reminder-settings';
import { profileCopy } from '../profile-copy';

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
const sessionEnds = () => act(() => mockSetProfile(null as never));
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
  if (method !== 'PATCH') return path === 'auth/me' ? { ...full, ...mockProfile } : {};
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

const forms = Object.values(profileCopy).flatMap(({ rows }) => [rows.editBody, rows.editGoal, rows.editHealth, rows.editTime]);

/** The profile with every form open, which most tests are about. */
async function open(change: Partial<UserProfile> = {}, url = '/profile') {
  const app = await openClosed(change, url);
  openForms();
  return app;
}

function openForms() {
  for (const name of forms) {
    const edit = screen.queryByRole('button', { name });
    if (edit) fireEvent.press(edit);
  }
}

async function openClosed(change: Partial<UserProfile> = {}, url = '/profile') {
  mockProfile = { ...full, ...change };
  const app = renderRouter({
    _layout: RootLayout,
    '(auth)/_layout': AuthLayout,
    '(auth)/welcome': () => <Text>welcome</Text>,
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
    // On top of the page and in the form.
    expect(screen.getAllByText('60,5 kg')).toHaveLength(2);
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

  test('waits with the red sentence until the field is left', async () => {
    await open();
    for (const [label, value] of [['Chiều cao (cm)', '301'], [goalWeight, '5']]) {
      fireEvent(screen.getByLabelText(label), 'focus');
      type(label, value);
      expect(alerts()).toEqual([]);
      expect(button(bodySave)).toBeDisabled();
      fireEvent(screen.getByLabelText(label), 'blur');
      expect(alerts()).toEqual([invalidNumber]);
      type(label, '165');
    }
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
    expect(button(goalSave)).toBeDisabled();
    choose('Tăng cơ');
    await press(goalSave);
    expect(sent()).toEqual([['users/goal', { goalType: 'muscle_gain' }]]);
    expect(alerts()).toEqual([]);
  });
});

describe('under 18, calories', () => {
  const ownCalories = 'Dưới 18 tuổi, app tự tính calo mỗi ngày. Khi bạn lưu, mức calo tự đặt trước đây sẽ được thay.';

  test('are only worked out by the app', async () => {
    await open({ age: 16, goalWeightKg: null });
    expect(screen.getByRole('radio', { name: 'Để app tính' })).toBeChecked();
    expect(screen.queryByRole('radio', { name: 'Tự đặt' })).toBeNull();
    expect(screen.queryByText(ownCalories)).toBeNull();
    expect(button(goalSave)).toBeDisabled();
  });

  test('own ones that are stored are replaced with any save of the goal', async () => {
    await open({ age: 16, goalWeightKg: null,
      nutritionTargets: { ...full.nutritionTargets!, targetCalories: 1300, customCalories: true } });
    expect(screen.getByText(ownCalories)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Calo tự đặt (kcal)')).toBeNull();
    choose('Tăng cân');
    choose('Giữ cân');
    await press(goalSave);
    expect(sent()).toEqual([['users/goal', { goalType: 'maintenance' }]]);
    expect(screen.queryByText(ownCalories)).toBeNull();
  });
});

describe('own calories and an age under 18', () => {
  const sentence = 'Dưới 18 tuổi, app tự tính calo. Hãy chọn “Để app tính” ở phần Mục tiêu rồi lưu.';
  const own = { goalWeightKg: null, nutritionTargets: { ...full.nutritionTargets!, targetCalories: 1200, customCalories: true } };

  test('are not saved together: the goal goes first', async () => {
    await open(own);
    type('Tuổi', '16');
    expect(alerts()).toEqual([sentence]);
    await press(bodySave);
    expect(sent()).toEqual([]);
    choose('Để app tính');
    await press(goalSave);
    expect(alerts()).toEqual([]);
    await press(bodySave);
    expect(sent()).toEqual([['users/goal', { goalType: 'maintenance' }], ['users/health-profile', { age: 16 }]]);
  });

  test('an age from 18 is saved with them', async () => {
    await open(own);
    type('Tuổi', '18');
    expect(alerts()).toEqual([]);
    await press(bodySave);
    expect(sent()).toEqual([['users/health-profile', { age: 18 }]]);
  });

  test.each(['vi', 'ja', 'en'] as const)('the sentence in %s names the choice as it is written', (language) => {
    const { goal } = profileCopy[language];
    expect(goal.minorOwnCalories).toContain(goal.auto);
    expect(goal.minorOwnCalories).toContain(goal.title);
  });
});

describe('underweight', () => {
  const sentence = 'Cân nặng của bạn đang dưới mức khuyên dùng, nên app không đặt mục tiêu giảm cân. Hãy hỏi bác sĩ nếu bạn muốn giảm.';
  const change = 'Hãy sửa hoặc để trống cân nặng mục tiêu.';
  // 165 cm: a BMI of 18.5 is 50.4 kg.
  const thin = { currentWeightKg: 49, goalWeightKg: null };

  test('takes no new goal weight below the current weight', async () => {
    await open(thin);
    expect(alerts()).toEqual([sentence]);
    type(goalWeight, '47');
    expect(alerts()).toEqual([sentence, change, sentence]);
    await press(bodySave);
    expect(sent()).toEqual([]);
    type(goalWeight, '52');
    expect(alerts()).toEqual([sentence]);
    await press(bodySave);
    expect(sent()).toEqual([['users/health-profile', { goalWeightKg: 52 }]]);
  });

  test('is offered no weight loss, and a stored one has to be replaced', async () => {
    await open({ ...thin, goalType: 'weight_loss' });
    expect(screen.queryByRole('radio', { name: 'Giảm cân' })).toBeNull();
    expect(alerts()).toEqual([sentence, 'Hãy chọn mục tiêu trước.']);
    expect(button(goalSave)).toBeDisabled();
    choose('Giữ cân');
    await press(goalSave);
    expect(sent()).toEqual([['users/goal', { goalType: 'maintenance' }]]);
    // The choice is still missing, so the reason stays.
    expect(alerts()).toEqual([sentence]);
  });

  test('a stored goal of either kind does not hold up another change of the body or the health', async () => {
    await open({ currentWeightKg: 49, goalWeightKg: 45, goalType: 'weight_loss' });
    choose('Vận động nhiều');
    await press(bodySave);
    tick('Tiểu đường');
    await press(healthSave);
    expect(sent()).toMatchObject([
      ['users/health-profile', { activityLevel: 'active' }], ['users/health-profile', { conditionTypes: ['legacy_condition', 'diabetes'] }],
    ]);
    type(goalWeight, '');
    await press(bodySave);
    expect(sent()[2]).toEqual(['users/health-profile', { goalWeightKg: null }]);
  });

  test('counts the height on screen', async () => {
    await open({ ...thin, currentWeightKg: 60.5 });
    type(goalWeight, '58');
    expect(alerts()).toEqual([]);
    type('Chiều cao (cm)', '190');
    expect(alerts()).toEqual([sentence, change]);
    expect(button(bodySave)).toBeDisabled();
  });

  test('own calories stay allowed', async () => {
    await open(thin);
    choose('Tự đặt');
    type('Calo tự đặt (kcal)', '2000');
    await press(goalSave);
    expect(sent()).toEqual([['users/goal', { goalType: 'maintenance', targetCalories: 2000 }]]);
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
    expect(screen.getByText('1.900 kcal')).toBeOnTheScreen();
  });

  test('"let the app work it out" can be saved when the calories were set before the app kept track of that', async () => {
    await open();
    choose('Để app tính');
    await press(goalSave);
    expect(sent()).toEqual([['users/goal', { goalType: 'maintenance' }]]);
    expect(button(goalSave)).toBeDisabled();
  });

  test('own calories stay what was shown when they were chosen', async () => {
    await open();
    choose('Tự đặt');
    act(() => mockSetProfile({ ...mockProfile, nutritionTargets: { ...full.nutritionTargets!, targetCalories: 1990 } }));
    expect(screen.getByLabelText(calories).props.value).toBe('1850');
    await press(goalSave);
    expect(sent()).toEqual([['users/goal', { goalType: 'maintenance', targetCalories: 1850 }]]);
  });

  test('says that a goal is missing', async () => {
    await open({ goalType: undefined });
    choose('Tự đặt');
    expect(alerts()).toEqual(['Hãy chọn mục tiêu trước.']);
    expect(button(goalSave)).toBeDisabled();
    choose('Giữ cân');
    expect(alerts()).toEqual([]);
    expect(button(goalSave)).toBeEnabled();
  });

  test('waits with the red sentence until the calories are typed', async () => {
    await open();
    choose('Tự đặt');
    fireEvent(screen.getByLabelText(calories), 'focus');
    type(calories, '5000');
    expect(alerts()).toEqual([]);
    fireEvent(screen.getByLabelText(calories), 'blur');
    expect(alerts()).toEqual(['Nhập số nguyên từ 1200 đến 4000 kcal.']);
  });

  test.each(['kidney_disease', 'thyroid'])('with %s shows no general minimum as the own level', async (condition) => {
    await open({ conditionTypes: [condition], nutritionalThresholds: [
      ...full.nutritionalThresholds!.map((limit) => (limit.nutrient === 'sodium' ? { ...limit, minAmount: 500 } : limit)),
      { nutrient: 'potassium', minAmount: 4700, maxAmount: null, unit: 'mg' },
      { nutrient: 'phosphorus', minAmount: null, maxAmount: 900, unit: 'mg' },
      { nutrient: 'iron', minAmount: 8, maxAmount: 40, unit: 'mg' },
      { nutrient: 'sugars', minAmount: null, maxAmount: 46.3, unit: 'g' },
    ] });
    // Under the condition itself and under the levels.
    expect(screen.getAllByText('App không có mức riêng cho bệnh này. Hãy hỏi bác sĩ.')).toHaveLength(2);
    await press('Xem thêm');
    expect(screen.getByText('≤ 46,3 g')).toBeOnTheScreen();
    expect(screen.getByText('≤ 6,5 g')).toBeOnTheScreen();
    for (const name of ['Đạm', 'Kali', 'Phốt pho', 'Sắt', 'Chất xơ', 'Vitamin D']) expect(screen.queryByText(name)).toBeNull();
    expect(screen.queryByText(/≥|\d–\d+(,\d)? (g|mg|kcal)/)).toBeNull();
  });

  test.each([['vi', 'Xem thêm', '≥ 4.700 mg'], ['ja', 'もっと見る', '≥ 4,700 mg'], ['en', 'Show more', '≥ 4,700 mg']])(
    'groups the thousands of a level in %s', async (language, more, text) => {
      await AsyncStorage.setItem('label-language', language);
      await open({ nutritionalThresholds: [{ nutrient: 'potassium', minAmount: 4700, maxAmount: null, unit: 'mg' }] });
      await press(more);
      expect(screen.getByText(text)).toBeOnTheScreen();
    });

  test('shows five levels, the others on request', async () => {
    await open();
    for (const text of ['Năng lượng', '1.850 kcal', 'Đạm', '90,5 g', 'Béo', '60 g', 'Bột đường', '210 g', 'Muối', '≤ 6,5 g']) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.queryByText('Chất xơ')).toBeNull();
    await press('Xem thêm');
    expect(screen.getByText('Chất xơ')).toBeOnTheScreen();
    expect(screen.getByText('≥ 25 g')).toBeOnTheScreen();
    expect(screen.getByText('≥ 15 µg')).toBeOnTheScreen();
    expect(screen.queryByText(/sodium|natri/i)).toBeNull();
    expect(screen.getAllByText('1.850 kcal')).toHaveLength(1);
  });
});

describe('health', () => {
  const other = 'Dị ứng khác';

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

  const matched = 'Dị ứng bạn đã nhập được ghép với tên trong danh sách. Hãy lưu để giữ lại.';

  test('an older typed name is sent as the listed one, for that reason alone', async () => {
    await open({ barriers: ['tôm'] });
    expect(screen.getByRole('checkbox', { name: 'Tôm, cua, sò, ốc' })).toBeChecked();
    expect(screen.getByText(matched)).toBeOnTheScreen();
    await press(healthSave);
    expect(sent()).toEqual([['users/health-profile', { allergies: ['Shellfish'] }]]);
    expect(screen.queryByText(matched)).toBeNull();
    expect(button(healthSave)).toBeDisabled();
  });

  test('an older typed name that was matched asks nothing when leaving', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open({ barriers: ['tôm'] });
    act(() => router.back());
    await settle();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(screen.getByText('home')).toBeOnTheScreen();
  });

  test('an older typed name goes along with any other change, and can be unticked', async () => {
    await open({ barriers: ['hải sản', 'đậu phộng'] });
    tick('Tiểu đường');
    await press(healthSave);
    tick('Cá');
    await press(healthSave);
    expect(sent()).toEqual([
      ['users/health-profile', { conditionTypes: ['legacy_condition', 'diabetes'], allergies: ['Fish', 'Shellfish', 'Peanuts'] }],
      ['users/health-profile', { allergies: ['Shellfish', 'Peanuts'] }],
    ]);
  });

  test('names that are stored as listed need no saving', async () => {
    await open({ barriers: ['Fish', 'mixed nuts, raw'] });
    expect(screen.queryByText(matched)).toBeNull();
    expect(button(healthSave)).toBeDisabled();
  });

  test('hints that "none" may only mean never asked', async () => {
    const hint = 'Nếu bạn chưa khai mục này, hãy chọn lại cho đúng.';
    await open({ barriers: [] });
    expect(screen.getAllByText(hint)).toHaveLength(1);
    act(() => mockSetProfile({ ...full, barriers: [], conditionTypes: [] }));
    expect(screen.getAllByText(hint)).toHaveLength(2);
    choose('Không có bệnh');
    tick('Cá');
    expect(screen.queryByText(hint)).toBeNull();
  });

  test.each<[string, Partial<UserProfile>]>([
    ['a loss goal', { goalType: 'weight_loss', goalWeightKg: null }], ['a low goal weight', { goalWeightKg: 50 }],
  ])('an allergy is saved also while %s is stored for someone under 18', async (_, stored) => {
    await open({ age: 16, ...stored });
    expect(button(bodySave)).toBeDisabled();
    tick('Cá');
    await press(healthSave);
    expect(sent()).toEqual([['users/health-profile', { allergies: ['mixed nuts, raw', 'Fish'] }]]);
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

  test.each([400, 422])('says so when the server refuses with %i', async (status) => {
    await open();
    mockRequest.mockImplementation(async () => { throw new ApiError(status, 'heightCm must not be greater than 300'); });
    type('Tuổi', '40');
    await press(bodySave);
    expect(alerts()).toEqual(['Máy chủ không nhận thay đổi này. Hãy kiểm tra lại các mục bạn vừa sửa.']);
  });

  test.each<[keyof typeof profileCopy.vi.refusals, string, () => void]>([
    ['weightLossUnder18', goalSave, () => choose('Giảm cân')],
    ['weightLossUnderweight', goalSave, () => choose('Giảm cân')],
    ['customCaloriesUnder18', goalSave, () => choose('Giảm cân')],
    ['goalWeightUnder18', bodySave, () => type(goalWeight, '58')],
    ['goalWeightUnderweight', bodySave, () => type(goalWeight, '58')],
  ])('says why the server refuses with %s', async (reason, part, change) => {
    await open({ goalType: 'maintenance' });
    mockRequest.mockImplementation(async () => { throw new ApiError(400, 'English for developers', `users.errors.${String(reason)}`); });
    change();
    await press(part);
    expect(alerts()).toEqual([profileCopy.vi.refusals[reason]]);
  });

  test.each(['vi', 'ja', 'en'] as const)('the reasons in %s have no numbers and name whom to ask', (language) => {
    for (const reason of Object.values(profileCopy[language].refusals)) {
      expect(reason).not.toMatch(/\d/);
      expect(reason).toMatch({ vi: /bác sĩ hoặc chuyên gia dinh dưỡng/, ja: /医師か管理栄養士/, en: /doctor or dietitian/ }[language]);
    }
    expect(profileCopy[language].refusals.customCaloriesUnder18).toContain(profileCopy[language].goal.auto);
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

  test('shows what was changed elsewhere since the app was opened', async () => {
    mockRequest.mockImplementation(async (path) => (path === 'auth/me' ? { ...full, age: 41 } : {}));
    await open();
    expect(screen.getByLabelText('Tuổi').props.value).toBe('41');
    expect(mockRequest.mock.calls.filter(([path]) => path === 'auth/me')).toHaveLength(1);
  });

  test('is read again each time the screen opens, but not after a save', async () => {
    const readings = () => mockRequest.mock.calls.filter(([path]) => path === 'auth/me').length;
    await open();
    type('Tuổi', '40');
    await press(bodySave);
    await settle();
    expect(readings()).toBe(1);
    act(() => router.back());
    await settle();
    act(() => router.push('/profile'));
    await settle();
    expect(readings()).toBe(2);
  });

  test('a late reading never replaces what was edited or saved meanwhile', async () => {
    let answer!: (profile: UserProfile) => void;
    mockRequest.mockImplementation((path, options) => (path === 'auth/me'
      ? new Promise((resolve) => { answer = resolve; }) : Promise.resolve(server(path, options))));
    await open();
    type('Tuổi', '40');
    await press(bodySave);
    await act(async () => { answer(full); });
    await settle();
    expect(screen.getByLabelText('Tuổi').props.value).toBe('40');
    expect(mockRequest.mock.calls.filter(([path]) => path === 'auth/me')).toHaveLength(1);
  });

  test('a late reading never replaces a profile that another screen changed', async () => {
    let answer!: (profile: UserProfile) => void;
    mockRequest.mockImplementation((path) => (path === 'auth/me'
      ? new Promise((resolve) => { answer = resolve; }) : Promise.resolve({})));
    await open();
    act(() => mockSetProfile({ ...full, age: 42 }));
    await act(async () => { answer({ ...full, age: 41 }); });
    await settle();
    expect(screen.getByLabelText('Tuổi').props.value).toBe('42');
  });

  test('a short profile that changed meanwhile is read again instead of waiting for ever', async () => {
    const answers: ((profile: UserProfile) => void)[] = [];
    mockRequest.mockImplementation((path) => (path === 'auth/me'
      ? new Promise((resolve) => { answers.push(resolve); }) : Promise.resolve({})));
    const short = { conditionTypes: undefined, barriers: undefined };
    await open(short);
    act(() => mockSetProfile({ ...full, ...short, age: 42 }));
    await act(async () => { answers[0](full); });
    await settle();
    await press('Thử lại');
    await act(async () => { answers[1]({ ...full, age: 42 }); });
    await settle();
    openForms();
    expect(screen.getByLabelText('Tuổi').props.value).toBe('42');
  });

  test('stays usable when the profile cannot be read again', async () => {
    mockRequest.mockImplementation(async (path, options) => {
      if (path === 'auth/me') throw new TypeError('Network request failed');
      return server(path, options);
    });
    await open();
    expect(alerts()).toEqual([]);
    expect(screen.getByLabelText('Tuổi').props.value).toBe('39');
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
    openForms();
    expect(screen.queryByRole('button', { name: healthSave })).toBeNull();
    mockRequest.mockImplementation(async (path) => (path === 'auth/me' ? full : {}));
    await press('Thử lại');
    openForms();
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
    expect(screen.getByText('Lan Anh · lan@example.com')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Tên của bạn')).toBeNull();
  });

  test('takes a name of one character, and none that is empty', async () => {
    await open();
    await press('Sửa tài khoản');
    type('Tên của bạn', '  ');
    expect(alerts()).toEqual(['Hãy nhập tên.']);
    expect(button('Lưu tài khoản')).toBeDisabled();
    type('Tên của bạn', '愛');
    expect(alerts()).toEqual([]);
    await press('Lưu tài khoản');
    expect(sent()).toEqual([['users/profile', { displayName: '愛' }]]);
  });

  test('says that the password was changed', async () => {
    await open();
    await press('Sửa tài khoản');
    const password = () => screen.getByLabelText('Mật khẩu mới');
    fireEvent(password(), 'focus');
    type('Mật khẩu mới', 'short');
    expect(alerts()).toEqual([]);
    fireEvent(password(), 'blur');
    expect(alerts()).toEqual(['Mật khẩu cần ít nhất 8 ký tự.']);
    type('Mật khẩu mới', 'long enough');
    await press('Lưu tài khoản');
    expect(sent()).toEqual([['users/profile', { newPassword: 'long enough' }]]);
    expect(screen.getByText('Đã đổi mật khẩu.')).toBeOnTheScreen();
    await press('Sửa tài khoản');
    expect(screen.queryByText('Đã đổi mật khẩu.')).toBeNull();
    expect(password().props.value).toBe('');
  });

  test('says when the email belongs to another account', async () => {
    await open();
    await press('Sửa tài khoản');
    type('Địa chỉ email', 'x');
    expect(alerts()).toEqual(['Địa chỉ email chưa đúng định dạng.']);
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
    ['an allergy', () => type('Dị ứng khác', 'tôm')],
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

  test('during a save says that the result will not be seen, and that other changes are lost', async () => {
    const saving = 'Đang lưu. Nếu rời đi bây giờ, bạn sẽ không thấy kết quả lưu.';
    const lost = 'Bạn có thay đổi chưa lưu. Nếu rời đi, các thay đổi đó sẽ mất.';
    const question = () => jest.mocked(Alert.alert).mock.lastCall![1];
    await open();
    mockRequest.mockImplementation((_path, options) => (options?.method === 'PATCH' ? new Promise(() => undefined) : Promise.resolve({})));
    type('Tuổi', '40');
    await press(bodySave);
    act(() => router.back());
    await settle();
    expect(question()).toBe(saving);
    tick('Tiểu đường');
    act(() => router.back());
    await settle();
    expect(question()).toBe(saving + '\n\n' + lost);
  });

  test('a session that ends goes to the welcome screen without a question', async () => {
    await open();
    type('Tuổi', '40');
    sessionEnds();
    await settle();
    expect(screen.getByText('welcome')).toBeOnTheScreen();
    expect(Alert.alert).not.toHaveBeenCalled();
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

  test('says that a saved time brings nothing while the reminder is off', async () => {
    await open();
    type('Giờ (0–23)', '19');
    await press('Lưu giờ nhắc');
    expect(screen.getByText('Đã lưu. Lời nhắc đang tắt nên sẽ không có thông báo.')).toBeOnTheScreen();
    expect(screen.queryByText('Đã lưu.')).toBeNull();
  });

  test('says that a saved time brings nothing while the phone blocks it, also when that changes meanwhile', async () => {
    const listeners = new Set<(state: 'active') => void>();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      listeners.add(listener as (state: 'active') => void);
      return { remove: () => listeners.delete(listener as (state: 'active') => void) } as never;
    });
    await open();
    fireEvent(toggle(), 'valueChange', true);
    await settle();
    expect(screen.getByText('Đã lưu.')).toBeOnTheScreen();
    allowNotifications(false);
    act(() => listeners.forEach((listener) => listener('active')));
    await settle();
    expect(toggle().props.value).toBe(true);
    expect(screen.getByText(blocked)).toBeOnTheScreen();
    type('Giờ (0–23)', '19');
    await press('Lưu giờ nhắc');
    expect(screen.getByText('Đã lưu giờ, nhưng lời nhắc không hiện khi điện thoại còn chặn thông báo.')).toBeOnTheScreen();
    expect(screen.queryByText('Đã lưu.')).toBeNull();
    allowNotifications(true);
    act(() => listeners.forEach((listener) => listener('active')));
    await settle();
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
  const app = await openClosed({}, '/more');
  await press('Mục tiêu');
  expect(app.getPathnameWithParams()).toBe('/profile?section=goal');
  const [list] = screen.UNSAFE_getAllByType(ScrollView).slice(-1);
  const scrollTo = jest.spyOn(list.instance as ScrollView, 'scrollTo').mockImplementation(() => undefined);
  fireEvent(screen.getByRole('radio', { name: 'Tăng cơ' }), 'layout', { nativeEvent: { layout: { y: 640 } } });
  expect(scrollTo).toHaveBeenCalledWith({ y: 640, animated: false });
  // The other forms stay closed.
  expect(screen.queryByLabelText('Tuổi')).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
});

describe('the page before anything is opened', () => {
  const texts = (...expected: string[]) => { for (const text of expected) expect(screen.getByText(text)).toBeOnTheScreen(); };

  test('says what is stored', async () => {
    await openClosed({ conditionTypes: ['diabetes'], barriers: ['Eggs', 'Mango'] });
    expect(screen.getByLabelText('Calo mỗi ngày, 1.850, kcal, app tính')).toBeOnTheScreen();
    expect(screen.getByLabelText('Cân nặng, 60,5 kg, mục tiêu 55,5 kg')).toBeOnTheScreen();
    texts('Lan · lan@example.com', 'Nữ · 39 tuổi · 165 cm', 'Vận động nhẹ', 'Giữ cân', 'Đạm 90,5 g · Béo 60 g · Bột đường 210 g',
      'Dị ứng: Trứng, Mango', 'Bệnh: Tiểu đường', 'Giờ nhắc: 20:00');
    expect(screen.queryByRole('button', { name: /^Lưu/ })).toBeNull();
    expect(alerts()).toEqual([]);
  });

  test('says so when nothing is known, and makes nothing up', async () => {
    await openClosed({
      age: null, gender: null, heightCm: null, currentWeightKg: null, goalWeightKg: null, activityLevel: null, goalType: undefined,
      nutritionTargets: null, conditionTypes: [], barriers: [],
    });
    expect(screen.getByLabelText('Calo mỗi ngày, chưa biết')).toBeOnTheScreen();
    expect(screen.getByLabelText('Cân nặng, chưa biết')).toBeOnTheScreen();
    // Two tiles, two lines of the body and the goal.
    expect(screen.getAllByText('—')).toHaveLength(5);
    texts('Dị ứng: chưa khai hoặc không có', 'Bệnh: chưa khai hoặc không có', 'Nếu bạn chưa khai mục này, hãy chọn lại cho đúng.');
  });

  test.each(['vi', 'ja', 'en'] as const)('does not say in %s that there is no allergy when the question may not have been answered', (language) => {
    const { allergies, conditions } = profileCopy[language].rows;
    const words = { vi: 'chưa khai hoặc không có', ja: 'なし、または未回答', en: 'none or not answered' }[language];
    expect([allergies([]), conditions([])]).toEqual([expect.stringContaining(words), expect.stringContaining(words)]);
  });

  test('says the salt limit with the goal, and nothing without one', async () => {
    await openClosed();
    texts('Muối: dưới 6,5 g');
    act(() => mockSetProfile({ ...full, nutritionalThresholds: [] }));
    expect(screen.queryByText(/^Muối/)).toBeNull();
  });

  test('names calories the person set', async () => {
    await openClosed({ nutritionTargets: { ...full.nutritionTargets!, customCalories: true } });
    expect(screen.getByLabelText('Calo mỗi ngày, 1.850, kcal, tự đặt')).toBeOnTheScreen();
  });

  const thinNote = 'Cân nặng của bạn đang dưới mức khuyên dùng, nên app không đặt mục tiêu giảm cân. Hãy hỏi bác sĩ nếu bạn muốn giảm.';
  const minorGoal = 'Dưới 18 tuổi, app không đặt mục tiêu giảm cân. Hãy chọn mục tiêu khác ở phần Mục tiêu rồi lưu.';
  const own = { nutritionTargets: { ...full.nutritionTargets!, customCalories: true } };
  test.each<[string, Partial<UserProfile>]>([
    ['a loss goal under 18', { age: 16, goalType: 'weight_loss', goalWeightKg: null }],
    ['a low goal weight under 18', { age: 16 }],
    ['own calories under 18', { age: 16, goalWeightKg: null, ...own }],
    ['a loss goal at a low weight', { currentWeightKg: 49, goalWeightKg: 45, goalType: 'weight_loss' }],
    ['a low weight', { currentWeightKg: 49, goalWeightKg: null }],
    ['a kidney disease', { conditionTypes: ['kidney_disease'] }],
    ['an older name of an allergy', { barriers: ['tôm'] }],
    ['nothing of the kind', {}],
  ])('warns about %s as the forms do', async (_, change) => {
    await openClosed(change);
    const closed = alerts();
    openForms();
    expect(alerts()).toEqual(closed);
  });

  test('warns in words', async () => {
    await openClosed({ age: 16, goalType: 'weight_loss', goalWeightKg: null });
    expect(alerts()).toEqual([minorGoal, minorGoal]);
    act(() => mockSetProfile({ ...full, currentWeightKg: 49, goalWeightKg: 45 }));
    expect(alerts()).toEqual([thinNote, thinNote]);
  });

  test.each<[string, Partial<UserProfile>]>([
    ['under 18', { age: 16 }], ['at a low weight', { currentWeightKg: 49, goalWeightKg: 45 }],
  ])('does not hold up a goal weight that the app refuses %s', async (_, change) => {
    await openClosed(change);
    expect(screen.queryByText(/^mục tiêu .* kg$/)).toBeNull();
  });

  test('says next to an allergy that logged foods are not checked', async () => {
    const note = /không kiểm tra món bạn ghi/;
    await openClosed({ barriers: ['Eggs'] });
    expect(screen.getByText(note)).toBeOnTheScreen();
    act(() => mockSetProfile({ ...full, barriers: [] }));
    expect(screen.queryByText(note)).toBeNull();
  });

  test('has no protein where the app has no level', async () => {
    await openClosed({ conditionTypes: ['thyroid'] });
    texts('Béo 60 g · Bột đường 210 g');
    // With the goal and with the health, as in the forms.
    expect(screen.getAllByText('App không có mức riêng cho bệnh này. Hãy hỏi bác sĩ.')).toHaveLength(2);
    expect(screen.queryByText(/Đạm/)).toBeNull();
  });
});

describe('closing a form', () => {
  beforeEach(() => { jest.spyOn(Alert, 'alert').mockImplementation(() => undefined); });

  test.each<[string, string, () => void, () => void]>([
    ['the body', 'Sửa phần cơ thể', () => type('Tuổi', '16'), () => expect(screen.getByLabelText('Tuổi').props.value).toBe('39')],
    ['the goal', 'Sửa phần mục tiêu', () => choose('Giảm cân'), () => expect(screen.getByRole('radio', { name: 'Giữ cân' })).toBeChecked()],
    ['the health', 'Sửa phần sức khoẻ', () => type('Dị ứng khác', 'tôm'), () => {
      expect(screen.getByLabelText('Dị ứng khác').props.value).toBe('');
      expect(screen.getByRole('checkbox', { name: 'Tôm, cua, sò, ốc' })).not.toBeChecked();
    }],
    ['the time', 'Sửa giờ nhắc', () => type('Giờ (0–23)', '7'), () => expect(screen.getByLabelText('Giờ (0–23)').props.value).toBe('20')],
  ])('with changes gives them up: %s', async (_, edit, change, unchanged) => {
    await openClosed();
    await press(edit);
    expect(screen.getByRole('button', { name: 'Đóng' })).toBeOnTheScreen();
    change();
    await press('Huỷ');
    expect(sent()).toEqual([]);
    expect(alerts()).toEqual([]);
    await press(edit);
    unchanged();
    act(() => router.back());
    await settle();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(screen.getByText('home')).toBeOnTheScreen();
  });

  test('is not possible while it is being saved', async () => {
    await openClosed();
    await press('Sửa phần cơ thể');
    mockRequest.mockImplementation(() => new Promise(() => undefined));
    type('Tuổi', '40');
    await press(bodySave);
    expect(button('Huỷ')).toBeDisabled();
  });

  test('a field that had the focus does not keep a warning back later', async () => {
    await openClosed();
    await press('Sửa phần cơ thể');
    fireEvent(screen.getByLabelText('Chiều cao (cm)'), 'focus');
    type('Chiều cao (cm)', '301');
    await press('Huỷ');
    await press('Sửa phần cơ thể');
    type('Chiều cao (cm)', '301');
    expect(alerts()).toEqual([invalidNumber]);
  });

  test('after saving shows what is stored now', async () => {
    await openClosed();
    await press('Sửa phần cơ thể');
    type('Tuổi', '40');
    await press(bodySave);
    expect(screen.getByText('Đã lưu.')).toBeOnTheScreen();
    await press('Đóng');
    expect(screen.getByText('Nữ · 40 tuổi · 165 cm')).toBeOnTheScreen();
  });
});

test.each([['Dinh dưỡng', '/nutrition'], ['Nước', '/water'], ['Mở hồ sơ', '/profile'], ['Nguồn dữ liệu', '/sources']])('the menu opens %s', async (name, path) => {
  await openClosed({}, '/more');
  const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
  await press(name);
  expect(push).toHaveBeenCalledWith(path);
});

test('says where the allergies are entered that logged foods are not checked', async () => {
  await open();
  expect(screen.getByText('App chỉ dùng mục này cho lời khuyên, không kiểm tra món bạn ghi. Hãy luôn đọc nhãn.')).toBeOnTheScreen();
});

test('groups of one choice are named', async () => {
  await open();
  for (const name of ['Giới tính dùng để tính dinh dưỡng', 'Mức vận động', 'Mục tiêu', 'Calo mỗi ngày', 'Ngôn ngữ']) {
    expect(screen.getByLabelText(name).props.accessibilityRole).toBe('radiogroup');
  }
});

test('changes language at once and keeps what was typed', async () => {
  await open();
  type(goalWeight, '54,5');
  choose('日本語');
  expect(screen.getByRole('button', { name: '体の情報を保存' })).toBeEnabled();
  expect(screen.getByText('食塩')).toBeOnTheScreen();
  expect(screen.getAllByText('60.5 kg')).toHaveLength(2);
  await press('体の情報を保存');
  expect(sent()).toEqual([['users/health-profile', { goalWeightKg: 54.5 }]]);
  choose('English');
  expect(screen.getByRole('button', { name: 'Save goal' })).toBeOnTheScreen();
  expect(await AsyncStorage.getItem('label-language')).toBe('en');
});
