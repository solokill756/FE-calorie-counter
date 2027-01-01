import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useTodayKey } from '../../lib/use-today';
import { useSession } from '../account/session';
import { type LabelLanguage, useLabelLanguage } from '../labels/language';
import { createSuggestionApi } from './api';
import { itemName, suggestionCopy, totalsText } from './copy';
import { type MealSlot, useMealSlot } from './meal-slot';
import type { MealSuggestionResponse, SuggestedMeal } from './types';

export function suggestionKey(
  userId: number | undefined, today: string, slot: MealSlot, language: LabelLanguage,
): readonly unknown[] {
  return ['meal-suggestion', userId, today, slot, language];
}

/** What a screen reader says about the meal that came on screen. */
function spokenMeal(language: LabelLanguage, options: SuggestedMeal[], index: number): string {
  const { items, totals } = options[index];
  const names = items.map((item) => itemName(language, item)).join(language === 'ja' ? '、' : ', ');
  return `${suggestionCopy[language].position(index + 1, options.length)}: ${names}. ${totalsText(language, totals)}`;
}

/** The next meal. `view` is the answer of the server, `shown` the meal on screen. */
export function useMealSuggestion() {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const { language, ready } = useLabelLanguage();
  const userId = profile?.id;
  const queryKey = suggestionKey(userId, useTodayKey(), useMealSlot(), language);
  const { data: view } = useQuery({
    queryKey,
    queryFn: () => createSuggestionApi(api).get(language),
    enabled: ready && userId !== undefined,
  });
  /** The person's own choice, for the suggestion with this `id`. */
  const [chosen, setChosen] = useState<{ id: number; key: string }>();

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void client.invalidateQueries({ queryKey: ['meal-suggestion'] });
    });
    return () => subscription.remove();
  }, [client]);

  // A failed choice says nothing: the meal is on screen all the same.
  const { mutate } = useMutation({
    // One after another, so the last tap is also the last one for the server.
    scope: { id: 'meal-suggestion-select' },
    // Never waits in silence for a connection.
    networkMode: 'always',
    mutationFn: ({ id, key }: { id: number; key: string }) => createSuggestionApi(api).select(id, key),
  });

  const meal = view?.state === 'meal' ? view : undefined;
  const option = (key?: string) => meal?.options.find((one) => one.key === key);
  const shown = (chosen?.id === meal?.id && option(chosen?.key)) || option(meal?.selectedKey) || meal?.options[0];

  function choose(key: string) {
    if (!meal) return;
    setChosen({ id: meal.id, key });
    // For the card that is drawn after a look at another day. Not when the server answers: that may be many taps later.
    client.setQueryData<MealSuggestionResponse>(queryKey, (current) =>
      (current?.state === 'meal' ? { ...current, selectedKey: key } : current));
    mutate({ id: meal.id, key });
  }

  function another() {
    if (!meal || !shown) return;
    const next = (meal.options.indexOf(shown) + 1) % meal.options.length;
    choose(meal.options[next].key);
    AccessibilityInfo.announceForAccessibility(spokenMeal(language, meal.options, next));
  }

  return { view, shown, queryKey, choose, another };
}
