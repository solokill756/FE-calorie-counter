import type { Additions } from '../food/warnings';
import { addOnce, type Place } from './add-once';
import type { LoggedFood } from './api';
import type { Outcome, SaveEntry } from './request-ids';

/** Adds a new entry to a meal. `what` is all that the person chose for it. */
export function logNew({ what, save, ...entry }: Place & {
  what: (string | number | object | undefined)[]; nutrients: Additions; matches(entry: LoggedFood): boolean; save: SaveEntry;
}): Promise<Outcome> {
  return addOnce({
    ...entry, what: JSON.stringify(what),
    send: async (request) => {
      // A repeat must be exactly what was sent first, with its time and the nutrients of then.
      request.save ??= save;
      const answer = await request.save(request.id);
      return answer && [answer.id];
    },
  });
}
