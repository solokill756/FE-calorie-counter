import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { Action, Card, colors, Field, Message, Text } from '../../components/ui';
import { localDateKey, parseLocalDate } from '../../lib/local-date';
import { useSession } from '../account/session';
import { createDiaryApi, hundredths, known, refreshDiaryViews, type Meal } from '../diary/api';
import { logNew } from '../diary/log-new';
import { OtherDay } from '../diary/other-day';
import { failureText, figuresText, keyDay, spoken, todayCopy, typedNumber } from '../diary/today-copy';
import { foodNumber } from '../food/food-copy';
import { Columns, FormPage, MealPills } from '../food/log-food-controls';
import { sodiumMgFromSalt } from '../nutrition/salt';
import { Choice, Choices, Hint } from '../profile/parts';
import { AllergyList } from './allergy-list';
import { fieldName, labelCopy, nutrientUnitOf, portionName } from './copy';
import { displayName, mainFields, type NutrientField } from './draft';
import { draftKind, suggestionsOn } from './kind';
import { useLabelLanguage } from './language';
import { defaultPortion, loggedAmount, portionKinds, servingsFor, startValue, type Portion, type PortionKind } from './portions';
import { KindAnswerQuestion, type KindAnswer } from './stored-kind';
import { isStoreCode, type LabelView } from './types';

export function ResultStep({ view, date, meal, changeMeal, portion: chosenPortion, changePortion, kindAnswer, skippedKind,
  onEdit, onRetake, onLogged }: {
  view: LabelView; /** The day in the diary, as YYYY-MM-DD. */ date: string; meal: Meal; changeMeal(meal: Meal): void;
  /** `undefined`: not chosen yet. */ portion?: Portion; changePortion(portion: Portion): void;
  /** What the person says about `view.kind`. */ kindAnswer: KindAnswer;
  /** The person was asked about it a moment ago, with the label. */ skippedKind: boolean;
  onEdit(): void; onRetake(): void; /** The entry is in the diary. */ onLogged(): void;
}) {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const t = labelCopy[language];
  const [open, setOpen] = useState(false);
  // Once, so that the question stays in place after its answer.
  const [asksKind] = useState(() => view.owned && !skippedKind && suggestionsOn(client)
    && (kindAnswer.isOpen || draftKind(view.kind).role === null));

  const { nutrients, portion: info } = view;
  // Corrected numbers may be for something else, for which not every kind can be worked out.
  const portion = chosenPortion && portionKinds(info).includes(chosenPortion.kind) ? chosenPortion : defaultPortion(info);
  const name = displayName(view, language);
  const day = keyDay(language, localDateKey(new Date(view.scannedAt)));
  const servings = servingsFor(info, portion);
  const chosen = (value: number | null) => (value === null || servings === null ? undefined : value * servings);
  const amountText = figuresText(language, chosen(nutrients.calories), chosen(nutrients.saltG));
  const translation = { vi: view.ingredientsVi, en: view.ingredientsEn, ja: '' }[language].trim();

  const figure = (key: NutrientField) => {
    const value = nutrients[key];
    return value === null ? '—' : foodNumber(language, value);
  };
  const smallFigures: NutrientField[] = [
    'proteinG', 'fatG', 'carbsG', 'saltG',
    ...(['sugarsG', 'saturatedFatG', 'fiberG'] as const).filter((key) => nutrients[key] !== null),
  ];

  function choose(kind: PortionKind) {
    if (kind !== portion.kind) changePortion({ kind, value: typedNumber(language, Number(startValue(info, kind))) });
  }

  async function log(times: number) {
    const { quantity, servingSize } = loggedAmount(info, times);
    const amount = (key: NutrientField) => (nutrients[key] ?? 0) * times;
    const at = parseLocalDate(date)!;
    const now = new Date();
    at.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
    const input = { foodId: view.foodId, meal, date: at, quantity, servingSize };
    const outcome = await logNew({
      api, profile, language, day: date, meal,
      what: ['food', view.foodId, quantity, servingSize],
      nutrients: {
        calories: amount('calories'), proteinG: amount('proteinG'), totalFatG: amount('fatG'),
        totalCarbohydratesG: amount('carbsG'), sodiumMg: sodiumMgFromSalt(amount('saltG')), sugarsG: amount('sugarsG'),
        dietaryFibersG: amount('fiberG'), saturatedFatG: amount('saturatedFatG'),
      },
      matches: (entry) => entry.foodId === view.foodId && known(entry.numberOfServings) === hundredths(quantity)
        && known(entry.servingSize) === hundredths(servingSize),
      save: (requestId) => createDiaryApi(api).logFood({ ...input, requestId }),
    });
    if (outcome !== 'cancelled') await refreshDiaryViews(client, date);
    return outcome;
  }

  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: log,
    // Once it is in the diary, no further tap may add it while the screen closes.
    onSuccess: (outcome) => { if (outcome === 'cancelled') saving.current = false; },
    // The reply may have been lost after the food was added. Not awaited: there may be no network.
    onError: () => {
      saving.current = false;
      void refreshDiaryViews(client, date);
    },
  });
  const busy = save.isPending;

  return <FormPage footer={<>
    <Message error={save.isError && failureText(language, save.error)} />
    <Action title={busy ? todayCopy[language].saving : t.result.log} disabled={busy || servings === null}
      onPress={() => {
        if (saving.current || servings === null) return;
        saving.current = true;
        Keyboard.dismiss();
        // Not called when the person has left, so that no other screen is closed.
        save.mutate(servings, { onSuccess: (outcome) => { if (outcome !== 'cancelled') onLogged(); } });
      }} />
  </>}>
    <View style={styles.head}>
      <Text accessibilityRole="header" style={styles.title}>{name}</Text>
      {language !== 'ja' && view.nameJa.trim() !== '' && view.nameJa.trim() !== name
        && <Text accessibilityLanguage="ja" style={styles.muted}>{view.nameJa}</Text>}
      <Text style={styles.muted}>{t.result.scanned(day)}{view.estimated && ` · ${t.estimated}`}</Text>
    </View>
    {isStoreCode(view.barcode) && <Card tone="advice"><Text style={styles.shared}>{t.storeCode}</Text></Card>}
    {!view.owned && <Card tone="advice"><Text style={styles.shared}>{t.sharedScan(day)}</Text></Card>}

    <Card>
      <Text style={styles.muted}>{t.result.perLabel(t.check.basisKinds[view.basis.kind])}</Text>
      <View accessible accessibilityLabel={spoken(language, `${fieldName(language, 'calories')} ${figure('calories')} kcal`)}>
        <Text style={styles.muted}>{fieldName(language, 'calories')}</Text>
        <Text style={styles.energy}>{figure('calories')}<Text style={styles.unit}> kcal</Text></Text>
      </View>
      <Columns least={100}>
        {smallFigures.map((key) => {
          const value = figure(key) + (nutrients[key] === null ? '' : ` ${nutrientUnitOf(key)}`);
          return <View key={key} accessible accessibilityLabel={spoken(language, `${fieldName(language, key)} ${value}`)}>
            <Text style={styles.muted}>{fieldName(language, key)}</Text>
            <Text style={styles.value}>{value}</Text>
          </View>;
        })}
      </Columns>
      {mainFields.some((key) => nutrients[key] === null) && <Text style={styles.muted}>{t.missingNumbers}</Text>}
    </Card>

    <AllergyList view={view} />

    {view.ingredientsJa.trim() !== '' && <View style={styles.head}>
      <Action title={t.ingredients} variant="text" expanded={open} onPress={() => setOpen(!open)} />
      {open && <>
        {translation !== '' && <Text style={styles.text}>{translation}</Text>}
        <Text accessibilityLanguage="ja" style={styles.text}>{view.ingredientsJa}</Text>
      </>}
    </View>}

    <Text style={styles.label}>{t.result.portion}</Text>
    <Choices label={t.result.portion}>
      {portionKinds(info).map((kind) => <Choice key={kind} label={portionName(language, kind, info)}
        selected={kind === portion.kind} disabled={busy} onPress={() => choose(kind)} />)}
    </Choices>
    {(portion.kind === 'servings' || portion.kind === 'amount') && <Field
      label={portion.kind === 'servings' ? portionName(language, 'servings', info) : t.result.amount(info.amountUnit ?? 'g')}
      editable={!busy} keyboardType="decimal-pad" selectTextOnFocus value={portion.value}
      onChangeText={(value) => changePortion({ kind: portion.kind, value })} />}
    <Text accessibilityLiveRegion="polite" accessibilityLabel={spoken(language, amountText)} style={styles.value}>
      {amountText}
    </Text>
    {servings === null && <Hint>{t.needed.amount}</Hint>}
    <OtherDay date={date} />
    <MealPills meal={meal} change={changeMeal} disabled={busy} />
    {asksKind && <KindAnswerQuestion answer={kindAnswer} />}
    <Columns>
      <Action title={t.result.edit} variant="soft" disabled={busy} onPress={onEdit} />
      <Action title={t.result.retake} variant="soft" disabled={busy} onPress={onRetake} />
    </Columns>
  </FormPage>;
}

const styles = StyleSheet.create({
  head: { gap: 4 },
  title: { fontSize: 24, lineHeight: 32, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  shared: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  energy: { fontSize: 36, lineHeight: 44, fontWeight: '600' },
  unit: { fontSize: 16, color: colors.muted },
  value: { fontSize: 17, lineHeight: 25, fontWeight: '600' },
  text: { fontSize: 16, lineHeight: 23 },
  label: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
});
