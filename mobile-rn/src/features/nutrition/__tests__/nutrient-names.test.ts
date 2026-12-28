import { nutrientFields } from '../fields';
import { nutrientNames, nutrientUnit } from '../nutrient-names';

test.each(['vi', 'ja', 'en'] as const)('names every nutrient once in %s', (language) => {
  const names = nutrientFields.map(([key]) => nutrientNames[language][key]);
  expect(names.every((name) => Boolean(name))).toBe(true);
  expect(new Set(names).size).toBe(nutrientFields.length);
});

test('uses the words of the diary, with salt for sodium', () => {
  expect(nutrientNames.vi).toMatchObject({ proteinG: 'Đạm', totalFatG: 'Béo', totalCarbohydratesG: 'Bột đường', sodiumMg: 'Muối' });
  expect(nutrientNames.ja).toMatchObject({ proteinG: 'たんぱく質', sodiumMg: '食塩相当量', folateDfeUg: '葉酸' });
  expect(nutrientNames.en).toMatchObject({ calories: 'Energy', sodiumMg: 'Salt' });
});

test('gives salt in grams, and micrograms as each language writes them', () => {
  expect(nutrientUnit('vi', 'sodiumMg')).toBe('g');
  expect(nutrientUnit('en', 'calories')).toBe('kcal');
  expect(nutrientUnit('en', 'vitaminAUg')).toBe('mcg');
  expect(nutrientUnit('ja', 'vitaminAUg')).toBe('μg');
});
