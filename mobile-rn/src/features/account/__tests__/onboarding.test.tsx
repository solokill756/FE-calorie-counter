import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Onboarding from '../../../app/onboarding';
import { resetLanguageForTests } from '../../labels/language';
import { allergyOptions, mainGoals, type OnboardingData } from '../onboarding';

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
};
jest.mock('../session', () => ({ useSession: () => mockSession }));

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('label-language', 'vi');
  resetLanguageForTests();
  mockDraft = {};
  mockRequest.mockClear();
  mockRestore.mockClear();
});

async function open(heading = 'Bạn tên gì và muốn gì?') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  render(<QueryClientProvider client={client}><Onboarding /></QueryClientProvider>);
  await screen.findByText(heading);
}

const press = (name: string | RegExp, role: 'button' | 'radio' | 'checkbox' = 'button') =>
  fireEvent.press(screen.getByRole(role, { name }));
const next = () => press('Tiếp');
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);
const nextButton = () => screen.getByRole('button', { name: 'Tiếp' });
const bodyOf = (path: string) => mockRequest.mock.calls.filter(([called]) => called === path).map(([, options]) => options?.body);

function fillBody(age = '30') {
  press('Nữ', 'radio');
  type('Tuổi', age);
  type('Chiều cao (cm)', '160,5');
  type('Cân nặng (kg)', '65,5');
  type('Cân nặng mục tiêu (kg, không bắt buộc)', '60.5');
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

  expect(await screen.findByText('1850 kcal')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Tiếp' })).toBeNull();
  press('Lưu hồ sơ');
  await waitFor(() => expect(mockRestore).toHaveBeenCalled());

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
  ['ja', 'お名前と目標を教えてください', '次へ', '体重を減らす'],
  ['en', 'Your name and goal', 'Next', 'Lose weight'],
])('shows setup in %s', async (language, heading, nextTitle, goal) => {
  await AsyncStorage.setItem('label-language', language);
  await open(heading);
  expect(screen.getByRole('button', { name: nextTitle })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: goal })).toBeOnTheScreen();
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
  type('Dị ứng khác (cách nhau bằng dấu phẩy)', 'xoài');
  expect(nextButton()).toBeEnabled();
  type('Dị ứng khác (cách nhau bằng dấu phẩy)', '');
  expect(nextButton()).toBeDisabled();
});

it('sends the same stored values whatever the language', async () => {
  await openHealthStep();
  press('Kiều mạch (mì soba)', 'checkbox');
  type('Dị ứng khác (cách nhau bằng dấu phẩy)', 'xoài, kiwi');
  press('Tiểu đường', 'checkbox');
  next();
  press('Lưu hồ sơ');
  await waitFor(() => expect(mockRestore).toHaveBeenCalled());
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
  expect(await screen.findByText('1850 kcal')).toBeOnTheScreen();
  expect(bodyOf('onboarding/preview-nutrition')).toEqual([expect.objectContaining({ goalType: 'maintenance' })]);
  press('Lưu hồ sơ');
  await waitFor(() => expect(mockRestore).toHaveBeenCalled());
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
  next();
  expect(screen.getByRole('checkbox', { name: 'Đậu phộng' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Mango' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Tăng huyết áp' })).toBeChecked();
  next();

  const answer = mockRequest.getMockImplementation()!;
  let failed = false;
  mockRequest.mockImplementation(async (path, options) => {
    if (path === 'onboarding/health-profile' && !failed) {
      failed = true;
      throw new Error('No connection');
    }
    return answer(path, options);
  });
  press('Lưu hồ sơ');
  expect(await screen.findByText('No connection')).toBeOnTheScreen();
  press('Lưu hồ sơ');
  await waitFor(() => expect(mockRestore).toHaveBeenCalled());
  mockRequest.mockImplementation(answer);

  expect(bodyOf('onboarding/basic-info')).toHaveLength(2);
  expect(bodyOf('onboarding/basic-info')[1]).toEqual(bodyOf('onboarding/basic-info')[0]);
  expect(bodyOf('onboarding/health-profile')[1]).toEqual({ conditionTypes: ['hypertension'] });
  expect(bodyOf('onboarding/goal-preferences')).toEqual([{
    goalType: 'weight_loss', activityLevel: 'active', barriers: ['Peanuts', 'Mango'],
  }]);
});

it('asks again when a draft has no allergy or condition, which may never have been answered', async () => {
  mockDraft = { gender: 'male', age: 41, heightCm: 170, currentWeightKg: 72, activityLevel: 'active', conditionTypes: [], barriers: [] };
  await open();
  next();
  next();
  next();
  expect(screen.getByRole('radio', { name: 'Không có dị ứng' })).not.toBeChecked();
  expect(nextButton()).toBeDisabled();
});

it('shares the goals and allergies that Profile offers', () => {
  expect(mainGoals).toEqual(['weight_loss', 'maintenance', 'weight_gain', 'muscle_gain']);
  expect(allergyOptions.at(-1)).toBe('Buckwheat (soba)');
  expect(allergyOptions).toHaveLength(10);
});
