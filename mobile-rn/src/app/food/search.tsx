import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { Action, Card, colors, Field, IconAction, Loading, Message, Screen, Text, TextInput } from '../../components/ui';
import { uiCopy } from '../../components/ui-copy';
import { useSession } from '../../features/account/session';
import {
  createDiaryApi, hundredths, known, meals, refreshDiaryViews, type LoggedFood, type Meal, type RecentEntry,
} from '../../features/diary/api';
import { isReusedId, UnknownOutcomeError } from '../../features/diary/confirm-save';
import { EatAgain } from '../../features/diary/eat-again';
import { logAgain } from '../../features/diary/log-again';
import { logNew } from '../../features/diary/log-new';
import { mealForTime } from '../../features/diary/meal-for-time';
import { useOtherDay } from '../../features/diary/other-day';
import type { Outcome } from '../../features/diary/request-ids';
import { mealPlace, showNumber, todayCopy, typedNumber } from '../../features/diary/today-copy';
import { createFoodApi, scaledMealNutrients, type FoodDetails, type SavedMeal } from '../../features/food/api';
import { foodCopy, foodNumber } from '../../features/food/food-copy';
import { FoodRow, FoodSearchField, FoodTile, LogFoodSheet } from '../../features/food/log-food-controls';
import { LogFoodLibrary, logFoodTabs, type LogFoodTab } from '../../features/food/log-food-library';
import { NutrientFilterSheet } from '../../features/food/nutrient-filter-sheet';
import type { FoodNutrientFilters } from '../../features/food/nutrient-filters';
import { isServing } from '../../features/food/serving-unit';
import { useLabelLanguage } from '../../features/labels/language';
import { nutrientFields } from '../../features/nutrition/fields';
import { nutrientNames, nutrientUnit } from '../../features/nutrition/nutrient-names';
import { saltG } from '../../features/nutrition/salt';
import { features } from '../../lib/features';
import { localDateKey, parseLocalDate } from '../../lib/local-date';

type LogEntry =
  | { kind: 'food'; item: FoodDetails; amount: number; size: number; custom: boolean; meal: Meal }
  | { kind: 'meal'; item: SavedMeal; amount: number; meal: Meal }
  | { kind: 'again'; item: RecentEntry; meal: Meal };

function defaultServing(food: FoodDetails) {
  const size = Number(food.servingSize);
  return Number.isFinite(size) && size > 0 ? size : 1;
}

function positiveAmount(value: string) {
  const number = Number(value.trim().replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function entryTitle(entry: LogEntry) {
  return entry.kind === 'food' ? entry.item.description : entry.item.name;
}

function logTime(day: Date) {
  const now = new Date();
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), now.getHours(), now.getMinutes(), now.getSeconds());
}

export default function SearchFood() {
  const { date, meal } = useLocalSearchParams<{ date?: string; meal?: string }>();
  const { language } = useLabelLanguage();
  const day = date ? parseLocalDate(date) : new Date();
  const slot = meals.find((value) => value === (meal === 'snacks' ? 'snack' : meal)) ?? mealForTime(new Date());
  if (!day) return <Screen><Message error={foodCopy[language].search.badDay} /></Screen>;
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
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  const copy = foodCopy[language];
  const [meal, setMeal] = useState(initialMeal);
  const [tab, setTab] = useState<LogFoodTab>('All');
  const [choosingMeal, setChoosingMeal] = useState(false);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [editingFilters, setEditingFilters] = useState(false);
  const [filters, setFilters] = useState<FoodNutrientFilters>();
  const [foodDetail, setFoodDetail] = useState<FoodDetails>();
  const [mealDetail, setMealDetail] = useState<SavedMeal>();
  const [portions, setPortions] = useState('1');
  /** `stays`: nothing was added, so the sentence must not be missed. */
  const [success, setSuccess] = useState<{ text: string; foodId?: number; againKey?: string; meal: Meal; stays: boolean }>();

  useEffect(() => {
    const handle = setTimeout(() => setSearch(input.trim()), 350);
    return () => clearTimeout(handle);
  }, [input]);
  useEffect(() => {
    if (!success || success.stays) return;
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
  async function send(entry: LogEntry): Promise<Outcome> {
    const place = { api, profile, language, day: dateKey, meal: entry.meal };
    if (entry.kind === 'again') return logAgain({ ...place, item: entry.item });
    const sameAmount = (servings: LoggedFood['numberOfServings']) => known(servings) === hundredths(entry.amount);
    if (entry.kind === 'meal') {
      const at = parseLocalDate(dateKey);
      const item = entry.item.nutritionSummary ? entry.item : await foodApi.getMeal(entry.item.id);
      const nutrients = scaledMealNutrients(item, entry.amount);
      return logNew({
        // With its name and numbers, which are sent too: a meal that was changed since is another entry.
        ...place, what: ['meal', item.id, entry.amount, item.name, nutrients], nutrients,
        matches: (log) => log.mealId === item.id && sameAmount(log.numberOfServings),
        save: (requestId) => foodApi.logMeal(dateKey, entry.meal, item, entry.amount, requestId, at),
      });
    }
    const { item, amount, size } = entry;
    const multiplier = amount * size / defaultServing(item);
    const input = { foodId: item.id, meal: entry.meal, date: logTime(date), quantity: amount, servingSize: size };
    return logNew({
      ...place, what: ['food', item.id, amount, size],
      nutrients: Object.fromEntries(nutrientFields.map(([key]) => [key, (Number(item[key]) || 0) * multiplier])),
      matches: (log) => log.foodId === item.id && sameAmount(log.numberOfServings) && known(log.servingSize) === hundredths(size),
      save: (requestId) => diary.logFood({ ...input, requestId }),
    });
  }
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: async (entry: LogEntry) => {
      const outcome = await send(entry);
      if (outcome !== 'cancelled') await refreshDiaryViews(client, dateKey);
      return outcome;
    },
    onSuccess: (saved, entry) => {
      if (saved === 'cancelled') return;
      const there = saved === 'there';
      const describe = there ? t.alreadyThere : t.added;
      setSuccess({
        text: describe(entryTitle(entry) || t.unnamed, mealPlace(language, entry.meal, otherDay)), meal: entry.meal, stays: there,
        // The check marks are for what was added.
        againKey: !there && entry.kind === 'again' ? entry.item.key : undefined,
        foodId: !there && entry.kind === 'food' ? entry.item.id : undefined,
      });
      if (entry.kind === 'meal') setMealDetail(undefined);
      else if (entry.kind === 'food' && entry.custom) setFoodDetail(undefined);
    },
    // The reply may have been lost after the food was added, or its entry was deleted elsewhere. Not awaited: there may be no network.
    onError: () => void refreshDiaryViews(client, dateKey),
    onSettled: () => { saving.current = false; },
  });
  function log(entry: LogEntry) {
    if (saving.current) return;
    saving.current = true;
    setSuccess(undefined);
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
    Keyboard.dismiss();
    log({ kind: 'food', item: food, amount: 1, size: defaultServing(food), custom: false, meal });
  }
  function eatAgain(item: RecentEntry) {
    Keyboard.dismiss();
    log({ kind: 'again', item, meal });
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

  const searching = Boolean(input.trim()) || Boolean(filters);
  const awaitingSearch = input.trim() !== search;
  const addedId = success?.meal === meal ? success.foodId : undefined;
  let error: string | undefined;
  if (save.isError) {
    const entry = save.variables;
    const unsure = save.error instanceof UnknownOutcomeError;
    const describe = unsure ? t.addUnknown : t.addFailed;
    // A form can be changed before the next try, which would then add a second entry.
    const inForm = entry.kind === 'meal' || (entry.kind === 'food' && entry.custom);
    if (isReusedId(save.error)) error = uiCopy[language].reused;
    else if (unsure && inForm) error = t.saveUnknown;
    else error = describe(entryTitle(entry) || t.unnamed, mealPlace(language, entry.meal, otherDay));
  }
  const results = foods.data?.pages.flatMap((page) => page.items) ?? [];
  const renderFood = (food: FoodDetails) => <FoodRow key={food.id} food={food} busy={save.isPending}
    added={addedId === food.id} onOpen={() => openFood(food)} onAdd={() => addFood(food)} />;

  return <View style={styles.screen}>
    <Stack.Screen options={{
      title: copy.search.title,
      headerTitle: () => <Pressable accessibilityRole="button" accessibilityLabel={copy.search.chosenMeal(t.meals[meal])} accessibilityValue={{ text: otherDay }}
        disabled={save.isPending} onPress={() => { Keyboard.dismiss(); setChoosingMeal(true); }} style={styles.mealTitle}>
        <View><Text style={styles.mealTitleText}>{t.meals[meal]}</Text>{otherDay && <Text style={styles.day}>{otherDay}</Text>}</View>
        <MaterialIcons name="keyboard-arrow-down" size={21} color={colors.action} />
      </Pressable>,
      headerTitleAlign: 'center',
    }} />
    <View accessibilityRole="tablist" style={styles.tabs}>
      {logFoodTabs.map((value) => <Pressable key={value} accessibilityRole="tab"
        accessibilityState={{ selected: tab === value }} style={[styles.tab, tab === value && styles.activeTab]}
        onPress={() => { Keyboard.dismiss(); setTab(value); }}>
        <Text style={[styles.tabLabel, tab === value && styles.activeLabel]}>{copy.search.tabs[value]}</Text>
      </Pressable>)}
    </View>
    {tab === 'All' && <View style={styles.searchHeader}>
      <View style={styles.quick}><FoodTile title={copy.quick.title} icon="flash-on" onPress={openQuick} /></View>
      <FoodSearchField value={input} change={updateSearch} submit={() => { setSearch(input.trim()); Keyboard.dismiss(); }} />
      {features.nutrientFilters && <Pressable accessibilityRole="button" accessibilityLabel={copy.filters.title}
        accessibilityValue={filterCount ? { text: copy.filters.active(filterCount) } : undefined}
        onPress={() => { Keyboard.dismiss(); setEditingFilters(true); }} style={styles.filterButton}>
        <MaterialIcons name="tune" size={20} color={colors.action} />
        <Text style={styles.activeLabel}>{copy.filters.title}{filterCount ? ` (${filterCount})` : ''}</Text>
      </Pressable>}
    </View>}
    {success?.meal === meal && <Text accessibilityLiveRegion="polite" style={styles.success}>{success.text}</Text>}
    {!mealDetail && !foodDetail && error && <View style={styles.error}><Message error={error} /></View>}
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.content}>
      {tab === 'All' ? <>
        {!searching && <EatAgain until={today} busy={save.isPending} onAdd={eatAgain}
          addedKey={success?.meal === meal ? success.againKey : undefined} />}
        <View>
          {!searching && <Text accessibilityRole="header" style={styles.heading}>{copy.search.suggestions}</Text>}
          {(foods.isPending || awaitingSearch) && <Loading />}
          {!awaitingSearch && <>
            <Message error={foods.isError && copy.search.loadFailed} retry={() => void foods.refetch()} />
            {foods.isSuccess && !results.length && <Text style={styles.empty}>{copy.search.empty}</Text>}
            {results.map(renderFood)}
          </>}
        </View>
        {!awaitingSearch && foods.hasNextPage && <Action title={copy.search.more} variant="soft"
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
    <LogFoodSheet title={copy.search.chooseMeal} open={choosingMeal} close={() => setChoosingMeal(false)}>
      {meals.map((slot) => <Pressable key={slot} accessibilityRole="button" accessibilityState={{ selected: slot === meal }}
        style={styles.mealRow} onPress={() => { setMeal(slot); setChoosingMeal(false); }}>
        <Text style={[styles.mealOption, slot === meal && styles.activeLabel]}>{t.meals[slot]}</Text>
        {slot === meal && <MaterialIcons name="check" size={20} color={colors.action} />}
      </Pressable>)}
    </LogFoodSheet>
    <LogFoodSheet title={mealDetail?.name ?? t.servings} open={Boolean(mealDetail)}
      close={() => { if (!save.isPending) setMealDetail(undefined); }}>
      <Field label={t.servings} value={portions} onChangeText={setPortions} keyboardType="decimal-pad" />
      <Message error={error} />
      <Action title={save.isPending ? t.saving : copy.portion.add} disabled={!positiveAmount(portions) || save.isPending}
        onPress={() => { if (mealDetail) log({ kind: 'meal', item: mealDetail, amount: positiveAmount(portions), meal }); }} />
    </LogFoodSheet>
    {foodDetail && <PortionEditor food={foodDetail} meal={meal} onMealChange={setMeal} error={error} busy={save.isPending}
      close={() => { if (!save.isPending) setFoodDetail(undefined); }}
      save={(amount, size) => log({ kind: 'food', item: foodDetail, amount, size, meal, custom: true })} />}
  </View>;
}

function PortionEditor({ food, meal, onMealChange, busy, error, close, save }: {
  food: FoodDetails; meal: Meal; onMealChange(meal: Meal): void; busy: boolean; error?: string; close(): void;
  save(amount: number, size: number): void;
}) {
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  const copy = foodCopy[language];
  const [quantity, setQuantity] = useState('1');
  const [size, setSize] = useState(() => typedNumber(language, defaultServing(food)));
  const [choosingMeal, setChoosingMeal] = useState(false);
  const counted = isServing(food.servingUnit);
  const amount = positiveAmount(quantity);
  const servingSize = positiveAmount(size);
  const scale = amount * servingSize / defaultServing(food);
  return <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
    <SafeAreaView style={styles.screen}>
      <View style={styles.detailHeader}>
        <IconAction label={copy.portion.close} icon="arrow-back" color={colors.ink} disabled={busy} onPress={close} />
        <Text style={[styles.heading, styles.detailTitle]} accessibilityRole="header">{copy.portion.title}</Text>
        <IconAction label={copy.portion.add} icon="check" disabled={busy || !amount || !servingSize}
          onPress={() => { Keyboard.dismiss(); save(amount, servingSize); }} />
      </View>
      <Screen>
        <View style={styles.foodHeading}>
          <Text accessibilityRole="header" style={styles.foodTitle}>{food.description}</Text>
          {food.brandName && <Text style={styles.brandText}>{food.brandName}</Text>}
        </View>
        <View style={styles.portionRow}>
          <Text style={styles.portionLabel}>{t.servingSize()}</Text>
          <View style={styles.servingPill}>
            <TextInput accessibilityLabel={t.servingSize(counted ? undefined : food.servingUnit)}
              editable={!busy} keyboardType="decimal-pad" value={size} onChangeText={setSize} style={styles.servingInput} />
            {food.servingUnit && <Text style={styles.pillText}>{counted ? copy.food.serving : food.servingUnit}</Text>}
          </View>
        </View>
        <View style={styles.portionRow}>
          <Text style={styles.portionLabel}>{t.servings}</Text>
          <TextInput accessibilityLabel={t.servings} editable={!busy} keyboardType="decimal-pad"
            value={quantity} onChangeText={setQuantity} style={[styles.servingPill, styles.quantityInput]} />
        </View>
        <View style={styles.portionRow}>
          <Text style={styles.portionLabel}>{t.meal}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.search.chosenMeal(t.meals[meal])} disabled={busy}
            onPress={() => { Keyboard.dismiss(); setChoosingMeal((open) => !open); }} style={[styles.servingPill, styles.mealPill]}>
            <Text style={styles.pillText}>{t.meals[meal]}</Text>
            <MaterialIcons name="keyboard-arrow-down" size={18} color={colors.action} />
          </Pressable>
        </View>
        {choosingMeal && <Card>
          {meals.map((slot) => <Pressable key={slot} accessibilityRole="button"
            accessibilityState={{ selected: slot === meal }} style={styles.mealRow}
            onPress={() => { onMealChange(slot); setChoosingMeal(false); }}>
            <Text style={[styles.mealOption, slot === meal && styles.activeLabel]}>{t.meals[slot]}</Text>
            {slot === meal && <MaterialIcons name="check" size={20} color={colors.action} />}
          </Pressable>)}
        </Card>}
        <PortionMacros food={food} scale={scale} />
        <Card>
          <Text accessibilityRole="header" style={styles.heading}>{copy.portion.facts}</Text>
          {nutrientFields.filter(([key]) => food[key] != null).map(([key]) => {
            const value = (Number(food[key]) || 0) * scale;
            const shown = key === 'sodiumMg' ? showNumber(language, saltG(value), 1) : foodNumber(language, value);
            return <View key={key} style={styles.nutrient}>
              <Text style={styles.nutrientName}>{nutrientNames[language][key]}</Text>
              <Text>{shown} {nutrientUnit(language, key)}</Text>
            </View>;
          })}
        </Card>
        <Message error={error} />
        {busy && <Loading />}
      </Screen>
    </SafeAreaView>
  </Modal>;
}

function PortionMacros({ food, scale }: { food: FoodDetails; scale: number }) {
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  const macros = [
    { label: t.carbs, grams: (Number(food.totalCarbohydratesG) || 0) * scale, factor: 4, color: colors.carbs },
    { label: t.fat, grams: (Number(food.totalFatG) || 0) * scale, factor: 9, color: colors.fat },
    { label: t.protein, grams: (Number(food.proteinG) || 0) * scale, factor: 4, color: colors.protein },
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
  const calories = showNumber(language, (Number(food.calories) || 0) * scale);
  return <Card>
    <Text style={styles.heading} accessibilityRole="header">{foodCopy[language].portion.summary}</Text>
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
          <Text style={styles.brandText}>{showNumber(language, grams, 1)} g · {Math.round(fraction * 100)}%</Text>
        </View>)}
      </View>
    </View>
  </Card>;
}

const styles = StyleSheet.create({
  filterButton: { minHeight: 44, flexDirection: 'row', gap: 8, alignSelf: 'flex-start',
    alignItems: 'center', paddingHorizontal: 12, borderRadius: 22, backgroundColor: colors.control },
  screen: { flex: 1, backgroundColor: colors.background },
  mealTitle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  day: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  mealTitleText: { color: colors.action, fontSize: 18, fontWeight: '600' },
  tabs: { flexDirection: 'row', marginHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  tab: { flex: 1, minHeight: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 3,
    borderBottomWidth: 2, borderColor: 'transparent' },
  activeTab: { borderBottomColor: colors.action },
  tabLabel: { fontSize: 12, color: colors.muted, textAlign: 'center' },
  activeLabel: { color: colors.action, fontWeight: '600' },
  searchHeader: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, gap: 24 },
  quick: { flexDirection: 'row', marginRight: 16 },
  content: { paddingHorizontal: 20, paddingTop: 7, paddingBottom: 40, gap: 20 },
  heading: { fontSize: 18, fontWeight: '600', color: colors.ink },
  mealRow: { minHeight: 53, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  mealOption: { fontSize: 16, color: colors.ink },
  success: { color: colors.action, backgroundColor: colors.surface, paddingHorizontal: 20, paddingVertical: 9, fontSize: 14 },
  error: { paddingHorizontal: 20, paddingBottom: 8 },
  empty: { paddingVertical: 24, textAlign: 'center', color: colors.muted, fontSize: 15 },
  detailHeader: { minHeight: 49, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  detailTitle: { flex: 1, textAlign: 'center', color: colors.action },
  foodHeading: { gap: 4, marginBottom: 6 },
  foodTitle: { color: colors.ink, fontSize: 24, fontWeight: '600' },
  brandText: { color: colors.muted, fontSize: 13 },
  portionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  portionLabel: { flex: 1, color: colors.ink, fontSize: 16, fontWeight: '500' },
  servingPill: { minHeight: 44, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1,
    borderColor: colors.inputBorder, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center', gap: 4 },
  mealPill: { borderWidth: 0, backgroundColor: colors.control },
  pillText: { color: colors.action, fontSize: 15, fontWeight: '600' },
  servingInput: { minWidth: 50, minHeight: 42, textAlign: 'center', color: colors.action, fontWeight: '600', fontSize: 16 },
  quantityInput: { minWidth: 93, color: colors.action, textAlign: 'center', fontSize: 16, fontWeight: '600' },
  macroPreview: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ring: { height: 108, width: 108, alignItems: 'center', justifyContent: 'center' },
  calories: { color: colors.ink, fontWeight: '700', fontSize: 21 },
  macroValues: { flex: 1, gap: 8 },
  macroValue: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center' },
  macroName: { color: colors.ink, fontSize: 13, fontWeight: '500' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  nutrientName: { flexShrink: 1 },
  nutrient: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
});
