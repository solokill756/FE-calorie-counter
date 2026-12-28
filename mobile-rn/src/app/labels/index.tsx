import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { meals } from '../../features/diary/api';
import { mealForTime } from '../../features/diary/meal-for-time';
import { LabelFlow } from '../../features/labels/flow';
import { localDateKey, parseLocalDate } from '../../lib/local-date';

export default function ScanLabel() {
  const { date: asked, meal } = useLocalSearchParams<{ date?: string; meal?: string }>();
  // Fixed when the screen opens, so midnight does not move what is being added.
  const [date] = useState(() => (asked && parseLocalDate(asked) ? asked : localDateKey(new Date())));
  const [initialMeal] = useState(() => meals.find((value) => value === meal) ?? mealForTime(new Date()));
  return <LabelFlow date={date} initialMeal={initialMeal} onLogged={() => {
    // Opened from a link there is nothing to go back to.
    if (router.canGoBack()) router.back(); else router.replace('/');
  }} />;
}
