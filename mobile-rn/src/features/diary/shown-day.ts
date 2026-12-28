import { useEffect, useSyncExternalStore } from 'react';
import { localDateKey } from '../../lib/local-date';
import { useTodayKey } from '../../lib/use-today';

// Outside the screen, because the add button of the tab bar saves to the day on screen too.
let picked: string | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Shows another day on "Today". Without a day it follows today again. */
export function showDay(day?: string) {
  picked = day;
  listeners.forEach((listener) => listener());
}

export function shownDay() {
  return picked ?? localDateKey(new Date());
}

/** The day on "Today": today, moving on at midnight, until another day is picked. For that screen only. */
export function useShownDay() {
  const today = useTodayKey();
  const date = useSyncExternalStore(subscribe, () => picked) ?? today;
  const isToday = date === today;
  useEffect(() => { if (isToday) showDay(); }, [isToday]);
  // The next person to sign in starts at today.
  useEffect(() => () => showDay(), []);
  return { date, isToday };
}
