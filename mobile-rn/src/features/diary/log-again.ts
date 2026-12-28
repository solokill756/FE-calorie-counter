import { addOnce, type Place } from './add-once';
import { createDiaryApi, entryKey, type RecentEntry } from './api';
import type { Outcome } from './request-ids';

/** Logs a food again with the amount of the last time. */
export function logAgain({ item, ...place }: Place & { item: RecentEntry }): Promise<Outcome> {
  const { api, day, meal } = place;
  return addOnce({
    ...place, what: item.key, nutrients: item.nutrients, matches: (entry) => entryKey(entry) === item.key,
    send: async ({ id }) => (await createDiaryApi(api).copyEntries({ ids: [item.id], date: day, meal, requestId: id }))?.ids,
  });
}
