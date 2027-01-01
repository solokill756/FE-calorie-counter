import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { Message } from '../../components/ui';
import { useSession } from '../account/session';
import { createLabelApi } from './api';
import { labelErrorText } from './copy';
import { draftKind, savedKind, type DraftKind } from './kind';
import { KindQuestion } from './kind-question';
import { useLabelLanguage } from './language';
import type { LabelView, SavedKind } from './types';

/** What a stored food is in a meal. Every complete answer is saved at once. */
export function StoredKind({ view: { foodId, kind: stored }, onAnswer }: {
  view: LabelView; /** At the tap, before it is saved. */ onAnswer?(kind: SavedKind): void;
}): ReactElement {
  const { api } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const [kind, setKind] = useState(() => draftKind(stored));
  const save = useMutation({
    // One after another, so the last answer is also the last one for the server.
    scope: { id: `label-kind-${foodId}` },
    // Never waits in silence for a connection.
    networkMode: 'always',
    // The server writes itself that a person said so, and refuses a `by`.
    mutationFn: ({ role, style, hasVegetables }: SavedKind) =>
      createLabelApi(api).setKind(foodId, { role, style, hasVegetables }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['meal-suggestion'] }),
  });

  function change(next: DraftKind) {
    setKind(next);
    const answer = savedKind(next);
    if (!answer) return;
    onAnswer?.(answer);
    save.mutate(answer);
  }

  return <>
    <KindQuestion kind={kind} change={change} />
    <Message error={save.isError && labelErrorText(language, save.error, 'save')} />
  </>;
}
