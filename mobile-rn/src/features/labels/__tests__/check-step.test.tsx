import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { CheckStep } from '../check-step';
import { labelCopy } from '../copy';
import { draftFrom } from '../draft';
import { noKind } from '../kind';
import { KindQuestion } from '../kind-question';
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
let asksKind: boolean;

async function show(change: Partial<LabelReading> = {}, language: LabelLanguage = 'vi', onMorePhotos?: () => void) {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const first = draftFrom({ ...reading, ...change }, language, null);
  function Wrapper() {
    const [draft, setDraft] = useState(first);
    return <CheckStep draft={draft} change={setDraft} saving={false} onSave={onSave} onMorePhotos={onMorePhotos} asksKind={asksKind}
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

beforeEach(() => {
  onSave.mockReset();
  asksKind = false;
});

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

test('shows how much the package holds, and takes it away with another basis', async () => {
  const basis = { kind: 'package', servingAmount: 1000, servingsPerPackage: null, packageAmount: null, amountUnit: 'g' } as const;
  await show({ ingredientsJa: '', basis });
  expect(screen.getByLabelText('Lượng cả gói (g)')).toHaveProp('value', '1000');
  expect(screen.queryByLabelText('Số phần trong gói')).toBeNull();
  answer('100 g');
  expect(screen.getByLabelText('Lượng cả gói (g)')).toHaveProp('value', '');
  expect(save().basis).toEqual({ kind: '100g', servingAmount: null, servingsPerPackage: null, packageAmount: null, amountUnit: null });
});

test('shows that a package holds several servings', async () => {
  const basis = { kind: 'package', servingAmount: null, servingsPerPackage: 3, packageAmount: 600, amountUnit: 'g' } as const;
  await show({ ingredientsJa: '', basis });
  expect(screen.getByLabelText('Số phần trong gói')).toHaveProp('value', '3');
  type('Số phần trong gói', '2');
  expect(save().basis).toEqual({ ...basis, servingsPerPackage: 2 });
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
  asksKind = true;
  await show({ kind: { role: 'full_meal', style: 'noodle', hasVegetables: false } }, 'ja');
  const shown = JSON.stringify(screen.toJSON(), (key, value) => (key === 'props' ? undefined : value));
  const texts: string[] = [];
  JSON.parse(shown, (key, value) => {
    if (typeof value === 'string' && key !== 'type') texts.push(value);
    return value;
  });
  expect(texts).toContain('表示と一致');
  expect(texts).toContain('この食品は食事の中で何にあたりますか？');
  expect(texts.join(' ').replace(/kcal|ml|AI|g/g, '')).not.toMatch(/[A-Za-z]/);
});

describe('the kind of food', () => {
  const t = labelCopy.vi.kind;
  const radio = (name: string) => screen.getByRole('radio', { name });
  const lines = () => [t.guessed, t.empty, t.missing].filter((text) => screen.queryByText(text));
  const noIngredients = { ingredientsJa: '' };
  const cupNoodles = { role: 'full_meal', style: 'noodle', hasVegetables: false } as const;

  test('is neither asked nor saved when the flow does not want it', async () => {
    await show({ ...noIngredients, kind: cupNoodles });
    expect(screen.queryByText(t.question)).toBeNull();
    expect(save()).not.toHaveProperty('kind');
  });

  test('shows the guess chosen, and saves it as a guess', async () => {
    asksKind = true;
    await show({ ...noIngredients, kind: cupNoodles });
    expect(screen.getByRole('header', { name: 'Món này là gì trong bữa ăn?' })).toBeOnTheScreen();
    for (const name of ['Món trọn bữa (cơm hộp, bánh mì kẹp, mì ly)', 'Mì, bún, phở', 'Không có rau']) {
      expect(radio(name)).toBeChecked();
    }
    for (const name of ['Cơm, bánh mì, mì', 'Cơm', 'Có rau', t.none]) expect(radio(name)).not.toBeChecked();
    expect(lines()).toEqual([t.guessed]);
    expect(save().kind).toEqual({ ...cupNoodles, by: 'ai' });
  });

  test('saves the choice of the person', async () => {
    asksKind = true;
    await show({ ...noIngredients, kind: cupNoodles });
    answer('Rau, salad');
    expect(radio('Rau, salad')).toBeChecked();
    expect(lines()).toEqual([]);
    expect(screen.queryByRole('radio', { name: 'Mì, bún, phở' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Có rau' })).toBeNull();
    expect(save().kind).toEqual({ role: 'vegetable', style: 'other', hasVegetables: true, by: 'person' });
  });

  test('a tap on what was guessed makes it the choice of the person', async () => {
    asksKind = true;
    await show({ ...noIngredients, kind: cupNoodles });
    answer(t.roles.full_meal);
    expect(radio('Mì, bún, phở')).toBeChecked();
    expect(lines()).toEqual([]);
    expect(save().kind).toEqual({ ...cupNoodles, by: 'person' });
  });

  test('can be skipped', async () => {
    asksKind = true;
    await show({ ...noIngredients, kind: null });
    expect(lines()).toEqual([t.empty]);
    for (const name of [...Object.values(t.roles), t.none]) expect(radio(name)).not.toBeChecked();
    expect(matches()).toBeEnabled();
    expect(save().kind).toBeNull();
  });

  test('a half answered question is saved as empty', async () => {
    asksKind = true;
    await show({ ...noIngredients, kind: null });
    answer('Canh, súp');
    expect(lines()).toEqual([t.missing]);
    expect(screen.getByText('Có rau không?')).toBeOnTheScreen();
    expect(screen.queryByText('Loại nào?')).toBeNull();
    expect(matches()).toBeEnabled();
    expect(save().kind).toBeNull();
  });

  test('asks which staple, and forgets it with another role', async () => {
    asksKind = true;
    await show({ ...noIngredients, kind: null });
    answer('Cơm, bánh mì, mì');
    expect(screen.getByText('Loại nào?')).toBeOnTheScreen();
    expect(screen.queryByText('Có rau không?')).toBeNull();
    answer('Cơm');
    expect(lines()).toEqual([]);
    answer(t.roles.full_meal);
    expect(radio('Cơm')).not.toBeChecked();
    answer('Bánh mì');
    expect(lines()).toEqual([t.missing]);
    answer('Có rau');
    expect(lines()).toEqual([]);
    expect(save().kind).toEqual({ role: 'full_meal', style: 'bread', hasVegetables: true, by: 'person' });
  });

  test('takes no answer while it is disabled', () => {
    const change = jest.fn();
    render(<KindQuestion disabled kind={{ ...noKind, role: 'full_meal', by: 'person' }} change={change} />);
    for (const one of screen.getAllByRole('radio')) {
      expect(one).toBeDisabled();
      fireEvent.press(one);
    }
    expect(change).not.toHaveBeenCalled();
  });

  test('"something else" is an answer of its own', async () => {
    asksKind = true;
    await show({ ...noIngredients, kind: cupNoodles });
    answer('Món khác, đừng gợi ý');
    expect(radio(t.none)).toBeChecked();
    expect(radio(t.roles.full_meal)).not.toBeChecked();
    expect(screen.queryByText(t.style)).toBeNull();
    expect(screen.queryByText(t.vegetables)).toBeNull();
    expect(lines()).toEqual([]);
    expect(save().kind).toEqual({ role: 'none', style: 'other', hasVegetables: false, by: 'person' });
  });
});
