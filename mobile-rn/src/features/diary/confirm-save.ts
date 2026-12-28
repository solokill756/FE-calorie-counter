import { ApiError, type ApiClient } from '../../lib/api-client';
import { within } from '../../lib/time-limit';
import { createDiaryApi, entriesForMeal, type Diary, type LoggedFood, type Meal } from './api';

export const READ_TIMEOUT_MS = 10_000;
// Usually sent by a gateway: the server behind it may have made the change.
const GATEWAY_ERRORS = [502, 503, 504];

/** No answer came, and the day could not be read again or does not tell: nobody knows whether the change was made. */
export class UnknownOutcomeError extends Error {
  constructor() {
    super('Not sure whether it was saved. Please check.');
    this.name = 'UnknownOutcomeError';
  }
}

/** The day as the server has it, outside the query cache, where another save or another account could change what comes back. */
export function readDay(api: ApiClient, day: string): Promise<Diary> {
  return within(READ_TIMEOUT_MS, (signal) => createDiaryApi(api).getDiary(day, signal))
    .catch(() => { throw new UnknownOutcomeError(); });
}

/** Whether the server itself answered with an error, so that nothing was changed. */
export function isRefusal(error: unknown) {
  return error instanceof ApiError && !GATEWAY_ERRORS.includes(error.status);
}

/** The server knows the request id from something else and did nothing. */
export function isReusedId(error: unknown) {
  return error instanceof ApiError && error.key === 'common.errors.requestIdReused';
}

/**
 * Whether the next try is a new request. A refused first try cannot arrive any more. Before a refused `repeat`, the first
 * one may have, so that keeps its id.
 */
export function mayTakeNewId(error: unknown, repeat: boolean) {
  return isReusedId(error) || (!repeat && isRefusal(error));
}

/**
 * Runs `save`, a change to `day`, and decides once whether it arrived. For use inside a `mutationFn`.
 * An answer of the server is final. When the reply was lost, the day is read again: with the change in it
 * (`arrived`) this returns as after a normal save, without it the original error is thrown. `undefined` means the day does not tell.
 */
export async function confirmSave({ api, day, save, arrived }: {
  api: ApiClient; day: string; save(): Promise<unknown>; arrived(diary: Diary): boolean | undefined;
}): Promise<void> {
  try {
    await save();
  } catch (error) {
    if (isRefusal(error)) throw error;
    const outcome = arrived(await readDay(api, day));
    if (outcome === undefined) throw new UnknownOutcomeError();
    if (!outcome) throw error;
  }
}

/** For `arrived` of an entry that was added: whether the meal has more entries that match than `before`. */
export function entryCounter(meal: Meal, matches: (entry: LoggedFood) => boolean) {
  const count = (diary: Diary) => entriesForMeal(diary, meal).filter(matches).length;
  const arrived = (diary: Diary, before?: number) => {
    const found = count(diary);
    // Without a number from before, only an empty meal tells.
    return before === undefined ? (found ? undefined : false) : found > before;
  };
  return { count, arrived };
}

/** For `onSettled`: waits for the refresh, but not after an unknown outcome, when the server may not answer that either. */
export async function refreshAfterSave(error: unknown, refresh: Promise<unknown>): Promise<void> {
  if (!(error instanceof UnknownOutcomeError)) await refresh;
}
