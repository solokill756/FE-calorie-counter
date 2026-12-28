import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { requestReminderPermission, syncMealReminders } from './native';

export type ReminderSettings = { enabled: boolean; hour: number; minute: number };

const key = 'meal-reminder';
const defaults: ReminderSettings = { enabled: false, hour: 20, minute: 0 };

// One store for the whole app: a change on any screen reaches the scheduler.
let state = { settings: defaults, ready: false };
const listeners = new Set<() => void>();
let loading: Promise<void> | undefined;

function publish(settings: ReminderSettings) {
  state = { settings, ready: true };
  listeners.forEach((listener) => listener());
}

function parse(stored: string | null): ReminderSettings {
  const value = JSON.parse(stored ?? 'null') as Partial<ReminderSettings> | null;
  const within = (part: unknown, max: number) => Number.isInteger(part) && Number(part) >= 0 && Number(part) <= max;
  return value && typeof value.enabled === 'boolean' && within(value.hour, 23) && within(value.minute, 59)
    ? { enabled: value.enabled, hour: value.hour!, minute: value.minute! }
    : defaults;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  loading ??= AsyncStorage.getItem(key).then(parse).catch(() => defaults).then((settings) => {
    // A save made while loading is newer than what was stored.
    if (!state.ready) publish(settings);
  });
  return () => { listeners.delete(listener); };
}

async function save(next: ReminderSettings): Promise<'saved' | 'denied'> {
  const granted = !next.enabled || await requestReminderPermission();
  const settings = granted ? next : { ...next, enabled: false };
  await AsyncStorage.setItem(key, JSON.stringify(settings));
  publish(settings);
  return granted ? 'saved' : 'denied';
}

export async function clearReminder(): Promise<void> {
  publish(defaults);
  await AsyncStorage.removeItem(key);
  await syncMealReminders(false, defaults);
}

export function useReminder() {
  const { settings, ready } = useSyncExternalStore(subscribe, () => state);
  return { settings, ready, save };
}
