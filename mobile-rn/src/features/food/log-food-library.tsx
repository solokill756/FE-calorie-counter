import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState, type PropsWithChildren } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { colors, IconAction, Loading, Message, Text } from '../../components/ui';
import { uiCopy } from '../../components/ui-copy';
import { ApiError } from '../../lib/api-client';
import { useSession } from '../account/session';
import type { Meal } from '../diary/api';
import { isRefusal, isReusedId } from '../diary/confirm-save';
import { unlessRemoved, useSendOnce } from '../diary/send-once';
import { todayCopy } from '../diary/today-copy';
import { useLabelLanguage } from '../labels/language';
import { createFoodApi, foodTitle, refreshFoods, type FoodDetails, type SavedMeal } from './api';
import { foodCopy, foodNumber } from './food-copy';
import { FoodRow, FoodSearchField, FoodTile } from './log-food-controls';

export const logFoodTabs = ['All', 'Mine'] as const;
export type LogFoodTab = (typeof logFoodTabs)[number];

type Entry = { kind: 'food'; name: string; item: FoodDetails } | { kind: 'meal'; name: string; item: SavedMeal };

const keyOf = ({ kind, item }: Entry) => kind + '-' + item.id;
const titleOf = (entry: Entry) => entry.kind === 'food' ? foodTitle(entry.item) : entry.name;

/** The person's own foods and saved meals in one list. */
export function LogFoodLibrary({ meal, disabled, addedId, onOpenFood, onAddFood, onAddMeal }: {
  meal: Meal; disabled: boolean; addedId?: number;
  onOpenFood(food: FoodDetails): void; onAddFood(food: FoodDetails): void; onAddMeal(meal: SavedMeal): void;
}) {
  const { api } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const today = todayCopy[language];
  const t = foodCopy[language].mine;
  const service = createFoodApi(api);
  const [filter, setFilter] = useState('');
  const foods = useQuery({ queryKey: ['foods', 'mine'], queryFn: service.listMyFoods });
  const savedMeals = useQuery({ queryKey: ['meals'], queryFn: service.listMeals });
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const copying = useRef(false);
  const deleting = useRef(new Set<string>());
  const [deleteError, setDeleteError] = useState<Error>();
  const { sendOnce } = useSendOnce();
  const copy = useMutation({
    mutationFn: async (name: string) => {
      const listed = savedMeals.data?.items ?? [];
      const { id } = await sendOnce({ name }, (requestId) => service.copyPreviousMeal(name, requestId),
        (meal) => unlessRemoved(service.getMeal(meal.id)));
      return { isNew: !listed.some((item) => item.id === id) };
    },
    onSuccess: () => refreshFoods(client),
    // The reply may have been lost after the meal was copied: the list shows it.
    onError: () => void refreshFoods(client),
    onSettled: () => { copying.current = false; },
  });
  const remove = useMutation({
    mutationFn: async ({ kind, item }: Entry) => {
      try {
        await (kind === 'food' ? service.deleteFood(item.id) : service.deleteMeal(item.id));
      } catch (error) {
        // Already deleted, here or on the web.
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    },
    onSuccess: async (_, { kind, item }) => {
      await refreshFoods(client);
      client.setQueryData<{ items: { id: number }[] }>(kind === 'food' ? ['foods', 'mine'] : ['meals'],
        (list) => list && { ...list, items: list.items.filter(({ id }) => id !== item.id) });
    },
    onError: (failure) => {
      setDeleteError(failure);
      // It may be gone all the same: the list tells.
      if (!isRefusal(failure)) void refreshFoods(client);
    },
    onSettled: (_, __, entry) => { deleting.current.delete(keyOf(entry)); },
  });

  // Only a second tap for the same entry is left out; every other confirmed delete is sent.
  function deleteOnce(entry: Entry) {
    if (deleting.current.has(keyOf(entry))) return;
    if (!deleting.current.size) setDeleteError(undefined);
    deleting.current.add(keyOf(entry));
    remove.mutate(entry);
  }
  function copyOnce() {
    if (copying.current) return;
    copying.current = true;
    copy.mutate(t.copyName(today.meals[meal]));
  }
  function confirmDelete(entry: Entry) {
    Alert.alert(t.kinds[entry.kind].removeQuestion, titleOf(entry), [
      { text: today.cancel, style: 'cancel' },
      { text: t.remove, style: 'destructive', onPress: () => deleteOnce(entry) },
    ]);
  }
  function openMeal(edit: string) { router.push({ pathname: '/meals', params: { edit } }); }
  function openFood(edit: string) { router.push({ pathname: '/food/my', params: { edit } }); }

  const needle = filter.trim().toLowerCase();
  const matches = (text?: string | null) => Boolean(text?.toLowerCase().includes(needle));
  const entries: Entry[] = [
    ...(foods.data?.items ?? []).filter((item) => matches(item.description) || matches(item.brandName))
      .map((item) => ({ kind: 'food' as const, name: item.description, item })),
    ...(savedMeals.data?.items ?? []).filter((item) => matches(item.name))
      .map((item) => ({ kind: 'meal' as const, name: item.name, item })),
  ].sort((first, second) => first.name.localeCompare(second.name));
  const busy = disabled || remove.isPending;
  let error: string | undefined;
  if (deleteError) error = isRefusal(deleteError) ? today.removeFailed : today.removeUnknown;
  else if (isReusedId(copy.error)) error = uiCopy[language].reused;
  else if (copy.error instanceof ApiError && copy.error.status === 404) error = t.nothingToCopy;
  else if (copy.isError) error = isRefusal(copy.error) ? today.copyFailed : t.copyUnknown;

  function buttons(entry: Entry) {
    return <View style={styles.buttons}>
      <IconAction label={t.kinds[entry.kind].edit(titleOf(entry))} icon="edit" disabled={busy}
        onPress={() => (entry.kind === 'food' ? openFood : openMeal)(String(entry.item.id))} />
      <IconAction label={t.kinds[entry.kind].remove(titleOf(entry))} icon="delete-outline" color={colors.error} disabled={busy}
        onPress={() => confirmDelete(entry)} />
    </View>;
  }

  return <>
    <View style={styles.tiles}>
      <FoodTile title={t.createFood} icon="add-circle-outline" onPress={() => openFood('new')} />
      <FoodTile title={t.createMeal} icon="restaurant" onPress={() => openMeal('new')} />
      <FoodTile title={t.copyPrevious} icon="history" disabled={copy.isPending}
        onPress={copyOnce} />
    </View>
    <FoodSearchField value={filter} change={setFilter} placeholder={t.placeholder} />
    {(foods.isPending || savedMeals.isPending) && <Loading />}
    <Message error={foods.isError && t.foodsFailed} retry={() => void foods.refetch()} />
    <Message error={savedMeals.isError && t.mealsFailed} retry={() => void savedMeals.refetch()} />
    <Message error={error} />
    {copy.isSuccess && <Text accessibilityLiveRegion="polite" style={styles.meta}>{copy.data.isNew ? t.copied : t.copiedBefore}</Text>}
    {foods.data && savedMeals.data && !entries.length && <Text style={styles.empty}>
      {needle ? foodCopy[language].search.empty : t.empty}</Text>}
    <View>
      {entries.map((entry) => entry.kind === 'food'
        ? <FoodRow key={keyOf(entry)} food={entry.item} labelled busy={busy} added={addedId === entry.item.id}
          onOpen={() => onOpenFood(entry.item)} onAdd={() => onAddFood(entry.item)}>{buttons(entry)}</FoodRow>
        : <MealRow key={keyOf(entry)} meal={entry.item} busy={busy} onOpen={() => openMeal(String(entry.item.id))}
          onAdd={() => onAddMeal(entry.item)}>{buttons(entry)}</MealRow>)}
    </View>
  </>;
}

function MealRow({ meal, busy, onOpen, onAdd, children }: PropsWithChildren<{
  meal: SavedMeal; busy: boolean; onOpen(): void; onAdd(): void;
}>) {
  const { language } = useLabelLanguage();
  const { kinds, unknownEnergy } = foodCopy[language].mine;
  const calories = meal.nutritionSummary?.calories;
  const energy = calories == null ? undefined : foodNumber(language, calories) + ' kcal';
  return <View style={styles.block}>
    <View style={styles.item}>
      <Pressable accessibilityRole="button" accessibilityLabel={[meal.name, kinds.meal.label, energy ?? unknownEnergy].join(', ')}
        style={styles.itemMain} disabled={busy} onPress={onOpen}>
        <View style={styles.thumb}>
          {meal.imageUrl ? <Image source={{ uri: meal.imageUrl }} style={styles.image} /> :
            <MaterialIcons name="restaurant" size={24} color={colors.action} />}
        </View>
        <View style={styles.itemText}>
          <Text style={styles.itemTitle}>{meal.name}</Text>
          <Text style={styles.kind}>{kinds.meal.label}</Text>
          <Text style={styles.meta}>{energy ?? '—'}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={kinds.meal.add(meal.name)} disabled={busy}
        onPress={onAdd} hitSlop={5} style={styles.add}>
        <MaterialIcons name="add" size={22} color={colors.onAction} />
      </Pressable>
    </View>
    {children}
  </View>;
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 12 },
  buttons: { flexDirection: 'row' },
  block: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, gap: 12 },
  itemMain: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemText: { flex: 1, gap: 3 },
  thumb: { width: 44, height: 44, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  itemTitle: { fontSize: 16, color: colors.ink, fontWeight: '500' },
  kind: { fontSize: 12, fontWeight: '600', color: colors.carbs },
  meta: { fontSize: 13, color: colors.muted },
  add: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.action, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: colors.muted, fontSize: 14, paddingVertical: 24 },
});
