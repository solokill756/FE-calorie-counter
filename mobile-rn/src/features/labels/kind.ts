import type { QueryClient } from '@tanstack/react-query';
import type { MealSuggestionResponse } from '../meal-suggestion/types';
import type { SavedKind, ShopItemRole, ShopItemStyle } from './types';

/** What a food is in a meal, as far as it is answered. It is only used to suggest meals. */
export type DraftKind = {
  /** `null`: not answered. `none`: the person does not want it suggested. */
  role: SavedKind['role'] | null;
  style: ShopItemStyle | null;
  hasVegetables: boolean | null;
  by: 'ai' | 'person';
};

export const noKind: DraftKind = { role: null, style: null, hasVegetables: null, by: 'ai' };

export const roles: readonly ShopItemRole[] = ['starch', 'protein', 'vegetable', 'fruit_dairy', 'soup', 'full_meal'];

/** From what the server gives. A role that this app does not know is no answer, and only the person can refuse a food. */
export function draftKind(kind: SavedKind | null | undefined): DraftKind {
  const isAnswer = kind && (kind.role === 'none' ? kind.by === 'person' : roles.includes(kind.role));
  return isAnswer ? kind : noKind;
}

/** Only a food with a staple in it is asked which one. */
export const asksStyle = ({ role }: DraftKind) => role === 'starch' || role === 'full_meal';
/** Only a dish that may or may not have them is asked about vegetables. */
export const asksVegetables = ({ role }: DraftKind) => role === 'soup' || role === 'full_meal';

/** What to save, by the rules of the server, or null while an answer is missing. */
export function savedKind(kind: DraftKind): SavedKind | null {
  const { role, by } = kind;
  const style = asksStyle(kind) ? kind.style : 'other';
  const hasVegetables = asksVegetables(kind) ? kind.hasVegetables : role === 'vegetable';
  return role === null || style === null || hasVegetables === null ? null : { role, style, hasVegetables, by };
}

/**
 * Whether this person gets suggestions, from what was read before; it asks no server. Without them a kind is neither asked
 * for nor sent. Only the one read last counts: a profile that was changed can end them.
 * A server that does not know the kind refuses the whole label, so one that does is released before this app.
 */
export function suggestionsOn(client: QueryClient): boolean {
  const [last] = client.getQueryCache().findAll({ queryKey: ['meal-suggestion'] }).map(({ state }) => state)
    .filter(({ data }) => data !== undefined).sort((a, b) => b.dataUpdatedAt - a.dataUpdatedAt);
  const answer = last?.data as MealSuggestionResponse | undefined;
  return answer?.state === 'meal' || answer?.state === 'none' || answer?.state === 'done_today';
}
