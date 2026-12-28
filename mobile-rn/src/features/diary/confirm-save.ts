import type { QueryClient } from '@tanstack/react-query';
import { ApiError, type ApiClient } from '../../lib/api-client';
import { createDiaryApi, type Diary } from './api';

/** No answer came, and the day could not be read again or does not tell: nobody knows whether the change was made. */
export class UnknownOutcomeError extends Error {
  constructor() {
    super('Not sure whether it was saved. Please check.');
    this.name = 'UnknownOutcomeError';
  }
}

/**
 * Runs `save`, a change to `day`, and decides once whether it arrived. For use inside a `mutationFn`.
 * An answer of the server is final. When the reply was lost, the day is read again: with the change in it
 * (`arrived`) this returns as after a normal save, without it the original error is thrown. `undefined` means the day does not tell.
 */
export async function confirmSave({ client, api, day, save, arrived }: {
  client: QueryClient; api: ApiClient; day: string; save(): Promise<unknown>; arrived(diary: Diary): boolean | undefined;
}): Promise<void> {
  try {
    await save();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const queryKey = ['diary', day];
    let diary: Diary;
    try {
      // A reading that is still on its way may be older than the save.
      await client.cancelQueries({ queryKey, exact: true });
      diary = await client.fetchQuery({ queryKey, queryFn: () => createDiaryApi(api).getDiary(day), staleTime: 0 });
    } catch {
      throw new UnknownOutcomeError();
    }
    const outcome = arrived(diary);
    if (outcome === undefined) throw new UnknownOutcomeError();
    if (!outcome) throw error;
  }
}
