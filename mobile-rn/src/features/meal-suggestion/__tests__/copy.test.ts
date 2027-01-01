import { itemName, suggestionCopy, totalsText } from '../copy';
import type { SuggestedItem } from '../types';

test.each([
  ['vi', 'Khoảng 485 kcal · đạm 29 g · muối 2,0 g'],
  ['ja', '約485 kcal · たんぱく質 29 g · 食塩相当量 2.0 g'],
  ['en', 'About 485 kcal · protein 29 g · salt 2.0 g'],
] as const)('writes the figures in %s, without the one that is not known', (language, text) => {
  expect(totalsText(language, { calories: 485, proteinG: 29, saltG: 2, saturatedFatG: null })).toBe(text);
});

test('shows saturated fat when it is known, and never a missing salt as 0', () => {
  expect(totalsText('vi', { calories: 574, proteinG: 19, saltG: 2.6, saturatedFatG: 3.1 }))
    .toBe('Khoảng 574 kcal · đạm 19 g · muối 2,6 g · béo bão hoà 3,1 g');
  expect(totalsText('vi', { calories: 574, proteinG: 19, saltG: null as never, saturatedFatG: null }))
    .toBe('Khoảng 574 kcal · đạm 19 g');
});

test('names an item in the language, with the servings when there are two', () => {
  const item: SuggestedItem = {
    code: 'SHOP:onigiri', foodId: 1, name: 'Cơm nắm cá hồi', nameJa: '鮭おにぎり', portion: '1', servings: 1, scanned: false,
  };
  expect(itemName('vi', item)).toBe('Cơm nắm cá hồi');
  expect(itemName('en', item)).toBe('Cơm nắm cá hồi');
  expect(itemName('ja', item)).toBe('鮭おにぎり');
  expect(itemName('ja', { ...item, servings: 2 })).toBe('2 × 鮭おにぎり');
});

test('has every text in every language', () => {
  const keys = (value: object): string[] => Object.entries(value).flatMap(([key, item]) =>
    typeof item === 'object' ? keys(item).map((inner) => `${key}.${inner}`) : item === '' ? [] : [key]);
  expect(keys(suggestionCopy.ja)).toEqual(keys(suggestionCopy.vi));
  expect(keys(suggestionCopy.en)).toEqual(keys(suggestionCopy.vi));
});

test('names the meal that was saved', () => {
  expect(suggestionCopy.vi.saved('lunch')).toBe('Đã ghi bữa trưa vào nhật ký.');
  expect(suggestionCopy.ja.saved('lunch')).toBe('昼食を記録しました。');
  expect(suggestionCopy.en.saved('lunch')).toBe('Lunch is in your diary.');
});

test('puts the numbers of a position in the order of the language', () => {
  expect(suggestionCopy.vi.position(2, 10)).toBe('Bữa 2 trên 10');
  expect(suggestionCopy.ja.position(2, 10)).toBe('10件中2件目');
  expect(suggestionCopy.en.position(2, 10)).toBe('Meal 2 of 10');
});

test('never says that a meal is safe', () => {
  const sentences = (value: unknown): string[] => {
    if (typeof value === 'string') return [value];
    if (typeof value === 'function') {
      return [String(value.length === 2 ? value(2, 10) : value('lunch'))];
    }
    return Object.values(value as object).flatMap(sentences);
  };
  const texts = sentences(suggestionCopy);
  expect(texts.length).toBeGreaterThan(60);
  expect(texts.join(' ')).not.toMatch(/an toàn|安全|安心|\bsafe/i);
});
