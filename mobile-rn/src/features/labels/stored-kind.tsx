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

/** What a stored food is in a meal. Every complete answer is saved at once, and a half one takes the saved one back. */
export function StoredKind({ view: { foodId, kind: stored }, onAnswer }: {
  view: LabelView; /** At the tap, before it is saved. `null`: taken back. */ onAnswer?(kind: SavedKind | null): void;
}): ReactElement {
  const { api } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const [kind, setKind] = useState(() => draftKind(stored));
  /** Whether the server has a kind, or may have one once it has answered. */
  const isStored = useRef(Boolean(stored));
  // Nothing of its answer is shown: it may be about an older tap.
  const save = useMutation({
    // One after another, so the last answer is also the last one for the server.
    scope: { id: `label-kind-${foodId}` },
    // Never waits in silence for a connection.
    networkMode: 'always',
    // The server writes itself that a person said so, and refuses a `by`.
    mutationFn: (answer: SavedKind | null) => createLabelApi(api).setKind(foodId,
      answer && { role: answer.role, style: answer.style, hasVegetables: answer.hasVegetables }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['meal-suggestion'] }),
    // The kind may still be there, so the next half answer tries again.
    onError: () => { isStored.current = true; },
  });

  function change(next: DraftKind) {
    setKind(next);
    const answer = savedKind(next);
    if (!answer && !isStored.current) return;
    isStored.current = answer !== null;
    onAnswer?.(answer);
    save.mutate(answer);
  }

  return <>
    <KindQuestion kind={kind} change={change} />
    <Message error={save.isError && labelErrorText(language, save.error, 'save')} />
  </>;
}
