import type { ReminderSettings } from './reminder-settings';

type ScheduledMeal = { identifier: string; time: number };

export function reconcileMealReminders(now: Date, scheduled: ScheduledMeal[], settings: ReminderSettings) {
  const onDay = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset,
    settings.hour, settings.minute).getTime();
  const first = onDay(0) > now.getTime() ? 0 : 1;
  const wanted = settings.enabled ? Array.from({ length: 6 }, (_, index) => onDay(first + index)) : [];
  const kept = new Set<number>();
  const remove: string[] = [];
  for (const reminder of scheduled) {
    if (!wanted.includes(reminder.time) || kept.has(reminder.time)) {
      remove.push(reminder.identifier);
    } else {
      kept.add(reminder.time);
    }
  }
  return { remove, add: wanted.filter((time) => !kept.has(time)) };
}
