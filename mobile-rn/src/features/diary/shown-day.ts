import { useEffect, useSyncExternalStore } from 'react';
import { localDateKey } from '../../lib/local-date';
import { useTodayKey } from '../../lib/use-today';

// Outside the screen, because the add button of the tab bar saves to the day on screen too.
let picked: string | undefined;
/** The day of an unsaved note: the screen does not leave it by itself at midnight. */
let held: string | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function chosenDay() {
  return picked ?? held;
}

/** Shows another day on "Today". Without a day it follows today again. */
export function showDay(day?: string) {
  // An unsaved note goes on holding its day as long as that day stays on screen.
  if (held !== (day ?? localDateKey(new Date()))) held = undefined;
  picked = day;
  listeners.forEach((listener) => listener());
}

export function shownDay() {
  return chosenDay() ?? localDateKey(new Date());
}

/** The day on "Today": today, moving on at midnight, until another day is picked. For that screen only. */
export function useShownDay() {
  const today = useTodayKey();
  const date = useSyncExternalStore(subscribe, chosenDay) ?? today;
  const isToday = date === today;
  useEffect(() => { if (isToday) showDay(); }, [isToday]);
  // The next person to sign in starts at today.
  useEffect(() => () => {
    held = undefined;
    showDay();
  }, []);
  return { date, isToday };
}

/**
 * Keeps today on screen past midnight while something typed there is unsaved. After `useShownDay`.
 * True while the screen stays on an earlier day because of it.
 */
export function useHeldDay(date: string, isToday: boolean, unsaved: boolean) {
  useEffect(() => {
    // Once it is no longer today, the day stays held until the text is saved or another day is picked.
    if (unsaved && !isToday) return;
    held = unsaved ? date : undefined;
    listeners.forEach((listener) => listener());
  }, [date, isToday, unsaved]);
  return useSyncExternalStore(subscribe, () => held) === date && !isToday;
}
