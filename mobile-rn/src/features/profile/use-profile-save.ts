import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import type { UserProfile } from '../account/api';
import { useSession } from '../account/session';
import { createProfileApi } from './api';

const mutationKey = ['profile-save'];

/**
 * Saves one part of the profile. Every answer holds the whole profile, so only one part is saved at a time: a slow older
 * answer could otherwise bring back what a newer one changed.
 */
export function useProfileSave<Change>(
  send: (service: ReturnType<typeof createProfileApi>, change: Change) => Promise<UserProfile>,
  onSaved: () => void,
) {
  const { api, setProfile } = useSession();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationKey,
    mutationFn: (change: Change) => send(createProfileApi(api), change),
    onSuccess: (profile) => {
      setProfile(profile);
      onSaved();
      // Everything, the advice included, is worked out from the profile.
      void client.invalidateQueries();
    },
  });
  const busy = useIsMutating({ mutationKey }) > 0;

  return {
    busy,
    saving: mutation.isPending,
    saved: mutation.isSuccess,
    error: mutation.error,
    reset: mutation.reset,
    save(change: Change) {
      // `busy` reaches the screen a moment late; this stops the second tap of a double tap.
      if (!client.isMutating({ mutationKey })) mutation.mutate(change);
    },
  };
}
