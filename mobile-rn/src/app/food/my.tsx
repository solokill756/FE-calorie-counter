import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, IconAction, Loading, Message, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { meals } from '../../features/diary/api';
import { createFoodApi, type FoodDetails } from '../../features/food/api';
import { nutrientFields } from '../../features/nutrition/fields';
import { formatDisplayNumber } from '../../lib/format-display-number';
import { parseLocalDate } from '../../lib/local-date';

export default function MyFoods() {
  const { api } = useSession();
  const client = useQueryClient();
  const service = createFoodApi(api);
  const { date, meal, edit } = useLocalSearchParams<{ date?: string; meal?: string; edit?: string }>();
  const slot = meals.find((value) => value === meal);
  const foods = useQuery({ queryKey: ['foods', 'mine'], queryFn: service.listMyFoods });
  const [editing, setEditing] = useState<FoodDetails | 'new' | undefined>(edit === 'new' ? 'new' : undefined);
  const [filter, setFilter] = useState('');
  const remove = useMutation({
    mutationFn: service.deleteFood,
    onSuccess: () => client.invalidateQueries({ queryKey: ['foods'] }),
  });
  const needle = filter.trim().toLowerCase();
  const visible = foods.data?.items.filter((food) =>
    food.description.toLowerCase().includes(needle) || food.brandName?.toLowerCase().includes(needle));
  return (
    <ScrollView key={editing ? 'editor' : 'list'} style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag">
      {!editing && <Stack.Screen options={{
        title: 'My Foods', headerStyle: { backgroundColor: colors.surface },
        headerBackVisible: true, headerRight: undefined, headerLeft: undefined,
      }} />}
      {editing ? <FoodForm key={editing === 'new' ? 'new' : editing.id}
        value={editing === 'new' ? undefined : editing} close={() => {
          if (edit === 'new' && router.canGoBack()) router.back();
          else setEditing(undefined);
        }} />
        : <>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" style={styles.tile} onPress={() => setEditing('new')}>
              <MaterialIcons name="add-circle-outline" color={colors.action} size={24} />
              <Text style={styles.tileText}>Create a Food</Text>
            </Pressable>
            {date && parseLocalDate(date) && slot && <Pressable accessibilityRole="button" style={styles.tile}
              onPress={() => router.push({ pathname: '/food/quick', params: { date, meal: slot } })}>
              <MaterialIcons name="flash-on" color={colors.action} size={24} />
              <Text style={styles.tileText}>Quick add</Text>
            </Pressable>}
          </View>
          <View style={styles.search}>
            <MaterialIcons name="search" size={22} color={colors.muted} />
            <TextInput accessibilityLabel="Search my foods" placeholder="Search my foods" placeholderTextColor={colors.muted}
              value={filter} onChangeText={setFilter} style={styles.searchInput} autoCorrect={false} />
            {Boolean(filter) && <IconAction label="Clear filter" icon="close" color={colors.muted} onPress={() => setFilter('')} />}
          </View>
          {foods.isPending && <Loading />}
          <Message error={foods.error} retry={() => void foods.refetch()} />
          <Message error={remove.error} />
          {visible?.length === 0 && <View style={styles.empty}>
            <MaterialIcons name="inbox" size={56} color="#9E9E9E" />
            <Text style={styles.emptyTitle}>{needle ? 'No matching foods' : 'No saved foods'}</Text>
            <Text style={styles.muted}>{needle ? 'Try a different keyword' : 'Create your first food item'}</Text>
          </View>}
          {Boolean(visible?.length) && <View>
            {visible?.map((food) => (
              <View key={food.id} style={styles.foodRow}>
                <Pressable accessibilityRole="button" accessibilityLabel={food.description} style={styles.foodDetails}
                  onPress={() => setEditing(food)}>
                  <Text style={styles.foodName}>{food.description}</Text>
                  {food.brandName ? <Text style={styles.muted}>{food.brandName}</Text> : null}
                  <Text style={styles.muted}>
                    {[food.servingSize ? formatDisplayNumber(food.servingSize) : '', food.servingUnit].filter(Boolean).join(' ')}
                    {food.servingSize || food.servingUnit ? '  ·  ' : ''}{formatDisplayNumber(food.calories ?? 0)} kcal
                  </Text>
                </Pressable>
                <IconAction label={`Edit food: ${food.description}`} icon="edit" onPress={() => setEditing(food)} />
                <IconAction label={`Delete food: ${food.description}`} icon="delete-outline" color={colors.error}
                  disabled={remove.isPending} onPress={() => {
                    Alert.alert('Delete food?', food.description, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(food.id) },
                    ]);
                  }} />
              </View>
            ))}
          </View>}
        </>}
    </ScrollView>
  );
}

function FoodForm({ value, close }: { value?: FoodDetails; close(): void }) {
  const { api } = useSession();
  const client = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const record: Record<string, string> = {
      description: value?.description ?? '', brandName: value?.brandName ?? '',
      servingSize: String(value?.servingSize ?? '1'), servingUnit: value?.servingUnit ?? 'serving',
      servingsPerContainer: String(value?.servingsPerContainer ?? '1'),
    };
    for (const [key] of nutrientFields) record[key] = value?.[key] == null ? '' : String(value[key]);
    return record;
  });
  const number = (key: string) => Number(draft[key].trim().replace(',', '.'));
  const set = (key: string) => (text: string) => setDraft((current) => ({ ...current, [key]: text }));
  const valid = draft.description.trim() && draft.servingUnit.trim() &&
    number('servingSize') > 0 && number('servingsPerContainer') > 0 &&
    nutrientFields.every(([key]) => Number.isFinite(number(key)) && number(key) >= 0);
  const save = useMutation({
    mutationFn: () => createFoodApi(api).saveFood({
      description: draft.description.trim(), category: value?.category ?? draft.description.trim(),
      brandName: draft.brandName.trim(), servingUnit: draft.servingUnit.trim(), servingSize: number('servingSize'),
      servingsPerContainer: number('servingsPerContainer'),
      ...Object.fromEntries(nutrientFields.map(([name]) => [name, number(name)])),
    }, value?.id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['foods'] });
      close();
    },
  });
  function submit() {
    Keyboard.dismiss();
    save.mutate();
  }

  return (
    <>
      <Stack.Screen options={{
        title: value ? 'Edit Food' : 'Create Food',
        headerStyle: { backgroundColor: colors.surface },
        headerBackVisible: false,
        headerLeft: () => <IconAction label="Go back to My Foods" icon="arrow-back" color={colors.ink}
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
      <SectionTitle>Nutrition per serving</SectionTitle>
      <View style={styles.fieldGroup}>
        {nutrientFields.map(([key, , label, unit]) => <FormRow key={key} label={`${label} (${unit})`}
          numeric placeholder="0" value={draft[key]} onChangeText={set(key)} />)}
      </View>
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
  actions: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, minHeight: 84, borderWidth: 1, borderColor: '#BBDEFB', borderRadius: 8, backgroundColor: '#E3F2FD', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 8 },
  tileText: { fontSize: 14, color: colors.action, fontWeight: '500', textAlign: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, minHeight: 48, borderRadius: 12, backgroundColor: '#F5F5F5', borderWidth: 1, borderColor: '#BBDEFB' },
  searchInput: { flex: 1, minHeight: 46, fontSize: 16, color: colors.ink },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  emptyTitle: { color: colors.muted, fontSize: 16, fontWeight: '500' },
  muted: { color: colors.muted, fontSize: 14 },
  foodRow: { flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  foodDetails: { flex: 1, gap: 3, paddingVertical: 12 },
  foodName: { color: colors.ink, fontSize: 16, fontWeight: '500' },
  fieldGroup: { borderColor: colors.line, borderWidth: 1, borderRadius: 12 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', minHeight: 58, marginHorizontal: 12, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  fieldLabel: { flex: 2, color: colors.ink, fontSize: 15, fontWeight: '500' },
  fieldInput: { flex: 3, minHeight: 48, color: colors.ink, textAlign: 'right', fontSize: 15 },
});
