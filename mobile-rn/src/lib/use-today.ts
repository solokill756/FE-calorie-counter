import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { localDateKey } from './local-date';

/** Today's local date key. It changes at midnight and when the app returns to the foreground. */
export function useTodayKey(): string {
  const [today, setToday] = useState(() => localDateKey(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function waitForMidnight() {
      clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(check, midnight.getTime() - now.getTime());
    }
    function check() {
      setToday(localDateKey(new Date()));
      waitForMidnight();
    }
    waitForMidnight();
    // Timers stand still while the phone sleeps.
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, []);

  return today;
}
