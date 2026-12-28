import type { Meal } from './api';

/**
 * A request to copy entries that is not known to have arrived. It keeps its id, so trying again is not a second copy.
 * `before`: how often the food was in the meal at the first try. `agreed`: the person was asked about a limit and went on.
 */
export type SentRequest = { id: string; before?: number; agreed?: boolean };

/** Outside the screens, because a reply can be lost just before one is closed. `useSession` empties it for the next person. */
export const sentRequests = new Map<string, SentRequest>();

/** Another meal, day or food is another request. */
export function requestKey(account: number | undefined, day: string, meal: Meal, what: string) {
  return JSON.stringify([account, day, meal, what]);
}
