import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Action, colors, IconAction, Loading, Message, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { unlessRemoved, useSendOnce } from '../../features/diary/send-once';
import { todayCopy, typedNumber } from '../../features/diary/today-copy';
import { createFoodApi, refreshFoods, type FoodDetails } from '../../features/food/api';
import { foodCopy, formFailure, withUnit } from '../../features/food/food-copy';
import { savedUnit, SERVING } from '../../features/food/serving-unit';
import { useLabelLanguage, type LabelLanguage } from '../../features/labels/language';
import { mainNutrientFields, nutrientFields, otherNutrientFields, type NutrientKey } from '../../features/nutrition/fields';
import { nutrientNames, nutrientUnit } from '../../features/nutrition/nutrient-names';
import { saltG, sodiumMgFromSalt } from '../../features/nutrition/salt';

/** Creates a food, or edits the one in `edit`. The list itself is the Mine tab of food search. */
export default function MyFood() {
  const { api } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const id = edit && edit !== 'new' ? Number(edit) : undefined;
  const food = useQuery({
    queryKey: ['food-form', id], enabled: id !== undefined, queryFn: () => createFoodApi(api).getFood(Number(id)),
    // Kept only while open and not refreshed with the lists, so the next edit starts from the saved values.
    gcTime: 0,
    // Opens at once, also offline, from the list the person came from.
    initialData: () => client.getQueryData<{ items: FoodDetails[] }>(['foods', 'mine'])?.items.find((item) => item.id === id),
  });
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag">
      {id === undefined || food.data ? <FoodForm key={id ?? 'new'} value={food.data} /> : <>
        <Stack.Screen options={{ title: foodCopy[language].food.edit }} />
        {food.isPending && <Loading />}
        <Message error={food.isError && foodCopy[language].form.loadFailed} retry={() => void food.refetch()} />
      </>}
    </ScrollView>
  );
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/food/search');
}

function savedText(language: LabelLanguage, food: FoodDetails | undefined, key: NutrientKey) {
  const value = food?.[key];
  if (value == null) return '';
  return typedNumber(language, key === 'sodiumMg' ? saltG(Number(value)) : Number(value));
}

// The server saves 0 for these when a new food leaves them out. Goes away once their columns can be null.
const zeroWhenEmpty: readonly NutrientKey[] = [
  'calories', 'proteinG', 'totalFatG', 'totalCarbohydratesG', 'sodiumMg', 'dietaryFibersG',
];
const macros: readonly NutrientKey[] = ['proteinG', 'totalFatG', 'totalCarbohydratesG'];

/** An empty field is unknown, which is not 0. */
function amountOf(text: string) {
  return text.trim() ? Number(text.trim().replace(',', '.')) : undefined;
}

function FoodForm({ value }: { value?: FoodDetails }) {
  const { api } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const copy = foodCopy[language];
  const t = copy.food;
  const sizeLabel = todayCopy[language].servingSize();
  const [saved] = useState(value);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>(() => ({
    description: saved?.description ?? '', brandName: saved?.brandName ?? '',
    servingSize: typedNumber(language, Number(saved?.servingSize ?? 1)),
    servingsPerContainer: typedNumber(language, Number(saved?.servingsPerContainer ?? 1)),
    ...Object.fromEntries(nutrientFields.map(([key]) => [key, savedText(language, saved, key)])),
  }));
  // Shown in the language of the app until it is typed over.
  const [typedUnit, setTypedUnit] = useState<string>();
  const unit = savedUnit(saved?.servingUnit ?? SERVING);
  const servingUnit = typedUnit ?? (unit === SERVING ? t.serving : unit);
  const set = (key: string) => (text: string) => setDraft((current) => ({ ...current, [key]: text }));
  const positive = (key: string) => {
    const amount = amountOf(draft[key]);
    return amount !== undefined && Number.isFinite(amount) && amount > 0;
  };
  const labels = (rows: readonly (typeof nutrientFields)[number][]) =>
    copy.form.list(rows.map(([key]) => nutrientNames[language][key]));
  const wrong = nutrientFields.filter(([key]) => {
    const amount = amountOf(draft[key]);
    return amount !== undefined && !(Number.isFinite(amount) && amount >= 0);
  });
  // Lists would show calories worked out from the macros, while the diary would get the saved 0.
  const needsCalories = !draft.calories.trim() && macros.some(positive);
  // The server skips what is missing or null in an edit, so a saved number can be changed but not removed.
  const emptied = nutrientFields.filter(([key]) => savedText(language, saved, key) && !draft[key].trim() &&
    !(key === 'calories' && needsCalories));
  const zeros = saved || needsCalories ? [] : mainNutrientFields.filter(([key]) => zeroWhenEmpty.includes(key) && !draft[key].trim());
  const notPositive = copy.form.list([['servingSize', sizeLabel], ['servingsPerContainer', t.perContainer]]
    .filter(([key]) => !positive(key)).map(([, label]) => label));
  const valid = Boolean(draft.description.trim() && servingUnit.trim() && !notPositive && !wrong.length && !needsCalories);

  // Only what was typed is sent: unknown stays unknown, and salt is not rounded again.
  // Calories always go along: what is shown may be worked out from the macros while the saved number is 0.
  function typedNutrients() {
    return Object.fromEntries(nutrientFields.flatMap(([key]) => {
      const amount = amountOf(draft[key]);
      if (amount === undefined) return [];
      if (key !== 'calories' && amount === amountOf(savedText(language, saved, key))) return [];
      return [[key, key === 'sodiumMg' ? sodiumMgFromSalt(amount) : amount]];
    }));
  }
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const { sendOnce } = useSendOnce();
  const save = useMutation({
    mutationFn: () => {
      const body = {
        description: draft.description.trim(), category: draft.description.trim(),
        brandName: draft.brandName.trim(), servingUnit: savedUnit(servingUnit), servingSize: amountOf(draft.servingSize),
        servingsPerContainer: amountOf(draft.servingsPerContainer), ...typedNutrients(),
      };
      const service = createFoodApi(api);
      return saved ? service.saveFood(body, saved.id) : sendOnce(body,
        (requestId) => service.saveFood({ ...body, requestId }), ({ id }) => unlessRemoved(service.getFood(id)));
    },
    onSuccess: async (item) => {
      await refreshFoods(client);
      client.setQueryData<{ items: FoodDetails[] }>(['foods', 'mine'],
        (list) => list && { ...list, items: [...list.items.filter(({ id }) => id !== item.id), item] });
    },
    onError: () => {
      saving.current = false;
      // The reply may have been lost after the food was stored: the list shows it, so the person can look.
      void refreshFoods(client);
    },
  });
  function submit() {
    if (saving.current) return;
    saving.current = true;
    Keyboard.dismiss();
    // Given here, so it is skipped when the person has already left the screen.
    save.mutate(undefined, { onSuccess: close });
  }
  const nutrientRow = ([key]: (typeof nutrientFields)[number]) => <FormRow key={key}
    label={withUnit(language, nutrientNames[language][key], nutrientUnit(language, key))} numeric placeholder="—"
    value={draft[key]} onChangeText={set(key)} />;

  return (
    <>
      <Stack.Screen options={{
        title: saved ? t.edit : t.create,
        headerStyle: { backgroundColor: colors.surface },
        headerBackVisible: false,
        headerLeft: () => <IconAction label={copy.form.back} icon="arrow-back" color={colors.ink}
          disabled={save.isPending} onPress={close} />,
        headerRight: () => <IconAction label={t.save} icon="check" disabled={!valid || save.isPending}
          onPress={submit} />,
      }} />
      <Message error={save.isError && formFailure(language, save.error, !saved)} />
      <View style={styles.fieldGroup}>
        <FormRow label={t.name} placeholder={t.nameHint} value={draft.description} onChangeText={set('description')} />
        <FormRow label={t.brand} placeholder={copy.quick.optional} value={draft.brandName} onChangeText={set('brandName')} />
        <FormRow label={sizeLabel} numeric value={draft.servingSize} onChangeText={set('servingSize')} />
        <FormRow label={t.servingUnit} value={servingUnit} onChangeText={setTypedUnit} />
        <FormRow label={t.perContainer} numeric value={draft.servingsPerContainer}
          onChangeText={set('servingsPerContainer')} />
      </View>
      <Message error={notPositive && t.aboveZero(notPositive)} />
      <SectionTitle>{t.perServing}</SectionTitle>
      <Message error={wrong.length > 0 && t.notNumbers(labels(wrong))} />
      <Message error={needsCalories && t.needsCalories} />
      {zeros.length > 0 && <Text accessibilityLiveRegion="polite" style={styles.note}>{t.savedAsZero(labels(zeros))}</Text>}
      {emptied.length > 0 && <Text accessibilityLiveRegion="polite" style={styles.note}>{t.notRemoved(labels(emptied))}</Text>}
      <View style={styles.fieldGroup}>{mainNutrientFields.map(nutrientRow)}</View>
      <Action title={more ? t.less : t.more} variant="text" expanded={more}
        onPress={() => setMore(!more)} />
      {more && <View style={styles.fieldGroup}>{otherNutrientFields.map(nutrientRow)}</View>}
    </>
  );
}

function FormRow({ label, value, onChangeText, numeric, placeholder }: {
  label: string; value: string; onChangeText(value: string): void; numeric?: boolean; placeholder?: string;
}) {
  return (
    <View style={styles.fieldRow}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
        keyboardType={numeric ? 'decimal-pad' : 'default'} placeholder={placeholder}
        placeholderTextColor={colors.muted} style={styles.fieldInput} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  note: { color: colors.muted, fontSize: 14 },
  fieldGroup: { borderColor: colors.line, borderWidth: 1, borderRadius: 12 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', minHeight: 58, marginHorizontal: 12, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  fieldLabel: { flex: 2, color: colors.ink, fontSize: 15, fontWeight: '500' },
  fieldInput: { flex: 3, minHeight: 48, color: colors.ink, textAlign: 'right', fontSize: 15 },
});
