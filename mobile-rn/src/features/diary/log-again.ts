import { randomUUID } from 'expo-crypto';
import type { ApiClient } from '../../lib/api-client';
import type { UserProfile } from '../account/api';
import { confirmNutritionLog } from '../food/warning-dialog';
import { projectedWarnings } from '../food/warnings';
import { createDiaryApi, entriesForMeal, entryKey, type Diary, type Meal, type RecentEntry } from './api';
import { confirmSave, isRefusal } from './confirm-save';
import { requestKey, runningRequests, sentRequests, type Outcome, type SentRequest } from './request-ids';

type Again = { api: ApiClient; profile?: UserProfile | null; day: string; meal: Meal; item: RecentEntry };

/** Logs a food again with the amount of the last time. While that is running, another call for it gets the same outcome. */
export function logAgain(again: Again): Promise<Outcome> {
  const key = requestKey(again.profile?.id, again.day, again.meal, again.item.key);
  const running = runningRequests.get(key);
  if (running) return running;
  const started = run(key, again).finally(() => {
    // After a change of account there may be another one.
    if (runningRequests.get(key) === started) runningRequests.delete(key);
  });
  runningRequests.set(key, started);
  return started;
}

async function run(key: string, { api, profile, day, meal, item }: Again): Promise<Outcome> {
  const service = createDiaryApi(api);
  const count = (diary: Diary) => entriesForMeal(diary, meal).filter((entry) => entryKey(entry) === item.key).length;
  const arrived = (diary: Diary, before?: number) => {
    const found = count(diary);
    // Without a number from before, only an empty meal tells.
    return before === undefined ? (found ? undefined : false) : found > before;
  };

  const diary = await service.getDiary(day).catch(() => undefined);
  const earlier = sentRequests.get(key);
  if (earlier && diary && arrived(diary, earlier.before)) {
    sentRequests.delete(key);
    return 'there';
  }
  const request: SentRequest = earlier ?? { id: randomUUID(), before: diary && count(diary) };
  if (diary && !request.agreed) {
    if (!(await confirmNutritionLog(async () => diary, item.nutrients, profile))) return 'cancelled';
    request.agreed = projectedWarnings(diary, item.nutrients, profile).length > 0;
  }
  sentRequests.set(key, request);
  let ids: number[] | undefined;
  try {
    await confirmSave({
      api, day,
      save: async () => { ids = (await service.copyEntries({ ids: [item.id], date: day, meal, requestId: request.id }))?.ids; },
      arrived: (after) => arrived(after, request.before),
    });
  } catch (error) {
    // A refused first try cannot arrive any more. Before a refused repeat, the first one may have.
    if (!earlier && isRefusal(error)) sentRequests.delete(key);
    throw error;
  }
  sentRequests.delete(key);
  // To a repeat the server gives the ids of the first try.
  const wasThere = earlier && diary && entriesForMeal(diary, meal).some(({ id }) => ids?.includes(id));
  return wasThere ? 'there' : 'added';
}
