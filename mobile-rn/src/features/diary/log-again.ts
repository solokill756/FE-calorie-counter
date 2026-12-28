import { randomUUID } from 'expo-crypto';
import type { ApiClient } from '../../lib/api-client';
import type { UserProfile } from '../account/api';
import { confirmNutritionLog } from '../food/warning-dialog';
import { projectedWarnings } from '../food/warnings';
import { createDiaryApi, entriesForMeal, entryKey, type Diary, type Meal, type RecentEntry } from './api';
import { confirmSave } from './confirm-save';
import { requestKey, sentRequests, type SentRequest } from './request-ids';

/** Logs a food again with the amount of the last time. False when the person did not want to go over a limit. */
export async function logAgain({ api, profile, day, meal, item }: {
  api: ApiClient; profile?: UserProfile | null; day: string; meal: Meal; item: RecentEntry;
}): Promise<boolean> {
  const service = createDiaryApi(api);
  const key = requestKey(profile?.id, day, meal, item.key);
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
    return true;
  }
  const request: SentRequest = earlier ?? { id: randomUUID(), before: diary && count(diary) };
  if (diary && !request.agreed) {
    if (!(await confirmNutritionLog(async () => diary, item.nutrients, profile))) return false;
    request.agreed = projectedWarnings(diary, item.nutrients, profile).length > 0;
  }
  sentRequests.set(key, request);
  await confirmSave({
    api, day,
    save: () => service.copyEntries({ ids: [item.id], date: day, meal, requestId: request.id }),
    arrived: (after) => arrived(after, request.before),
  });
  sentRequests.delete(key);
  return true;
}
