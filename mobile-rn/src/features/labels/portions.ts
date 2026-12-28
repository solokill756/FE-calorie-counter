import { hundredths } from '../diary/api';
import { typedValue } from './draft';
import type { PortionInfo } from './types';

export type PortionKind = 'package' | 'half' | 'servings' | 'amount';
/** `value` counts for `servings` and `amount` only. */
export type Portion = { kind: PortionKind; value: string };

const per100 = ({ servingUnit }: PortionInfo) => servingUnit === 'g' || servingUnit === 'ml';

/** Only what can be worked out from the label. "Servings" of 100 g would mean nothing to anybody. */
export function portionKinds(info: PortionInfo): PortionKind[] {
  return [
    ...(info.servingsPerPackage ? ['package', 'half'] as const : []),
    ...(per100(info) ? [] : ['servings'] as const),
    ...(info.amountPerServing ? ['amount'] as const : []),
  ];
}

/** The whole package when the label tells how much that is, else what its numbers are given for. */
export function defaultPortion(info: PortionInfo): Portion {
  const [kind] = portionKinds(info);
  return { kind, value: startValue(info, kind) };
}

export function startValue(info: PortionInfo, kind: PortionKind) {
  return kind === 'amount' ? String(info.amountPerServing) : '1';
}

/** How many times the numbers of the label, or null when the amount is none. */
export function servingsFor(info: PortionInfo, { kind, value }: Portion): number | null {
  const typed = typedValue(value) ?? 0;
  const servings = {
    package: info.servingsPerPackage ?? 0,
    half: (info.servingsPerPackage ?? 0) / 2,
    servings: typed,
    amount: info.amountPerServing ? typed / info.amountPerServing : 0,
  }[kind];
  const { quantity, servingSize } = loggedAmount(info, servings);
  return hundredths(quantity) > 0 && hundredths(servingSize) > 0 ? servings : null;
}

/**
 * For the diary. The server works out the numbers from what it is sent and then keeps two decimals of the amount, so grams stay
 * grams where that is possible.
 */
export function loggedAmount(info: PortionInfo, servings: number) {
  return per100(info) ? { quantity: 1, servingSize: servings * info.servingSize }
    : { quantity: servings, servingSize: info.servingSize };
}
