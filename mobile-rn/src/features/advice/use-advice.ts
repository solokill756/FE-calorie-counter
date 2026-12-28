import { type QueryClient, useIsMutating, useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useTodayKey } from '../../lib/use-today';
import { useSession } from '../account/session';
import { useLabelLanguage } from '../labels/language';
import { createAdviceApi } from './api';
import type { AdviceFeedback, AdviceView } from './types';

const consentKey = (userId?: number) => ['advice-consent', userId] as const;

/** Today's advice. Never asks the AI. */
export function useAdvice() {
  const { api, profile } = useSession();
  const { language, ready } = useLabelLanguage();
  const userId = profile?.id;
  const queryKey = ['advice', userId, useTodayKey(), language] as const;
  const query = useQuery({
    queryKey,
    queryFn: () => createAdviceApi(api).today(language),
    // Another language than the saved one would use up one of the few AI answers of the day.
    enabled: ready && userId !== undefined,
  });
  return { query, queryKey };
}

/** Kept until the app is closed. */
type Memory = {
  /** What the AI was already asked for. */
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

/** Today's advice, replaced by new advice of the AI when the server says it is due. */
export function useDailyAdvice() {
  const { api, profile } = useSession();
  const queryClient = useQueryClient();
  const { query, queryKey } = useAdvice();
  const { data: view, isFetching, isError } = query;
  const userId = profile?.id;
  const isAnswering = useIsMutating({ mutationKey: consentKey(userId) }) > 0;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void queryClient.invalidateQueries({ queryKey: ['advice'] });
    });
    return () => subscription.remove();
  }, [queryClient]);

  useEffect(() => {
    if (!view?.canGenerate || view.consent !== true || isFetching || isError || isAnswering) return;
    const { asked, refused } = memoryOf(queryClient);
    const request = JSON.stringify([userId, view.language, view.id ?? view.dateKey]);
    if (refused.has(userId) || asked.has(request)) return;
    asked.add(request);

    // Nothing is shown for a cleared cache (another person signed in) or after a no.
    const mayShow = (current?: AdviceView) =>
      current?.consent === true && queryClient.isMutating({ mutationKey: consentKey(userId) }) === 0;
    void createAdviceApi(api).generate(view.language).then(async (next) => {
      if (!mayShow(queryClient.getQueryData(queryKey))) return;
      // The choice changed somewhere else, or this answer is older than the last choice.
      if (next.consent !== true) return queryClient.invalidateQueries({ queryKey, exact: true });
      // An older answer still on its way must not replace this one.
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<AdviceView>(queryKey, (current) => (mayShow(current) ? next : current));
    }).catch(() => undefined);
  }, [api, isAnswering, isError, isFetching, queryClient, queryKey, userId, view]);

  return { view, queryKey };
}

/** Shows the choice at once and takes it back when it could not be saved. */
export function useAdviceFeedback(queryKey: readonly unknown[], view?: AdviceView) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const show = (id: number, feedback: AdviceFeedback | null) =>
    queryClient.setQueryData<AdviceView>(queryKey, (current) => (current?.id === id ? { ...current, feedback } : current));

  const { mutate, variables, isPending, isError } = useMutation({
    mutationKey: ['advice-feedback', ...queryKey],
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
  return { send: mutate, isPending, failed: isError && variables.id === view?.id && variables.value !== view?.feedback };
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
      queryClient.setQueriesData<AdviceView>({ queryKey }, (current) => current && { ...current, consent: allowed, canGenerate: false });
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
