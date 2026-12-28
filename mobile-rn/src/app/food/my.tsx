import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Action, colors, IconAction, Loading, Message, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createFoodApi, refreshFoods, type FoodDetails } from '../../features/food/api';
import { mainNutrientFields, nutrientFields, otherNutrientFields, type NutrientKey } from '../../features/nutrition/fields';
import { saltG, sodiumMgFromSalt } from '../../features/nutrition/salt';

/** Creates a food, or edits the one in `edit`. The list itself is the Mine tab of food search. */
export default function MyFood() {
  const { api } = useSession();
  const client = useQueryClient();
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
        <Stack.Screen options={{ title: 'Edit Food' }} />
        {food.isPending && <Loading />}
        <Message error={food.error} retry={() => void food.refetch()} />
      </>}
    </ScrollView>
  );
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/food/search');
}

const nutrientLabel = (key: NutrientKey, label: string) => key === 'sodiumMg' ? 'Salt' : label;

function savedText(food: FoodDetails | undefined, key: NutrientKey) {
  const value = food?.[key];
  if (value == null) return '';
  return String(key === 'sodiumMg' ? saltG(Number(value)) : value);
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
  const [saved] = useState(value);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>(() => ({
    description: saved?.description ?? '', brandName: saved?.brandName ?? '',
    servingSize: String(saved?.servingSize ?? '1'), servingUnit: saved?.servingUnit ?? 'serving',
    servingsPerContainer: String(saved?.servingsPerContainer ?? '1'),
    ...Object.fromEntries(nutrientFields.map(([key]) => [key, savedText(saved, key)])),
  }));
  const set = (key: string) => (text: string) => setDraft((current) => ({ ...current, [key]: text }));
  const positive = (key: string) => {
    const amount = amountOf(draft[key]);
    return amount !== undefined && Number.isFinite(amount) && amount > 0;
  };
  const labels = (rows: readonly (typeof nutrientFields)[number][]) =>
    rows.map(([key, , label]) => nutrientLabel(key, label)).join(', ');
  const wrong = nutrientFields.filter(([key]) => {
    const amount = amountOf(draft[key]);
    return amount !== undefined && !(Number.isFinite(amount) && amount >= 0);
  });
  // Lists would show calories worked out from the macros, while the diary would get the saved 0.
  const needsCalories = !draft.calories.trim() && macros.some(positive);
  // The server skips what is missing or null in an edit, so a saved number can be changed but not removed.
  const emptied = nutrientFields.filter(([key]) => savedText(saved, key) && !draft[key].trim() &&
    !(key === 'calories' && needsCalories));
  const zeros = saved || needsCalories ? [] : mainNutrientFields.filter(([key]) => zeroWhenEmpty.includes(key) && !draft[key].trim());
  const notPositive = [['servingSize', 'Serving size'], ['servingsPerContainer', 'Servings per container']]
    .filter(([key]) => !positive(key)).map(([, label]) => label).join(', ');
  const valid = Boolean(draft.description.trim() && draft.servingUnit.trim() && !notPositive && !wrong.length && !needsCalories);

  // Only what was typed is sent: unknown stays unknown, and salt is not rounded again.
  // Calories always go along: what is shown may be worked out from the macros while the saved number is 0.
  function typedNutrients() {
    return Object.fromEntries(nutrientFields.flatMap(([key]) => {
      const amount = amountOf(draft[key]);
      if (amount === undefined) return [];
      if (key !== 'calories' && amount === amountOf(savedText(saved, key))) return [];
      return [[key, key === 'sodiumMg' ? sodiumMgFromSalt(amount) : amount]];
    }));
  }
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: () => createFoodApi(api).saveFood({
      description: draft.description.trim(), category: draft.description.trim(),
      brandName: draft.brandName.trim(), servingUnit: draft.servingUnit.trim(), servingSize: amountOf(draft.servingSize),
      servingsPerContainer: amountOf(draft.servingsPerContainer), ...typedNutrients(),
    }, saved?.id),
    onSuccess: async (item) => {
      await refreshFoods(client);
      client.setQueryData<{ items: FoodDetails[] }>(['foods', 'mine'],
        (list) => list && { ...list, items: [...list.items.filter(({ id }) => id !== item.id), item] });
    },
    onError: () => {
      saving.current = false;
      // The reply may have been lost after the food was stored: the list shows it, so it is not made twice.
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
  const nutrientRow = ([key, , label, unit]: (typeof nutrientFields)[number]) => <FormRow key={key}
    label={`${nutrientLabel(key, label)} (${key === 'sodiumMg' ? 'g' : unit})`} numeric placeholder="—"
    value={draft[key]} onChangeText={set(key)} />;

  return (
    <>
      <Stack.Screen options={{
        title: saved ? 'Edit Food' : 'Create Food',
        headerStyle: { backgroundColor: colors.surface },
        headerBackVisible: false,
        headerLeft: () => <IconAction label="Go back" icon="arrow-back" color={colors.ink}
          disabled={save.isPending} onPress={close} />,
        headerRight: () => <IconAction label="Save food" icon="check" disabled={!valid || save.isPending}
          onPress={submit} />,
      }} />
      <Message error={save.error} />
      <View style={styles.fieldGroup}>
        <FormRow label="Food name" placeholder="e.g. Chicken soup" value={draft.description} onChangeText={set('description')} />
        <FormRow label="Brand" placeholder="Optional" value={draft.brandName} onChangeText={set('brandName')} />
        <FormRow label="Serving size" numeric value={draft.servingSize} onChangeText={set('servingSize')} />
        <FormRow label="Serving unit" value={draft.servingUnit} onChangeText={set('servingUnit')} />
        <FormRow label="Servings per container" numeric value={draft.servingsPerContainer}
          onChangeText={set('servingsPerContainer')} />
      </View>
      <Message error={notPositive && `Enter a number above 0 for: ${notPositive}.`} />
      <SectionTitle>Nutrition per serving</SectionTitle>
      <Message error={wrong.length > 0 && `Enter a number for: ${labels(wrong)}.`} />
      <Message error={needsCalories && 'Enter the calories too: this food has protein, carbs or fat.'} />
      {zeros.length > 0 && <Text accessibilityLiveRegion="polite" style={styles.note}>
        {`Left empty, these are saved as 0: ${labels(zeros)}.`}</Text>}
      {emptied.length > 0 && <Text accessibilityLiveRegion="polite" style={styles.note}>
        {`A saved number can be changed but not removed. These stay as they were: ${labels(emptied)}.`}</Text>}
      <View style={styles.fieldGroup}>{mainNutrientFields.map(nutrientRow)}</View>
      <Action title={more ? 'Fewer nutrients' : 'More nutrients'} variant="text" expanded={more}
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
