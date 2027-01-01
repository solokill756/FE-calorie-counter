import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { MainMeal } from './types';

export type MealSlot = MainMeal | 'night';

/** Which meal is next at this hour. Not `mealForTime`, which files a logged food under other hours. */
export function mealSlotAt(now: Date): MealSlot {
  const hour = now.getHours();
  if (hour < 4 || hour >= 22) return 'night';
  if (hour < 10) return 'breakfast';
  return hour < 15 ? 'lunch' : 'dinner';
}

/** The first of 4, 10, 15 or 22 o'clock after `now`. */
function nextChange(now: Date): Date {
  const hour = [4, 10, 15, 22].find((h) => h > now.getHours());
  // After 22:00 it is 4:00 of the next day.
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + (hour === undefined ? 1 : 0), hour ?? 4);
}

/** The next meal's slot. It changes by the hour and when the app returns to the foreground. */
export function useMealSlot(): MealSlot {
  const [slot, setSlot] = useState(() => mealSlotAt(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      const now = new Date();
      setSlot(mealSlotAt(now));
      clearTimeout(timer);
      // Five seconds late: the server's clock may be a little behind.
      timer = setTimeout(check, nextChange(now).getTime() - now.getTime() + 5_000);
    }
    // At once: the hour may have passed since the first render.
    check();
    // Timers stand still while the phone sleeps.
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, []);

  return slot;
}
