import {
  displayName, draftFrom, draftFromView, draftInput, energyMismatch, keepCorrections, typedValue, type LabelDraft,
} from '../draft';
import { noKind, type DraftKind } from '../kind';
import type { LabelReading, LabelView } from '../types';

const reading: LabelReading = {
  nameJa: 'おにぎり', nameVi: 'Cơm nắm', nameEn: 'Rice ball', brand: 'A',
  basis: { kind: 'package', servingAmount: 50, servingsPerPackage: null, packageAmount: 110, amountUnit: 'g' },
  nutrients: {
    calories: 180, proteinG: 5, fatG: 2, carbsG: 35, saltG: 1.1, sugarsG: 3, fiberG: null, saturatedFatG: null,
  },
  estimated: false, ingredientsJa: 'ご飯', ingredientsVi: '', ingredientsEn: '', allergens: [], ingredientsComplete: true,
};
const inputKeys = [
  'allergens', 'barcode', 'basis', 'brand', 'estimated', 'ingredientsComplete', 'ingredientsConfirmed', 'ingredientsEn',
  'ingredientsJa', 'ingredientsVi', 'nameEn', 'nameJa', 'nameVi', 'nutrients', 'source',
];
const draft = () => draftFrom(reading, 'vi', null);
const typed = (fields: Partial<LabelDraft['fields']>): LabelDraft => ({ ...draft(), fields: { ...draft().fields, ...fields } });

test.each([['1,1', 1.1], ['１．１', 1.1], ['0', 0], ['', null], ['abc', undefined], ['-1', undefined]])(
  'reads "%s"', (text, value) => expect(typedValue(text)).toBe(value));

test.each(['abc', '-1'])('saves nothing with "%s" in a field', (saltG) => {
  expect(draftInput(typed({ saltG }), 'vi')).toBeNull();
});

test('takes no energy as a value, but needs one and a name', () => {
  expect(draftInput(typed({ calories: '0' }), 'vi')?.nutrients.calories).toBe(0);
  expect(draftInput(typed({ calories: '' }), 'vi')).toBeNull();
  expect(draftInput({ ...draft(), name: '  ' }, 'vi')).toBeNull();
});

test('starts a typed label as manual, with the question not answered', () => {
  const empty = draftFrom(null, 'vi', null);
  expect(empty.source).toBe('manual');
  const input = draftInput({ ...empty, name: 'Phở', fields: { ...empty.fields, calories: '400' } }, 'vi');
  expect(input).toMatchObject({ source: 'manual', ingredientsConfirmed: false, nameVi: 'Phở' });
});

test('changes the name of the chosen language only', () => {
  expect(draftInput({ ...draft(), name: 'Cơm cá' }, 'vi'))
    .toMatchObject({ nameVi: 'Cơm cá', nameJa: 'おにぎり', nameEn: 'Rice ball' });
});

test('does not store a name shown in place of a missing one', () => {
  const shown = draftFrom({ ...reading, nameVi: '' }, 'vi', null);
  expect(shown.name).toBe('おにぎり');
  expect(draftInput(shown, 'vi')?.nameVi).toBe('');
});

test('keeps what was read and leaves unread values unknown', () => {
  expect(draftInput(draft(), 'vi')?.nutrients).toMatchObject({ sugarsG: 3, fiberG: null, saturatedFatG: null });
});

test('drops the serving amount of a package', () => {
  expect(draftInput(draft(), 'vi')?.basis).toEqual({
    kind: 'package', servingAmount: null, servingsPerPackage: null, packageAmount: 110, amountUnit: 'g',
  });
});

const view: LabelView = {
  ...reading, ingredientsConfirmed: true, barcode: '4901234567894', source: 'ai', kind: null, foodId: 1,
  scannedAt: '2026-12-28T00:00:00Z', owned: true, allergyChecks: [],
  portion: { servingSize: 1, servingUnit: 'package', servingsPerPackage: 1, amountPerServing: 110, amountUnit: 'g' },
};

test('gives nothing but what is saved, also from a stored label', () => {
  expect(Object.keys(draftInput(draft(), 'vi')!).sort()).toEqual(inputKeys);
  const input = draftInput(draftFromView(view, 'vi'), 'vi')!;
  expect(Object.keys(input).sort()).toEqual(inputKeys);
  expect(input).toMatchObject({ ingredientsConfirmed: true, barcode: '4901234567894' });
});

test.each([
  ['180', '5', '2', '35', false],
  ['180', '5', '2', '80', true],
  ['0', '0', '0', '1', false],
  ['180', '', '2', '80', false],
])('compares %s kcal with %s/%s/%s', (calories, proteinG, fatG, carbsG, mismatch) => {
  expect(energyMismatch(typed({ calories, proteinG, fatG, carbsG }))).toBe(mismatch);
});

test('names it in the chosen language, then Japanese, Vietnamese and English', () => {
  const names = { nameJa: 'ja', nameVi: 'vi', nameEn: 'en' };
  expect(displayName(names, 'en')).toBe('en');
  expect(displayName({ ...names, nameEn: ' ' }, 'en')).toBe('ja');
  expect(displayName({ ...names, nameEn: '', nameJa: '' }, 'en')).toBe('vi');
  expect(displayName({ ...names, nameVi: '', nameJa: '' }, 'vi')).toBe('en');
});

const rice = { role: 'starch', style: 'rice', hasVegetables: false } as const;

test('gives the kind only when it is asked for', () => {
  const guessed = draftFrom({ ...reading, kind: rice }, 'vi', null);
  expect(draftInput(guessed, 'vi')).not.toHaveProperty('kind');
  expect(draftInput(guessed, 'vi', true)).toHaveProperty('kind', { ...rice, by: 'ai' });
});

test.each([undefined, null])('a reading or a stored label with the kind %s has none', (kind) => {
  expect(draftFrom({ ...reading, kind }, 'vi', null).kind).toEqual(noKind);
  expect(draftFromView({ ...view, kind }, 'vi').kind).toEqual(noKind);
  expect(draftInput(draftFrom({ ...reading, kind }, 'vi', null), 'vi', true)).toHaveProperty('kind', null);
});

test.each(['none', 'dessert'])('a reading with the role "%s" has no kind', (role) => {
  expect(draftFrom({ ...reading, kind: { ...rice, role: role as 'starch' } }, 'vi', null).kind).toEqual(noKind);
});

test('a stored refusal opens as one, and a stored role that is not known as no answer', () => {
  const refused = { role: 'none', style: 'other', hasVegetables: false, by: 'person' } as const;
  expect(draftInput(draftFromView({ ...view, kind: refused }, 'vi'), 'vi', true)).toHaveProperty('kind', refused);
  expect(draftFromView({ ...view, kind: { ...refused, role: 'dessert' as 'soup' } }, 'vi').kind).toEqual(noKind);
});

test('a typed label starts without a kind', () => expect(draftFrom(null, 'vi', null).kind).toEqual(noKind));

test.each(['ai', 'person'] as const)('a stored kind stays the one of: %s', (by) => {
  expect(draftFromView({ ...view, kind: { ...rice, by } }, 'vi').kind).toEqual({ ...rice, by });
});

test.each<[string, DraftKind, 'old' | 'new']>([
  ['a choice stays', { role: 'soup', style: null, hasVegetables: true, by: 'person' }, 'old'],
  ['a refusal stays', { ...noKind, role: 'none', by: 'person' }, 'old'],
  ['a guess gives way', { role: 'protein', style: 'other', hasVegetables: false, by: 'ai' }, 'new'],
  ['an open question gives way', noKind, 'new'],
])('with a new reading %s', (_name, kind, kept) => {
  const next = draftFrom({ ...reading, kind: rice }, 'vi', null);
  const result = keepCorrections({ ...draft(), kind }, next, 'vi');
  expect(result.kind).toEqual(kept === 'old' ? kind : { ...rice, by: 'ai' });
});

test('a choice also stays when the numbers are read for another amount', () => {
  const kind: DraftKind = { ...noKind, role: 'vegetable', by: 'person' };
  const next = draftFrom({ ...reading, basis: { ...reading.basis, kind: '100g' }, kind: rice }, 'vi', null);
  expect(keepCorrections({ ...draft(), kind }, next, 'vi').kind).toEqual(kind);
});
