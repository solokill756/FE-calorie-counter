import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Linking } from 'react-native';
import { hasReminderPermission, requestReminderPermission, syncMealReminders } from './native';

export type ReminderSettings = { enabled: boolean; hour: number; minute: number };

const key = 'meal-reminder';
const defaults: ReminderSettings = { enabled: false, hour: 20, minute: 0 };

// One store for the whole app: a change on any screen reaches the scheduler.
let state = { settings: defaults, ready: false, blocked: false };
const listeners = new Set<() => void>();
let loading: Promise<void> | undefined;
let pending: Promise<unknown> = Promise.resolve();
let granted: boolean | undefined;
let refused = false;

// Missing permission matters only once somebody wants reminders.
function publish(settings = state.settings, ready = true) {
  const blocked = granted === false && (settings.enabled || refused);
  if (settings === state.settings && ready === state.ready && blocked === state.blocked) return;
  state = { settings, ready, blocked };
  listeners.forEach((listener) => listener());
}

// Changes run one at a time, so the last one asked for wins.
function queued<T>(change: () => Promise<T>): Promise<T> {
  const result = pending.then(change);
  pending = result.catch(() => undefined);
  return result;
}

function parse(stored: string | null): ReminderSettings {
  const value = JSON.parse(stored ?? 'null') as Partial<ReminderSettings> | null;
  const within = (part: unknown, max: number) => Number.isInteger(part) && Number(part) >= 0 && Number(part) <= max;
  return value && typeof value.enabled === 'boolean' && within(value.hour, 23) && within(value.minute, 59)
    ? { enabled: value.enabled, hour: value.hour!, minute: value.minute! }
    : defaults;
}

function load() {
  loading ??= AsyncStorage.getItem(key).then(parse).catch(() => defaults).then((settings) => {
    // A change made while loading is newer than what was stored.
    if (!state.ready) publish(settings);
  });
  return loading;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void load();
  return () => { listeners.delete(listener); };
}

async function refreshPermission() {
  granted = await hasReminderPermission().catch(() => granted);
  if (granted) refused = false;
  publish(state.settings, state.ready);
}

function save(next: ReminderSettings): Promise<'saved' | 'denied'> {
  return queued(async () => {
    await load();
    const allowed = !next.enabled || await requestReminderPermission();
    // A refusal never turns the reminder on, and keeps one that was already chosen.
    const settings = allowed ? next : { ...next, enabled: state.settings.enabled };
    await AsyncStorage.setItem(key, JSON.stringify(settings));
    refused = !allowed;
    if (next.enabled) granted = allowed;
    publish(settings);
    return allowed ? 'saved' : 'denied';
  });
}

export function clearReminder(): Promise<void> {
  return queued(async () => {
    refused = false;
    publish(defaults);
    // Forget the stored value first, so a failing scheduler cannot leave it behind.
    await AsyncStorage.removeItem(key).catch(() => AsyncStorage.setItem(key, JSON.stringify(defaults)));
    await syncMealReminders(false, defaults);
  });
}

function openSettings() {
  return Linking.openSettings();
}

export function useReminder() {
  const { settings, ready, blocked } = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    void refreshPermission();
    const app = AppState.addEventListener('change', (value) => { if (value === 'active') void refreshPermission(); });
    return () => app.remove();
  }, []);
  return { settings, ready, blocked, save, openSettings };
}
