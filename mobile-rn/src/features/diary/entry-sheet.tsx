import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, Body, colors, Field, Message } from '../../components/ui';
import { ApiError } from '../../lib/api-client';
import { useSession } from '../account/session';
import { LogFoodSheet } from '../food/log-food-controls';
import { useLabelLanguage } from '../labels/language';
import {
  createDiaryApi, entriesForMeal, entryAmount, entryName, hundredths, known, knownSaltG, meals, refreshDiaryViews, rescaled,
  type EntryChanges, type LoggedFood, type Meal,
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

/** `day` and `meal` are where the entry was when the sheet opened. */
export type EditedEntry = { entry: LoggedFood; meal: Meal; day: string };

export function EntrySheet({ entry, meal: savedMeal, day, removing, onRemove, onClose }: EditedEntry & {
  removing: boolean; onRemove(name: string): void; onClose(): void;
}) {
  const { api } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  const name = entryName(entry, t.unnamed);
  const savedServings = known(entry.numberOfServings);
  const savedSize = known(entry.servingSize);
  const hasAmount = entryAmount(entry) > 0;
  // A saved meal is logged with size 1 and the unit "meal": only the number of servings means something.
  const hasSize = savedSize !== undefined && entry.unit !== 'meal';
  const [servingsText, setServingsText] = useState(() => typedNumber(language, savedServings ?? 1));
  const [sizeText, setSizeText] = useState(() => typedNumber(language, savedSize ?? 1));
  const [meal, setMeal] = useState(savedMeal);
  const servings = typedAmount(servingsText, MOST_SERVINGS);
  const size = hasSize ? typedAmount(sizeText, LARGEST_SIZE) : savedSize;
  const valid = !hasAmount || (servings !== undefined && (!hasSize || size !== undefined));

  const changes: EntryChanges = {};
  if (meal !== savedMeal) changes.meal = meal;
  if (hasAmount && servings !== undefined && hundredths(servings) !== savedServings) changes.numberOfServings = servings;
  if (hasAmount && hasSize && size !== undefined && hundredths(size) !== savedSize) changes.servingSize = size;

  let figures = figuresText(language, known(entry.calories), knownSaltG(entry.sodiumMg));
  if (!valid) figures = figuresText(language, undefined, undefined);
  else if (hasAmount) {
    const next = rescaled(entry, servings!, size);
    figures = figuresText(language, next.calories, knownSaltG(next.sodiumMg));
  }

  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: (wanted: EntryChanges) => confirmSave({
      api, day,
      save: () => createDiaryApi(api).updateEntry(entry.id, wanted),
      arrived: (diary) => {
        const saved = entriesForMeal(diary, wanted.meal ?? savedMeal).find(({ id }) => id === entry.id);
        return Boolean(saved) && (['numberOfServings', 'servingSize'] as const).every((field) =>
          wanted[field] === undefined || known(saved![field]) === hundredths(wanted[field]));
      },
    }),
    onSuccess: onClose,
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
    {hasAmount && <Field label={t.servings} value={servingsText} onChangeText={setServingsText}
      keyboardType="decimal-pad" editable={!save.isPending} selectTextOnFocus />}
    {hasAmount && hasSize && <Field label={t.servingSize(entry.unit?.trim())} value={sizeText} onChangeText={setSizeText}
      keyboardType="decimal-pad" editable={!save.isPending} selectTextOnFocus />}
    <Body>{t.meal}</Body>
    <View accessibilityRole="radiogroup" accessibilityLabel={t.meal} style={styles.meals}>
      {meals.map((option) => {
        const checked = option === meal;
        return <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked }} disabled={save.isPending}
          onPress={() => setMeal(option)} style={[styles.meal, checked && styles.chosen]}>
          <Text style={[styles.mealText, checked && styles.chosenText]}>{t.meals[option]}</Text>
        </Pressable>;
      })}
    </View>
    <Text accessibilityLabel={spoken(language, figures)} style={styles.figures}>{figures}</Text>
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
