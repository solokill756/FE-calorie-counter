import { defaultPortion, loggedAmount, portionKinds, servingsFor } from '../portions';
import type { PortionInfo } from '../types';

const whole: PortionInfo = {
  servingSize: 1, servingUnit: 'package', servingsPerPackage: 1, amountPerServing: null, amountUnit: null,
};
const slice: PortionInfo = { ...whole, servingUnit: 'serving', servingsPerPackage: null };
const grams: PortionInfo = {
  servingSize: 100, servingUnit: 'g', servingsPerPackage: 2.5, amountPerServing: 100, amountUnit: 'g',
};
const loose: PortionInfo = { ...grams, servingsPerPackage: null };

test('offers the package of unknown weight by parts or servings', () => {
  expect(portionKinds(whole)).toEqual(['package', 'half', 'servings']);
  expect(defaultPortion(whole).kind).toBe('package');
});

test('offers only servings for a slice of an unknown number', () => {
  expect(portionKinds(slice)).toEqual(['servings']);
  expect(defaultPortion(slice)).toEqual({ kind: 'servings', value: '1' });
});

test('takes the whole of a 250 g package given per 100 g', () => {
  expect(portionKinds(grams)).toEqual(['package', 'half', 'amount']);
  const portion = defaultPortion(grams);
  expect(portion.kind).toBe('package');
  expect(servingsFor(grams, portion)).toBe(2.5);
  expect(loggedAmount(grams, 2.5)).toEqual({ quantity: 1, servingSize: 250 });
});

test('asks for grams when the package is unknown', () => {
  expect(portionKinds(loose)).toEqual(['amount']);
  expect(defaultPortion(loose)).toEqual({ kind: 'amount', value: '100' });
  expect(servingsFor(loose, { kind: 'amount', value: '150' })).toBe(1.5);
  expect(loggedAmount(loose, servingsFor(loose, { kind: 'amount', value: '5,5' })!).servingSize).toBe(5.5);
});

test.each(['0', '', 'abc'])('takes "%s" as no amount', (value) => {
  expect(servingsFor(loose, { kind: 'amount', value })).toBeNull();
});

test('works out the part of a package from its weight', () => {
  const info: PortionInfo = { ...whole, amountPerServing: 110, amountUnit: 'g' };
  expect(servingsFor(info, { kind: 'amount', value: '55' })).toBe(0.5);
});

test('a little of a large package is not rounded to a quarter more', () => {
  const large = { servingSize: 1, servingUnit: 'package', servingsPerPackage: 1, amountPerServing: 500, amountUnit: 'g' } as const;
  const servings = servingsFor(large, { kind: 'amount', value: '8' })!;
  expect(loggedAmount(large, servings)).toEqual({ quantity: 0.016, servingSize: 1 });
  // The diary would keep it as 0.
  expect(servingsFor(large, { kind: 'amount', value: '2' })).toBeNull();
});
