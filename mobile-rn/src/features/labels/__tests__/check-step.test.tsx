import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { CheckStep } from '../check-step';
import { labelCopy } from '../copy';
import { draftFrom } from '../draft';
import { resetLanguageForTests, type LabelLanguage } from '../language';
import type { LabelReading } from '../types';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));

const reading: LabelReading = {
  nameJa: 'おにぎり', nameVi: 'Cơm nắm', nameEn: 'Rice ball', brand: '',
  basis: { kind: 'package', servingAmount: null, servingsPerPackage: null, packageAmount: 110, amountUnit: 'g' },
  nutrients: {
    calories: 180, proteinG: 5.5, fatG: 2, carbsG: 35, saltG: 1.1, sugarsG: null, fiberG: null, saturatedFatG: null,
  },
  estimated: false, ingredientsJa: 'ご飯、鮭', ingredientsVi: 'cơm, cá hồi', ingredientsEn: 'rice, salmon',
  allergens: [
    { key: 'fish', evidence: '鮭', level: 'contains' }, { key: 'fish', evidence: '鮭', level: 'may_contain' },
    { key: 'milk', evidence: '乳', level: 'may_contain' },
  ],
  ingredientsComplete: true,
};
const unread = { ...reading.nutrients, calories: null, proteinG: null, fatG: null, carbsG: null, saltG: null };
const onSave = jest.fn();

async function show(change: Partial<LabelReading> = {}, language: LabelLanguage = 'vi', onMorePhotos?: () => void) {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const first = draftFrom({ ...reading, ...change }, language, null);
  function Wrapper() {
    const [draft, setDraft] = useState(first);
    return <CheckStep draft={draft} change={setDraft} saving={false} onSave={onSave} onMorePhotos={onMorePhotos}
      photos={[{ uri: 'file:///a.jpg', name: 'label.jpg', type: 'image/jpeg' }]} />;
  }
  render(<Wrapper />);
  await act(async () => undefined);
}

const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const matches = () => screen.getByRole('button', { name: 'Đúng với nhãn' });
const answer = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
function save() {
  fireEvent.press(matches());
  return onSave.mock.calls[0][0];
}

beforeEach(() => onSave.mockReset());

test('shows the photo, what was read and where to find it on the label', async () => {
  await show();
  expect(screen.getByLabelText('Ảnh nhãn 1')).toBeOnTheScreen();
  expect(screen.getByLabelText('Tên món')).toHaveProp('value', 'Cơm nắm');
  expect(screen.getByLabelText('Muối (g)')).toHaveProp('value', '1,1');
  expect(screen.getByLabelText('Đạm (g)')).toHaveProp('value', '5,5');
  expect(screen.getByText('食塩相当量')).toBeOnTheScreen();
  expect(screen.getByText('cơm, cá hồi')).toBeOnTheScreen();
  expect(screen.getByText('cá, sữa (Có thể lẫn)')).toBeOnTheScreen();
  expect(screen.queryByText(/Chưa đọc được/)).toBeNull();
});

test('opens the photo large, and closes it', async () => {
  await show();
  expect(screen.queryByRole('button', { name: 'Đóng' })).toBeNull();
  fireEvent.press(screen.getByRole('imagebutton', { name: 'Ảnh nhãn 1' }));
  fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
  expect(screen.queryByRole('button', { name: 'Đóng' })).toBeNull();
});

test('says what is still needed before it can be saved', async () => {
  await show();
  expect(screen.getByText(labelCopy.vi.needed.answer)).toBeOnTheScreen();
  type('Năng lượng (kcal)', '');
  expect(screen.getByText(labelCopy.vi.needed.energy)).toBeOnTheScreen();
  type('Tên món', ' ');
  expect(screen.getByText(labelCopy.vi.needed.name)).toBeOnTheScreen();
  type('Tên món', 'Cơm nắm');
  type('Năng lượng (kcal)', '180');
  answer('Có');
  expect(matches()).toBeEnabled();
  expect(Object.values(labelCopy.vi.needed).some((text) => screen.queryByText(text))).toBe(false);
});

test('saves a corrected number once the question is answered', async () => {
  await show();
  type('Muối (g)', '1,3');
  expect(matches()).toBeDisabled();
  answer('Có');
  expect(save()).toMatchObject({ ingredientsConfirmed: true, nutrients: { saltG: 1.3 } });
});

test('saves "no" as not confirmed', async () => {
  await show();
  answer('Không');
  expect(save()).toMatchObject({ ingredientsConfirmed: false });
});

test('asks nothing without ingredients', async () => {
  await show({ ingredientsJa: '  ' });
  expect(screen.queryByRole('radio', { name: 'Có' })).toBeNull();
  expect(screen.getByText('Chưa đọc được: khung thành phần.')).toBeOnTheScreen();
  expect(matches()).toBeEnabled();
});

test.each([['Năng lượng (kcal)'], ['Tên món']])('cannot save with %s cleared', async (label) => {
  await show({ ingredientsJa: '' });
  type(label, '');
  expect(matches()).toBeDisabled();
});

test('names a field that is no number', async () => {
  await show({ ingredientsJa: '' });
  type('Muối (g)', 'abc');
  expect(screen.getByText('Nhập số cho: Muối.')).toBeOnTheScreen();
  expect(matches()).toBeDisabled();
});

test('has a fixed unit for 100 ml', async () => {
  await show({ ingredientsJa: '' });
  expect(screen.getByRole('radio', { name: 'ml' })).toBeOnTheScreen();
  answer('100 ml');
  expect(screen.queryByRole('radio', { name: 'ml' })).toBeNull();
  expect(screen.getByLabelText('Lượng cả gói (ml)')).toHaveProp('value', '110');
  expect(save().basis).toMatchObject({ kind: '100ml', amountUnit: 'ml' });
});

test('says what was not read and offers more photos', async () => {
  const more = jest.fn();
  await show({ nutrients: unread, ingredientsJa: '' }, 'vi', more);
  expect(screen.getByText('Chưa đọc được: bảng dinh dưỡng, khung thành phần.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Muối (g)')).toHaveProp('placeholder', '—');
  fireEvent.press(screen.getByRole('button', { name: 'Chụp thêm ảnh' }));
  expect(more).toHaveBeenCalled();
});

test('has no Latin letters in Japanese but units and AI', async () => {
  await show({}, 'ja');
  const shown = JSON.stringify(screen.toJSON(), (key, value) => (key === 'props' ? undefined : value));
  const texts: string[] = [];
  JSON.parse(shown, (key, value) => {
    if (typeof value === 'string' && key !== 'type') texts.push(value);
    return value;
  });
  expect(texts).toContain('表示と一致');
  expect(texts.join(' ').replace(/kcal|ml|AI|g/g, '')).not.toMatch(/[A-Za-z]/);
});
