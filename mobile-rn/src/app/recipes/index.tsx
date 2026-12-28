import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Body, Card, ChoiceTabs, colors, Field, Loading, type MaterialIconName, Message, Screen, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createDiaryApi, mealLabels, meals, type Meal } from '../../features/diary/api';
import { createRecipeApi, type Recipe } from '../../features/recipes/api';
import { useRecipeJob } from '../../features/recipes/jobs';
import { localDateKey } from '../../lib/local-date';

const recipeViews = ['My Recipes', 'Suggest recipe'] as const;
type RecipeView = (typeof recipeViews)[number];

export default function Recipes() {
  const { api } = useSession();
  const client = useQueryClient();
  const service = createRecipeApi(api);
  const job = useRecipeJob();
  const { suggest } = useLocalSearchParams<{ suggest?: string }>();
  const [view, setView] = useState<RecipeView>(suggest === '1' ? 'Suggest recipe' : 'My Recipes');
  const [meal, setMeal] = useState<Meal>('dinner');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [recipeSearch, setRecipeSearch] = useState('');
  const [selected, setSelected] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState<Recipe>();
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const saved = useQuery({ queryKey: ['recipes'], queryFn: service.list });
  const staples = useQuery({ queryKey: ['pantry'], queryFn: service.staples });
  const available = useQuery({
    queryKey: ['foods', 'recipes', query],
    queryFn: () => createDiaryApi(api).searchFoods(query, 1),
  });
  const edit = useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: async () => {
      await Promise.all([client.invalidateQueries({ queryKey: ['recipes'] }), client.invalidateQueries({ queryKey: ['meals'] })]);
      setEditing(undefined);
    },
  });
  const foodIds = Object.keys(selected).map(Number);
  const choices = new Map([...(staples.data ?? []), ...(available.data?.items ?? [])].map((food) => [food.id, food.description]));
  const savedRecipes = (saved.data ?? []).filter((recipe) =>
    recipe.name.toLocaleLowerCase().includes(recipeSearch.trim().toLocaleLowerCase()));
  const submitSearch = () => setQuery(search.trim());

  function toggle(id: number, label: string) {
    setSelected((current) => {
      const next = { ...current };
      if (id in next) delete next[id];
      else next[id] = label;
      return next;
    });
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerStyle: { backgroundColor: colors.surface } }} />
      <Screen white key={view === 'My Recipes' ? editing?.id ?? view : view}>
        <ChoiceTabs<RecipeView> options={recipeViews} value={view} onChange={setView} />
        <Message error={job.error} />
        {job.ready && <Body>Saved · {job.ready}</Body>}
        {job.interrupted && <Body>The app closed before generation finished. You can start again.</Body>}
        {job.draft && !job.busy && <Card>
          <Body>{job.draft.name}</Body>
          <Action title="Retry saving recipe" onPress={job.retryDraft} />
          <Action title="Discard draft" variant="text" onPress={job.discard} />
        </Card>}
        {view === 'Suggest recipe' ? <>
          <View style={styles.section}>
            <Text style={styles.heading}>Meal</Text>
            <View style={styles.chips}>
              {meals.map((value) => (
                <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: meal === value }}
                  style={[styles.chip, meal === value && styles.selectedChip]} onPress={() => setMeal(value)}>
                  {meal === value && <MaterialIcons name="check" color={colors.action} size={16} />}
                  <Text style={[styles.chipText, meal === value && styles.selectedText]}>{mealLabels[value]}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.search}>
            <Pressable accessibilityRole="button" accessibilityLabel="Search" style={styles.searchIcon} onPress={submitSearch}>
              <MaterialIcons name="search" size={22} color={colors.muted} />
            </Pressable>
            <TextInput accessibilityLabel="Find ingredients" value={search} onChangeText={setSearch}
              onSubmitEditing={submitSearch} returnKeyType="search" placeholder="Search foods"
              placeholderTextColor={colors.muted} style={styles.searchInput} />
          </View>
          {foodIds.length > 0 && <View style={styles.section}>
            <Text style={styles.heading}>Selected ingredients ({foodIds.length})</Text>
            <View style={styles.chips}>
              {foodIds.map((id) => (
                <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Remove ${selected[id]}`}
                  onPress={() => toggle(id, selected[id])} style={[styles.chip, styles.selectedChip]}>
                  <Text style={styles.selectedText}>{selected[id]}</Text>
                  <MaterialIcons name="close" color={colors.action} size={16} />
                </Pressable>
              ))}
            </View>
          </View>}
          <View style={styles.section}>
            <Text style={styles.caption}>Choose ingredients</Text>
            {available.isPending && <Loading />}
            <Message error={available.error ?? staples.error} />
            {available.isSuccess && choices.size === 0 && <Text style={styles.empty}>No results found</Text>}
            {[...choices].map(([id, label]) => {
              const checked = id in selected;
              return (
                <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{ checked }}
                  onPress={() => toggle(id, label)} style={styles.checkboxRow}>
                  <MaterialIcons name={checked ? 'check-box' : 'check-box-outline-blank'} color={checked ? colors.action : colors.muted} size={22} />
                  <Text style={styles.ingredientName}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </> : <>
          <View style={styles.menu}>
            <RecipeTile icon="image-search" title="AI photo recipe" onPress={() => router.push('/recipes/photo')} />
            <RecipeTile icon="inventory-2" title="Open pantry" onPress={() => router.push('/pantry')} />
          </View>
          <View style={styles.search}>
            <View style={styles.searchIcon}><MaterialIcons name="search" size={22} color={colors.muted} /></View>
            <TextInput accessibilityLabel="Search my recipes" value={recipeSearch} onChangeText={setRecipeSearch}
              returnKeyType="search" placeholder="Search my recipes" placeholderTextColor={colors.muted} style={styles.searchInput} />
          </View>
          {saved.isPending && <Loading />}
          {saved.isSuccess && savedRecipes.length === 0 && <Text style={styles.empty}>
            {recipeSearch.trim() ? 'No recipes match your search' : 'No recipes yet'}
          </Text>}
          <Message error={saved.error ?? edit.error} retry={() => void saved.refetch()} />
          {editing && <Card>
            <SectionTitle>Edit Recipe</SectionTitle>
            <Field label="Recipe name" value={name} onChangeText={setName} />
            <Field label="Steps (one per line)" value={instructions} onChangeText={setInstructions} multiline />
            <Action title="Save changes" disabled={!name.trim() || edit.isPending} onPress={() => {
              const { id, ...draft } = editing;
              const lines = instructions.split('\n').map((line) => line.trim()).filter(Boolean);
              const steps = lines.map((instruction, index) => ({ ...draft.steps[index], instruction, order: index + 1 }));
              edit.mutate(() => service.save({ ...draft, name: name.trim(), steps }, id));
            }} />
            <Action title="Cancel" variant="text" onPress={() => setEditing(undefined)} />
          </Card>}
          {savedRecipes.map((recipe) => (
            <View key={recipe.id} style={styles.recipeCard}>
              <Pressable accessibilityRole="button" accessibilityHint="View recipe"
                onPress={() => router.push({ pathname: '/recipes/[id]', params: { id: String(recipe.id) } })}
                style={styles.recipeMain}>
                <View style={styles.thumbnail}>
                  {recipe.imageUrl ? <Image source={{ uri: recipe.imageUrl }} style={styles.thumbnailImage} /> :
                    <MaterialIcons name="image" size={24} color={colors.action} />}
                </View>
                <View style={styles.recipeInfo}>
                  <Text style={styles.recipeName}>{recipe.name}</Text>
                  <Text style={styles.caption}>{recipe.servings} servings</Text>
                </View>
                <MaterialIcons name="chevron-right" size={22} color={colors.action} />
              </Pressable>
              {!!recipe.description && <Text numberOfLines={2} style={styles.caption}>{recipe.description}</Text>}
              <View style={styles.chips}>
                <RecipeChip icon="edit" title="Edit" label="Edit recipe" onPress={() => {
                  setEditing(recipe);
                  setName(recipe.name);
                  setInstructions(recipe.steps.map((step) => step.instruction).join('\n'));
                }} />
                <RecipeChip icon="restaurant-menu" title="Convert" label="Convert to saved meal"
                  disabled={edit.isPending} onPress={() => edit.mutate(() => service.convert(recipe.id))} />
                <RecipeChip icon="delete-outline" title="Delete" label="Delete recipe" disabled={edit.isPending}
                  onPress={() => Alert.alert('Delete recipe?', recipe.name, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => edit.mutate(() => service.delete(recipe.id)) },
                  ])} />
              </View>
            </View>
          ))}
        </>}
      </Screen>
      {view === 'Suggest recipe' && (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.footer}>
          <Action title={job.busy ? 'Generating…' : 'Generate recipe'} icon="auto-awesome"
            disabled={!foodIds.length || job.busy || !!job.draft}
            onPress={() => job.generate({ foodIds, meal, date: localDateKey(new Date()) })} />
        </SafeAreaView>
      )}
    </View>
  );
}

function RecipeTile({ icon, title, onPress }: { icon: MaterialIconName; title: string; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" style={({ pressed }) => [styles.tile, pressed && styles.pressed]} onPress={onPress}>
      <MaterialIcons name={icon} color={colors.action} size={25} />
      <Text style={styles.tileText}>{title}</Text>
    </Pressable>
  );
}

function RecipeChip({ icon, title, label, disabled, onPress }: {
  icon: MaterialIconName; title: string; label: string; disabled?: boolean; onPress(): void;
}) {
  const color = icon === 'delete-outline' ? colors.error : colors.action;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.actionChip, (pressed || disabled) && styles.pressed]}>
      <MaterialIcons name={icon} color={color} size={16} />
      <Text style={[styles.actionChipText, { color }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  footer: { paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  menu: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, minHeight: 80, borderRadius: 8, borderWidth: 1, borderColor: '#BBDEFB', backgroundColor: '#E3F2FD', alignItems: 'center', justifyContent: 'center', gap: 5, padding: 10 },
  tileText: { fontSize: 13, fontWeight: '600', color: colors.action, textAlign: 'center' },
  section: { gap: 8 },
  heading: { fontSize: 14, fontWeight: '600', color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 36, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 4 },
  selectedChip: { backgroundColor: '#BBDEFB', borderColor: '#BBDEFB' },
  chipText: { fontSize: 13, color: colors.ink },
  selectedText: { fontSize: 13, color: colors.action, fontWeight: '600' },
  search: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderColor: '#BBDEFB', borderWidth: 1, backgroundColor: '#F5F5F5' },
  searchIcon: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  searchInput: { flex: 1, minHeight: 46, paddingRight: 12, color: colors.ink, fontSize: 14 },
  caption: { fontSize: 12, lineHeight: 17, color: colors.muted },
  checkboxRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6 },
  ingredientName: { flex: 1, fontSize: 14, color: colors.ink },
  empty: { fontSize: 14, color: colors.muted, textAlign: 'center', paddingVertical: 20 },
  recipeCard: { backgroundColor: '#E3F2FD', borderColor: '#BBDEFB', borderWidth: 1, borderRadius: 10, padding: 12, gap: 8 },
  recipeMain: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recipeInfo: { flex: 1, gap: 5 },
  recipeName: { color: '#1976D2', fontWeight: '600', fontSize: 14 },
  thumbnail: { width: 55, height: 55, borderRadius: 8, backgroundColor: colors.actionContainer, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  thumbnailImage: { width: '100%', height: '100%' },
  actionChip: { backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 5, minHeight: 36, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionChipText: { fontSize: 12, fontWeight: '600' },
  pressed: { opacity: 0.55 },
});
