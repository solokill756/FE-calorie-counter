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

/** `null`: taken back. */
type Answer = { foodId: number; kind: SavedKind | null };

/**
 * What the person says about a stored food. Every complete answer is saved at once, and a half one takes the saved one
 * back. It lives as long as the screen that calls this, also while the question is not shown.
 */
export function useKindAnswer(view: LabelView | undefined, onStored?: (answer: Answer) => void) {
  const { api } = useSession();
  const client = useQueryClient();
  const [said, setSaid] = useState<DraftKind>();
  /** Whether the server has a kind, or may have one once it has answered. `undefined`: as in `view`. */
  const isStored = useRef<boolean>(undefined);
  // Nothing of what the server sends back is shown: it may be about an older tap.
  const save = useMutation({
    scope: view && labelScope(view.foodId),
    // Never waits in silence for a connection.
    networkMode: 'always',
    // The server writes itself that a person said so, and refuses a `by`.
    mutationFn: ({ foodId, kind }: Answer) => createLabelApi(api).setKind(foodId,
      kind && { role: kind.role, style: kind.style, hasVegetables: kind.hasVegetables }),
    onSuccess: (_label, answer) => {
      onStored?.(answer);
      void client.invalidateQueries({ queryKey: ['meal-suggestion'] });
    },
    // The kind may still be there, so the next half answer tries again.
    onError: () => { isStored.current = true; },
  });

  function send(answer: Answer) {
    isStored.current = answer.kind !== null;
    save.mutate(answer);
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
      if (kind || (isStored.current ?? Boolean(view.kind))) send({ foodId: view.foodId, kind });
    },
    retry() {
      if (save.variables) send(save.variables);
    },
    /** After something newer was stored, or another label was opened. */
    forget() {
      setSaid(undefined);
      isStored.current = undefined;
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
