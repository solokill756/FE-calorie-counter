import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { localDateKey, parseLocalDate } from './local-date';

/** Today's local date key. It changes at midnight and when the app returns to the foreground. */
export function useTodayKey(): string {
  const [today, setToday] = useState(() => localDateKey(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function waitForEndOf(day: Date) {
      clearTimeout(timer);
      const midnight = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      timer = setTimeout(check, Math.max(0, midnight.getTime() - Date.now()));
    }
    function check() {
      const now = new Date();
      setToday(localDateKey(now));
      waitForEndOf(now);
    }
    // Counted from the day on screen, so a midnight that has already passed is caught at once.
    waitForEndOf(parseLocalDate(today)!);
    // Timers stand still while the phone sleeps.
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [today]);

  return today;
}
