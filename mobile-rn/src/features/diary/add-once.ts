import { randomUUID } from 'expo-crypto';
import type { ApiClient } from '../../lib/api-client';
import type { UserProfile } from '../account/api';
import { agreeOnce } from '../food/warning-dialog';
import type { Additions } from '../food/warnings';
import type { LabelLanguage } from '../labels/language';
import { createDiaryApi, entriesForMeal, type Diary, type LoggedFood, type Meal } from './api';
import { confirmSave, entryCounter, mayTakeNewId, readDay } from './confirm-save';
import { requestKey, runningRequests, sentRequests, type Outcome, type SentRequest } from './request-ids';
import { repeatError } from './send-once';

/** Where an entry goes, and for whom. */
export type Place = { api: ApiClient; profile?: UserProfile | null; language: LabelLanguage; day: string; meal: Meal };

type Entry = Place & {
  /** The food and its amount: another one is another request. */
  what: string;
  nutrients: Additions;
  matches(entry: LoggedFood): boolean;
  /** Gives the ids of the new entries. */
  send(request: SentRequest): Promise<number[] | undefined>;
};

/** Adds an entry to a meal, after asking about the limits of the day. While that is running, another call for it gets the same outcome. */
export function addOnce(entry: Entry): Promise<Outcome> {
  const key = requestKey(entry.profile?.id, entry.day, entry.meal, entry.what);
  const running = runningRequests.get(key);
  if (running) return running;
  const started = run(key, entry).finally(() => {
    // After a change of account there may be another one.
    if (runningRequests.get(key) === started) runningRequests.delete(key);
  });
  runningRequests.set(key, started);
  return started;
}

/**
 * After an unanswered try the same request is sent again. To an id that it knows the server only repeats its first answer,
 * so the day before and after tells what became of the entry: only now stored, there already, or removed since.
 */
async function run(key: string, { api, profile, language, day, meal, nutrients, matches, send }: Entry): Promise<Outcome> {
  const { count, arrived } = entryCounter(meal, matches);

  async function attempt(request: SentRequest, repeat: boolean) {
    sentRequests.set(key, request);
    let ids: number[] | undefined;
    try {
      await confirmSave({
        api, day,
        save: async () => { ids = await send(request); },
        arrived: (after) => arrived(after, request.before),
      });
    } catch (error) {
      if (mayTakeNewId(error, repeat)) sentRequests.delete(key);
      throw repeat ? repeatError(error) : error;
    }
    return ids;
  }

  const earlier = sentRequests.get(key);
  // A first try can do without the day.
  const diary = earlier ? await readDay(api, day) : await createDiaryApi(api).getDiary(day).catch(() => undefined);
  const request: SentRequest = earlier ?? { id: randomUUID(), before: diary && count(diary) };
  // Also when the day seems to have the first try: the same food may have come another way, and then this one is stored too.
  if (!(await agreeOnce(request, language, diary, nutrients, profile))) return 'cancelled';
  const ids = await attempt(request, Boolean(earlier));
  let outcome: Outcome = 'added';
  if (earlier && diary) {
    const has = (shown: Diary) => (ids
      ? entriesForMeal(shown, meal).some(({ id }) => ids.includes(id)) : arrived(shown, earlier.before));
    if (has(diary)) outcome = 'there';
    else {
      const now = await readDay(api, day);
      // Removed or moved since: this one is meant as another.
      if (!has(now)) await attempt({ id: randomUUID(), before: count(now), agreed: request.agreed }, false);
    }
  }
  sentRequests.delete(key);
  return outcome;
}
