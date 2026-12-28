import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, Body, colors, Field, Message } from '../../components/ui';
import { ApiError } from '../../lib/api-client';
import { useSession } from '../account/session';
import { LogFoodSheet } from '../food/log-food-controls';
import { isServing } from '../food/serving-unit';
import { confirmNutritionLog } from '../food/warning-dialog';
import { useLabelLanguage } from '../labels/language';
import {
  amountFactor, createDiaryApi, entriesForMeal, entryAmount, entryName, hundredths, known, knownSaltG, meals, nutrientsOf,
  refreshDiaryViews, rescaled,
  type Diary, type EntryChanges, type LoggedFood, type Meal,
} from './api';
import { confirmSave, refreshAfterSave } from './confirm-save';
import { OtherDay } from './other-day';
import { failureText, figuresText, spoken, todayCopy, typedNumber } from './today-copy';

/** The amounts the server accepts. */
const SMALLEST = 0.01;
const MOST_SERVINGS = 1000;
const LARGEST_SIZE = 100_000;

function typedAmount(text: string, largest: number) {
  const value = Number(text.trim().replace(',', '.'));
  return value >= SMALLEST && value <= largest ? value : undefined;
}

/** `entry` and `meal` as the diary has them now; they may change while the sheet is open. */
export type EditedEntry = { entry: LoggedFood; meal: Meal; day: string };

/** The tapped entry as its day has it now, or as it was when it is no longer there. */
export function currentEntry(diary: Diary | undefined, tapped: EditedEntry): EditedEntry {
  for (const meal of diary ? meals : []) {
    const entry = entriesForMeal(diary!, meal).find(({ id }) => id === tapped.entry.id);
    if (entry) return { ...tapped, entry, meal };
  }
  return tapped;
}

export function EntrySheet({ entry, meal: savedMeal, day, removing, onRemove, onClose }: EditedEntry & {
  removing: boolean; onRemove(name: string): void; onClose(): void;
}) {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  const name = entryName(entry, t.unnamed);
  const savedServings = known(entry.numberOfServings);
  const savedSize = known(entry.servingSize);
  const hasAmount = entryAmount(entry) > 0;
  // A saved meal is logged with size 1 and the unit "meal": only the number of servings means something.
  const hasSize = savedSize !== undefined && entry.unit !== 'meal';
  // Only what the person changed; the rest follows the diary.
  const [typedServings, setTypedServings] = useState<string>();
  const [typedSize, setTypedSize] = useState<string>();
  const [chosenMeal, setChosenMeal] = useState<Meal>();
  const servingsText = typedServings ?? typedNumber(language, savedServings ?? 1);
  const sizeText = typedSize ?? typedNumber(language, savedSize ?? 1);
  const meal = chosenMeal ?? savedMeal;
  const servings = typedAmount(servingsText, MOST_SERVINGS);
  const size = hasSize ? typedAmount(sizeText, LARGEST_SIZE) : savedSize;
  const valid = !hasAmount || (servings !== undefined && (!hasSize || size !== undefined));

  const changes: EntryChanges = {};
  if (meal !== savedMeal) changes.meal = meal;
  if (hasAmount && valid && (hundredths(servings!) !== savedServings || (hasSize && hundredths(size!) !== savedSize))) {
    changes.numberOfServings = servings;
    // Both, so that the result is what the preview says even if the entry was just changed elsewhere.
    if (hasSize) changes.servingSize = size;
  }

  let figures = figuresText(language, known(entry.calories), knownSaltG(entry.sodiumMg));
  if (!valid) figures = figuresText(language, undefined, undefined);
  else if (hasAmount) {
    const next = rescaled(entry, servings!, size);
    figures = figuresText(language, next.calories, knownSaltG(next.sodiumMg));
  }

  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: async (wanted: EntryChanges) => {
      const added = wanted.numberOfServings === undefined ? 0
        : amountFactor(entry, wanted.numberOfServings, wanted.servingSize ?? savedSize) - 1;
      const shown = client.getQueryData<Diary>(['diary', day]);
      if (added > 0 && !(await confirmNutritionLog(language, shown, nutrientsOf([entry], added), profile))) return false;
      await confirmSave({
        api, day,
        save: () => createDiaryApi(api).updateEntry(entry.id, wanted),
        arrived: (diary) => {
          const saved = (wanted.meal ? [wanted.meal] : meals).flatMap((place) => entriesForMeal(diary, place))
            .find(({ id }) => id === entry.id);
          return Boolean(saved) && (['numberOfServings', 'servingSize'] as const).every((field) =>
            wanted[field] === undefined || known(saved![field]) === hundredths(wanted[field]));
        },
      });
      return true;
    },
    onSuccess: (saved) => { if (saved) onClose(); },
    onSettled: async (_data, error) => {
      saving.current = false;
      await refreshAfterSave(error, refreshDiaryViews(client, day));
    },
  });
  const gone = save.error instanceof ApiError && save.error.status === 404;

  function submit() {
    if (saving.current) return;
    saving.current = true;
    Keyboard.dismiss();
    save.mutate(changes);
  }
  function close() {
    if (!save.isPending) onClose();
  }

  return <LogFoodSheet title={name} open close={close} closeLabel={t.close}>
    <OtherDay date={day} style={styles.day} />
    {hasAmount && <Field label={t.servings} value={servingsText} onChangeText={setTypedServings}
      keyboardType="decimal-pad" editable={!save.isPending} selectTextOnFocus />}
    {hasAmount && hasSize && <Field label={t.servingSize(isServing(entry.unit) ? undefined : entry.unit?.trim())} value={sizeText} onChangeText={setTypedSize}
      keyboardType="decimal-pad" editable={!save.isPending} selectTextOnFocus />}
    <Body>{t.meal}</Body>
    <View accessibilityRole="radiogroup" accessibilityLabel={t.meal} style={styles.meals}>
      {meals.map((option) => {
        const checked = option === meal;
        return <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked }} disabled={save.isPending}
          onPress={() => setChosenMeal(option)} style={[styles.meal, checked && styles.chosen]}>
          <Text style={[styles.mealText, checked && styles.chosenText]}>{t.meals[option]}</Text>
        </Pressable>;
      })}
    </View>
    <Text accessibilityLiveRegion="polite" accessibilityLabel={spoken(language, figures)} style={styles.figures}>{figures}</Text>
    <Message error={save.isError && (gone ? t.entryGone : failureText(language, save.error))} />
    <Action title={save.isPending ? t.saving : t.save} onPress={submit}
      disabled={!valid || !Object.keys(changes).length || save.isPending || gone} />
    <Action title={t.remove} variant="outline" icon="delete-outline" disabled={save.isPending || removing || gone}
      onPress={() => onRemove(name)} />
    <Action title={t.cancel} variant="text" disabled={save.isPending} onPress={close} />
  </LogFoodSheet>;
}

const styles = StyleSheet.create({
  day: { textAlign: 'left' },
  meals: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  meal: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: colors.line },
  chosen: { borderColor: colors.action, backgroundColor: colors.actionContainer },
  mealText: { color: colors.ink, fontSize: 15 },
  chosenText: { fontWeight: '600' },
  figures: { color: colors.ink, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
