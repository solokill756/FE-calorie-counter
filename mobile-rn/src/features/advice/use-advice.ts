import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { localDateKey } from '../../lib/local-date';
import { useSession } from '../account/session';
import { useLabelLanguage } from '../labels/language';
import { createAdviceApi } from './api';
import type { AdviceFeedback, AdviceView } from './types';

/** Today's advice. Never asks the AI. */
export function useAdvice() {
  const { api, profile } = useSession();
  const { language, ready } = useLabelLanguage();
  const userId = profile?.id;
  const queryKey = ['advice', userId, localDateKey(new Date()), language] as const;
  const query = useQuery({
    queryKey,
    queryFn: () => createAdviceApi(api).today(language),
    // Another language than the saved one would use up one of the few AI answers of the day.
    enabled: ready && userId !== undefined,
  });
  return { query, queryKey };
}

/** What the AI was already asked for since the app was opened. */
const askedFor = new WeakMap<QueryClient, Set<string>>();

function isFirstRequest(queryClient: QueryClient, request: readonly unknown[]) {
  const asked = askedFor.get(queryClient) ?? new Set<string>();
  askedFor.set(queryClient, asked);
  const key = JSON.stringify(request);
  if (asked.has(key)) return false;
  asked.add(key);
  return true;
}

/** Today's advice, replaced by new advice of the AI when the server says it is due. */
export function useDailyAdvice() {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const { query, queryKey } = useAdvice();
  const { data: view, isFetching, isError } = query;
  const [, setOpenedAt] = useState(0);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      // Drawn again, because the day may have changed.
      setOpenedAt(Date.now());
      void queryClient.invalidateQueries({ queryKey: ['advice'] });
    });
    return () => subscription.remove();
  }, [queryClient]);

  useEffect(() => {
    if (!view?.canGenerate || view.consent !== true || isFetching || isError) return;
    if (!isFirstRequest(queryClient, [...queryKey, view.id])) return;

    // Nothing is shown for a cleared cache (another person signed in) or after consent was withdrawn.
    const mayShow = (current?: AdviceView) => current?.consent === true;
    void createAdviceApi(api).generate(view.language).then(async (next) => {
      if (!mayShow(queryClient.getQueryData(queryKey))) return;
      // An older answer still on its way must not replace this one.
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<AdviceView>(queryKey, (current) => (mayShow(current) ? next : current));
    }).catch(() => undefined);
  }, [api, isError, isFetching, queryClient, queryKey, view]);

  return { view, queryKey };
}

/** Shows the choice at once and takes it back when it could not be saved. */
export function useAdviceFeedback(queryKey: readonly unknown[]) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const show = (id: number, feedback: AdviceFeedback | null) =>
    queryClient.setQueryData<AdviceView>(queryKey, (view) => (view?.id === id ? { ...view, feedback } : view));

  return useMutation({
    mutationFn: ({ id, value }: { id: number; value: AdviceFeedback }) => createAdviceApi(api).feedback(id, value),
    onMutate: async ({ id, value }) => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      const before = queryClient.getQueryData<AdviceView>(queryKey)?.feedback ?? null;
      show(id, value);
      return before;
    },
    onError: (_error, { id }, before) => { show(id, before ?? null); },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey, exact: true }); },
  });
}

/** Saves the choice about AI. Shown at once on every open screen, and taken back when it could not be saved. */
export function useAdviceConsent() {
  const { api, profile } = useSession();
  const queryClient = useQueryClient();
  const queryKey = ['advice', profile?.id];

  return useMutation({
    mutationFn: (allowed: boolean) => createAdviceApi(api).setConsent(allowed),
    onMutate: async (allowed) => {
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueriesData<AdviceView>({ queryKey });
      // The AI is only asked once the server has saved the choice and says so.
      queryClient.setQueriesData<AdviceView>({ queryKey }, (view) => view && { ...view, consent: allowed, canGenerate: false });
      return before;
    },
    onError: (_error, _allowed, before) => before?.forEach(([key, saved]) => {
      queryClient.setQueryData<AdviceView>(key, (view) => view && saved && { ...view, consent: saved.consent });
    }),
    onSettled: () => { void queryClient.invalidateQueries({ queryKey }); },
  });
}
