import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { Action, Card, colors, Field, IconAction, Loading, Message, Screen } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createDiaryApi, logFoodAndRefresh, mealLabels, meals, refreshDiaryViews, type Meal } from '../../features/diary/api';
import { mealForTime } from '../../features/diary/meal-for-time';
import { useOtherDay } from '../../features/diary/other-day';
import { createFoodApi, scaledMealNutrients, type FoodDetails, type SavedMeal } from '../../features/food/api';
import { foodBlue, FoodRow, FoodSearchField, FoodTile, LogFoodSheet } from '../../features/food/log-food-controls';
import { LogFoodLibrary, logFoodTabs, type LogFoodTab } from '../../features/food/log-food-library';
import { NutrientFilterSheet } from '../../features/food/nutrient-filter-sheet';
import type { FoodNutrientFilters } from '../../features/food/nutrient-filters';
import { confirmNutritionLog } from '../../features/food/warning-dialog';
import { nutrientFields } from '../../features/nutrition/fields';
import { saltG } from '../../features/nutrition/salt';
import { features } from '../../lib/features';
import { formatDisplayNumber } from '../../lib/format-display-number';
import { localDateKey, nextDate, parseLocalDate } from '../../lib/local-date';

type DateRange = { from: string; to: string };
type LogEntry =
  | { kind: 'food'; item: FoodDetails; amount: number; size: number; custom: boolean; meal: Meal }
  | { kind: 'meal'; item: SavedMeal; amount: number; meal: Meal };

function defaultServing(food: FoodDetails) {
  const size = Number(food.servingSize);
  return Number.isFinite(size) && size > 0 ? size : 1;
}

function positiveAmount(value: string) {
  const number = Number(value.trim().replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function logTime(day: Date) {
  const now = new Date();
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), now.getHours(), now.getMinutes(), now.getSeconds());
}

export default function SearchFood() {
  const { date, meal } = useLocalSearchParams<{ date?: string; meal?: string }>();
  const day = date ? parseLocalDate(date) : new Date();
  const slot = meals.find((value) => value === (meal === 'snacks' ? 'snack' : meal)) ?? mealForTime(new Date());
  if (!day) return <Screen white><Message error="Choose a valid day in your diary first." /></Screen>;
  return <FoodPicker date={day} initialMeal={slot} />;
}

function FoodPicker({ date, initialMeal }: { date: Date; initialMeal: Meal }) {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const diary = createDiaryApi(api);
  const foodApi = createFoodApi(api);
  const dateKey = localDateKey(date);
  const today = localDateKey(new Date());
  const otherDay = useOtherDay(dateKey);
  const [meal, setMeal] = useState(initialMeal);
  const [tab, setTab] = useState<LogFoodTab>('All');
  const [choosingMeal, setChoosingMeal] = useState(false);
  const [editingHistory, setEditingHistory] = useState(false);
  const [historyRange, setHistoryRange] = useState<DateRange>();
  const [draftRange, setDraftRange] = useState<DateRange>({ from: nextDate(today, -30), to: today });
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [editingFilters, setEditingFilters] = useState(false);
  const [filters, setFilters] = useState<FoodNutrientFilters>();
  const [foodDetail, setFoodDetail] = useState<FoodDetails>();
  const [mealDetail, setMealDetail] = useState<SavedMeal>();
  const [portions, setPortions] = useState('1');
  const [success, setSuccess] = useState<{ text: string; foodId?: number; meal: Meal }>();

  useEffect(() => {
    const handle = setTimeout(() => setSearch(input.trim()), 350);
    return () => clearTimeout(handle);
  }, [input]);
  useEffect(() => {
    if (!success) return;
    const timeout = setTimeout(() => setSuccess(undefined), 2500);
    return () => clearTimeout(timeout);
  }, [success]);

  const filterCount = filters ? Object.keys(filters).length : 0;
  const foods = useInfiniteQuery({
    queryKey: ['foods', search, filters],
    queryFn: ({ pageParam }) => diary.searchFoods(search, pageParam, filters),
    enabled: tab === 'All',
    initialPageParam: 1,
    getNextPageParam: (page, pages) => {
      if (filters && page.total !== undefined) {
        return pages.length * 20 < page.total ? pages.length + 1 : undefined;
      }
      return page.items.length === 20 ? pages.length + 1 : undefined;
    },
  });
  const recent = useQuery({
    queryKey: ['recent-foods', historyRange?.to ?? today, historyRange?.from],
    queryFn: () => diary.recentFoods(historyRange?.to ?? today, historyRange?.from),
    enabled: tab === 'All' && !input.trim() && !filters,
  });
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: async (entry: LogEntry) => {
      if (entry.kind === 'meal') {
        const item = entry.item.nutritionSummary ? entry.item : await foodApi.getMeal(entry.item.id);
        const projected = scaledMealNutrients(item, entry.amount);
        if (!(await confirmNutritionLog(() => diary.getDiary(dateKey), projected, profile))) return false;
        await foodApi.logMeal(dateKey, entry.meal, item, entry.amount);
        await refreshDiaryViews(client, dateKey);
      } else {
        const multiplier = entry.amount * entry.size / defaultServing(entry.item);
        const projected = Object.fromEntries(nutrientFields.map(([key]) => [key, (Number(entry.item[key]) || 0) * multiplier]));
        if (!(await confirmNutritionLog(() => diary.getDiary(dateKey), projected, profile))) return false;
        await logFoodAndRefresh(diary, client, {
          foodId: entry.item.id, meal: entry.meal, date: logTime(date), quantity: entry.amount, servingSize: entry.size,
        });
      }
      return true;
    },
    onSuccess: (saved, entry) => {
      if (!saved) return;
      const name = entry.kind === 'food' ? entry.item.description : entry.item.name;
      setSuccess({ text: 'Added ' + name + ' to ' + mealLabels[entry.meal] + (otherDay ? ` (${otherDay})` : '') + '.',
        meal: entry.meal, foodId: entry.kind === 'food' ? entry.item.id : undefined });
      if (entry.kind === 'meal') setMealDetail(undefined);
      else if (entry.custom) setFoodDetail(undefined);
    },
    onSettled: () => { saving.current = false; },
  });
  function log(entry: LogEntry) {
    if (saving.current) return;
    saving.current = true;
    save.mutate(entry);
  }

  function openQuick() {
    Keyboard.dismiss();
    router.push({ pathname: '/food/quick', params: { date: dateKey, meal } });
  }
  function openFood(food: FoodDetails) {
    save.reset();
    Keyboard.dismiss();
    setFoodDetail(food);
  }
  function addFood(food: FoodDetails) {
    setSuccess(undefined);
    Keyboard.dismiss();
    log({ kind: 'food', item: food, amount: 1, size: defaultServing(food), custom: false, meal });
  }
  function openSavedMeal(savedMeal: SavedMeal) {
    if (save.isPending) return;
    save.reset();
    Keyboard.dismiss();
    setPortions('1');
    setMealDetail(savedMeal);
  }
  function updateSearch(value: string) {
    setInput(value);
    if (!value.trim()) setSearch('');
  }
  function applyHistory() {
    setHistoryRange(draftRange);
    setEditingHistory(false);
    Keyboard.dismiss();
  }

  const searching = Boolean(input.trim()) || Boolean(filters);
  const awaitingSearch = input.trim() !== search;
  const historyValid = Boolean(parseLocalDate(draftRange.from) && parseLocalDate(draftRange.to) &&
    draftRange.from <= draftRange.to && draftRange.to <= today);
  const addedId = success?.meal === meal ? success.foodId : undefined;
  const results = foods.data?.pages.flatMap((page) => page.items) ?? [];
  const renderFood = (food: FoodDetails) => <FoodRow key={food.id} food={food} busy={save.isPending}
    added={addedId === food.id} onOpen={() => openFood(food)} onAdd={() => addFood(food)} />;

  return <View style={styles.screen}>
    <Stack.Screen options={{
      headerTitle: () => <Pressable accessibilityRole="button" accessibilityLabel={'Select meal: ' + mealLabels[meal]} accessibilityValue={{ text: otherDay }}
        disabled={save.isPending} onPress={() => { Keyboard.dismiss(); setChoosingMeal(true); }} style={styles.mealTitle}>
        <View><Text style={styles.mealTitleText}>{mealLabels[meal]}</Text>{otherDay && <Text style={styles.day}>{otherDay}</Text>}</View>
        <MaterialIcons name="keyboard-arrow-down" size={21} color={foodBlue} />
      </Pressable>,
      headerStyle: { backgroundColor: colors.surface }, headerTitleAlign: 'center',
    }} />
    <View accessibilityRole="tablist" style={styles.tabs}>
      {logFoodTabs.map((value) => <Pressable key={value} accessibilityRole="tab"
        accessibilityState={{ selected: tab === value }} style={[styles.tab, tab === value && styles.activeTab]}
        onPress={() => { Keyboard.dismiss(); setTab(value); }}>
        <Text style={[styles.tabLabel, tab === value && styles.activeLabel]}>{value}</Text>
      </Pressable>)}
    </View>
    {tab === 'All' && <View style={styles.searchHeader}>
      <View style={styles.quick}><FoodTile title="Quick add" icon="flash-on" onPress={openQuick} /></View>
      <FoodSearchField value={input} change={updateSearch} submit={() => { setSearch(input.trim()); Keyboard.dismiss(); }} />
      {features.nutrientFilters && <Pressable accessibilityRole="button" accessibilityLabel="Nutrient filters"
        accessibilityValue={filterCount ? { text: `${filterCount} active` } : undefined}
        onPress={() => { Keyboard.dismiss(); setEditingFilters(true); }} style={styles.filterButton}>
        <MaterialIcons name="tune" size={20} color={foodBlue} />
        <Text style={styles.activeLabel}>Nutrient filters{filterCount ? ` (${filterCount})` : ''}</Text>
      </Pressable>}
    </View>}
    {success?.meal === meal && <Text accessibilityLiveRegion="polite" style={styles.success}>{success.text}</Text>}
    {!mealDetail && !foodDetail && Boolean(save.error) && <View style={styles.error}><Message error={save.error} /></View>}
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.content}>
      {tab === 'All' ? <>
        {!searching && <View>
          <View style={styles.history}>
            <Text accessibilityRole="header" style={styles.heading}>History</Text>
            <Pressable accessibilityRole="button" onPress={() => {
              setDraftRange(historyRange ?? { from: nextDate(today, -30), to: today });
              setEditingHistory(true);
            }} style={styles.range}>
              <MaterialIcons name="calendar-month" size={17} color={foodBlue} />
              <Text style={styles.rangeText}>{historyRange
                ? historyRange.from + ' – ' + historyRange.to : 'Select Date Range'}</Text>
              <MaterialIcons name="keyboard-arrow-down" size={17} color={foodBlue} />
            </Pressable>
          </View>
          {recent.isPending && <Loading />}
          <Message error={recent.error} retry={() => void recent.refetch()} />
          {recent.isSuccess && !recent.data.length && <Text style={styles.empty}>No recent foods</Text>}
          {recent.data?.map(renderFood)}
        </View>}
        <View>
          {!searching && <Text accessibilityRole="header" style={styles.heading}>Suggestions</Text>}
          {(foods.isPending || awaitingSearch) && <Loading />}
          {!awaitingSearch && <>
            <Message error={foods.error} retry={() => void foods.refetch()} />
            {foods.isSuccess && !results.length && <Text style={styles.empty}>No results found</Text>}
            {results.map(renderFood)}
          </>}
        </View>
        {!awaitingSearch && foods.hasNextPage && <Action title="Load more" variant="outline"
          disabled={foods.isFetchingNextPage} onPress={() => void foods.fetchNextPage()} />}
      </> : <LogFoodLibrary meal={meal} addedId={addedId} disabled={save.isPending}
        onOpenFood={openFood} onAddFood={addFood} onAddMeal={openSavedMeal} />}
    </ScrollView>
    {features.nutrientFilters && editingFilters && <NutrientFilterSheet filters={filters} onClose={() => setEditingFilters(false)}
      onApply={(next) => {
        setSearch(input.trim());
        setFilters(Object.keys(next).length ? next : undefined);
        setEditingFilters(false);
        Keyboard.dismiss();
      }} />}
    <LogFoodSheet title="Select a Meal" open={choosingMeal} close={() => setChoosingMeal(false)}>
      {meals.map((slot) => <Pressable key={slot} accessibilityRole="button" accessibilityState={{ selected: slot === meal }}
        style={styles.mealRow} onPress={() => { setMeal(slot); setChoosingMeal(false); }}>
        <Text style={[styles.mealOption, slot === meal && styles.activeLabel]}>{mealLabels[slot]}</Text>
        {slot === meal && <MaterialIcons name="check" size={20} color={foodBlue} />}
      </Pressable>)}
    </LogFoodSheet>
    <LogFoodSheet title="Select Date Range" open={editingHistory} close={() => setEditingHistory(false)}>
      <Field label="From Date (YYYY-MM-DD)" value={draftRange.from}
        onChangeText={(from) => setDraftRange((previous) => ({ ...previous, from }))} />
      <Field label="To Date (YYYY-MM-DD)" value={draftRange.to}
        onChangeText={(to) => setDraftRange((previous) => ({ ...previous, to }))} />
      <Action title="Apply" disabled={!historyValid} onPress={applyHistory} />
      <Action title="Clear range" variant="text" onPress={() => { setHistoryRange(undefined); setEditingHistory(false); }} />
    </LogFoodSheet>
    <LogFoodSheet title={mealDetail?.name ?? 'Portions'} open={Boolean(mealDetail)}
      close={() => { if (!save.isPending) setMealDetail(undefined); }}>
      <Field label="Number of portions" value={portions} onChangeText={setPortions} keyboardType="decimal-pad" />
      <Message error={save.error} />
      <Action title={save.isPending ? 'Saving…' : 'Add to diary'} disabled={!positiveAmount(portions) || save.isPending}
        onPress={() => { if (mealDetail) log({ kind: 'meal', item: mealDetail, amount: positiveAmount(portions), meal }); }} />
    </LogFoodSheet>
    {foodDetail && <PortionEditor food={foodDetail} meal={meal} onMealChange={setMeal} error={save.error} busy={save.isPending}
      close={() => { if (!save.isPending) setFoodDetail(undefined); }}
      save={(amount, size) => log({ kind: 'food', item: foodDetail, amount, size, meal, custom: true })} />}
  </View>;
}

function PortionEditor({ food, meal, onMealChange, busy, error, close, save }: {
  food: FoodDetails; meal: Meal; onMealChange(meal: Meal): void; busy: boolean; error: unknown; close(): void;
  save(amount: number, size: number): void;
}) {
  const [quantity, setQuantity] = useState('1');
  const [size, setSize] = useState(String(defaultServing(food)));
  const [choosingMeal, setChoosingMeal] = useState(false);
  const amount = positiveAmount(quantity);
  const servingSize = positiveAmount(size);
  const scale = amount * servingSize / defaultServing(food);
  return <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
    <SafeAreaView style={styles.screen}>
      <View style={styles.detailHeader}>
        <IconAction label="Close food details" icon="arrow-back" color={colors.ink} disabled={busy} onPress={close} />
        <Text style={[styles.heading, styles.detailTitle]} accessibilityRole="header">Add Food</Text>
        <IconAction label="Add to diary" icon="check" disabled={busy || !amount || !servingSize}
          onPress={() => { Keyboard.dismiss(); save(amount, servingSize); }} />
      </View>
      <Screen white padded>
        <View style={styles.foodHeading}>
          <Text accessibilityRole="header" style={styles.foodTitle}>{food.description}</Text>
          {food.brandName && <Text style={styles.brandText}>{food.brandName}</Text>}
        </View>
        <View style={styles.portionRow}>
          <Text style={styles.portionLabel}>Serving Size</Text>
          <View style={styles.servingPill}>
            <TextInput accessibilityLabel={'Serving size (' + (food.servingUnit || 'serving') + ')'}
              editable={!busy} keyboardType="decimal-pad" value={size} onChangeText={setSize} style={styles.servingInput} />
            {food.servingUnit && <Text style={styles.pillText}>{food.servingUnit}</Text>}
          </View>
        </View>
        <View style={styles.portionRow}>
          <Text style={styles.portionLabel}>Number of Servings</Text>
          <TextInput accessibilityLabel="Number of servings" editable={!busy} keyboardType="decimal-pad"
            value={quantity} onChangeText={setQuantity} style={[styles.servingPill, styles.quantityInput]} />
        </View>
        <View style={styles.portionRow}>
          <Text style={styles.portionLabel}>Meal</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={'Change meal: ' + mealLabels[meal]} disabled={busy}
            onPress={() => { Keyboard.dismiss(); setChoosingMeal((open) => !open); }} style={styles.servingPill}>
            <Text style={styles.pillText}>{mealLabels[meal]}</Text>
            <MaterialIcons name="keyboard-arrow-down" size={18} color={foodBlue} />
          </Pressable>
        </View>
        {choosingMeal && <Card>
          {meals.map((slot) => <Pressable key={slot} accessibilityRole="button"
            accessibilityState={{ selected: slot === meal }} style={styles.mealRow}
            onPress={() => { onMealChange(slot); setChoosingMeal(false); }}>
            <Text style={[styles.mealOption, slot === meal && styles.activeLabel]}>{mealLabels[slot]}</Text>
            {slot === meal && <MaterialIcons name="check" size={20} color={foodBlue} />}
          </Pressable>)}
        </Card>}
        <PortionMacros food={food} scale={scale} />
        <Card>
          <Text accessibilityRole="header" style={styles.heading}>Nutrition Facts</Text>
          {nutrientFields.filter(([key]) => food[key] != null).map(([key, , label, unit]) => <View key={key} style={styles.nutrient}>
            <Text>{key === 'sodiumMg' ? 'Salt' : label}</Text>
            <Text>{key === 'sodiumMg' ? saltG((Number(food[key]) || 0) * scale).toFixed(1) + ' g'
              : formatDisplayNumber((Number(food[key]) || 0) * scale) + ' ' + unit}</Text>
          </View>)}
        </Card>
        <Message error={error} />
        {busy && <Loading />}
      </Screen>
    </SafeAreaView>
  </Modal>;
}

function PortionMacros({ food, scale }: { food: FoodDetails; scale: number }) {
  const macros = [
    { label: 'Carbs', grams: (Number(food.totalCarbohydratesG) || 0) * scale, factor: 4, color: '#E65100' },
    { label: 'Fat', grams: (Number(food.totalFatG) || 0) * scale, factor: 9, color: '#6A1B9A' },
    { label: 'Protein', grams: (Number(food.proteinG) || 0) * scale, factor: 4, color: '#1565C0' },
  ];
  const length = 2 * Math.PI * 43;
  const macroCalories = macros.reduce((sum, macro) => sum + Math.max(0, macro.grams) * macro.factor, 0);
  let offset = 0;
  const slices = macros.map((macro) => {
    const fraction = macroCalories > 0 ? Math.max(0, macro.grams) * macro.factor / macroCalories : 0;
    const slice = { ...macro, fraction, offset };
    offset += fraction;
    return slice;
  });
  const calories = Math.round((Number(food.calories) || 0) * scale);
  return <Card>
    <Text style={styles.heading} accessibilityRole="header">Nutrition Summary</Text>
    <View style={styles.macroPreview}>
      <View accessible accessibilityLabel={calories + ' kcal'} style={styles.ring}>
        <Svg height={108} width={108} style={StyleSheet.absoluteFill}>
          <Circle cx={54} cy={54} r={43} fill="none" stroke={colors.track} strokeWidth={9} />
          {slices.filter((slice) => slice.fraction > 0).map((slice) => <Circle key={slice.label}
            cx={54} cy={54} r={43} fill="none" stroke={slice.color} strokeWidth={9}
            strokeDasharray={[slice.fraction * length, (1 - slice.fraction) * length]}
            strokeDashoffset={-slice.offset * length} rotation={-90} originX={54} originY={54} />)}
        </Svg>
        <Text style={styles.calories}>{calories}</Text>
        <Text style={styles.brandText}>kcal</Text>
      </View>
      <View style={styles.macroValues}>
        {slices.map(({ label, color, grams, fraction }) => <View key={label} style={styles.macroValue}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <Text style={styles.macroName}>{label}</Text>
          <Text style={styles.brandText}>{grams.toFixed(1)} g · {Math.round(fraction * 100)}%</Text>
        </View>)}
      </View>
    </View>
  </Card>;
}

const styles = StyleSheet.create({
  filterButton: { minHeight: 44, flexDirection: 'row', gap: 8, alignSelf: 'flex-start',
    alignItems: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  screen: { flex: 1, backgroundColor: colors.surface },
  mealTitle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  day: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  mealTitleText: { color: foodBlue, fontSize: 18, fontWeight: '600' },
  tabs: { flexDirection: 'row', marginHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  tab: { flex: 1, minHeight: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 3,
    borderBottomWidth: 2, borderColor: 'transparent' },
  activeTab: { borderBottomColor: foodBlue },
  tabLabel: { fontSize: 12, color: '#616161', textAlign: 'center' },
  activeLabel: { color: foodBlue, fontWeight: '600' },
  searchHeader: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, gap: 24 },
  quick: { flexDirection: 'row', marginRight: 16 },
  content: { paddingHorizontal: 20, paddingTop: 7, paddingBottom: 40, gap: 20 },
  history: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  heading: { fontSize: 18, fontWeight: '600', color: colors.ink },
  range: { minHeight: 44, borderWidth: 1, borderColor: '#BBDEFB', backgroundColor: '#E3F2FD', borderRadius: 8,
    flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12 },
  rangeText: { color: foodBlue, fontSize: 13, fontWeight: '500' },
  mealRow: { minHeight: 53, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  mealOption: { fontSize: 16, color: colors.ink },
  success: { color: '#216237', backgroundColor: '#EDF7EF', paddingHorizontal: 20, paddingVertical: 9, fontSize: 14 },
  error: { paddingHorizontal: 20, paddingBottom: 8 },
  empty: { paddingVertical: 24, textAlign: 'center', color: colors.muted, fontSize: 15 },
  detailHeader: { minHeight: 49, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  detailTitle: { flex: 1, textAlign: 'center', color: foodBlue },
  foodHeading: { gap: 4, marginBottom: 6 },
  foodTitle: { color: colors.ink, fontSize: 24, fontWeight: '600' },
  brandText: { color: colors.muted, fontSize: 13 },
  portionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  portionLabel: { flex: 1, color: colors.ink, fontSize: 16, fontWeight: '500' },
  servingPill: { minHeight: 44, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1,
    borderColor: '#BBDEFB', backgroundColor: '#E3F2FD', flexDirection: 'row', alignItems: 'center', gap: 4 },
  pillText: { color: foodBlue, fontSize: 15, fontWeight: '600' },
  servingInput: { minWidth: 50, minHeight: 42, textAlign: 'center', color: foodBlue, fontWeight: '600', fontSize: 16 },
  quantityInput: { minWidth: 93, color: foodBlue, textAlign: 'center', fontSize: 16, fontWeight: '600' },
  macroPreview: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ring: { height: 108, width: 108, alignItems: 'center', justifyContent: 'center' },
  calories: { color: colors.ink, fontWeight: '700', fontSize: 21 },
  macroValues: { flex: 1, gap: 8 },
  macroValue: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center' },
  macroName: { color: colors.ink, fontSize: 13, fontWeight: '500' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  nutrient: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
});
