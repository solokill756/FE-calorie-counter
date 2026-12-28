import type { Meal } from './api';

/**
 * A request to copy entries that is not known to have arrived. It keeps its id, so trying again is not a second copy.
 * `before`: how often the food was in the meal at the first try. `agreed`: the person was asked about a limit and went on.
 */
export type SentRequest = { id: string; before?: number; agreed?: boolean };

/** `there`: nothing was added, because an earlier try had arrived. `cancelled`: the person did not want to go over a limit. */
export type Outcome = 'added' | 'there' | 'cancelled';

// Both by `requestKey` and outside the screens, because one can be closed and opened again while a request is on its way.
export const sentRequests = new Map<string, SentRequest>();
export const runningRequests = new Map<string, Promise<Outcome>>();

/** For the next person: `SessionProvider` calls it when someone signs in or out. */
export function forgetRequests() {
  sentRequests.clear();
  runningRequests.clear();
}

/** Another meal, day or food is another request. */
export function requestKey(account: number | undefined, day: string, meal: Meal, what: string) {
  return JSON.stringify([account, day, meal, what]);
}
