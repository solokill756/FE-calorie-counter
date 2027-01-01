import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactElement } from 'react';
import { Message } from '../../components/ui';
import { useSession } from '../account/session';
import { createLabelApi } from './api';
import { labelErrorText } from './copy';
import { draftKind, savedKind, type DraftKind } from './kind';
import { KindQuestion } from './kind-question';
import { useLabelLanguage } from './language';
import type { LabelView, SavedKind } from './types';

/** What is saved about one label goes one after another, so the last answer is also the last one for the server. */
export const labelScope = (foodId: number) => ({ id: `label-kind-${foodId}` });

/** Of every request that saves what one food is in a meal. */
export const kindKey = (foodId: number) => ['label-kind', foodId];

/** `null`: taken back. */
type Answer = { foodId: number; kind: SavedKind | null };

const isSameKind = (a: SavedKind, b: SavedKind) =>
  a.role === b.role && a.style === b.style && a.hasVegetables === b.hasVegetables;

/**
 * What the person says about a stored food. Every complete answer is saved at once, and a half one takes the saved one
 * back. It lives as long as the screen that calls this, also while the question is not shown.
 */
export function useKindAnswer(view: LabelView | undefined, onStored?: (answer: Answer) => void) {
  const { api } = useSession();
  const client = useQueryClient();
  const [said, setSaid] = useState<DraftKind>();
  /** The last answer that was sent. `undefined`: none, so the server has what is in `view`. */
  const last = useRef<{ answer: Answer; state: 'sent' | 'stored' | 'failed' }>(undefined);
  /** An older answer, or one about another label, says nothing about the last one. */
  const settle = (answer: Answer, state: 'stored' | 'failed') => {
    if (last.current?.answer === answer) last.current = { answer, state };
  };
  // Nothing of what the server sends back is shown: it may be about an older tap.
  const save = useMutation({
    mutationKey: view && kindKey(view.foodId),
    scope: view && labelScope(view.foodId),
    // Never waits in silence for a connection.
    networkMode: 'always',
    // The server writes itself that a person said so, and refuses a `by`.
    mutationFn: ({ foodId, kind }: Answer) => createLabelApi(api).setKind(foodId,
      kind && { role: kind.role, style: kind.style, hasVegetables: kind.hasVegetables }),
    onSuccess: (_label, answer) => {
      settle(answer, 'stored');
      onStored?.(answer);
      void client.invalidateQueries({ queryKey: ['meal-suggestion'] });
    },
    onError: (_error, answer) => settle(answer, 'failed'),
  });

  function send(answer: Answer) {
    last.current = { answer, state: 'sent' };
    save.mutate(answer);
  }
  /** Whether the server has, or will have, just this. After a failure nobody knows what it has. */
  function isKnown(kind: SavedKind | null) {
    const { answer, state } = last.current ?? { answer: { kind: view?.kind ?? null }, state: 'stored' };
    if (!kind) return answer.kind === null && state !== 'failed';
    return state === 'stored' && answer.kind?.by === 'person' && isSameKind(answer.kind, kind);
  }

  return {
    kind: said ?? draftKind(view?.kind),
    /** The server does not have it yet, or refused it. */
    isOpen: save.isPending || save.isError,
    isSaved: save.isSuccess && said !== undefined && savedKind(said) !== null,
    error: save.error,
    change(next: DraftKind) {
      if (!view) return;
      setSaid(next);
      const kind = savedKind(next);
      if (!isKnown(kind)) send({ foodId: view.foodId, kind });
    },
    retry() {
      if (save.variables) send(save.variables);
    },
    /** After something newer was stored, or another label was opened. */
    forget() {
      setSaid(undefined);
      last.current = undefined;
      save.reset();
    },
  };
}

export type KindAnswer = ReturnType<typeof useKindAnswer>;

export function KindAnswerQuestion({ answer: { kind, change, isSaved, error, retry } }: { answer: KindAnswer }) {
  const { language } = useLabelLanguage();
  return <>
    <KindQuestion kind={kind} change={change} isSaved={isSaved} />
    <Message error={error && labelErrorText(language, error, 'save')} retry={retry} />
  </>;
}

/** What a stored food is in a meal. */
export function StoredKind({ view }: { view: LabelView }): ReactElement {
  return <KindAnswerQuestion answer={useKindAnswer(view)} />;
}
