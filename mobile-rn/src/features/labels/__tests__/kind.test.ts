import { QueryClient } from '@tanstack/react-query';
import { labelCopy } from '../copy';
import { draftKind, noKind, savedKind, suggestionsOn, type DraftKind } from '../kind';
import type { SavedKind } from '../types';

const kind = (change: Partial<DraftKind>): DraftKind => ({ ...noKind, by: 'person', ...change });

test.each<[Partial<DraftKind>, object]>([
  [{ role: 'starch', style: 'rice' }, { role: 'starch', style: 'rice', hasVegetables: false }],
  [{ role: 'starch', style: 'bread', hasVegetables: true }, { role: 'starch', style: 'bread', hasVegetables: false }],
  [{ role: 'protein' }, { role: 'protein', style: 'other', hasVegetables: false }],
  [{ role: 'fruit_dairy' }, { role: 'fruit_dairy', style: 'other', hasVegetables: false }],
  [{ role: 'vegetable' }, { role: 'vegetable', style: 'other', hasVegetables: true }],
  [{ role: 'soup', hasVegetables: true }, { role: 'soup', style: 'other', hasVegetables: true }],
  [{ role: 'soup', hasVegetables: false }, { role: 'soup', style: 'other', hasVegetables: false }],
  [{ role: 'full_meal', style: 'noodle', hasVegetables: false }, { role: 'full_meal', style: 'noodle', hasVegetables: false }],
])('saves %j', (change, saved) => {
  expect(savedKind(kind(change))).toEqual({ ...saved, by: 'person' });
  expect(savedKind(kind({ ...change, by: 'ai' }))).toEqual({ ...saved, by: 'ai' });
});

test('saves a refusal as an answer of its own', () => {
  expect(savedKind(kind({ role: 'none' }))).toEqual({ role: 'none', style: 'other', hasVegetables: false, by: 'person' });
});

test.each<SavedKind>([
  { role: 'soup', style: 'other', hasVegetables: true, by: 'ai' },
  { role: 'starch', style: 'rice', hasVegetables: false, by: 'person' },
  { role: 'none', style: 'other', hasVegetables: false, by: 'person' },
])('opens the stored %j as it is', (stored) => {
  expect(draftKind(stored)).toEqual(stored);
  expect(savedKind(draftKind(stored))).toEqual(stored);
});

test.each([
  undefined, null, { role: 'dessert', style: 'other', hasVegetables: false, by: 'person' },
  // Only a person refuses a food, and only for themselves: the kind of someone else comes as a guess.
  { role: 'none', style: 'other', hasVegetables: false, by: 'ai' },
])('takes %j from the server as not answered', (stored) => {
  expect(draftKind(stored as SavedKind)).toEqual(noKind);
});

test.each<Partial<DraftKind>>([
  {}, { style: 'rice', hasVegetables: true }, { role: 'starch' }, { role: 'soup' }, { role: 'soup', style: 'rice' },
  { role: 'full_meal', style: 'rice' }, { role: 'full_meal', hasVegetables: true },
])('leaves %j empty', (change) => expect(savedKind(kind(change))).toBeNull());

test.each([
  [{ state: 'meal' }, true], [{ state: 'none', meal: 'lunch' }, true], [{ state: 'done_today' }, true],
  [{ state: 'off' }, false], [{ state: 'ineligible', reason: 'condition' }, false],
])('with the answer %j the suggestions are on: %s', (answer, on) => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  expect(suggestionsOn(client)).toBe(false);
  client.setQueryData(['foods', 1], { state: 'meal' });
  expect(suggestionsOn(client)).toBe(false);
  client.setQueryData(['meal-suggestion', 1, '2026-12-28', 'lunch', 'vi'], answer);
  expect(suggestionsOn(client)).toBe(on);
});

test.each([
  ['meal', 'ineligible', false], ['none', 'off', false], ['ineligible', 'meal', true],
])('the one read last counts: %s, then %s', (older, newer, on) => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const key = (slot: string) => ['meal-suggestion', 1, '2026-12-28', slot, 'vi'];
  // The newer one first, so that the place in the cache does not decide.
  client.setQueryData(key('dinner'), { state: newer }, { updatedAt: 2000 });
  client.setQueryData(key('lunch'), { state: older }, { updatedAt: 1000 });
  // Asked for, and not answered yet.
  client.getQueryCache().build(client, { queryKey: key('breakfast') });
  expect(suggestionsOn(client)).toBe(on);
});

test('a suggestion that is not read yet is not on', () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  client.getQueryCache().build(client, { queryKey: ['meal-suggestion', 1] });
  expect(suggestionsOn(client)).toBe(false);
});

test('has every text of the kind in every language', () => {
  const texts = (value: object, path = ''): [string, string][] => Object.entries(value).flatMap(([key, item]) =>
    (typeof item === 'object' ? texts(item, `${path}${key}.`) : [[path + key, item] as [string, string]]));
  const vi = texts(labelCopy.vi.kind);
  expect(vi).toHaveLength(21);
  for (const { kind: copy } of Object.values(labelCopy)) {
    expect(texts(copy).map(([key]) => key)).toEqual(vi.map(([key]) => key));
    for (const [, text] of texts(copy)) {
      expect(text.trim()).not.toBe('');
      expect(text).not.toMatch(/an toàn|安全|安心|\bsafe/i);
    }
  }
});
