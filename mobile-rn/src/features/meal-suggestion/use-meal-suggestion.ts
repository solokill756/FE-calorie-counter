import { type MutationState, useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useTodayKey } from '../../lib/use-today';
import { useSession } from '../account/session';
import { refreshDiaryViews } from '../diary/api';
import type { Outcome } from '../diary/request-ids';
import { failureText } from '../diary/today-copy';
import { type LabelLanguage, useLabelLanguage } from '../labels/language';
import { createSuggestionApi } from './api';
import { spokenItem, suggestionCopy, totalsText } from './copy';
import { eatOnce } from './eat-once';
import { type MealSlot, useMealSlot } from './meal-slot';
import type { MainMeal, MealSuggestionResponse, MealView, SuggestedMeal } from './types';

/** How long a meal must be on screen before it can be eaten: a quick second tap was meant for what stood there before. */
const PAUSE_MS = 700;

/** The meal on screen at the tap, and `moment`: who tapped, and before which meal of which day. */
type Eating = { view: MealView; key: string; moment: string };

export function suggestionKey(
  userId: number | undefined, today: string, slot: MealSlot, language: LabelLanguage,
): readonly unknown[] {
  return ['meal-suggestion', userId, today, slot, language];
}

/** What a screen reader says about the meal that came on screen. */
function spokenMeal(language: LabelLanguage, options: SuggestedMeal[], index: number): string {
  const { items, totals } = options[index];
  const names = items.map((item) => spokenItem(language, item)).join(language === 'ja' ? '、' : ', ');
  return `${suggestionCopy[language].position(index + 1, options.length)}: ${names}. ${totalsText(language, totals)}`;
}

/** The next meal. `view` is the answer of the server, `shown` the meal on screen. */
export function useMealSuggestion() {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const { language, ready } = useLabelLanguage();
  const userId = profile?.id;
  const today = useTodayKey();
  const slot = useMealSlot();
  const queryKey = suggestionKey(userId, today, slot, language);
  const moment = JSON.stringify([userId, today, slot]);
  const { data: view } = useQuery({
    queryKey,
    queryFn: () => createSuggestionApi(api).get(language),
    enabled: ready && userId !== undefined,
    // The scan of a label looks here whether there are suggestions, also long after the card left the screen.
    gcTime: Infinity,
  });
  /** The person's own choice, for the suggestion with this `id`. */
  const [chosen, setChosen] = useState<{ id: number; key: string }>();
  const [eaten, setEaten] = useState<{ meal: MainMeal; moment: string }>();

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setEaten(undefined);
      void client.invalidateQueries({ queryKey: ['meal-suggestion'] });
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

  const mutationKey = ['meal-suggestion-eat', userId];
  const { mutate: log } = useMutation({
    mutationKey,
    // Never waits in silence for a connection.
    networkMode: 'always',
    mutationFn: ({ view: { id, dateKey, meal }, key }: Eating) =>
      eatOnce({ api, account: userId, view: { id, dateKey, meal }, key }),
    // Neither waits for the diary: the next meal can be eaten while that is still being read.
    onSuccess: (_outcome, { view: { meal, dateKey }, moment: then }) => {
      setEaten({ meal, moment: then });
      AccessibilityInfo.announceForAccessibility(suggestionCopy[language].saved(meal));
      // First, and not only read again: the eaten meal must not stay on screen until the next one is there.
      void client.resetQueries({ queryKey: ['meal-suggestion'] });
      void refreshDiaryViews(client, dateKey);
    },
    onError: (error, eating) => {
      // Signing in or out clears the mutations: this one is nothing to the next person.
      if (!client.getMutationCache().find({ mutationKey, predicate: ({ state }) => state.variables === eating })) return;
      AccessibilityInfo.announceForAccessibility(failureText(language, error));
      // It may have been saved although no answer came.
      void refreshDiaryViews(client, eating.view.dateKey);
    },
  });
  // Not from `useMutation`: the card is drawn anew after a look at another day, also while a meal is being logged.
  const eating = useMutationState({
    filters: { mutationKey }, select: ({ state }) => state as MutationState<Outcome, Error, Eating>,
  }).at(-1);
  // isEating reaches the screen a moment late; this stops a second tap at once.
  const isLogging = () => client.isMutating({ mutationKey }) > 0;

  const meal = view?.state === 'meal' ? view : undefined;
  const option = (key?: string) => meal?.options.find((one) => one.key === key);
  const shown = (chosen?.id === meal?.id && option(chosen?.key)) || option(meal?.selectedKey) || meal?.options[0];

  const mealId = meal?.id;
  const shownKey = shown?.key;
  const arrived = useRef<{ id: number; key: string; at: number }>(undefined);
  // Before a finger can reach it. The same meal, read again or in another language, has not arrived anew.
  useLayoutEffect(() => {
    if (mealId === undefined || shownKey === undefined) return;
    if (arrived.current?.id === mealId && arrived.current.key === shownKey) return;
    arrived.current = { id: mealId, key: shownKey, at: Date.now() };
  }, [mealId, shownKey]);

  function justArrived() {
    const age = Date.now() - (arrived.current?.at ?? 0);
    // Below 0 the clock of the phone was put back.
    return age >= 0 && age < PAUSE_MS;
  }

  function choose(key: string) {
    if (!meal) return;
    setEaten(undefined);
    setChosen({ id: meal.id, key });
    // For the card that is drawn after a look at another day. Not when the server answers: that may be many taps later.
    client.setQueryData<MealSuggestionResponse>(queryKey, (current) =>
      // One that was read a moment ago may not be on screen yet.
      (current?.state === 'meal' && current.id === meal.id ? { ...current, selectedKey: key } : current));
    mutate({ id: meal.id, key });
  }

  function another() {
    if (!meal || !shown || isLogging()) return;
    const next = (meal.options.indexOf(shown) + 1) % meal.options.length;
    choose(meal.options[next].key);
    AccessibilityInfo.announceForAccessibility(spokenMeal(language, meal.options, next));
  }

  function eat() {
    if (!meal || !shown || isLogging() || justArrived()) return;
    log({ view: meal, key: shown.key, moment });
  }

  const tapped = eating?.variables;
  const hasFailed = eating?.status === 'error' && tapped?.view.id === meal?.id && tapped?.key === shown?.key;
  // Offered again: its food was removed from the diary.
  const isOffered = view !== undefined && 'meal' in view && view.meal === eaten?.meal;
  return {
    view, shown, queryKey, choose, another, eat,
    isEating: eating?.status === 'pending',
    /** Why the meal on screen was not logged. */
    eatError: hasFailed ? eating.error : null,
    /** The meal that was logged just now. Until the next one is read there is no `view`. */
    justEaten: eaten?.moment === moment && !isOffered ? eaten.meal : null,
  };
}
