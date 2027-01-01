import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Bar } from '../../components/figures';
import { Action, colors, Field, IconAction, Loading, Message, Screen, SectionTitle, Sheet, Text } from '../../components/ui';
import { uiCopy } from '../../components/ui-copy';
import { useSession } from '../../features/account/session';
import {
  createDiaryApi, hundredths, known, knownSaltG, meals, refreshDiaryViews, type FoodKind, type LoggedFood, type Meal, type RecentEntry,
} from '../../features/diary/api';
import { isReusedId, UnknownOutcomeError } from '../../features/diary/confirm-save';
import { EatAgain } from '../../features/diary/eat-again';
import { logAgain } from '../../features/diary/log-again';
import { logNew } from '../../features/diary/log-new';
import { mealForTime } from '../../features/diary/meal-for-time';
import { OtherDay, useOtherDay } from '../../features/diary/other-day';
import type { Outcome } from '../../features/diary/request-ids';
import { mealPlace, showNumber, spoken, todayCopy, typedNumber } from '../../features/diary/today-copy';
import { createFoodApi, scaledMealNutrients, type FoodDetails, type SavedMeal } from '../../features/food/api';
import { foodCopy, foodNumber } from '../../features/food/food-copy';
import {
  Columns, FoodRow, FoodSearchField, FoodTile, KindPills, LogFoodSheet, MealPills, positiveAmount, Servings, useSaltLimit,
} from '../../features/food/log-food-controls';
import { LogFoodLibrary } from '../../features/food/log-food-library';
import { NutrientFilterSheet } from '../../features/food/nutrient-filter-sheet';
import type { FoodNutrientFilters } from '../../features/food/nutrient-filters';
import { isServing } from '../../features/food/serving-unit';
import { fromJapaneseTables, fromShopList } from '../../features/food/source';
import { labelCopy } from '../../features/labels/copy';
import { useLabelLanguage } from '../../features/labels/language';
import { mainNutrients, nutrientFields } from '../../features/nutrition/fields';
import { nutrientNames, nutrientUnit } from '../../features/nutrition/nutrient-names';
import { saltG, saltGExact } from '../../features/nutrition/salt';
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
  /** The list of the person's own foods and meals, in place of the search. */
  const [mine, setMine] = useState(false);
  const saltLimitG = useSaltLimit(dateKey);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<FoodKind>('all');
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
    queryKey: ['foods', search, filters, kind],
    queryFn: ({ pageParam }) => diary.searchFoods(search, pageParam, filters, kind),
    enabled: !mine,
    initialPageParam: 1,
    getNextPageParam: (page, pages) => {
      if (filters && page.total !== undefined) {
        return pages.length * 20 < page.total ? pages.length + 1 : undefined;
      }
      return page.items.length === 20 ? pages.length + 1 : undefined;
    },
  });
  function showMine(next: boolean) {
    Keyboard.dismiss();
    setMine(next);
  }
  // The back button of an Android phone leaves the own foods first, as the arrow does. Not while a form lies over this screen.
  useFocusEffect(useCallback(() => {
    if (!mine) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setMine(false); return true; });
    return () => back.remove();
  }, [mine]));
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
  function openLabels() {
    Keyboard.dismiss();
    router.push({ pathname: '/labels', params: { date: dateKey, meal } });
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

  const searching = Boolean(input.trim()) || Boolean(filters) || kind !== 'all';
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
  const renderFood = (food: FoodDetails, index: number) => <FoodRow key={food.id} food={food} first={!index} busy={save.isPending}
    saltLimitG={saltLimitG}
    added={addedId === food.id} onOpen={() => openFood(food)} onAdd={() => addFood(food)} />;

  return <View style={styles.screen}>
    <Stack.Screen options={{
      title: mine ? copy.search.mine : copy.search.title,
      headerBackVisible: !mine,
      headerLeft: mine ? () => <IconAction label={copy.form.back} icon="arrow-back" color={colors.ink} onPress={() => showMine(false)} />
        : undefined,
      // A swipe would leave the whole screen.
      gestureEnabled: !mine,
    }} />
    <View style={styles.top}>
      <OtherDay date={dateKey} />
      <MealPills meal={meal} change={setMeal} disabled={save.isPending} />
      {!mine && <>
        <FoodSearchField value={input} change={updateSearch} submit={() => { setSearch(input.trim()); Keyboard.dismiss(); }} />
        <KindPills kind={kind} change={setKind} />
      </>}
      {success?.meal === meal && <Text accessibilityLiveRegion="polite" style={styles.success}>{success.text}</Text>}
      {!mealDetail && !foodDetail && <Message error={error} />}
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.content}>
      {!mine ? <>
        <Columns>
          {features.labelScan && <FoodTile title={labelCopy[language].scanLabel} icon="qr-code-scanner" color={colors.action}
            onPress={openLabels} />}
          <FoodTile title={copy.quick.title} icon="bolt" color={colors.saltText} onPress={openQuick} />
          <FoodTile title={copy.search.mine} icon="bookmark-border" onPress={() => showMine(true)} />
        </Columns>
        {features.nutrientFilters && <Pressable accessibilityRole="button" accessibilityLabel={copy.filters.title}
          accessibilityValue={filterCount ? { text: copy.filters.active(filterCount) } : undefined}
          onPress={() => { Keyboard.dismiss(); setEditingFilters(true); }} style={styles.filterButton}>
          <MaterialIcons name="tune" size={20} color={colors.action} />
          <Text style={styles.filterText}>{copy.filters.title}{filterCount ? ` (${filterCount})` : ''}</Text>
        </Pressable>}
        {!searching && <EatAgain until={today} busy={save.isPending} onAdd={eatAgain} saltLimitG={saltLimitG}
          addedKey={success?.meal === meal ? success.againKey : undefined} />}
        <View>
          {!searching && <Text accessibilityRole="header" style={styles.heading}>{copy.search.suggestions}</Text>}
          {(foods.isPending || awaitingSearch) && <Loading />}
          {!awaitingSearch && <>
            <Message error={foods.isError && copy.search.loadFailed} retry={() => void foods.refetch()} />
            {foods.isSuccess && !results.length && <>
              <Text style={styles.empty}>{kind === 'all' ? copy.search.empty : copy.search.noneOfKind}</Text>
              {kind !== 'all' && <Action title={copy.search.allKinds} variant="soft" onPress={() => setKind('all')} />}
            </>}
            {results.map(renderFood)}
          </>}
        </View>
        {!awaitingSearch && foods.hasNextPage && <Action title={copy.search.more} variant="soft"
          disabled={foods.isFetchingNextPage} onPress={() => void foods.fetchNextPage()} />}
      </> : <LogFoodLibrary meal={meal} addedId={addedId} disabled={save.isPending} saltLimitG={saltLimitG}
        onOpenFood={openFood} onAddFood={addFood} onAddMeal={openSavedMeal} />}
    </ScrollView>
    {features.nutrientFilters && editingFilters && <NutrientFilterSheet filters={filters} onClose={() => setEditingFilters(false)}
      onApply={(next) => {
        setSearch(input.trim());
        setFilters(Object.keys(next).length ? next : undefined);
        setEditingFilters(false);
        Keyboard.dismiss();
      }} />}
    <LogFoodSheet title={mealDetail?.name ?? t.servings} open={Boolean(mealDetail)}
      close={() => { if (!save.isPending) setMealDetail(undefined); }}>
      <Servings value={portions} change={setPortions} disabled={save.isPending} />
      <Message error={error} />
      <Action title={save.isPending ? t.saving : copy.portion.add} disabled={!positiveAmount(portions) || save.isPending}
        onPress={() => { if (mealDetail) log({ kind: 'meal', item: mealDetail, amount: positiveAmount(portions), meal }); }} />
      <Action title={t.cancel} variant="text" disabled={save.isPending} onPress={() => setMealDetail(undefined)} />
    </LogFoodSheet>
    {foodDetail && <PortionEditor food={foodDetail} saltLimitG={saltLimitG} meal={meal} onMealChange={setMeal} error={error} busy={save.isPending}
      close={() => { if (!save.isPending) setFoodDetail(undefined); }}
      save={(amount, size) => log({ kind: 'food', item: foodDetail, amount, size, meal, custom: true })} />}
  </View>;
}

function PortionEditor({ food, saltLimitG, meal, onMealChange, busy, error, close, save }: {
  food: FoodDetails; saltLimitG?: number; meal: Meal; onMealChange(meal: Meal): void; busy: boolean; error?: string; close(): void;
  save(amount: number, size: number): void;
}) {
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  const copy = foodCopy[language];
  const [quantity, setQuantity] = useState('1');
  const [size, setSize] = useState(() => typedNumber(language, defaultServing(food)));
  const amount = positiveAmount(quantity);
  const servingSize = positiveAmount(size);
  const valid = amount > 0 && servingSize > 0;
  const scale = amount * servingSize / defaultServing(food);
  const energy = known(food.calories);
  const calories = showNumber(language, valid && energy !== undefined ? energy * scale : undefined);
  const hasSalt = knownSaltG(food.sodiumMg, food.source) !== undefined;
  return <Sheet onClose={close} closeLabel={copy.portion.close} closable={!busy}>
    <View>
      <Text accessibilityRole="header" style={styles.foodTitle}>{food.description}</Text>
      {food.brandName ? <Text style={styles.brand}>{food.brandName}</Text> : null}
    </View>
    <View style={styles.figures}>
      <Text accessibilityLiveRegion="polite" accessibilityLabel={spoken(language, calories + ' kcal')} style={styles.calories}>
        {calories}<Text style={styles.unit}> kcal</Text>
      </Text>
      <PortionSalt sodiumMg={valid && hasSalt ? Number(food.sodiumMg) * scale : undefined} limitG={saltLimitG} />
    </View>
    <Servings value={quantity} change={setQuantity} disabled={busy} />
    <Field label={t.servingSize(isServing(food.servingUnit) ? undefined : food.servingUnit)} editable={!busy}
      keyboardType="decimal-pad" selectTextOnFocus value={size} onChangeText={setSize} />
    <MealPills meal={meal} change={onMealChange} disabled={busy} onSheet />
    <Message error={error} />
    <Action title={busy ? t.saving : copy.portion.add} disabled={busy || !valid}
      onPress={() => { Keyboard.dismiss(); save(amount, servingSize); }} />
    <Action title={t.cancel} variant="text" disabled={busy} onPress={close} />
    <View>
      <SectionTitle>{copy.portion.facts}</SectionTitle>
      {nutrientFields.filter(([key]) => mainNutrients.includes(key) || food[key] != null).map(([key], index) => {
        const isSalt = key === 'sodiumMg';
        const value = isSalt && !hasSalt ? undefined : known(food[key]);
        const shown = value === undefined || !valid ? '—' : [
          isSalt ? showNumber(language, saltG(value * scale), 1) : foodNumber(language, value * scale), nutrientUnit(language, key),
        ].join(' ');
        const name = nutrientNames[language][key];
        return <View key={key} accessible accessibilityLabel={spoken(language, `${name}, ${shown}`)}
          style={[styles.nutrient, index > 0 && styles.line]}>
          <Text style={styles.nutrientName}>{name}</Text>
          <Text style={styles.nutrientText}>{shown}</Text>
        </View>;
      })}
      {fromJapaneseTables(food.source) && <Text style={styles.brand}>{copy.portion.source}</Text>}
      {fromShopList(food.source) && <Text style={styles.brand}>{copy.portion.shopSource}</Text>}
    </View>
  </Sheet>;
}

/** The salt of the portion, and what it is of the whole day when the limit is known. */
function PortionSalt({ sodiumMg, limitG }: { sodiumMg?: number; limitG?: number }) {
  const { language } = useLabelLanguage();
  const copy = foodCopy[language].portion;
  const text = `${todayCopy[language].salt} ${sodiumMg === undefined ? '—' : showNumber(language, saltG(sodiumMg), 1) + ' g'}`;
  const share = sodiumMg !== undefined && limitG ? saltGExact(sodiumMg) / limitG : undefined;
  return <>
    <Text accessibilityLabel={spoken(language, text)} style={[styles.salt, share !== undefined && share >= 0.5 && styles.highSalt]}>{text}</Text>
    {share !== undefined && <View style={styles.share}>
      <Bar value={share} max={1} color={colors.salt} />
      <Text style={styles.brand}>
        {share > 1 ? copy.saltOver(showNumber(language, limitG, 1)) : copy.saltShare(showNumber(language, share * 100))}
      </Text>
    </View>}
  </>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  top: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 10, gap: 14 },
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 14 },
  heading: { fontSize: 17, lineHeight: 26, fontWeight: '600' },
  success: { color: colors.action, backgroundColor: colors.surface, borderRadius: 16, overflow: 'hidden',
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, lineHeight: 21 },
  empty: { paddingVertical: 24, textAlign: 'center', color: colors.muted, fontSize: 15, lineHeight: 22 },
  filterButton: { minHeight: 44, flexDirection: 'row', gap: 8, alignSelf: 'flex-start',
    alignItems: 'center', paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.control },
  filterText: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  foodTitle: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  brand: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 12, rowGap: 7 },
  calories: { fontSize: 44, lineHeight: 50, fontWeight: '600', letterSpacing: -1 },
  unit: { fontSize: 16, letterSpacing: 0 },
  salt: { fontSize: 16, lineHeight: 28, fontWeight: '600' },
  highSalt: { color: colors.saltText },
  share: { width: '100%', gap: 7 },
  nutrient: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8 },
  line: { borderTopWidth: 1, borderColor: colors.line },
  nutrientName: { flexShrink: 1, fontSize: 15, lineHeight: 22 },
  nutrientText: { fontSize: 15, lineHeight: 22 },
});
