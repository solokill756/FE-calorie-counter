import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../account/session';
import { createDiaryApi, refreshDiaryViews } from './api';

/** Deletes an entry. The day is read again after an error too: the reply may have been lost after the deletion. */
export function useRemoveEntry() {
  const { api } = useSession();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: number; day: string }) => createDiaryApi(api).removeEntry(id),
    onSettled: (_data, _error, { day }) => refreshDiaryViews(client, day),
  });
}
