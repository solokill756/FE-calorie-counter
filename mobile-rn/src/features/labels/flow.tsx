import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard } from 'react-native';
import { colors, IconAction } from '../../components/ui';
import { ApiError } from '../../lib/api-client';
import { useSession } from '../account/session';
import type { Meal } from '../diary/api';
import { useSendOnce } from '../diary/send-once';
import { foodCopy } from '../food/food-copy';
import { createLabelApi, type LabelPhoto } from './api';
import { BarcodeStep } from './barcode-step';
import { CheckStep } from './check-step';
import { labelCopy, labelErrorText } from './copy';
import { draftFrom, draftFromView, keepCorrections, keepIngredients, type LabelDraft } from './draft';
import { suggestionsOn } from './kind';
import { useLabelLanguage } from './language';
import { MAX_PHOTOS, PhotoStep } from './photo-step';
import { forgetPhoto } from './photos';
import type { Portion } from './portions';
import { ResultStep } from './result-step';
import { labelScope, useKindAnswer } from './stored-kind';
import { isStoreCode, type LabelView, type SaveLabelInput } from './types';

type Step = 'code' | 'photos' | 'check' | 'result';

const badCode = (error: unknown) => error instanceof ApiError && error.status === 400;

/** Barcode, photos, comparing with the label, result. What was photographed or typed stays when something fails. */
export function LabelFlow({ date, initialMeal, onLogged }: { date: string; initialMeal: Meal; onLogged(): void }) {
  const { api } = useSession();
  const { language } = useLabelLanguage();
  const t = labelCopy[language];
  const client = useQueryClient();
  const labels = createLabelApi(api);
  const { sendOnce } = useSendOnce();
  const [step, setStep] = useState<Step>('code');
  const [barcode, setBarcode] = useState<string | null>(null);
  const [newCode, setNewCode] = useState(false);
  const [photos, setPhotos] = useState<LabelPhoto[]>([]);
  /** The photos the draft was read from. */
  const [readFrom, setReadFrom] = useState<LabelPhoto[]>();
  const [draft, setDraft] = useState<LabelDraft>();
  /** The draft is made from `view`, not from photos. */
  const [editing, setEditing] = useState(false);
  /** What is stored on the server. */
  const [view, setView] = useState<LabelView>();
  /** What the person said about its kind on the result. Here, so that it stays until the server has it. */
  const kindAnswer = useKindAnswer(view, ({ foodId, kind }) =>
    setView((current) => (current?.foodId === foodId ? { ...current, kind } : current)));
  /** The label was saved with the question about its kind left open. */
  const [skippedKind, setSkippedKind] = useState(false);
  // Here, so that they stay while the numbers are corrected.
  const [meal, setMeal] = useState(initialMeal);
  const [portion, setPortion] = useState<Portion>();
  /** Once on, it stays on: an answer must not be lost when the suggestion is no longer in memory. */
  const [asksKind, setAsksKind] = useState(() => suggestionsOn(client));

  // An answer that comes after the person went on must not take them back.
  const lookup = useRef(0);
  const reading = useRef<AbortController>(undefined);
  const taken = useRef(photos);
  useEffect(() => { taken.current = photos; }, [photos]);
  useEffect(() => () => {
    lookup.current = 0;
    reading.current?.abort();
    taken.current.forEach(({ uri }) => forgetPhoto(uri));
  }, []);

  function startOver() {
    photos.forEach(({ uri }) => forgetPhoto(uri));
    setPhotos([]);
    setReadFrom(undefined);
    setDraft(undefined);
    setEditing(false);
    setPortion(undefined);
  }
  /** `undefined`: the next product is not known yet. What was said about the one before is not about this one. */
  function openLabel(next: LabelView | undefined, skipped = false) {
    setView(next);
    setSkippedKind(skipped);
    kindAnswer.forget();
  }
  function toCheck() {
    // Only on the way there, so that the question does not come up while the person compares the numbers.
    if (suggestionsOn(client)) setAsksKind(true);
    setStep('check');
  }
  function toPhotos(code: string | null, unknown: boolean) {
    // Photos of another product.
    if (code !== barcode) startOver();
    setBarcode(code);
    setNewCode(unknown);
    setStep('photos');
  }

  const find = useMutation({
    mutationFn: async (code: string) => {
      const run = ++lookup.current;
      const found = await labels.findByBarcode(code);
      return { found, code, wanted: run === lookup.current };
    },
    onSuccess: ({ found, code, wanted }) => {
      if (!wanted) return;
      if (!found) return toPhotos(code, true);
      startOver();
      setBarcode(found.barcode);
      openLabel(found);
      setStep('result');
    },
  });
  function skipCode() {
    lookup.current++;
    // The code is still the one of this product when its lookup failed or was not waited for, or when the person came back here.
    toPhotos(badCode(find.error) ? null : find.variables ?? null, find.isSuccess && !find.data.found);
  }

  const read = useMutation({
    mutationFn: ({ sent, run }: { sent: LabelPhoto[]; run: AbortController }) => labels.read(sent, run.signal),
    onSuccess: (answer, { sent, run }) => {
      if (run.signal.aborted) return;
      const fresh = draftFrom(answer, language, barcode);
      // The first reading of new photos: what the person once said about this food still counts more than a guess.
      const known = !draft && view?.owned ? kindAnswer.kind : undefined;
      const next = keepCorrections(draft, known?.by === 'person' ? { ...fresh, kind: known } : fresh, language);
      setDraft(view ? keepIngredients(view, next) : next);
      setReadFrom(sent);
      toCheck();
    },
    onSettled: (_answer, _error, { run }) => { if (reading.current === run) reading.current = undefined; },
  });
  function startReading() {
    // Each reading counts for the day, so a double tap must not make two.
    if (reading.current) return;
    const run = new AbortController();
    reading.current = run;
    read.mutate({ sent: photos, run });
  }
  function stopReading() {
    reading.current?.abort();
    reading.current = undefined;
    read.reset();
  }

  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    // After what was said about the kind before, which must not take the place of this.
    scope: view?.owned ? labelScope(view.foodId) : undefined,
    // Someone else's label stays as it is; corrected, it becomes one of this person.
    mutationFn: (input: SaveLabelInput) => (view?.owned ? labels.update(view.foodId, input)
      : sendOnce(input, (requestId) => labels.create(input, requestId))),
    onSuccess: (saved, { kind }) => {
      openLabel(saved, kind === null);
      setDraft(undefined);
      setEditing(false);
      setStep('result');
      void client.invalidateQueries({ queryKey: ['foods'] });
      void client.invalidateQueries({ queryKey: ['meal-suggestion'] });
    },
    onSettled: () => { saving.current = false; },
  });
  const storedDraft = (stored: LabelView) => ({ ...draftFromView(stored, language), kind: kindAnswer.kind });
  function submit(input: SaveLabelInput) {
    if (saving.current) return;
    saving.current = true;
    Keyboard.dismiss();
    save.mutate(input);
  }

  const previous: Step | undefined = step === 'check' ? (editing ? 'result' : 'photos')
    : step === 'photos' ? (view ? 'result' : 'code') : undefined;
  function goBack() {
    if (!previous || saving.current) return;
    Keyboard.dismiss();
    if (step === 'photos') stopReading();
    save.reset();
    setStep(previous);
  }
  // The back button of an Android phone goes one step back, as the arrow does.
  const back = useRef(goBack);
  useEffect(() => { back.current = goBack; });
  const hasPrevious = previous !== undefined;
  useFocusEffect(useCallback(() => {
    if (!hasPrevious) return;
    const pressed = BackHandler.addEventListener('hardwareBackPress', () => { back.current(); return true; });
    return () => pressed.remove();
  }, [hasPrevious]));

  const titles: Record<Step, string> = { code: t.code.title, photos: t.photos.title, check: t.check.title, result: t.result.title };
  return <>
    <Stack.Screen options={{
      title: titles[step],
      headerBackVisible: !hasPrevious,
      headerLeft: hasPrevious
        ? () => <IconAction label={foodCopy[language].form.back} icon="arrow-back" color={colors.ink} onPress={goBack} /> : undefined,
      // A swipe would leave the whole screen.
      gestureEnabled: !hasPrevious,
    }} />
    {step === 'code' && <BarcodeStep busy={find.isPending} error={find.isError ? labelErrorText(language, find.error, 'find') : undefined}
      onCode={(code) => find.mutate(code)} onRetry={() => { if (find.variables) find.mutate(find.variables); }} onSkip={skipCode}
      onDismiss={() => find.reset()} />}
    {step === 'photos' && <PhotoStep photos={photos} change={setPhotos} newCode={newCode} reading={read.isPending}
      error={read.isError ? labelErrorText(language, read.error, 'read') : undefined}
      alreadyRead={Boolean(draft) && readFrom === photos}
      onRead={() => { if (draft && readFrom === photos) toCheck(); else startReading(); }}
      onStop={stopReading}
      onTypeIn={() => {
        setDraft(draft ?? (view ? storedDraft(view) : draftFrom(null, language, barcode)));
        toCheck();
      }} />}
    {step === 'check' && draft && <CheckStep draft={draft} change={setDraft} photos={photos} saving={save.isPending} asksKind={asksKind}
      error={save.isError ? labelErrorText(language, save.error, 'save') : undefined}
      // Photos of a stored label are gone, and one more alone would not show all of it.
      onMorePhotos={photos.length > 0 && photos.length < MAX_PHOTOS ? () => { setEditing(false); setStep('photos'); } : undefined}
      onSave={submit} />}
    {step === 'result' && view && <ResultStep view={view} date={date} meal={meal} changeMeal={setMeal}
      portion={portion} changePortion={setPortion} onLogged={onLogged}
      kindAnswer={kindAnswer} skippedKind={skippedKind}
      onEdit={() => { save.reset(); setReadFrom(undefined); setDraft(storedDraft(view)); setEditing(true); toCheck(); }}
      onRetake={() => {
        read.reset();
        startOver();
        setBarcode(view.barcode);
        setNewCode(false);
        // Another shop may use the code for another product, which must not replace this one.
        if (isStoreCode(view.barcode)) openLabel(undefined);
        setStep('photos');
      }} />}
  </>;
}
