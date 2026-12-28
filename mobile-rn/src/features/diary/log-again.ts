import { randomUUID } from 'expo-crypto';
import type { ApiClient } from '../../lib/api-client';
import type { UserProfile } from '../account/api';
import { agreeOnce } from '../food/warning-dialog';
import type { LabelLanguage } from '../labels/language';
import { createDiaryApi, entriesForMeal, entryKey, type Meal, type RecentEntry } from './api';
import { confirmSave, entryCounter, isRefusal } from './confirm-save';
import { requestKey, runningRequests, sentRequests, type Outcome, type SentRequest } from './request-ids';

type Again = {
  api: ApiClient; profile?: UserProfile | null; language: LabelLanguage; day: string; meal: Meal; item: RecentEntry;
};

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

async function run(key: string, { api, profile, language, day, meal, item }: Again): Promise<Outcome> {
  const service = createDiaryApi(api);
  const { count, arrived } = entryCounter(meal, (entry) => entryKey(entry) === item.key);

  const diary = await service.getDiary(day).catch(() => undefined);
  const earlier = sentRequests.get(key);
  if (earlier && diary && arrived(diary, earlier.before)) {
    sentRequests.delete(key);
    return 'there';
  }
  const request: SentRequest = earlier ?? { id: randomUUID(), before: diary && count(diary) };
  if (!(await agreeOnce(request, language, diary, item.nutrients, profile))) return 'cancelled';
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
