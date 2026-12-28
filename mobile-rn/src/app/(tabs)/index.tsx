import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Body, Card, colors, Field, IconAction, Loading, Message, Text } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { AdviceCard } from '../../features/advice/advice-card';
import {
  createDiaryApi, entriesForMeal, entryName, known, knownTotals, meals, refreshDiaryViews, type Dashboard, type Diary,
} from '../../features/diary/api';
import { confirmSave, refreshAfterSave } from '../../features/diary/confirm-save';
import { CopyMealRow, useCopyMeal } from '../../features/diary/copy-meal';
import { currentEntry, EntrySheet, type EditedEntry } from '../../features/diary/entry-sheet';
import { showDay, useHeldDay, useShownDay } from '../../features/diary/shown-day';
import { failureText, showNumber, spoken, todayCopy } from '../../features/diary/today-copy';
import { useRemoveEntry } from '../../features/diary/use-remove-entry';
import { GLASS_ML, WaterRow } from '../../features/diary/water-row';
import { type LabelLanguage, useLabelLanguage } from '../../features/labels/language';
import { ownLevels } from '../../features/nutrition/own-levels';
import { saltG } from '../../features/nutrition/salt';
import { isCounted, useAddWater, type Glass } from '../../features/water/use-add-water';
import { nextDate, parseLocalDate } from '../../lib/local-date';

function Figures({ diary, limits, language }: { diary: Diary; limits?: Dashboard; language: LabelLanguage }) {
  const { profile } = useSession();
  const { noLevels } = ownLevels(profile);
  const t = todayCopy[language];
  const show = (value: number | undefined, decimals?: number) => showNumber(language, value, decimals);
  const eaten = knownTotals(diary);
  const target = known(diary.targetCalories) || undefined;
  const left = target !== undefined && eaten.calories !== undefined ? target - eaten.calories : undefined;
  const saltMax = known(limits?.healthNutrients?.sodium.max) || undefined;
  const saltOver = saltMax !== undefined && eaten.sodiumMg !== undefined && eaten.sodiumMg > saltMax;
  const macros = (['protein', 'fat', 'carbs'] as const).map((key) => {
    // For these conditions a doctor sets the protein.
    const goal = key === 'protein' && noLevels ? undefined : known(limits?.macros?.[key].target);
    return `${t[key]} ${show(eaten[key])}${goal ? '/' + show(goal) : ''} g`;
  }).join(' · ');
  const saltText = (sodiumMg: number) => show(saltG(sodiumMg), 1);
  let saltNote = '';
  if (saltMax !== undefined) {
    const limit = saltText(saltMax);
    const over = saltOver && saltText(eaten.sodiumMg!) === limit ? t.saltJustOver : t.saltOver;
    saltNote = ' · ' + (saltOver ? over : t.saltLimit)(limit);
  }
  const salt = `${t.salt} ${eaten.sodiumMg === undefined ? '—' : saltText(eaten.sodiumMg) + ' g'}${saltNote}`;
  const energy = `${show(eaten.calories)}${target ? ' / ' + show(target) : ''} kcal`;
  const rest = left === undefined ? '' : left < 0 ? t.over(show(-left)) : t.left(show(left));

  return (
    <Pressable accessibilityRole="button" accessibilityHint={t.details}
      accessibilityLabel={spoken(language, [energy, rest, macros, salt].filter(Boolean).join(', '))}
      onPress={() => router.push({ pathname: '/nutrition', params: { date: diary.date } })}
      style={({ pressed }) => pressed && styles.pressed}>
      <Card>
        <View style={styles.energy}>
          <Text style={styles.calories}>{energy}</Text>
          {left !== undefined && <Text style={[styles.left, left < 0 && styles.over]}>{rest}</Text>}
        </View>
        <Body>{macros}</Body>
        <Text style={[styles.salt, saltOver && styles.over]}>{salt}</Text>
      </Card>
    </Pressable>
  );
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
  // Once seen it stays so: the total may change again, and this may be asked from another day.
  const [arrived, setArrived] = useState<Glass>();
  const glass = addWater.variables;
  if (ownWater && arrived !== glass && isCounted(addWater.error, glass, known(data?.waterLog?.amountMl))) setArrived(glass);
  const counted = glass !== undefined && arrived === glass;
  const failures = [
    remove.isError && { of: 'remove', day: remove.variables.day, text: failureText(language, remove.error, 'remove') },
    copy.isError && { of: 'copy', day: copy.variables.day, text: failureText(language, copy.error, 'copy') },
    addWater.isError && !counted && { of: 'water', day: addWater.variables.day, text: failureText(language, addWater.error) },
    saveNote.isError && { of: 'note', day: saveNote.variables.day, text: failureText(language, saveNote.error) },
  ].filter((failure) => failure !== false);
  const failureOf = (of: string) => failures.find((failure) => failure.of === of && failure.day === date)?.text;

  function load() {
    return Promise.all([diary.refetch(), dashboard.refetch(), before.refetch()]);
  }

  async function refresh() {
    setRefreshing(true);
    void client.invalidateQueries({ queryKey: ['advice'] });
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
        <IconAction label={t.previousDay} icon="chevron-left" onPress={() => showDay(nextDate(date, -1))} />
        <Text accessibilityRole="header" style={styles.date}>
          {(isToday ? t.tabs.today + ' · ' : '') + t.day(parseLocalDate(date)!)}
        </Text>
        <IconAction label={t.nextDay} icon="chevron-right" onPress={() => showDay(nextDate(date, 1))} />
      </View>
      {heldByNote && <Text accessibilityLiveRegion="polite" style={styles.held}>{t.noteUnsaved}</Text>}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.action} colors={[colors.action]}
          progressBackgroundColor={colors.surface}
          onRefresh={() => void refresh()} />}>
        {diary.isPending && <Loading label={t.loading} />}
        {failures.filter(({ day }) => day !== date).map(({ of, day, text }) =>
          <Message key={of} error={`${t.day(parseLocalDate(day)!)}: ${text}`} />)}
        {(diary.isError || dashboard.isError) && <Card>
          <Message error={t.loadFailed} />
          <Action title={t.retry} variant="soft" onPress={() => void load()} />
        </Card>}
        {data && <Figures diary={{ ...data, date }} limits={dashboard.data} language={language} />}
        {isToday && <AdviceCard />}
        {data && <>
          <Message error={failureOf('remove')} />
          {meals.map((meal) => <Card key={meal}>
            <View style={styles.meal}>
              <Text accessibilityRole="header" style={styles.mealTitle}>{t.meals[meal]}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t.addTo(t.meals[meal])}
                onPress={() => router.push({ pathname: '/food/search', params: { date, meal } })}
                style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
                <Text style={styles.addText}>{t.add}</Text>
              </Pressable>
            </View>
            {entriesForMeal(data, meal).map((entry) => {
              const name = entryName(entry, t.unnamed);
              const energy = showNumber(language, known(entry.calories)) + ' kcal';
              return <Pressable key={entry.id} accessibilityRole="button" accessibilityHint={t.editEntry}
                accessibilityLabel={`${name}, ${spoken(language, energy)}`} onPress={() => setTapped({ entry, meal, day: date })}
                style={({ pressed }) => [styles.entry, pressed && styles.pressed]}>
                <Text style={styles.entryText}>{name} · {energy}</Text>
              </Pressable>;
            })}
            {!entriesForMeal(data, meal).length && <CopyMealRow meal={meal} from={{ date: dayBefore, diary: before.data }}
              isToday={isToday} language={language} copying={copy.isPending}
              failure={copy.variables?.meal === meal ? failureOf('copy') : undefined}
              onCopy={(entries) => copy.start({ day: date, meal, entries })} />}
          </Card>)}
          <WaterRow date={date} water={data.waterLog} language={language} saving={addWater.isPending}
            failure={failureOf('water')} counted={ownWater && (counted || addWater.data === 'there')} onAdd={addGlass} />
          <Card>
            <Field label={t.notes} value={note} multiline maxLength={2000}
              onChangeText={(text) => setDrafts((all) => ({ ...all, [date]: text }))} />
            <Action title={t.saveNote} variant="soft" disabled={saveNote.isPending || note.trim() === savedNote}
              onPress={() => saveNote.mutate({ day: date, text: note })} />
            <Message error={failureOf('note')} />
          </Card>
        </>}
      </ScrollView>
      {editing && <EntrySheet key={editing.entry.id} {...editing} removing={remove.isPending}
        onRemove={(name) => confirmRemoval(editing, name)} onClose={() => setTapped(undefined)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  dates: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 52 },
  date: { flexShrink: 1, color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  held: { color: colors.muted, fontSize: 14, textAlign: 'center', paddingHorizontal: 16, paddingBottom: 8 },
  content: { padding: 16, paddingTop: 4, paddingBottom: 24, gap: 12 },
  pressed: { opacity: 0.65 },
  energy: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 },
  calories: { color: colors.ink, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  left: { color: colors.action, fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  salt: { color: colors.ink, fontSize: 16, lineHeight: 23 },
  over: { color: colors.error, fontWeight: '600' },
  meal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  mealTitle: { flexShrink: 1, color: colors.ink, fontSize: 16, fontWeight: '600' },
  add: { minWidth: 48, minHeight: 44, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'flex-end' },
  addText: { color: colors.action, fontSize: 15, fontWeight: '600' },
  entry: { minHeight: 44, justifyContent: 'center' },
  entryText: { color: colors.ink, fontSize: 16, lineHeight: 23 },
});
