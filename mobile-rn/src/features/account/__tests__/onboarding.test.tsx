import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import Onboarding from '../../../app/onboarding';
import { ApiError } from '../../../lib/api-client';
import { resetLanguageForTests, useLabelLanguage } from '../../labels/language';
import { profileCopy } from '../../profile/profile-copy';
import { allergyOptions, mainGoals, type OnboardingData } from '../onboarding';
import { onboardingCopy } from '../onboarding-copy';
import { allergyValuesOf } from '../profile-options-copy';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));

type Request = { method?: string; body?: Record<string, unknown> };

let mockDraft: Partial<OnboardingData> = {};
const mockRequest = jest.fn(async (path: string, _options?: Request): Promise<unknown> => {
  if (path === 'onboarding/me') return { draftData: mockDraft };
  if (path === 'onboarding/preview-nutrition') return { targetCalories: 1850 };
  return {};
});
const mockRestore = jest.fn(async () => undefined);
const mockSession = {
  api: { request: mockRequest }, profile: { id: 1, displayName: 'Lan' }, restore: mockRestore, signOut: jest.fn(),
  error: null as string | null,
};
const answer = mockRequest.getMockImplementation()!;
// Time between two taps: a tap right after a step change is ignored.
let clock = 0;
const later = () => { clock += 1000; };
jest.mock('../session', () => ({ useSession: () => mockSession }));

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('label-language', 'vi');
  resetLanguageForTests();
  mockDraft = {};
  mockSession.error = null;
  mockRequest.mockReset().mockImplementation(answer);
  mockRestore.mockClear();
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
  later();
});
afterEach(() => jest.restoreAllMocks());

async function open(heading = 'Tên và mục tiêu của bạn') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  render(<QueryClientProvider client={client}><Onboarding /></QueryClientProvider>);
  await screen.findByText(heading);
}

const press = (name: string | RegExp, role: 'button' | 'radio' | 'checkbox' = 'button') => {
  later();
  fireEvent.press(screen.getByRole(role, { name }));
};
/** The calories of the last step, as they are heard. */
const calculated = /^Calo mỗi ngày: 1\.850 kcal, để /;
/** Two taps with no time in between. */
const doubleTap = (name: string) => {
  later();
  fireEvent.press(screen.getByRole('button', { name }));
  const second = screen.queryByRole('button', { name }) ?? screen.queryByRole('button', { name: 'Lưu hồ sơ' });
  if (second) fireEvent.press(second);
};
const save = async () => {
  await screen.findByLabelText(calculated);
  press('Lưu hồ sơ');
  await waitFor(() => expect(mockRestore).toHaveBeenCalled());
};
const next = () => press('Tiếp');
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);
const nextButton = () => screen.getByRole('button', { name: 'Tiếp' });
const bodyOf = (path: string) => mockRequest.mock.calls.filter(([called]) => called === path).map(([, options]) => options?.body);

function fillBody(age = '30') {
  press('Nữ', 'radio');
  type('Tuổi', age);
  type('Chiều cao (cm)', '160,5');
  type('Cân nặng (kg)', '65,5');
  type('Mục tiêu (kg)', '60.5');
}

function answerNone() {
  press('Không có dị ứng', 'radio');
  press('Không có bệnh', 'radio');
}

it('goes through five steps and saves without a meal frequency', async () => {
  await open();
  for (const goal of ['Giảm cân', 'Giữ cân', 'Tăng cân', 'Tăng cơ']) expect(screen.getByRole('radio', { name: goal })).toBeOnTheScreen();
  expect(screen.getByLabelText('Tên của bạn').props.value).toBe('Lan');
  next();

  expect(nextButton()).toBeDisabled();
  fillBody();
  next();

  expect(screen.getByText('Tính cả tập luyện')).toBeOnTheScreen();
  expect(nextButton()).toBeDisabled();
  press('Vận động vừa', 'radio');
  next();

  expect(screen.getByText('App không thay cho bác sĩ.')).toBeOnTheScreen();
  expect(nextButton()).toBeDisabled();
  press('Không có dị ứng', 'radio');
  expect(nextButton()).toBeDisabled();
  press('Không có bệnh', 'radio');
  next();

  expect(await screen.findByLabelText(calculated)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Tiếp' })).toBeNull();
  await save();
  expect(bodyOf('users/health-profile')).toEqual([]);

  expect(bodyOf('onboarding/basic-info')).toEqual([{
    displayName: 'Lan', gender: 'female', age: 30, heightCm: 160.5, currentWeightKg: 65.5, goalWeightKg: 60.5,
  }]);
  expect(bodyOf('onboarding/health-profile')).toEqual([{ conditionTypes: [] }]);
  expect(bodyOf('onboarding/goal-preferences')).toStrictEqual([{
    goalType: 'maintenance', activityLevel: 'moderate', barriers: [],
  }]);
  expect(mockRequest.mock.calls.some(([, options]) => options?.body && 'mealFrequency' in options.body)).toBe(false);
});

it.each([
  ['ja', {
    next: '次へ', headings: ['お名前と目標を教えてください', 'あなたについて', 'ふだんの活動量は？', 'アレルギーと病気', '計算結果'],
    goal: '体重を減らす', sex: '女性', age: '年齢', height: '身長（cm）', weight: '体重（kg）',
    activity: ['ほとんど動かない（座っていることが多い）', '少し動く', 'ふつうに動く', 'よく動く', 'とてもよく動く'],
    noAllergies: 'アレルギーなし', noConditions: '病気なし', result: '1日のカロリー', calories: '1日のカロリー: 1,850 kcal（体重を維持する）', save: 'プロフィールを保存',
  }],
  ['en', {
    next: 'Next', headings: ['Your name and goal', 'A little about you', 'How active are you?', 'Allergies and conditions', 'Your result'],
    goal: 'Lose weight', sex: 'Female', age: 'Age', height: 'Height (cm)', weight: 'Weight (kg)',
    activity: ['Sedentary', 'Lightly active', 'Moderately active', 'Very active', 'Extremely active'],
    noAllergies: 'None, no allergies', noConditions: 'None, no conditions', result: 'Daily calories',
    calories: 'Daily calories: 1,850 kcal, to maintain weight', save: 'Save profile',
  }],
])('shows every step in %s', async (language, text) => {
  await AsyncStorage.setItem('label-language', language);
  await open(text.headings[0]);
  expect(screen.getByRole('radio', { name: text.goal })).toBeOnTheScreen();
  press(text.next);
  expect(screen.getByText(text.headings[1])).toBeOnTheScreen();
  press(text.sex, 'radio');
  type(text.age, '30');
  type(text.height, '160');
  type(text.weight, '60');
  press(text.next);
  expect(screen.getByText(text.headings[2])).toBeOnTheScreen();
  for (const level of text.activity) expect(screen.getByRole('radio', { name: level })).toBeOnTheScreen();
  press(text.activity[0], 'radio');
  press(text.next);
  expect(screen.getByText(text.headings[3])).toBeOnTheScreen();
  press(text.noAllergies, 'radio');
  press(text.noConditions, 'radio');
  press(text.next);
  expect(screen.getByText(text.headings[4])).toBeOnTheScreen();
  expect(screen.getByText(text.result)).toBeOnTheScreen();
  expect(await screen.findByLabelText(text.calories)).toBeOnTheScreen();
  expect(screen.getByText('1,850')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: text.save })).toBeOnTheScreen();
});

it('changes the language on the first step and keeps the choice', async () => {
  await open();
  press('日本語', 'radio');
  expect(screen.getByText('お名前と目標を教えてください')).toBeOnTheScreen();
  press('English', 'radio');
  expect(screen.getByText('Your name and goal')).toBeOnTheScreen();
  expect(await AsyncStorage.getItem('label-language')).toBe('en');
});

async function openHealthStep() {
  await open();
  next();
  fillBody();
  next();
  press('Ít vận động', 'radio');
  next();
}

it('does not read an emptied answer as "none"', async () => {
  await openHealthStep();
  press('Không có bệnh', 'radio');
  press('Đậu phộng', 'checkbox');
  expect(nextButton()).toBeEnabled();
  press('Đậu phộng', 'checkbox');
  expect(nextButton()).toBeDisabled();
  type('Dị ứng khác', 'xoài');
  expect(nextButton()).toBeEnabled();
  type('Dị ứng khác', '');
  expect(nextButton()).toBeDisabled();
});

it('sends the same stored values whatever the language', async () => {
  await openHealthStep();
  press('Kiều mạch (mì soba)', 'checkbox');
  type('Dị ứng khác', 'xoài, kiwi');
  press('Tiểu đường', 'checkbox');
  next();
  await save();
  expect(bodyOf('onboarding/goal-preferences')[0]).toMatchObject({ barriers: ['Buckwheat (soba)', 'xoài', 'kiwi'] });
  expect(bodyOf('onboarding/health-profile')).toEqual([{ conditionTypes: ['diabetes'] }]);
});

it.each(['Bệnh thận', 'Bệnh tuyến giáp'])('says there is no separate limit for %s', async (condition) => {
  await openHealthStep();
  const note = 'App không có mức riêng cho bệnh này. Hãy hỏi bác sĩ.';
  expect(screen.queryByText(note)).toBeNull();
  press(condition, 'checkbox');
  expect(screen.getByText(note)).toBeOnTheScreen();
});

it('keeps the weight under 18 and says why', async () => {
  const reason = 'Bạn dưới 18 tuổi nên app không đặt mục tiêu giảm cân. Mục tiêu đã chuyển thành giữ cân.';
  await open();
  press('Giảm cân', 'radio');
  next();
  fillBody('17');
  type('Mục tiêu (kg)', '');
  fireEvent(screen.getByLabelText('Tuổi'), 'blur');
  expect(screen.getByText(reason)).toBeOnTheScreen();

  press('Quay lại bước trước');
  expect(screen.queryByRole('radio', { name: 'Giảm cân' })).toBeNull();
  expect(screen.getByRole('radio', { name: 'Giữ cân' })).toBeChecked();
  next();
  next();
  press('Vận động nhẹ', 'radio');
  next();
  answerNone();
  next();

  expect(screen.getByText(reason)).toBeOnTheScreen();
  expect(await screen.findByLabelText('Calo mỗi ngày: 1.850 kcal, để giữ cân')).toBeOnTheScreen();
  expect(screen.queryByText(/giảm cân$/i)).toBeNull();
  expect(bodyOf('onboarding/preview-nutrition')).toEqual([expect.objectContaining({ goalType: 'maintenance' })]);
  await save();
  expect(bodyOf('onboarding/goal-preferences')[0]).toMatchObject({ goalType: 'maintenance' });
});

it('gives the chosen goal back when the age is corrected', async () => {
  await open();
  press('Giảm cân', 'radio');
  next();
  fillBody('3');
  type('Tuổi', '35');
  press('Quay lại bước trước');
  expect(screen.getByRole('radio', { name: 'Giảm cân' })).toBeChecked();
});

it('keeps an old draft, and saves it again after the second call failed', async () => {
  mockDraft = {
    displayName: 'Mai', gender: 'male', age: 41, heightCm: 170, currentWeightKg: 72.5, goalWeightKg: 68,
    activityLevel: 'active', goalType: 'weight_loss', conditionTypes: ['hypertension'], barriers: ['peanuts', 'Mango'],
  };
  await open();
  expect(screen.getByLabelText('Tên của bạn').props.value).toBe('Mai');
  expect(screen.getByRole('radio', { name: 'Giảm cân' })).toBeChecked();
  next();
  expect(screen.getByLabelText('Cân nặng (kg)').props.value).toBe('72,5');
  next();
  expect(screen.getByRole('radio', { name: 'Vận động nhiều' })).not.toBeChecked();
  expect(nextButton()).toBeDisabled();
  press('Vận động vừa', 'radio');
  next();
  expect(screen.getByRole('checkbox', { name: 'Đậu phộng' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Mango' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Tăng huyết áp' })).toBeChecked();
  next();

  let failed = false;
  mockRequest.mockImplementation(async (path, options) => {
    if (path === 'onboarding/health-profile' && !failed) {
      failed = true;
      throw new Error('No connection');
    }
    return answer(path, options);
  });
  await screen.findByLabelText(calculated);
  press('Lưu hồ sơ');
  expect(await screen.findByText('Chưa lưu được hồ sơ. Kiểm tra kết nối rồi thử lại.')).toBeOnTheScreen();
  expect(screen.queryByText('No connection')).toBeNull();
  press('Lưu hồ sơ');
  await waitFor(() => expect(mockRestore).toHaveBeenCalled());

  expect(bodyOf('onboarding/basic-info')).toHaveLength(2);
  expect(bodyOf('onboarding/basic-info')[1]).toEqual(bodyOf('onboarding/basic-info')[0]);
  expect(bodyOf('onboarding/health-profile')[1]).toEqual({ conditionTypes: ['hypertension'] });
  expect(bodyOf('onboarding/goal-preferences')).toEqual([{
    goalType: 'weight_loss', activityLevel: 'moderate', barriers: ['Peanuts', 'Mango'],
  }]);
});

/** What the server returns for an account that has not saved anything yet. */
const emptyDraft = {
  displayName: 'Lan', gender: null, age: null, heightCm: null, currentWeightKg: null, goalWeightKg: null,
  activityLevel: null, goalType: null, targetCalories: null, carbsPercent: null, proteinPercent: null, fatPercent: null,
  conditionTypes: [], conditionSeverities: {}, barriers: [],
} as unknown as Partial<OnboardingData>;

it('starts empty from the null fields of a new account', async () => {
  mockDraft = emptyDraft;
  await open();
  expect(screen.getByRole('radio', { name: 'Giữ cân' })).toBeChecked();
  next();
  for (const label of ['Tuổi', 'Chiều cao (cm)', 'Cân nặng (kg)', 'Mục tiêu (kg)']) {
    expect(screen.getByLabelText(label).props.value).toBe('');
  }
  expect(nextButton()).toBeDisabled();
});

it('asks again when a draft has no allergy or condition, which may never have been answered', async () => {
  mockDraft = { ...emptyDraft, gender: 'male', age: 41, heightCm: 170, currentWeightKg: 72 };
  await open();
  next();
  next();
  press('Vận động nhiều', 'radio');
  next();
  expect(screen.getByRole('radio', { name: 'Không có dị ứng' })).not.toBeChecked();
  expect(nextButton()).toBeDisabled();
});

const fullDraft: Partial<OnboardingData> = {
  displayName: 'Mai', gender: 'female', age: 30, heightCm: 160, currentWeightKg: 65.5, goalWeightKg: 60.5,
  activityLevel: 'light', goalType: 'maintenance', conditionTypes: ['diabetes'], barriers: ['Eggs'],
};
const minorWeight = 'Dưới 18 tuổi, app không nhận cân nặng mục tiêu thấp hơn cân nặng hiện tại, hãy sửa hoặc để trống.';

it('does not go on with a goal below the weight of someone under 18', async () => {
  await open();
  next();
  fillBody('15');
  expect(nextButton()).toBeDisabled();
  fireEvent(screen.getByLabelText('Tuổi'), 'blur');
  expect(screen.getByText(minorWeight)).toBeOnTheScreen();
  type('Mục tiêu (kg)', '65,5');
  expect(screen.queryByText(minorWeight)).toBeNull();
  expect(nextButton()).toBeEnabled();
  type('Mục tiêu (kg)', '');
  expect(nextButton()).toBeEnabled();
});

it('shows the under-18 notice only after the age is left, and blocks before that', async () => {
  await open();
  press('Giảm cân', 'radio');
  next();
  press('Nữ', 'radio');
  type('Chiều cao (cm)', '160');
  type('Cân nặng (kg)', '65');
  type('Mục tiêu (kg)', '60');
  fireEvent(screen.getByLabelText('Tuổi'), 'focus');
  type('Tuổi', '3');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(nextButton()).toBeDisabled();
  fireEvent(screen.getByLabelText('Tuổi'), 'blur');
  expect(screen.getByText(minorWeight)).toBeOnTheScreen();
  expect(screen.getByText(/Bạn dưới 18 tuổi/)).toBeOnTheScreen();
});

it('splits typed allergies at the Japanese middle dot', async () => {
  await openHealthStep();
  type('Dị ứng khác', 'エビ・カニ･ソバ');
  press('Không có bệnh', 'radio');
  next();
  await save();
  expect(bodyOf('onboarding/goal-preferences')[0]).toMatchObject({ barriers: ['Shellfish', 'Buckwheat (soba)'] });
});

it('says why Next is off when the age is typed last and still has the focus', async () => {
  await open();
  next();
  press('Nữ', 'radio');
  type('Chiều cao (cm)', '160');
  type('Cân nặng (kg)', '65');
  type('Mục tiêu (kg)', '60');
  fireEvent(screen.getByLabelText('Tuổi'), 'focus');
  type('Tuổi', '15');
  expect(screen.getByText(minorWeight)).toBeOnTheScreen();
  expect(nextButton()).toBeDisabled();
});

it('moves one step for two taps in a row, also when every step is filled in', async () => {
  mockDraft = fullDraft;
  await open();
  doubleTap('Tiếp');
  expect(screen.getByText('Một chút về bạn')).toBeOnTheScreen();
  next();
  press('Vận động nhẹ', 'radio');
  next();
  doubleTap('Tiếp');
  expect(screen.getByText('Kết quả của bạn')).toBeOnTheScreen();
  expect(await screen.findByLabelText(calculated)).toBeOnTheScreen();
  expect(bodyOf('onboarding/basic-info')).toEqual([]);

  // Coming back, the result is already known and Save is on screen for the second tap.
  press('Quay lại bước trước');
  doubleTap('Tiếp');
  await screen.findByLabelText(calculated);
  expect(bodyOf('onboarding/basic-info')).toEqual([]);
});

async function openResult() {
  await open();
  next();
  next();
  press('Vận động nhẹ', 'radio');
  next();
  next();
}

it('keeps Save off while calculating, and allows it when the calculation failed', async () => {
  mockDraft = fullDraft;
  let fail!: (error: Error) => void;
  mockRequest.mockImplementation((path, options) => path === 'onboarding/preview-nutrition'
    ? new Promise((_, reject) => { fail = reject; }) : answer(path, options));
  await openResult();
  expect(screen.getByRole('button', { name: 'Lưu hồ sơ' })).toBeDisabled();
  await act(async () => fail(new Error('Network request failed')));
  expect(await screen.findByText('Chưa tính được kết quả. Kiểm tra kết nối rồi thử lại.')).toBeOnTheScreen();
  expect(screen.queryByText('Network request failed')).toBeNull();
  press('Lưu hồ sơ');
  await waitFor(() => expect(mockRestore).toHaveBeenCalled());
});

it('says that setup could not be loaded in the chosen language', async () => {
  mockRequest.mockRejectedValueOnce(new Error('Network request failed'));
  await open('Chưa tải được phần thiết lập. Kiểm tra kết nối rồi thử lại.');
  expect(screen.queryByText('Network request failed')).toBeNull();
  press('Thử lại');
  expect(await screen.findByText('Tên và mục tiêu của bạn')).toBeOnTheScreen();
});

it('says that the saved profile could not be reloaded', async () => {
  mockDraft = fullDraft;
  mockRestore.mockImplementationOnce(async () => { mockSession.error = 'Network request failed'; });
  await openResult();
  await save();
  expect(await screen.findByText('Đã lưu nhưng chưa tải lại được hồ sơ. Kiểm tra kết nối rồi thử lại.')).toBeOnTheScreen();
  expect(screen.queryByText('Network request failed')).toBeNull();
});

async function clearGoalWeightAndSave() {
  mockDraft = fullDraft;
  await open();
  next();
  type('Mục tiêu (kg)', '');
  next();
  press('Vận động nhẹ', 'radio');
  next();
  next();
  await screen.findByLabelText(calculated);
  press('Lưu hồ sơ');
}

it('clears a stored goal weight after setup', async () => {
  await clearGoalWeightAndSave();
  await waitFor(() => expect(mockRestore).toHaveBeenCalled());
  const paths = mockRequest.mock.calls.map(([path]) => path);
  expect(paths.indexOf('users/health-profile')).toBeGreaterThan(paths.indexOf('onboarding/complete'));
  expect(bodyOf('users/health-profile')).toEqual([{ goalWeightKg: null }]);
});

it('says so when the goal weight could not be cleared, and clears it on the next Save', async () => {
  let failed = false;
  mockRequest.mockImplementation(async (path, options) => {
    if (path === 'users/health-profile' && !failed) {
      failed = true;
      throw new Error('No connection');
    }
    return answer(path, options);
  });
  await clearGoalWeightAndSave();
  expect(await screen.findByText('Chưa lưu được hồ sơ. Kiểm tra kết nối rồi thử lại.')).toBeOnTheScreen();
  expect(mockRestore).not.toHaveBeenCalled();
  press('Lưu hồ sơ');
  await waitFor(() => expect(mockRestore).toHaveBeenCalled());
  expect(bodyOf('onboarding/basic-info')).toHaveLength(2);
  expect(bodyOf('users/health-profile')).toEqual([{ goalWeightKg: null }, { goalWeightKg: null }]);
});

it.each([
  ['Cân nặng (kg)', '19', false], ['Cân nặng (kg)', '20', true], ['Cân nặng (kg)', '401', false],
  ['Mục tiêu (kg)', '19', false], ['Mục tiêu (kg)', '400', true],
  ['Mục tiêu (kg)', '401', false],
])('takes %s of %s: %s', async (label, value, accepted) => {
  await open();
  next();
  fillBody();
  type(label, value);
  if (accepted) expect(nextButton()).toBeEnabled();
  else expect(nextButton()).toBeDisabled();
});

it.each([
  ['そば', 'Buckwheat (soba)'], ['卵', 'Eggs'], ['Đậu phộng', 'Peanuts'], [' đậu phộng '.normalize('NFD'), 'Peanuts'],
  ['ＥＧＧＳ', 'Eggs'], ['hạnh nhân', 'Tree nuts'], ['óc chó', 'Tree nuts'], ['soba', 'Buckwheat (soba)'],
  ['えび', 'Shellfish'], ['xoài', 'xoài'],
  ['エビ', 'Shellfish'], ['ｴﾋﾞ', 'Shellfish'], ['カニ', 'Shellfish'], ['ソバ', 'Buckwheat (soba)'], ['ゴマ', 'Sesame'],
  ['蕎麦', 'Buckwheat (soba)'], ['たまご', 'Eggs'], ['タマゴ', 'Eggs'], ['玉子', 'Eggs'], ['牛乳', 'Milk or lactose'],
  ['クルミ', 'Tree nuts'], ['Egg', 'Eggs'], ['peanut', 'Peanuts'], ['lạc', 'Peanuts'],
  ['落花生', 'Peanuts'], ['ピーナツ', 'Peanuts'], ['胡麻', 'Sesame'],
  // A longer word is not the listed one.
  ['eggplant', 'eggplant'], ['マンゴー', 'マンゴー'],
])('stores the typed allergy %s as %s', (typed, stored) => {
  expect(allergyValuesOf(typed)).toEqual([stored]);
});

it.each(['hải sản', 'Đồ biển', 'seafood', 'シーフード', 'しーふーど', '魚介', '魚介類', '海鮮'])(
  'takes %s to mean both fish and shellfish', (typed) => {
    expect(allergyValuesOf(typed)).toEqual(['Fish', 'Shellfish']);
  });

it('ticks both for hải sản, and unticking fish leaves shellfish', async () => {
  await openHealthStep();
  type('Dị ứng khác', 'hải sản, cá');
  const fish = () => screen.getByRole('checkbox', { name: 'Cá' });
  const shellfish = () => screen.getByRole('checkbox', { name: 'Tôm, cua, sò, ốc' });
  expect(fish()).toBeChecked();
  expect(shellfish()).toBeChecked();
  press('Cá', 'checkbox');
  expect(fish()).not.toBeChecked();
  expect(shellfish()).toBeChecked();
  press('Không có bệnh', 'radio');
  next();
  await save();
  expect(bodyOf('onboarding/goal-preferences')[0]).toMatchObject({ barriers: ['Shellfish'] });
});

it('reads a stored "seafood" as both, once each', async () => {
  mockDraft = { ...fullDraft, barriers: ['seafood', 'Fish'] };
  await openResult();
  await save();
  expect(bodyOf('onboarding/goal-preferences')[0]).toMatchObject({ barriers: ['Fish', 'Shellfish'] });
});

it('ticks the listed allergies that were typed in another language', async () => {
  await openHealthStep();
  type('Dị ứng khác', 'そば、卵, Đậu phộng, xoài');
  for (const name of ['Kiều mạch (mì soba)', 'Trứng', 'Đậu phộng']) expect(screen.getByRole('checkbox', { name })).toBeChecked();
  press('Không có bệnh', 'radio');
  next();
  await save();
  expect(bodyOf('onboarding/goal-preferences')[0]).toMatchObject({ barriers: ['Buckwheat (soba)', 'Eggs', 'Peanuts', 'xoài'] });
});

it('shares the goals and allergies that Profile offers', () => {
  expect(mainGoals).toEqual(['weight_loss', 'maintenance', 'weight_gain', 'muscle_gain']);
  expect(allergyOptions.at(-1)).toBe('Buckwheat (soba)');
  expect(allergyOptions).toHaveLength(10);
});

describe('the result', () => {
  const plan = { targetCalories: 1850, proteinG: 126.4, fatG: 56, carbsG: 181 };
  const answerWith = (preview: object) => mockRequest.mockImplementation(async (path, options) =>
    (path === 'onboarding/preview-nutrition' ? preview : answer(path, options)));

  it('shows the levels the server gives, and no salt, which it does not give here', async () => {
    mockDraft = fullDraft;
    answerWith(plan);
    await openResult();
    await screen.findByLabelText(calculated);
    for (const text of ['Đạm', '126,4 g', 'Béo', '56 g', 'Bột đường', '181 g']) expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.queryByText(/Muối/)).toBeNull();
    expect(screen.getByTestId('ring-fill', { includeHiddenElements: true })).toBeTruthy();
  });

  it.each([
    ['the server leaves it out', { ...plan, proteinG: null }], ['the server still sends one', plan],
  ])('has no protein with a kidney disease when %s', async (_, preview) => {
    mockDraft = { ...fullDraft, conditionTypes: ['kidney_disease'] };
    answerWith(preview);
    await openResult();
    await screen.findByLabelText(calculated);
    expect(screen.queryByText('Đạm')).toBeNull();
    expect(screen.getByText('56 g')).toBeOnTheScreen();
  });

  it('says that the calories are not known, and draws nothing for them', async () => {
    mockDraft = fullDraft;
    answerWith({});
    await openResult();
    expect(await screen.findByLabelText('Calo mỗi ngày: chưa biết kcal, để giữ cân')).toBeOnTheScreen();
    expect(screen.queryByTestId('ring-fill', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText(/ g$/)).toBeNull();
  });
});

describe('underweight', () => {
  const reason = 'Cân nặng của bạn đang dưới mức khuyên dùng, nên app không đặt mục tiêu giảm cân. Hãy hỏi bác sĩ nếu bạn muốn giảm.';
  const change = 'Hãy sửa hoặc để trống cân nặng mục tiêu.';
  const target = 'Mục tiêu (kg)';
  // 160 cm: 18.5 is 47.36 kg.
  async function fill(weight: string, goalWeight = '') {
    await open();
    press('Giảm cân', 'radio');
    next();
    fillBody();
    type('Chiều cao (cm)', '160');
    type('Cân nặng (kg)', weight);
    type(target, goalWeight);
  }

  it('sets no weight-loss goal and says why', async () => {
    await fill('47');
    expect(screen.getAllByText(reason)).toHaveLength(1);
    press('Quay lại bước trước');
    expect(screen.queryByRole('radio', { name: 'Giảm cân' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Giữ cân' })).toBeChecked();
    next();
    next();
    press('Vận động nhẹ', 'radio');
    next();
    answerNone();
    next();
    expect(screen.getByText(reason)).toBeOnTheScreen();
    await save();
    expect(bodyOf('onboarding/goal-preferences')[0]).toMatchObject({ goalType: 'maintenance' });
  });

  it('says why the choice is missing to someone who never chose it', async () => {
    await open();
    press('Giữ cân', 'radio');
    next();
    fillBody();
    type('Chiều cao (cm)', '160');
    type('Cân nặng (kg)', '47');
    expect(screen.queryByText(reason)).toBeNull();
    press('Quay lại bước trước');
    expect(screen.queryByRole('radio', { name: 'Giảm cân' })).toBeNull();
    expect(screen.getAllByText(reason)).toHaveLength(1);
  });

  it('takes no goal weight below the current one until it is changed or removed', async () => {
    await fill('47', '45');
    expect(screen.getAllByText(reason)).toHaveLength(1);
    expect(screen.getByText(change)).toBeOnTheScreen();
    expect(nextButton()).toBeDisabled();
    for (const goalWeight of ['50', '']) {
      type(target, goalWeight);
      expect(screen.queryByText(change)).toBeNull();
      expect(nextButton()).toBeEnabled();
    }
  });

  it('leaves someone from a BMI of 18.5 alone', async () => {
    await fill('47,4', '46');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(nextButton()).toBeEnabled();
  });

  it('gives the sentence of someone under 18 first', async () => {
    await fill('40');
    type('Tuổi', '15');
    fireEvent(screen.getByLabelText('Tuổi'), 'blur');
    expect(screen.getByText(/Bạn dưới 18 tuổi/)).toBeOnTheScreen();
    expect(screen.queryByText(reason)).toBeNull();
  });
});

it('says where the allergies are entered that logged foods are not checked', async () => {
  await openHealthStep();
  expect(screen.getByText('App chỉ dùng mục này để gợi ý bữa ăn, không kiểm tra món bạn ghi. Hãy luôn đọc nhãn.')).toBeOnTheScreen();
});

it.each(['vi', 'ja', 'en'] as const)('says in %s why the server refuses the goal or the weight', async (language) => {
  const { result } = renderHook(() => useLabelLanguage());
  await openHealthStep();
  answerNone();
  next();
  await screen.findByLabelText(calculated);
  const { refusals } = profileCopy[language];
  let reason = '';
  mockRequest.mockImplementation(async (path) => {
    if (path === 'onboarding/complete') throw new ApiError(400, 'English for developers', `users.errors.${reason}`);
    return answer(path);
  });
  await act(async () => { press('Lưu hồ sơ'); });
  // A reason that the app does not know.
  expect(await screen.findByText(onboardingCopy.vi.saveError)).toBeOnTheScreen();
  await act(async () => { result.current.setLanguage(language); });
  for (reason of ['weightLossUnder18', 'weightLossUnderweight', 'goalWeightUnder18', 'goalWeightUnderweight'] as const) {
    await act(async () => { press(onboardingCopy[language].save); });
    expect(await screen.findByText(refusals[reason as keyof typeof refusals])).toBeOnTheScreen();
  }
});
