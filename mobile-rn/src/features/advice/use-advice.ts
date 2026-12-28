import { type QueryClient, useIsMutating, useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useTodayKey } from '../../lib/use-today';
import { useSession } from '../account/session';
import { type LabelLanguage, useLabelLanguage } from '../labels/language';
import { createAdviceApi } from './api';
import type { AdviceView } from './types';

const RUNNING_INTERVAL_MS = 5_000;
const DAY_BEFORE_INTERVAL_MS = 60_000;

const consentKey = (userId?: number) => ['advice-consent', userId] as const;

/** Today's advice. Never asks the AI. */
export function useAdvice() {
  const { api, profile } = useSession();
  const { language, ready } = useLabelLanguage();
  const userId = profile?.id;
  const today = useTodayKey();
  const queryKey = ['advice', userId, today, language] as const;
  const query = useQuery({
    queryKey,
    queryFn: () => createAdviceApi(api).today(language),
    // Another language than the saved one would use up one of the few AI answers of the day.
    enabled: ready && userId !== undefined,
    refetchInterval: ({ state: { data } }) => {
      if (data?.aiState === 'running') return RUNNING_INTERVAL_MS;
      // At midnight the clock of the server may still be a little behind.
      return data && data.dateKey < today ? DAY_BEFORE_INTERVAL_MS : false;
    },
  });
  return { query, queryKey };
}

/** Kept until the app is closed. */
type Memory = {
  /** What the AI was asked for and has not written yet. The app does not ask for it by itself again. */
  asked: Set<string>;
  /** People whose last answer was no, while the server could not be told. */
  refused: Set<number | undefined>;
};
const memories = new WeakMap<QueryClient, Memory>();

function memoryOf(queryClient: QueryClient): Memory {
  const memory = memories.get(queryClient) ?? { asked: new Set(), refused: new Set() };
  memories.set(queryClient, memory);
  return memory;
}

/** What the card says about the AI. null: nothing. */
export type AiStatus = 'writing' | 'failed' | 'used_up' | null;

/** Today's advice. When the server says that it is due, the AI is asked for it, once. After that only `retry` asks again. */
export function useDailyAdvice() {
  const { api, profile } = useSession();
  const queryClient = useQueryClient();
  const { query, queryKey } = useAdvice();
  const { data: view, isFetching, isError } = query;
  const userId = profile?.id;
  const isAnswering = useIsMutating({ mutationKey: consentKey(userId) }) > 0;
  const { asked, refused } = memoryOf(queryClient);
  const requestOf = (of?: AdviceView) => JSON.stringify([userId, of?.language, of?.dateKey]);
  const request = requestOf(view);

  // Nothing is shown for a cleared cache (another person signed in) or after a no.
  const mayShow = (current?: AdviceView) =>
    current?.consent === true && queryClient.isMutating({ mutationKey: consentKey(userId) }) === 0;
  const mutationKey = ['advice-writing', ...queryKey.slice(1)];
  const { mutate } = useMutation({
    mutationKey,
    // Never waits in silence for a connection.
    networkMode: 'always',
    mutationFn: (language: LabelLanguage) => createAdviceApi(api).generate(language),
    onSuccess: async (next) => {
      // Also when the card is not on screen.
      if (next.origin === 'ai') asked.delete(requestOf(next));
      if (!mayShow(queryClient.getQueryData(queryKey))) return;
      // The choice changed somewhere else, or this answer is older than the last choice.
      if (next.consent !== true) return queryClient.invalidateQueries({ queryKey, exact: true });
      // An older answer still on its way must not replace this one.
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<AdviceView>(queryKey, (current) => (mayShow(current) ? next : current));
    },
    // The server may have written it although no answer came.
    onError: () => { void queryClient.invalidateQueries({ queryKey, exact: true }); },
  });
  const isWriting = useIsMutating({ mutationKey }) > 0;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void queryClient.invalidateQueries({ queryKey: ['advice'] });
    });
    return () => subscription.remove();
  }, [queryClient]);

  const mayAsk = view?.consent === true && !isAnswering && !refused.has(userId);
  const isNew = view?.aiState === 'due' && !asked.has(request);

  useEffect(() => {
    // Seen: if it stops being right later today, the AI may be asked again.
    if (view?.origin === 'ai') asked.delete(request);
    if (!view || !mayAsk || !isNew || isFetching || isError) return;
    asked.add(request);
    mutate(view.language);
  }, [asked, isError, isFetching, isNew, mayAsk, mutate, request, view]);

  function status(): AiStatus {
    if (!mayAsk || !view.aiState) return null;
    if (isWriting) return 'writing';
    if (view.aiState === 'used_up') return 'used_up';
    return (view.aiState === 'running' || isNew) && !isError ? 'writing' : 'failed';
  }

  function retry() {
    if (!view || queryClient.isMutating({ mutationKey }) > 0) return;
    asked.add(request);
    mutate(view.language);
  }

  return { view, status: status(), retry };
}

/**
 * The choice about AI, shared by every control on screen. Answers are saved in the order they were given, and until
 * the last one is saved it counts more than what the server says.
 */
export function useAdviceConsent(view?: AdviceView) {
  const { api, profile } = useSession();
  const queryClient = useQueryClient();
  const userId = profile?.id;
  const mutationKey = consentKey(userId);
  const queryKey = ['advice', userId];

  const { mutate, variables, isError } = useMutation({
    mutationKey,
    scope: { id: 'advice-consent' },
    // Never waits in silence for a connection.
    networkMode: 'always',
    mutationFn: (allowed: boolean) => createAdviceApi(api).setConsent(allowed),
    onSuccess: async (_saved, allowed) => {
      // What was read before this moment may still hold the old choice.
      await queryClient.cancelQueries({ queryKey });
      // Whether the AI may be asked now is for the server to say.
      queryClient.setQueriesData<AdviceView>({ queryKey }, (current) => current && { ...current, consent: allowed, aiState: null });
    },
    onSettled: (_saved, error, allowed) => {
      // This answer still counts as being saved here.
      if (queryClient.isMutating({ mutationKey }) > 1) return;
      const { refused } = memoryOf(queryClient);
      if (error && !allowed) refused.add(userId);
      else refused.delete(userId);
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  const waiting = useMutationState({
    filters: { mutationKey, status: 'pending' }, select: ({ state }) => state.variables as boolean,
  });
  const saved = view?.consent ?? null;
  return {
    allowed: waiting.at(-1) ?? saved,
    isSaving: waiting.length > 0,
    // The answer may have been saved although no reply came.
    failed: isError && variables !== saved,
    choose: (allowed: boolean) => mutate(allowed),
  };
}
