import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../account/session';
import { createDiaryApi, entriesForMeal, meals, refreshDiaryViews } from './api';
import { confirmSave } from './confirm-save';

export function useRemoveEntry() {
  const { api } = useSession();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, day }: { id: number; day: string }) => confirmSave({
      client, api, day,
      save: () => createDiaryApi(api).removeEntry(id),
      arrived: (diary) => !meals.some((meal) => entriesForMeal(diary, meal).some((entry) => entry.id === id)),
    }),
    onSettled: (_data, _error, { day }) => refreshDiaryViews(client, day),
  });
}
