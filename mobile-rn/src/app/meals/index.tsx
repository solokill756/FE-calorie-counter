import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, router, Stack } from 'expo-router';
import { Action, Card, colors, Field, IconAction, Loading, Message, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createDiaryApi, meals, refreshDiaryViews } from '../../features/diary/api';
import { createFoodApi, scaledMealNutrients, type SavedMeal } from '../../features/food/api';
import { confirmNutritionLog } from '../../features/food/warning-dialog';
import { formatDisplayNumber } from '../../lib/format-display-number';
import { parseLocalDate } from '../../lib/local-date';
import { pickImage, uploadImage } from '../../lib/media-upload';

export default function SavedMeals() {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const { date, meal, edit } = useLocalSearchParams<{ date?: string; meal?: string; edit?: string }>();
  const slot = meals.find((value) => value === meal);
  const [editing, setEditing] = useState<SavedMeal | 'new' | undefined>(edit === 'new' ? 'new' : undefined);
  const initialEdit = useRef(edit);
  const [name, setName] = useState('');
  const [directions, setDirections] = useState('');
  const [image, setImage] = useState<ImagePickerAsset>();
  const [photoError, setPhotoError] = useState<unknown>();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [amount, setAmount] = useState('1');
  const [portions, setPortions] = useState('1');
  const servingCount = Number(portions.trim().replace(',', '.'));
  const service = createFoodApi(api);
  const saved = useQuery({ queryKey: ['meals'], queryFn: service.listMeals });
  useEffect(() => {
    if (!initialEdit.current || initialEdit.current === 'new') return;
    const entry = saved.data?.items.find((item) => item.id === Number(initialEdit.current));
    if (!entry) return;
    initialEdit.current = undefined;
    setEditing(entry);
    setName(entry.name);
    setDirections(entry.directions ?? '');
  }, [saved.data]);
  const foods = useQuery({ queryKey: ['foods', 'meal-search', query], enabled: Boolean(query && editing && editing !== 'new'),
    queryFn: () => createDiaryApi(api).searchFoods(query, 1),
  });

  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const update = useMutation({
    mutationFn: async () => {
      const imageUrl = image && profile ? await uploadImage(api, image, 'meal-images', profile.id) : undefined;
      return service.saveMeal({ name: name.trim(), directions, imageUrl }, editing !== 'new' ? editing?.id : undefined);
    },
    onSuccess: async (item) => {
      setEditing(item);
      setImage(undefined);
      await client.invalidateQueries({ queryKey: ['meals'] });
    },
    onSettled: () => { saving.current = false; },
  });
  const modifyItem = useMutation({
    mutationFn: (operation: () => Promise<SavedMeal>) => operation(),
    onSuccess: async (updated) => {
      setEditing(updated);
      await client.invalidateQueries({ queryKey: ['meals'] });
    },
  });
  const deleteMeal = useMutation({
    mutationFn: service.deleteMeal,
    onSuccess: async () => {
      setEditing(undefined);
      await client.invalidateQueries({ queryKey: ['meals'] });
    },
  });
  const addToDiary = useMutation({
    mutationFn: async (value: SavedMeal) => {
      if (!date || !parseLocalDate(date) || !slot) throw new Error('Select a diary date and meal first.');
      const values = scaledMealNutrients(value, servingCount);
      if (!(await confirmNutritionLog(() => createDiaryApi(api).getDiary(date), values, profile))) return false;
      await service.logMeal(date, slot, value, servingCount);
      return true;
    },
    onSuccess: async (logged) => {
      if (!logged) return;
      if (date) await refreshDiaryViews(client, date);
      router.back();
    },
  });
  const mealId = editing && editing !== 'new' ? editing.id : undefined;
  const quantity = Number(amount.replace(',', '.'));
  const photo = image?.uri ?? (editing && editing !== 'new' ? editing.imageUrl : undefined);
  const needle = filter.trim().toLowerCase();
  const visible = saved.data?.items.filter((item) => item.name.toLowerCase().includes(needle));
  const validQuantity = Number.isFinite(quantity) && quantity > 0;
  const canLog = Boolean(date && slot && parseLocalDate(date));
  const editingPending = update.isPending || modifyItem.isPending;

  function start(value: SavedMeal | 'new') {
    update.reset();
    modifyItem.reset();
    setEditing(value);
    setName(value === 'new' ? '' : value.name);
    setDirections(value === 'new' ? '' : value.directions ?? '');
    setImage(undefined);
    setPhotoError(undefined);
    setSearch('');
    setQuery('');
  }

  return (
    <ScrollView key={editing ? 'editor' : 'list'} style={styles.screen} contentContainerStyle={styles.content}
      keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{
        title: editing ? editing === 'new' ? 'Create Meal' : 'Edit Meal' : 'My Meals',
        headerStyle: { backgroundColor: colors.surface },
        headerBackVisible: !editing,
        headerLeft: editing ? () => (
          <IconAction label="Close editor" icon="arrow-back" color={colors.ink} disabled={editingPending}
            onPress={() => { if (edit && router.canGoBack()) router.back(); else setEditing(undefined); }} />
        ) : undefined,
        headerRight: editing ? () => (
          <IconAction label="Save meal" icon="check" disabled={!name.trim() || editingPending}
            onPress={() => {
              if (saving.current) return;
              saving.current = true;
              Keyboard.dismiss();
              update.mutate();
            }} />
        ) : undefined,
      }} />
      {editing ? <>
        <Card>
          <SectionTitle>Meal details</SectionTitle>
          <Field label="Meal name" value={name} onChangeText={setName} />
          <Field label="Directions" value={directions} onChangeText={setDirections} multiline style={styles.directions} />
        </Card>
        <Card>
          <SectionTitle>Photo</SectionTitle>
          {photo && <Image source={{ uri: photo }} style={styles.photo} />}
          <Action title="Choose meal photo" icon="photo-library" variant="outline" disabled={editingPending} onPress={() => {
            setPhotoError(undefined);
            void pickImage('library').then((asset) => { if (asset) setImage(asset); }).catch(setPhotoError);
          }} />
        </Card>
        <Message error={photoError ?? update.error ?? modifyItem.error} />
        {mealId && editing !== 'new' && <Card>
          <SectionTitle>Ingredients</SectionTitle>
          <Field label="Quantity for next add or update" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          {editing.items.map((item) => <View key={item.id} style={styles.row}>
            <View style={styles.itemText}>
              <Text style={styles.itemName}>{item.food?.description ?? 'Food'}</Text>
              <Text style={styles.meta}>{formatDisplayNumber(item.quantity)} {item.unit}</Text>
            </View>
            <IconAction label="Update quantity" icon="edit" disabled={editingPending || !validQuantity}
              onPress={() => modifyItem.mutate(() => service.updateMealItem(mealId, item.id, quantity))} />
            <IconAction label="Remove from meal" icon="remove-circle-outline" color={colors.error} disabled={editingPending}
              onPress={() => modifyItem.mutate(() => service.removeMealItem(mealId, item.id))} />
          </View>)}
          <Field label="Find an ingredient" value={search} onChangeText={setSearch} returnKeyType="search"
            onSubmitEditing={() => setQuery(search.trim())} />
          <Action title="Search ingredients" icon="search" variant="outline" onPress={() => setQuery(search.trim())} />
          {foods.isFetching && <Loading />}
          <Message error={foods.error} />
          {foods.data?.items.map((item) => <View key={item.id} style={styles.row}>
            <View style={styles.itemText}>
              <Text style={styles.itemName}>{item.description}</Text>
              {item.calories != null && <Text style={styles.meta}>{formatDisplayNumber(item.calories)} kcal</Text>}
            </View>
            <IconAction label={`Add ${item.description}`} icon="add" disabled={editingPending || !validQuantity}
              onPress={() => modifyItem.mutate(() => service.addMealItem(mealId, item.id, quantity))} />
          </View>)}
        </Card>}
      </> : <>
        <Pressable accessibilityRole="button" style={styles.tile} onPress={() => start('new')}>
          <MaterialIcons name="restaurant" color={colors.action} size={25} />
          <Text style={styles.tileLabel}>Create a Meal</Text>
        </Pressable>
        <View style={styles.search}>
          <MaterialIcons name="search" size={22} color={colors.muted} />
          <TextInput accessibilityLabel="Search my meals" placeholder="Search my meals" placeholderTextColor={colors.muted}
            value={filter} onChangeText={setFilter} style={styles.searchInput} autoCorrect={false} />
          {Boolean(filter) && <IconAction label="Clear filter" icon="close" color={colors.muted} onPress={() => setFilter('')} />}
        </View>
        {canLog && <Field label="Number of portions to log" value={portions} onChangeText={setPortions}
          keyboardType="decimal-pad" />}
        {saved.isPending && <Loading />}
        <Message error={saved.error} retry={() => void saved.refetch()} />
        <Message error={deleteMeal.error ?? addToDiary.error} />
        {visible?.length === 0 && <Text style={styles.empty}>{needle ? 'No matching meals' : 'No saved meals.'}</Text>}
        {Boolean(visible?.length) && <View>
          {visible?.map((item) => <View key={item.id} style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityLabel={item.name} style={styles.mealDetails}
              disabled={deleteMeal.isPending || addToDiary.isPending} onPress={() => start(item)}>
              <View style={styles.thumb}>
                {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={styles.thumbImage} /> :
                  <MaterialIcons name="restaurant" size={22} color={colors.action} />}
              </View>
              <View style={styles.itemText}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.meta}>{formatDisplayNumber(item.nutritionSummary?.calories ?? 0)} kcal</Text>
              </View>
            </Pressable>
            {canLog && <IconAction label={`Log meal: ${item.name}`} icon="add-circle"
              disabled={addToDiary.isPending || !item.items.length || !Number.isFinite(servingCount) || servingCount <= 0}
              onPress={() => addToDiary.mutate(item)} />}
            <IconAction label={`Edit meal: ${item.name}`} icon="edit" disabled={deleteMeal.isPending || addToDiary.isPending}
              onPress={() => start(item)} />
            <IconAction label={`Delete meal: ${item.name}`} icon="delete-outline" color={colors.error}
              disabled={deleteMeal.isPending} onPress={() => {
                Alert.alert('Delete meal?', item.name, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => deleteMeal.mutate(item.id) },
                ]);
              }} />
          </View>)}
        </View>}
      </>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  tile: { minHeight: 84, borderWidth: 1, borderColor: '#BBDEFB', borderRadius: 8, backgroundColor: '#E3F2FD', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 8 },
  tileLabel: { color: colors.action, fontSize: 14, fontWeight: '500' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, minHeight: 48, borderRadius: 12, backgroundColor: '#F5F5F5', borderWidth: 1, borderColor: '#BBDEFB' },
  searchInput: { flex: 1, minHeight: 46, fontSize: 16, color: colors.ink },
  photo: { height: 160, borderRadius: 10 },
  directions: { minHeight: 85, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 10, minHeight: 60, borderColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  mealDetails: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  thumb: { width: 44, height: 44, borderRadius: 8, overflow: 'hidden', backgroundColor: '#E3F2FD', alignItems: 'center', justifyContent: 'center' },
  thumbImage: { width: '100%', height: '100%' },
  itemText: { flex: 1, gap: 3 },
  itemName: { color: colors.ink, fontSize: 16, fontWeight: '500' },
  meta: { color: colors.muted, fontSize: 14 },
  empty: { textAlign: 'center', color: colors.muted, fontSize: 14, paddingVertical: 32 },
});
