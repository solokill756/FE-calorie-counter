import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Body, Card, colors, Field, IconAction, Loading, Message } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { AdviceCard } from '../../features/advice/advice-card';
import {
  createDiaryApi, entriesForMeal, entryName, known, knownTotals, meals, refreshDiaryViews, type Dashboard, type Diary,
} from '../../features/diary/api';
import { showDay, useHeldDay, useShownDay } from '../../features/diary/shown-day';
import { showNumber, spoken, todayCopy } from '../../features/diary/today-copy';
import { useRemoveEntry } from '../../features/diary/use-remove-entry';
import { GLASS_ML, WaterRow } from '../../features/diary/water-row';
import { type LabelLanguage, useLabelLanguage } from '../../features/labels/language';
import { saltG } from '../../features/nutrition/salt';
import { createWaterApi } from '../../features/water/api';
import { nextDate, parseLocalDate } from '../../lib/local-date';

function Figures({ diary, limits, language }: { diary: Diary; limits?: Dashboard; language: LabelLanguage }) {
  const t = todayCopy[language];
  const show = (value: number | undefined, decimals?: number) => showNumber(language, value, decimals);
  const eaten = knownTotals(diary);
  const target = known(diary.targetCalories) || undefined;
  const left = target !== undefined && eaten.calories !== undefined ? target - eaten.calories : undefined;
  const saltMax = known(limits?.healthNutrients?.sodium.max) || undefined;
  const saltOver = saltMax !== undefined && eaten.sodiumMg !== undefined && eaten.sodiumMg > saltMax;
  const macros = (['protein', 'fat', 'carbs'] as const).map((key) => {
    const goal = known(limits?.macros?.[key].target);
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
  const [refreshing, setRefreshing] = useState(false);
  // Kept by day, so a note that is being written stays with its day at midnight.
  const [drafts, setDrafts] = useState<Record<string, string | undefined>>({});
  const remove = useRemoveEntry();
  const addWater = useMutation({
    mutationFn: ({ day }: { day: string; before?: number }) => createWaterApi(api).add(GLASS_ML, day),
    onSettled: (_data, _error, { day }) => Promise.all([
      client.invalidateQueries({ queryKey: ['water'] }), refreshDiaryViews(client, day),
    ]),
  });
  const saveNote = useMutation({
    mutationFn: ({ day, text }: { day: string; text: string }) => service.updateNote(parseLocalDate(day)!, text.trim() || null),
    onSuccess: (_, { day, text }) => {
      client.setQueryData<Diary>(['diary', day], (data) => data && { ...data, note: text.trim() || null });
      setDrafts((all) => (all[day] === text ? { ...all, [day]: undefined } : all));
    },
    onSettled: (_data, _error, { day }) => client.invalidateQueries({ queryKey: ['diary', day] }),
  });
  // isPending reaches the screen a moment late; these stop a second tap at once.
  const asking = useRef(false);
  const addingWater = useRef(false);
  const data = diary.data;
  const savedNote = data?.note ?? '';
  const note = drafts[date] ?? savedNote;
  useHeldDay(date, isToday, note.trim() !== savedNote);

  // Every day is read again after an error. When only the reply was lost, it shows that the change was made after all.
  const dayData = (day: string) => (day === date ? data : client.getQueryData<Diary>(['diary', day]));
  const isListed = ({ id, day }: { id: number; day: string }) => {
    const saved = dayData(day);
    return !saved || meals.some((meal) => entriesForMeal(saved, meal).some((entry) => entry.id === id));
  };
  const removeFailed = remove.isError && isListed(remove.variables) ? remove.variables.day : undefined;
  const waterAdded = ({ day, before }: { day: string; before?: number }) =>
    before !== undefined && (known(dayData(day)?.waterLog?.amountMl) ?? 0) >= before + GLASS_ML;
  const waterFailed = addWater.isError && !waterAdded(addWater.variables) ? addWater.variables.day : undefined;
  const noteFailed = saveNote.isError && (dayData(saveNote.variables.day)?.note ?? '') !== saveNote.variables.text.trim()
    ? saveNote.variables.day : undefined;
  const failedElsewhere = ([[removeFailed, t.removeFailed], [waterFailed, t.saveFailed], [noteFailed, t.saveFailed]] as const)
    .flatMap(([day, text]) => (day && day !== date ? [`${t.day(parseLocalDate(day)!)}: ${text}`] : []));

  function load() {
    return Promise.all([diary.refetch(), dashboard.refetch()]);
  }

  async function refresh() {
    setRefreshing(true);
    void client.invalidateQueries({ queryKey: ['advice'] });
    await load();
    setRefreshing(false);
  }

  function confirmRemoval(id: number, name: string) {
    if (asking.current) return;
    asking.current = true;
    const done = () => { asking.current = false; };
    Alert.alert(t.removeQuestion, name, [
      { text: t.cancel, style: 'cancel', onPress: done },
      { text: t.remove, style: 'destructive', onPress: () => remove.mutate({ id, day: date }, { onSettled: done }) },
    ], { onDismiss: done });
  }

  function addGlass() {
    if (addingWater.current) return;
    addingWater.current = true;
    addWater.mutate({ day: date, before: known(data?.waterLog?.amountMl) },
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
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.action} colors={[colors.action]}
          onRefresh={() => void refresh()} />}>
        {diary.isPending && <Loading label={t.loading} />}
        {failedElsewhere.map((text, index) => <Message key={index} error={text} />)}
        {(diary.isError || dashboard.isError) && <Card>
          <Message error={t.loadFailed} />
          <Action title={t.retry} variant="outline" onPress={() => void load()} />
        </Card>}
        {data && <Figures diary={{ ...data, date }} limits={dashboard.data} language={language} />}
        {isToday && <AdviceCard />}
        {data && <>
          <Message error={removeFailed === date && t.removeFailed} />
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
              return <View key={entry.id} style={styles.entry}>
                <Text accessibilityLabel={`${name}, ${spoken(language, energy)}`} style={styles.entryText}>{name} · {energy}</Text>
                <IconAction label={t.removeEntry(name)} icon="delete-outline" color={colors.muted}
                  disabled={remove.isPending} onPress={() => confirmRemoval(entry.id, name)} />
              </View>;
            })}
          </Card>)}
          <WaterRow date={date} water={data.waterLog} language={language} saving={addWater.isPending}
            failed={waterFailed === date} onAdd={addGlass} />
          <Card>
            <Field label={t.notes} value={note} multiline maxLength={2000}
              onChangeText={(text) => setDrafts((all) => ({ ...all, [date]: text }))} />
            <Action title={t.saveNote} variant="outline" disabled={saveNote.isPending || note.trim() === savedNote}
              onPress={() => saveNote.mutate({ day: date, text: note })} />
            <Message error={noteFailed === date && t.saveFailed} />
          </Card>
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  dates: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 52 },
  date: { flexShrink: 1, color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' },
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
  entry: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  entryText: { flex: 1, color: colors.ink, fontSize: 16, lineHeight: 23 },
});
