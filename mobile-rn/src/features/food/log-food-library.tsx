import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, IconAction, Loading, Message } from '../../components/ui';
import { ApiError } from '../../lib/api-client';
import { formatDisplayNumber } from '../../lib/format-display-number';
import { useSession } from '../account/session';
import { mealLabels, type Meal } from '../diary/api';
import { createFoodApi, refreshFoods, type FoodDetails, type SavedMeal } from './api';
import { foodBlue, FoodRow, FoodSearchField, FoodTile } from './log-food-controls';

export const logFoodTabs = ['All', 'Mine'] as const;
export type LogFoodTab = (typeof logFoodTabs)[number];

type Entry = { kind: 'food'; name: string; item: FoodDetails } | { kind: 'meal'; name: string; item: SavedMeal };

/** The person's own foods and saved meals in one list. */
export function LogFoodLibrary({ date, meal, disabled, addedId, onOpenFood, onAddFood, onAddMeal }: {
  date: string; meal: Meal; disabled: boolean; addedId?: number;
  onOpenFood(food: FoodDetails): void; onAddFood(food: FoodDetails): void; onAddMeal(meal: SavedMeal): void;
}) {
  const { api } = useSession();
  const client = useQueryClient();
  const service = createFoodApi(api);
  const [filter, setFilter] = useState('');
  const foods = useQuery({ queryKey: ['foods', 'mine'], queryFn: service.listMyFoods });
  const savedMeals = useQuery({ queryKey: ['meals'], queryFn: service.listMeals });
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const changing = useRef(false);
  const copy = useMutation({
    mutationFn: service.copyPreviousMeal,
    onSuccess: () => refreshFoods(client),
    onSettled: () => { changing.current = false; },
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
    onSettled: () => { changing.current = false; },
  });

  function change(start: () => void) {
    if (changing.current) return;
    changing.current = true;
    start();
  }
  function confirmDelete(entry: Entry) {
    Alert.alert(`Delete ${entry.kind}?`, entry.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => change(() => remove.mutate(entry)) },
    ]);
  }
  function openMeal(edit: string) { router.push({ pathname: '/meals', params: { date, meal, edit } }); }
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

  function buttons(entry: Entry) {
    return <View style={styles.buttons}>
      <IconAction label={`Edit ${entry.kind}: ${entry.name}`} icon="edit" disabled={busy}
        onPress={() => (entry.kind === 'food' ? openFood : openMeal)(String(entry.item.id))} />
      <IconAction label={`Delete ${entry.kind}: ${entry.name}`} icon="delete-outline" color={colors.error} disabled={busy}
        onPress={() => confirmDelete(entry)} />
    </View>;
  }

  return <>
    <View style={styles.tiles}>
      <FoodTile title="Create a Food" icon="add-circle-outline" onPress={() => openFood('new')} />
      <FoodTile title="Create a Meal" icon="restaurant" onPress={() => openMeal('new')} />
      <FoodTile title="Copy Previous Meal" icon="history" disabled={copy.isPending}
        onPress={() => change(() => copy.mutate('Copy of ' + mealLabels[meal]))} />
    </View>
    <FoodSearchField value={filter} change={setFilter} placeholder="Search my foods and meals" />
    {(foods.isPending || savedMeals.isPending) && <Loading />}
    <Message error={foods.error} retry={() => void foods.refetch()} />
    <Message error={savedMeals.error} retry={() => void savedMeals.refetch()} />
    <Message error={remove.error ?? copy.error} />
    {copy.isSuccess && <Text accessibilityLiveRegion="polite" style={styles.meta}>Copied previous meal.</Text>}
    {foods.data && savedMeals.data && !entries.length && <Text style={styles.empty}>
      {needle ? 'No results found' : 'No saved foods or meals.'}</Text>}
    <View>
      {entries.map((entry) => entry.kind === 'food'
        ? <FoodRow key={'food-' + entry.item.id} food={entry.item} kind="Food" busy={busy} added={addedId === entry.item.id}
          onOpen={() => onOpenFood(entry.item)} onAdd={() => onAddFood(entry.item)}>{buttons(entry)}</FoodRow>
        : <View key={'meal-' + entry.item.id} style={styles.item}>
          <Pressable accessibilityRole="button" accessibilityLabel={entry.name + ', Meal'} style={styles.itemMain}
            disabled={busy} onPress={() => openMeal(String(entry.item.id))}>
            <View style={styles.thumb}>
              {entry.item.imageUrl ? <Image source={{ uri: entry.item.imageUrl }} style={styles.image} /> :
                <MaterialIcons name="restaurant" size={24} color={foodBlue} />}
            </View>
            <View style={styles.itemText}>
              <Text style={styles.itemTitle}>{entry.name}</Text>
              <Text style={styles.kind}>Meal</Text>
              <Text style={styles.meta}>{entry.item.nutritionSummary?.calories == null ? '—'
                : formatDisplayNumber(entry.item.nutritionSummary.calories) + ' kcal'}</Text>
            </View>
          </Pressable>
          {buttons(entry)}
          <Pressable accessibilityRole="button" accessibilityLabel={'Add ' + entry.name} disabled={busy}
            onPress={() => onAddMeal(entry.item)} hitSlop={5} style={styles.add}>
            <MaterialIcons name="add" size={22} color={colors.surface} />
          </Pressable>
        </View>)}
    </View>
  </>;
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 12 },
  buttons: { flexDirection: 'row' },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  itemMain: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemText: { flex: 1, gap: 3 },
  thumb: { width: 44, height: 44, borderRadius: 8, overflow: 'hidden', backgroundColor: '#E3F2FD',
    alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  itemTitle: { fontSize: 16, color: colors.ink, fontWeight: '500' },
  kind: { fontSize: 12, fontWeight: '600', color: '#6A1B9A' },
  meta: { fontSize: 13, color: colors.muted },
  add: { width: 36, height: 36, borderRadius: 18, backgroundColor: foodBlue, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: colors.muted, fontSize: 14, paddingVertical: 24 },
});
