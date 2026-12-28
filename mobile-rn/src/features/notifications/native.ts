import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { currentLanguage } from '../labels/language';
import { profileCopy } from '../profile/profile-copy';
import type { ReminderSettings } from './reminder-settings';
import { reconcileMealReminders } from './reminders';

const channel = 'meal_log_reminders';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
    }),
  });
}
let pending = Promise.resolve();

async function permission(request: boolean) {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channel, {
      name: profileCopy[currentLanguage()].reminder.title, importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const status = await Notifications.getPermissionsAsync();
  if (status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return true;
  return request && status.canAskAgain && (await Notifications.requestPermissionsAsync()).granted;
}

export function requestReminderPermission() {
  return permission(true);
}

export function hasReminderPermission() {
  return permission(false);
}

export function syncMealReminders(signedIn: boolean, settings: ReminderSettings) {
  const result = pending.then(async () => {
    if (Platform.OS === 'web') return;
    const scheduled = (await Notifications.getAllScheduledNotificationsAsync())
      .filter((item) => item.content.data?.kind === 'meal');
    const language = currentLanguage();
    // Cancel before asking about permission, so stale schedules always go.
    const next = reconcileMealReminders(new Date(), scheduled.map((item) => ({
      identifier: item.identifier,
      // One in another language matches no time, so it is replaced.
      time: item.content.data?.language === language ? Number(item.content.data.time) : NaN,
    })), signedIn ? settings : { ...settings, enabled: false });
    await Promise.all(next.remove.map((identifier) => Notifications.cancelScheduledNotificationAsync(identifier)));
    if (!next.add.length || !(await permission(false))) return;
    for (const time of next.add) {
      await Notifications.scheduleNotificationAsync({
        identifier: `meal-${time}`,
        content: { ...profileCopy[language].reminder.notification, data: { kind: 'meal', time, language } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: time, channelId: channel },
      });
    }
  });
  pending = result.catch(() => undefined);
  return result;
}

export async function notifyRecipeStatus({
  ownerId, kind, jobId, title, body, recipeId,
}: {
  ownerId: number; kind: 'recipe' | 'pantry'; jobId: string;
  title: string; body: string; recipeId?: number;
}) {
  if (!(await permission(false))) return;
  await Notifications.scheduleNotificationAsync({
    identifier: `calorie-${kind}-${jobId}`,
    content: { title, body, data: { kind, ownerId, recipeId: recipeId ?? null } },
    trigger: null,
  });
}
