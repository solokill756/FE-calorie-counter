import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Bar } from '../../components/figures';
import { Action, colors, Field, type MaterialIconName, Message, Sheet, Text, TextInput } from '../../components/ui';
import { ApiError } from '../../lib/api-client';
import { useSession } from '../account/session';
import { isServing } from '../food/serving-unit';
import { confirmNutritionLog } from '../food/warning-dialog';
import { useLabelLanguage } from '../labels/language';
import { saltG } from '../nutrition/salt';
import {
  amountFactor, createDiaryApi, entriesForMeal, entryAmount, entryName, hundredths, known, knownSaltG, meals, nutrientsOf,
  refreshDiaryViews, rescaled,
  type Dashboard, type Diary, type EntryChanges, type LoggedFood, type Meal,
} from './api';
import { confirmSave, refreshAfterSave } from './confirm-save';
import { OtherDay } from './other-day';
import { failureText, figuresText, showNumber, spoken, todayCopy, typedNumber } from './today-copy';

/** The amounts the server accepts. */
const SMALLEST = 0.01;
const MOST_SERVINGS = 1000;
const LARGEST_SIZE = 100_000;
/** What one tap on − or + changes. */
const STEP = 0.5;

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
  const { fontScale } = useWindowDimensions();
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

  let shown: { calories?: number; sodiumMg?: number } = {};
  if (valid) {
    shown = hasAmount ? rescaled(entry, servings!, size) : { calories: known(entry.calories), sodiumMg: known(entry.sodiumMg) };
  }
  const salt = knownSaltG(shown.sodiumMg, entry.food?.source);
  const saltMax = known(client.getQueryData<Dashboard>(['dashboard', day])?.healthNutrients?.sodium.max) || undefined;
  const saltPart = salt !== undefined && saltMax !== undefined ? shown.sodiumMg! / saltMax : undefined;
  const saltNote = saltPart === undefined ? undefined : saltPart > 1
    ? t.saltShareOver(showNumber(language, saltG(saltMax!), 1)) : t.saltShare(showNumber(language, saltPart * 100));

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

  function step(change: number) {
    const next = servings === undefined ? undefined : hundredths(servings + change);
    const possible = next !== undefined && next >= SMALLEST && next <= MOST_SERVINGS;
    return { disabled: !possible || save.isPending, onPress: () => setTypedServings(typedNumber(language, next!)) };
  }

  return <Sheet onClose={close} closeLabel={t.close} closable={!save.isPending}>
    <View>
      <Text accessibilityRole="header" style={styles.title}>{name}</Text>
      <OtherDay date={day} style={styles.day} />
    </View>
    <View accessible accessibilityLiveRegion="polite" style={styles.figures}
      accessibilityLabel={spoken(language, [figuresText(language, shown.calories, salt), saltNote].filter(Boolean).join('. '))}>
      <View style={styles.energyRow}>
        <Text style={styles.energy}>{showNumber(language, shown.calories)} <Text style={styles.unit}>kcal</Text></Text>
        <Text style={[styles.salt, saltPart !== undefined && saltPart >= 0.5 && styles.muchSalt]}>
          {`${t.salt} ${showNumber(language, salt, 1)}${salt === undefined ? '' : ' g'}`}
        </Text>
      </View>
      {saltNote && <>
        <Bar value={saltPart} max={1} color={colors.salt} />
        <Text style={styles.saltNote}>{saltNote}</Text>
      </>}
    </View>
    {hasAmount && <View style={styles.servings}>
      <Text style={styles.servingsLabel}>{t.servings}</Text>
      <View style={styles.stepper}>
        <Step label={t.lessServings} icon="remove" {...step(-STEP)} />
        <TextInput accessibilityLabel={t.servings} value={servingsText} onChangeText={setTypedServings}
          keyboardType="decimal-pad" editable={!save.isPending} selectTextOnFocus style={[styles.count, { width: 84 * fontScale }]} />
        <Step label={t.moreServings} icon="add" {...step(STEP)} />
      </View>
    </View>}
    {hasAmount && hasSize && <Field label={t.servingSize(isServing(entry.unit) ? undefined : entry.unit?.trim())}
      value={sizeText} onChangeText={setTypedSize} keyboardType="decimal-pad" editable={!save.isPending} selectTextOnFocus />}
    <View accessibilityRole="radiogroup" accessibilityLabel={t.meal} style={styles.meals}>
      {meals.map((option) => {
        const checked = option === meal;
        return <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked }} disabled={save.isPending}
          onPress={() => setChosenMeal(option)} style={[styles.meal, checked && styles.chosen]}>
          <Text style={[styles.mealText, checked && styles.chosenText]}>{t.meals[option]}</Text>
        </Pressable>;
      })}
    </View>
    <Message error={save.isError && (gone ? t.entryGone : failureText(language, save.error))} />
    <Action title={save.isPending ? t.saving : t.save} onPress={submit}
      disabled={!valid || !Object.keys(changes).length || save.isPending || gone} />
    <View style={styles.others}>
      <View style={styles.other}>
        <Action title={t.remove} variant="danger" icon="delete-outline" disabled={save.isPending || removing || gone}
          onPress={() => onRemove(name)} />
      </View>
      <View style={styles.other}>
        <Action title={t.cancel} variant="text" disabled={save.isPending} onPress={close} />
      </View>
    </View>
  </Sheet>;
}

function Step({ label, icon, disabled, onPress }: {
  label: string; icon: MaterialIconName; disabled: boolean; onPress(): void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.step, (pressed || disabled) && styles.dimmed]}>
    <MaterialIcons name={icon} size={24} color={colors.action} />
  </Pressable>;
}

const styles = StyleSheet.create({
  title: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  day: { textAlign: 'left' },
  figures: { gap: 7 },
  energyRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 12 },
  energy: { fontSize: 44, lineHeight: 52, fontWeight: '600', letterSpacing: -1 },
  unit: { fontSize: 16, letterSpacing: 0 },
  salt: { fontSize: 16, lineHeight: 23, fontWeight: '600', paddingBottom: 13 },
  muchSalt: { color: colors.saltText },
  saltNote: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  servings: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  servingsLabel: { flexShrink: 1, fontSize: 16, lineHeight: 23, fontWeight: '600' },
  stepper: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.control },
  count: { flexShrink: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 16, borderWidth: 1,
    borderColor: colors.inputBorder, backgroundColor: colors.background, fontSize: 22, fontWeight: '600', textAlign: 'center' },
  meals: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  meal: { flexGrow: 1, maxWidth: '100%', minHeight: 44, paddingHorizontal: 8, paddingVertical: 6, alignItems: 'center',
    justifyContent: 'center', borderRadius: 22, backgroundColor: colors.control },
  chosen: { backgroundColor: colors.action },
  mealText: { fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' },
  chosenText: { color: colors.onAction },
  others: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: -8 },
  other: { flexGrow: 1, flexBasis: '40%' },
  dimmed: { opacity: 0.65 },
});
