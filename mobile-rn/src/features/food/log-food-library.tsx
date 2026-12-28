import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, type PropsWithChildren } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, colors, Loading, Message } from '../../components/ui';
import { useSession } from '../account/session';
import { mealLabels, type Meal } from '../diary/api';
import { createRecipeApi } from '../recipes/api';
import { createFoodApi, type FoodDetails, type SavedMeal } from './api';
import { foodBlue, FoodRow, FoodSearchField, FoodTile } from './log-food-controls';
import { formatDisplayNumber } from '../../lib/format-display-number';

export const logFoodTabs = ['All', 'My Meals', 'My Recipes', 'My Foods'] as const;
export type LogFoodTab = (typeof logFoodTabs)[number];
type LibraryTab = Exclude<LogFoodTab, 'All'>;

function LibraryRow({ name, imageUrl, metadata, onOpen, children }: PropsWithChildren<{
  name: string; imageUrl?: string | null; metadata: string; onOpen(): void;
}>) {
  return <View style={styles.item}>
    <Pressable accessibilityRole="button" accessibilityLabel={name} style={styles.itemMain} onPress={onOpen}>
      <View style={styles.thumb}>
        {imageUrl ? <Image source={{ uri: imageUrl }} style={styles.image} /> :
          <MaterialIcons name="restaurant" size={24} color={foodBlue} />}
      </View>
      <View style={styles.itemText}>
        <Text style={styles.itemTitle}>{name}</Text>
        <Text style={styles.meta}>{metadata}</Text>
      </View>
    </Pressable>
    {children}
  </View>;
}

export function LogFoodLibrary({ tab, date, meal, disabled, addedId, onOpenFood, onAddFood, onAddMeal, onQuick }: {
  tab: LibraryTab; date: string; meal: Meal; disabled: boolean; addedId?: number;
  onOpenFood(food: FoodDetails): void; onAddFood(food: FoodDetails): void; onAddMeal(meal: SavedMeal): void; onQuick(): void;
}) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const service = createFoodApi(api);
  const recipeService = createRecipeApi(api);
  const [filters, setFilters] = useState<Partial<Record<LibraryTab, string>>>({});
  const [communityModes, setCommunityModes] = useState<Partial<Record<LibraryTab, boolean>>>({});
  const community = communityModes[tab] === true;
  const filter = filters[tab] ?? '';
  const needle = filter.trim().toLowerCase();
  const foodList = useQuery({ queryKey: ['foods', 'mine'], queryFn: service.listMyFoods, enabled: tab === 'My Foods' });
  const mealList = useQuery({
    queryKey: community ? ['meals', 'community'] : ['meals'],
    queryFn: community ? service.listCommunityMeals : service.listMeals, enabled: tab === 'My Meals',
  });
  const recipes = useQuery({
    queryKey: community ? ['recipes', 'community'] : ['recipes'],
    queryFn: community ? recipeService.listCommunity : recipeService.list, enabled: tab === 'My Recipes',
  });
  const convert = useMutation({
    mutationFn: recipeService.convert,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['meals'] }),
  });
  const copy = useMutation({
    mutationFn: service.copyPreviousMeal,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['meals'] }),
  });

  function matches(name: string) { return name.toLowerCase().includes(needle); }
  function openMeal(edit?: string) { router.push({ pathname: '/meals', params: { date, meal, ...(edit ? { edit } : {}) } }); }
  const activeQuery = tab === 'My Foods' ? foodList : tab === 'My Meals' ? mealList : recipes;
  const foods = foodList.data?.items.filter((food) => matches(food.description) || matches(food.brandName ?? ''));
  const savedMeals = mealList.data?.items.filter((item) => matches(item.name));
  const savedRecipes = recipes.data?.filter((item) => matches(item.name));
  const count = tab === 'My Foods' ? foods?.length : tab === 'My Meals' ? savedMeals?.length : savedRecipes?.length;

  return <>
    {tab === 'My Foods' && <View style={styles.tiles}>
      <FoodTile title="Create a Food" icon="add-circle-outline"
        onPress={() => router.push({ pathname: '/food/my', params: { date, meal, edit: 'new' } })} />
      <FoodTile title="Quick add" icon="flash-on" onPress={onQuick} />
    </View>}
    {tab === 'My Meals' && <View style={styles.tiles}>
      <FoodTile title="Create a Meal" icon="restaurant" onPress={() => openMeal('new')} />
      <FoodTile title="Copy Previous Meal" icon="history" disabled={copy.isPending}
        onPress={() => copy.mutate('Copy of ' + mealLabels[meal])} />
    </View>}
    {tab === 'My Recipes' && <View style={styles.tiles}>
      <FoodTile title="Suggest recipe" icon="auto-awesome" onPress={() =>
        router.push({ pathname: '/recipes', params: { suggest: '1' } })} />
      <FoodTile title="AI photo recipe" icon="image-search" onPress={() => router.push('/recipes/photo')} />
    </View>}
    <View style={styles.tools}>
      <View style={styles.searchWrap}>
        <FoodSearchField value={filter} change={(value) => setFilters((previous) => ({ ...previous, [tab]: value }))}
          placeholder={community ? 'Search community ' + (tab === 'My Meals' ? 'meals' : 'recipes') : 'Search ' + tab.toLowerCase()} />
      </View>
      {tab !== 'My Foods' && <Pressable accessibilityRole="switch" accessibilityLabel="Community"
        accessibilityState={{ checked: community }} style={[styles.chip, community && styles.chipActive]}
        onPress={() => setCommunityModes((previous) => ({ ...previous, [tab]: !community }))}>
        <Text style={styles.chipText}>{community ? 'Community' : tab}</Text>
      </Pressable>}
    </View>
    {activeQuery.isPending && <Loading />}
    <Message error={activeQuery.error ?? (tab === 'My Meals' ? copy.error : tab === 'My Recipes' ? convert.error : undefined)}
      retry={activeQuery.error ? () => void activeQuery.refetch() : undefined} />
    {tab === 'My Meals' && copy.isSuccess && <Text accessibilityLiveRegion="polite" style={styles.meta}>Copied previous meal.</Text>}
    {count === 0 && <Text style={styles.empty}>{needle ? 'No results found' : community ? 'No community items found.' :
      tab === 'My Foods' ? 'No saved foods.' : tab === 'My Meals' ? 'No saved meals.' : 'No saved recipes.'}</Text>}
    {tab === 'My Foods' && foods?.map((food) => <FoodRow key={food.id} food={food} busy={disabled}
      added={addedId === food.id} onOpen={() => onOpenFood(food)} onAdd={() => onAddFood(food)} />)}
    {tab === 'My Meals' && savedMeals?.map((item) => <LibraryRow key={item.id} name={item.name}
      imageUrl={item.imageUrl} metadata={formatDisplayNumber(item.nutritionSummary?.calories ?? 0) + ' kcal'}
      onOpen={community ? () => onAddMeal(item) : () => openMeal(String(item.id))}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Add ' + item.name} disabled={disabled}
        onPress={() => onAddMeal(item)} hitSlop={5} style={styles.add}>
        <MaterialIcons name="add" size={22} color={colors.surface} />
      </Pressable>
    </LibraryRow>)}
    {tab === 'My Recipes' && savedRecipes?.map((item) => <LibraryRow key={item.id} name={item.name}
      imageUrl={item.imageUrl} metadata={item.servings + ' servings'}
      onOpen={() => router.push({ pathname: '/recipes/[id]', params: { id: String(item.id) } })}>
      {!community && <Action title="Convert" variant="outline" disabled={convert.isPending}
        onPress={() => convert.mutate(item.id)} />}
    </LibraryRow>)}
    {tab === 'My Recipes' && convert.isSuccess && <Text accessibilityLiveRegion="polite" style={styles.meta}>Meal saved in My Meals.</Text>}
    {tab === 'My Foods' && <Action title="Manage my foods" variant="text" onPress={() => router.push('/food/my')} />}
    {tab === 'My Meals' && !community && <Action title="Manage my meals" variant="text" onPress={() => openMeal()} />}
    {tab === 'My Recipes' && !community && <Action title="Manage recipes" variant="text" onPress={() => router.push('/recipes')} />}
  </>;
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 12 },
  tools: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  searchWrap: { flex: 1, minWidth: 145 },
  chip: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 20, paddingHorizontal: 8,
    borderWidth: 1, borderColor: '#BBDEFB', backgroundColor: colors.surface },
  chipActive: { backgroundColor: '#E3F2FD' },
  chipText: { fontSize: 12, color: foodBlue, fontWeight: '600' },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  itemMain: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemText: { flex: 1, gap: 3 },
  thumb: { width: 44, height: 44, borderRadius: 8, overflow: 'hidden', backgroundColor: '#E3F2FD',
    alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  itemTitle: { fontSize: 15, color: colors.ink, fontWeight: '600' },
  meta: { fontSize: 13, color: colors.muted },
  add: { width: 36, height: 36, borderRadius: 18, backgroundColor: foodBlue, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: colors.muted, fontSize: 14, paddingVertical: 24 },
});
