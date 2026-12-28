import * as Notifications from 'expo-notifications';
import { router, useNavigationContainerRef } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useSession } from '../account/session';
import { showDay } from '../diary/shown-day';
import { useLabelLanguage } from '../labels/language';
import { features } from '../../lib/features';
import { syncMealReminders } from './native';
import { useReminder } from './reminder-settings';

export function NotificationRuntime() {
  const { profile } = useSession();
  const active = profile?.isProfileComplete === true;
  const owner = profile?.id;
  const opened = useRef<string>(undefined);
  const { settings, ready } = useReminder();
  const { language, ready: languageReady } = useLabelLanguage();
  const navigation = useNavigationContainerRef();

  useEffect(() => {
    // Offline start: the profile may stay unknown. Off needs no server to remove old schedules.
    if (!ready || !languageReady || (profile === undefined && settings.enabled)) return;
    const sync = () => void syncMealReminders(active, settings).catch(() => undefined);
    sync();
    const state = AppState.addEventListener('change', (value) => { if (value === 'active') sync(); });
    return () => state.remove();
  }, [active, language, languageReady, profile, ready, settings]);

  useEffect(() => {
    if (!active || Platform.OS === 'web') return;

    function open(response: Notifications.NotificationResponse | null) {
      if (!response || opened.current === response.notification.request.identifier) return;
      const { data } = response.notification.request.content;
      if (data?.kind !== 'meal' && data?.kind !== 'recipe' && data?.kind !== 'pantry') return;
      opened.current = response.notification.request.identifier;
      Notifications.clearLastNotificationResponse();
      // With cooking set aside, a recipe or pantry notice left over from before goes home too.
      if (data.kind === 'meal' || !features.cooking) {
        // Close what is stacked over the tabs first; navigating alone would add a second copy of them.
        // Sent straight to the navigation, because the router only does it after the next render.
        if (router.canDismiss()) navigation.dispatch({ type: 'POP_TO_TOP' });
        // A screen that is still there is asking about unsaved changes, so leave it and the screen below it as they are.
        const stacked = navigation.getRootState()?.routes[0].state?.routes.length ?? 1;
        if (stacked <= 1) {
          showDay();
          router.navigate('/');
        }
      } else if (data.ownerId === owner && data.kind === 'recipe') {
        if (typeof data.recipeId === 'number' && Number.isSafeInteger(data.recipeId) && data.recipeId > 0) {
          router.navigate({ pathname: '/recipes/[id]', params: { id: String(data.recipeId) } });
        } else {
          router.navigate('/recipes');
        }
      } else if (data.ownerId === owner) {
        router.navigate('/pantry');
      }
    }

    const responses = Notifications.addNotificationResponseReceivedListener(open);
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => undefined);
    return () => responses.remove();
  }, [active, navigation, owner]);
  return null;
}
