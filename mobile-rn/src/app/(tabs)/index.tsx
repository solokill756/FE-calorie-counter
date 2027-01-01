import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bar, Ring } from '../../components/figures';
import { AboveKeyboard, Action, Card, colors, Field, IconAction, Loading, Message, Text } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { AdviceCard } from '../../features/advice/advice-card';
import {
  createDiaryApi, entriesForMeal, entryName, known, knownSaltG, knownTotals, meals, refreshDiaryViews,
  type Dashboard, type Diary, type LoggedFood, type Meal,
} from '../../features/diary/api';
import { confirmSave, refreshAfterSave } from '../../features/diary/confirm-save';
import { CopyMealRow, useCopyMeal } from '../../features/diary/copy-meal';
import { currentEntry, EntrySheet, type EditedEntry } from '../../features/diary/entry-sheet';
import { showDay, useHeldDay, useShownDay } from '../../features/diary/shown-day';
import { amountText, failureText, showNumber, spoken, todayCopy } from '../../features/diary/today-copy';
import { useRemoveEntry } from '../../features/diary/use-remove-entry';
import { GLASS_ML, WaterRow } from '../../features/diary/water-row';
import { type LabelLanguage, useLabelLanguage } from '../../features/labels/language';
import { MealSuggestionCard } from '../../features/meal-suggestion/suggestion-card';
import { nutritionCopy } from '../../features/nutrition/nutrition-copy';
import { ownLevels } from '../../features/nutrition/own-levels';
import { leastOf, saltG, saltGExact } from '../../features/nutrition/salt';
import { weekCopy } from '../../features/progress/week-copy';
import { useAddWater, type Glass } from '../../features/water/use-add-water';
import { features } from '../../lib/features';
import { nextDate, parseLocalDate } from '../../lib/local-date';

function Figures({ diary, limits, language }: { diary: Diary; limits?: Dashboard; language: LabelLanguage }) {
  const { profile } = useSession();
  const { noLevels } = ownLevels(profile);
  const { width, fontScale } = useWindowDimensions();
  const t = todayCopy[language];
  const show = (value: number | undefined, decimals?: number) => showNumber(language, value, decimals);
  const eaten = knownTotals(diary);
  // "At least" where a food had no figure: rounded down, and without what is left of the day.
  const isPart = (key: string) => diary.incompleteNutrients?.includes(key) ?? false;
  const atLeast = (part: boolean, text: string) => (part && text !== '—' ? weekCopy[language].atLeast(text) : text);
  const isEnergyPart = isPart('totalCalories');
  const energy = isEnergyPart ? leastOf(eaten.calories ?? 0, 0) : eaten.calories;
  const target = known(diary.targetCalories) || undefined;
  const left = target !== undefined && energy !== undefined ? target - energy : undefined;
  const isOver = left !== undefined && left < 0;
  const showsRest = left !== undefined && (isOver || !isEnergyPart);

  const saltMax = known(limits?.healthNutrients?.sodium.max) || undefined;
  const saltOver = saltMax !== undefined && eaten.sodiumMg !== undefined && eaten.sodiumMg > saltMax;
  const isSaltPart = isPart('totalSodiumMg');
  const saltEaten = eaten.sodiumMg === undefined ? undefined
    : isSaltPart ? leastOf(saltGExact(eaten.sodiumMg), 1) : saltG(eaten.sodiumMg);
  const saltFigure = atLeast(isSaltPart, show(saltEaten, 1));
  let saltNote = '';
  if (saltMax !== undefined) {
    const limit = show(saltG(saltMax), 1);
    // Rounding, down too, may hide the excess.
    const over = saltOver && (saltEaten ?? 0) <= saltG(saltMax) ? t.saltJustOver : t.saltOver;
    saltNote = ' · ' + (saltOver ? over : t.saltLimit)(limit);
  }
  const salt = `${t.salt} ${saltFigure}${saltEaten === undefined ? '' : ' g'}${saltNote}`;

  const macros = ([['protein', 'totalProtein'], ['fat', 'totalFat'], ['carbs', 'totalCarbs']] as const).map(([key, total]) => {
    // For these conditions a doctor sets the protein.
    const goal = key === 'protein' && noLevels ? undefined : known(limits?.macros?.[key].target) || undefined;
    const amount = isPart(total) ? leastOf(eaten[key] ?? 0, 0) : eaten[key];
    return { key, goal, amount, figure: atLeast(isPart(total), show(amount)) + (goal ? '/' + show(goal) : '') };
  });
  const energyText = `${atLeast(isEnergyPart, show(energy))}${target ? ' / ' + show(target) : ''} kcal`;
  const rest = !showsRest ? '' : isOver ? t.over(atLeast(isEnergyPart, show(-left))) : t.left(show(left));
  const macroTexts = macros.map(({ key, figure }) => `${t[key]} ${figure} g`).join(' · ');
  // Under the number in the ring.
  const eatenWords = isEnergyPart && energy !== undefined ? nutritionCopy[language].eatenAtLeast : t.kcalEaten;
  const overWords = isEnergyPart ? t.kcalOverAtLeast : t.kcalOver;

  // Grows with the text in it, as far as the phone is wide.
  const ring = Math.min(148 * fontScale, width - 2 * (16 + 8));
  const lines = [
    { key: 'salt', of: saltEaten === undefined ? undefined : eaten.sodiumMg, goal: saltMax, marked: saltOver,
      figure: `${saltFigure}${saltMax ? '/' + show(saltG(saltMax), 1) : ''} g` } as const,
    // Without a goal to compare with, the unit tells what the number is.
    ...macros.map(({ key, goal, amount, figure }) =>
      ({ key, of: amount, goal, marked: false, figure: goal ? figure : figure + ' g' })),
  ];

  return (
    <Pressable accessibilityRole="button" accessibilityHint={t.details}
      accessibilityLabel={spoken(language, [energyText, rest, macroTexts, salt].filter(Boolean).join(', '))}
      onPress={() => router.push({ pathname: '/nutrition', params: { date: diary.date } })}
      style={({ pressed }) => [styles.figures, pressed && styles.pressed]}>
      <View style={styles.ringAndBars}>
        <Ring value={energy} max={target} color={colors.action} size={ring}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.calories, isOver && styles.over]}>
            {show(showsRest ? Math.abs(left) : energy)}
          </Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.caloriesNote, isOver && styles.over]}>
            {!showsRest ? eatenWords : isOver ? overWords : t.kcalLeft}
          </Text>
        </Ring>
        <View style={[styles.bars, { flexBasis: 130 * fontScale }]}>
          {lines.map(({ key, of, goal, marked, figure }) => <View key={key} style={styles.bar}>
            <View style={styles.barTexts}>
              <Text style={styles.barName}>{t[key]}</Text>
              <Text style={[styles.barFigure, marked && styles.saltOver]}>{figure}</Text>
            </View>
            <Bar value={of} max={goal} color={colors[key]} />
          </View>)}
        </View>
      </View>
      {saltOver && <Text style={[styles.saltNote, styles.saltOver]}>{salt}</Text>}
    </Pressable>
  );
}

function Entry({ entry, language, onPress }: { entry: LoggedFood; language: LabelLanguage; onPress(): void }) {
  const t = todayCopy[language];
  const name = entryName(entry, t.unnamed);
  const energy = showNumber(language, known(entry.calories));
  const servings = known(entry.numberOfServings);
  const salt = knownSaltG(entry.sodiumMg, entry.food?.source);
  const details = [
    servings && amountText(language, { servings, size: known(entry.servingSize), unit: entry.unit ?? undefined }),
    salt !== undefined && `${t.salt} ${showNumber(language, salt, 1)} g`,
  ].filter(Boolean).join(' · ');
  return <Pressable accessibilityRole="button" accessibilityHint={t.editEntry}
    accessibilityLabel={[name, spoken(language, energy + ' kcal'), details].filter(Boolean).join(', ')} onPress={onPress}
    style={({ pressed }) => [styles.entry, pressed && styles.pressed]}>
    <View style={styles.entryTexts}>
      <Text style={styles.entryText}>{name}</Text>
      {details !== '' && <Text style={styles.entryDetails}>{details}</Text>}
    </View>
    <Text style={styles.entryText}>{energy}</Text>
  </Pressable>;
}

/** What a meal comes to, when that is known of all its entries. */
function mealEnergy(entries: LoggedFood[]) {
  const values = entries.map(({ calories }) => known(calories));
  return values.reduce((sum, value) => (sum === undefined || value === undefined ? undefined : sum + value), 0);
}

export default function Today() {
  const { api } = useSession();
  const client = useQueryClient();
  const service = createDiaryApi(api);
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  const { date, isToday } = useShownDay();
  const diary = useQuery({ queryKey: ['diary', date], queryFn: () => service.getDiary(date) });
  const dashboard = useQuery({ queryKey: ['dashboard', date], queryFn: () => service.getDashboard(date) });
  const dayBefore = nextDate(date, -1);
  const before = useQuery({
    queryKey: ['diary', dayBefore], queryFn: () => service.getDiary(dayBefore),
    enabled: Boolean(diary.data && meals.some((meal) => !entriesForMeal(diary.data, meal).length)),
  });
  const copy = useCopyMeal(date, diary.data);
  const [tapped, setTapped] = useState<EditedEntry>();
  const editing = tapped && currentEntry(client.getQueryData<Diary>(['diary', tapped.day]), tapped);
  const [refreshing, setRefreshing] = useState(false);
  // Kept by day, so a note that is being written stays with its day at midnight.
  const [drafts, setDrafts] = useState<Record<string, string | undefined>>({});
  // The day whose note was opened for writing, while there is none yet.
  const [writing, setWriting] = useState<string>();
  const remove = useRemoveEntry();
  const sendWater = useAddWater();
  const addWater = useMutation({
    mutationFn: (glass: Glass) => sendWater.add(glass),
    onSettled: (_data, error, { day }) => refreshAfterSave(error, Promise.all([
      client.invalidateQueries({ queryKey: ['water'] }), refreshDiaryViews(client, day),
    ])),
  });
  const saveNote = useMutation({
    mutationFn: ({ day, text }: { day: string; text: string }) => confirmSave({
      api, day,
      save: () => service.updateNote(parseLocalDate(day)!, text.trim() || null),
      arrived: (saved) => (saved.note ?? '') === text.trim(),
    }),
    onSuccess: (_, { day, text }) => {
      client.setQueryData<Diary>(['diary', day], (data) => data && { ...data, note: text.trim() || null });
      setDrafts((all) => (all[day] === text ? { ...all, [day]: undefined } : all));
    },
    onSettled: (_data, error, { day }) => refreshAfterSave(error, client.invalidateQueries({ queryKey: ['diary', day] })),
  });
  // isPending reaches the screen a moment late; these stop a second tap at once.
  const asking = useRef(false);
  const addingWater = useRef(false);
  const data = diary.data;
  const savedNote = data?.note ?? '';
  const note = drafts[date] ?? savedNote;
  const heldByNote = useHeldDay(date, isToday, note.trim() !== savedNote);

  const ownWater = addWater.variables?.day === date;
  const counted = sendWater.counted(addWater.error, addWater.variables, ownWater ? known(data?.waterLog?.amountMl) : undefined);
  const failures = [
    remove.isError && { of: 'remove', day: remove.variables.day, text: failureText(language, remove.error, 'remove') },
    copy.isError && { of: 'copy', day: copy.variables.day, text: failureText(language, copy.error, 'copy') },
    addWater.isError && !counted && { of: 'water', day: addWater.variables.day, text: failureText(language, addWater.error) },
    saveNote.isError && { of: 'note', day: saveNote.variables.day, text: failureText(language, saveNote.error) },
  ].filter((failure) => failure !== false);
  const failureOf = (of: string) => failures.find((failure) => failure.of === of && failure.day === date)?.text;

  function goTo(days: number) {
    setWriting(undefined);
    showDay(nextDate(date, days));
  }

  const addButton = (meal: Meal) => <IconAction label={t.addTo(t.meals[meal])} icon="add"
    onPress={() => router.push({ pathname: '/food/search', params: { date, meal } })} />;
  const filled = data ? meals.filter((meal) => entriesForMeal(data, meal).length) : [];
  const empty = meals.filter((meal) => !filled.includes(meal));

  function load() {
    return Promise.all([diary.refetch(), dashboard.refetch(), before.refetch()]);
  }

  async function refresh() {
    setRefreshing(true);
    void client.invalidateQueries({ queryKey: ['advice'] });
    void client.invalidateQueries({ queryKey: ['meal-suggestion'] });
    await load();
    setRefreshing(false);
  }

  function confirmRemoval({ entry: { id }, day }: EditedEntry, name: string) {
    if (asking.current) return;
    asking.current = true;
    const done = () => { asking.current = false; };
    Alert.alert(t.removeQuestion, name, [
      { text: t.cancel, style: 'cancel', onPress: done },
      { text: t.remove, style: 'destructive', onPress: () => {
        setTapped(undefined);
        remove.mutate({ id, day }, { onSettled: done });
      } },
    ], { onDismiss: done });
  }

  function addGlass() {
    if (addingWater.current) return;
    addingWater.current = true;
    if (counted) sendWater.forget();
    addWater.mutate({ day: date, amountMl: GLASS_ML, before: known(data?.waterLog?.amountMl) },
      { onSettled: () => { addingWater.current = false; } });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
      <View style={styles.dates}>
        <IconAction label={t.previousDay} icon="chevron-left" color={colors.muted} onPress={() => goTo(-1)} />
        <Text accessibilityRole="header" style={styles.date}>
          {(isToday ? t.tabs.today + ' · ' : '') + t.day(parseLocalDate(date)!)}
        </Text>
        <IconAction label={t.nextDay} icon="chevron-right" color={colors.muted} onPress={() => goTo(1)} />
      </View>
      {heldByNote && <Text accessibilityLiveRegion="polite" style={styles.held}>{t.noteUnsaved}</Text>}
      <AboveKeyboard><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.action} colors={[colors.action]}
          progressBackgroundColor={colors.surface}
          onRefresh={() => void refresh()} />}>
        {failures.filter(({ day }) => day !== date).map(({ of, day, text }) =>
          <Message key={of} error={`${t.day(parseLocalDate(day)!)}: ${text}`} />)}
        {isToday && <MealSuggestionCard />}
        {features.advice && isToday && <AdviceCard />}
        {diary.isPending && <Loading label={t.loading} />}
        {(diary.isError || dashboard.isError) && <Card>
          <Message error={t.loadFailed} />
          <Action title={t.retry} variant="soft" onPress={() => void load()} />
        </Card>}
        {data && <>
          <Figures diary={{ ...data, date }} limits={dashboard.data} language={language} />
          <Message error={failureOf('remove')} />
          {filled.map((meal) => {
            const entries = entriesForMeal(data, meal);
            return <Card key={meal}>
              <View style={styles.meal}>
                <View style={styles.mealTexts}>
                  <Text accessibilityRole="header" style={styles.mealTitle}>{t.meals[meal]}</Text>
                  <Text accessibilityLabel={spoken(language, showNumber(language, mealEnergy(entries)) + ' kcal')}
                    style={styles.mealEnergy}>{showNumber(language, mealEnergy(entries)) + ' kcal'}</Text>
                </View>
                {addButton(meal)}
              </View>
              <View>
                {entries.map((entry) => <Entry key={entry.id} entry={entry} language={language}
                  onPress={() => setTapped({ entry, meal, day: date })} />)}
              </View>
            </Card>;
          })}
          {empty.length > 0 && <Card>
            <View style={styles.rows}>
              {empty.map((meal) => <View key={meal} style={styles.emptyMeal}>
                <View style={styles.emptyTexts}>
                  <Text accessibilityRole="header" style={styles.rowTitle}>{t.meals[meal]}</Text>
                  <CopyMealRow meal={meal} from={{ date: dayBefore, diary: before.data }}
                    isToday={isToday} language={language} copying={copy.isPending}
                    failure={copy.variables?.meal === meal ? failureOf('copy') : undefined}
                    onCopy={(entries) => copy.start({ day: date, meal, entries })} />
                </View>
                {addButton(meal)}
              </View>)}
            </View>
          </Card>}
          <Card>
            <WaterRow date={date} water={data.waterLog} language={language} saving={addWater.isPending}
              failure={failureOf('water')} counted={ownWater && (counted || addWater.data === 'there')} onAdd={addGlass} />
            {savedNote || drafts[date] !== undefined || writing === date ? <>
              <Field label={t.notes} value={note} multiline maxLength={2000} autoFocus={writing === date}
                onChangeText={(text) => setDrafts((all) => ({ ...all, [date]: text }))} />
              <Action title={t.saveNote} variant="soft" disabled={saveNote.isPending || note.trim() === savedNote}
                onPress={() => saveNote.mutate({ day: date, text: note })} />
            </> : <View style={styles.noteRow}>
              <Text style={styles.rowTitle}>{t.notes}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t.writeNote} onPress={() => setWriting(date)}
                style={({ pressed }) => [styles.write, pressed && styles.pressed]}>
                <Text style={styles.writeText}>{t.write}</Text>
              </Pressable>
            </View>}
            <Message error={failureOf('note')} />
          </Card>
        </>}
      </ScrollView></AboveKeyboard>
      {editing && <EntrySheet key={editing.entry.id} {...editing} removing={remove.isPending}
        onRemove={(name) => confirmRemoval(editing, name)} onClose={() => setTapped(undefined)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  dates: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: 10, minHeight: 52 },
  date: { flexShrink: 1, fontSize: 17, lineHeight: 25, fontWeight: '600', textAlign: 'center' },
  held: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', paddingHorizontal: 16, paddingBottom: 8 },
  content: { padding: 16, paddingTop: 4, paddingBottom: 24, gap: 12 },
  pressed: { opacity: 0.65 },
  figures: { paddingHorizontal: 8, paddingVertical: 14, gap: 12 },
  // On a narrow phone and in large text the bars go below the ring.
  ringAndBars: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 22 },
  calories: { fontSize: 34, lineHeight: 42, fontWeight: '600', letterSpacing: -1, textAlign: 'center' },
  caloriesNote: { color: colors.muted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  over: { color: colors.error },
  bars: { flexGrow: 1, flexShrink: 1, maxWidth: '100%', gap: 11 },
  bar: { gap: 5 },
  barTexts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 6 },
  barName: { fontSize: 14, lineHeight: 20 },
  barFigure: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  saltOver: { color: colors.saltText, fontWeight: '600' },
  saltNote: { fontSize: 14, lineHeight: 20 },
  meal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10,
    marginVertical: -6, marginRight: -8 },
  mealTexts: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 6 },
  mealTitle: { fontSize: 17, lineHeight: 25, fontWeight: '600' },
  mealEnergy: { color: colors.muted, fontSize: 14, lineHeight: 24 },
  entry: { minHeight: 58, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 12 },
  entryTexts: { flex: 1 },
  entryText: { fontSize: 16, lineHeight: 23 },
  entryDetails: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  rows: { marginVertical: -8, marginRight: -8 },
  emptyMeal: { minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  emptyTexts: { flex: 1, justifyContent: 'center' },
  rowTitle: { flexShrink: 1, fontSize: 16, lineHeight: 24, fontWeight: '600' },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: -8 },
  write: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'flex-end' },
  writeText: { color: colors.action, fontSize: 15, lineHeight: 22, fontWeight: '600' },
});
