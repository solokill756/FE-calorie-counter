import { saltG, sodiumMgFromSalt } from '../salt';

it.each([[2047, 5.2], [0, 0], [2362, 6], [2953, 7.5]])('shows %d mg of sodium as %d g of salt', (sodium, salt) => {
  expect(saltG(sodium)).toBe(salt);
});

it('turns the salt on a label into sodium', () => {
  expect(sodiumMgFromSalt(1.1)).toBe(433);
  expect(sodiumMgFromSalt(0)).toBe(0);
});
