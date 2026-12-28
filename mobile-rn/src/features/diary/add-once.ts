import { randomUUID } from 'expo-crypto';
import type { ApiClient } from '../../lib/api-client';
import type { UserProfile } from '../account/api';
import { agreeOnce } from '../food/warning-dialog';
import type { Additions } from '../food/warnings';
import type { LabelLanguage } from '../labels/language';
import { createDiaryApi, entriesForMeal, type LoggedFood, type Meal } from './api';
import { confirmSave, entryCounter, mayTakeNewId } from './confirm-save';
import { requestKey, runningRequests, sentRequests, type Outcome, type SentRequest } from './request-ids';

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

async function run(key: string, { api, profile, language, day, meal, nutrients, matches, send }: Entry): Promise<Outcome> {
  const { count, arrived } = entryCounter(meal, matches);

  const diary = await createDiaryApi(api).getDiary(day).catch(() => undefined);
  const earlier = sentRequests.get(key);
  if (earlier && diary && arrived(diary, earlier.before)) {
    sentRequests.delete(key);
    return 'there';
  }
  const request: SentRequest = earlier ?? { id: randomUUID(), before: diary && count(diary) };
  if (!(await agreeOnce(request, language, diary, nutrients, profile))) return 'cancelled';
  sentRequests.set(key, request);
  let ids: number[] | undefined;
  try {
    await confirmSave({
      api, day,
      save: async () => { ids = await send(request); },
      arrived: (after) => arrived(after, request.before),
    });
  } catch (error) {
    if (mayTakeNewId(error, Boolean(earlier))) sentRequests.delete(key);
    throw error;
  }
  sentRequests.delete(key);
  // To a repeat the server gives the ids of the first try.
  const wasThere = earlier && diary && entriesForMeal(diary, meal).some(({ id }) => ids?.includes(id));
  return wasThere ? 'there' : 'added';
}
