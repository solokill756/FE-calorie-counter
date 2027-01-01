import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/api-client';
import type { UserProfile } from '../account/api';
import { onboardingCopy } from '../account/onboarding-copy';
import { useSession } from '../account/session';
import { isRefusal } from '../diary/confirm-save';
import { useLabelLanguage } from '../labels/language';
import { createProfileApi } from './api';
import { profileCopy, refusalText } from './profile-copy';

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
  const { language } = useLabelLanguage();
  const client = useQueryClient();
  // The old meal may hold what the person can no longer eat, so it goes at once and not when the new one arrives.
  const dropMeal = () => void client.resetQueries({ queryKey: ['meal-suggestion'] });
  const mutation = useMutation({
    mutationKey,
    mutationFn: (change: Change) => send(createProfileApi(api), change),
    onSuccess: (profile) => {
      setProfile(profile);
      onSaved();
      dropMeal();
      // Everything, the advice included, is worked out from the profile.
      void client.invalidateQueries();
    },
    // Without an answer of the server it may have been saved.
    onError: (error) => { if (!isRefusal(error)) dropMeal(); },
  });
  const busy = useIsMutating({ mutationKey }) > 0;
  const { error } = mutation;
  const refused = error instanceof ApiError && [400, 422].includes(error.status);

  return {
    busy,
    saving: mutation.isPending,
    saved: mutation.isSuccess,
    error,
    errorText: error && (refusalText(language, error)
      ?? (refused ? profileCopy[language].rejected : onboardingCopy[language].saveError)),
    reset: mutation.reset,
    save(change: Change) {
      // `busy` reaches the screen a moment late; this stops the second tap of a double tap.
      if (!client.isMutating({ mutationKey })) mutation.mutate(change);
    },
  };
}
