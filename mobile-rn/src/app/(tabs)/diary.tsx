import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, Body, Card, colors, Field, Loading, Message, Screen } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createDiaryApi, entriesForMeal, entryName, mealLabels, meals, refreshDiaryViews } from '../../features/diary/api';
import { formatDisplayNumber } from '../../lib/format-display-number';
import { features } from '../../lib/features';
import { localDateKey, nextDate, parseLocalDate } from '../../lib/local-date';

const mealIcons = { breakfast: 'free-breakfast', lunch: 'lunch-dining', dinner: 'dinner-dining', snack: 'cookie' } as const;
const diaryDateFormat = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' });

export default function Diary() {
  const { api } = useSession();
  const client = useQueryClient();
  const diary = createDiaryApi(api);
  const [date, setDate] = useState(() => localDateKey(new Date()));
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['diary', date], queryFn: () => diary.getDiary(date),
  });
  const remove = useMutation({
    mutationFn: ({ id }: { id: number; dateKey: string }) => diary.removeEntry(id),
    onSuccess: (_, { dateKey }) => refreshDiaryViews(client, dateKey),
  });

  const update = useMutation({
    mutationFn: ({ dateKey, note }: { dateKey: string; note?: string }) => {
      const day = parseLocalDate(dateKey);
      if (!day) throw new Error('Choose a valid diary date.');
      return note === undefined ? diary.complete(day) : diary.updateNote(day, note.trim() || null);
    },
    onSuccess: (_, { dateKey }) => refreshDiaryViews(client, dateKey),
  });

  function confirmRemoval(id: number, name: string) {
    Alert.alert('Remove food?', name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate({ id, dateKey: date }) },
    ]);
  }

  return (
    <Screen>
      <View style={styles.dates}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous day" style={styles.dateButton}
          onPress={() => setDate(nextDate(date, -1))}>
          <MaterialIcons name="chevron-left" size={25} color={colors.action} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {date === localDateKey(new Date()) ? 'Today · ' : ''}{diaryDateFormat.format(parseLocalDate(date))}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next day" style={styles.dateButton}
          onPress={() => setDate(nextDate(date, 1))}>
          <MaterialIcons name="chevron-right" size={25} color={colors.action} />
        </Pressable>
      </View>
      {isPending && <Loading />}
      <Message error={error} retry={() => void refetch()} />
      <Message error={remove.error ?? update.error} />
      {data && <>
        <Card>
          <Text style={styles.sectionTitle}>Calories</Text>
          <View style={styles.summary}>
            <Text style={styles.calories}>{formatDisplayNumber(data.totalCalories)} kcal</Text>
            {data.targetCalories != null && <Text style={styles.muted}>Goal {data.targetCalories} kcal</Text>}
          </View>
          <View style={styles.summary}>
            <Text style={styles.muted}>Protein {formatDisplayNumber(data.totalProtein ?? 0)} g</Text>
            <Text style={styles.muted}>Carbs {formatDisplayNumber(data.totalCarbs ?? 0)} g</Text>
            <Text style={styles.muted}>Fat {formatDisplayNumber(data.totalFat ?? 0)} g</Text>
          </View>
        </Card>
        {meals.map((meal) => {
          const entries = entriesForMeal(data, meal);
          return (
            <Card key={meal}>
              <View style={styles.mealTitle}>
                <MaterialIcons name={mealIcons[meal]} size={23} color={colors.action} />
                <Text style={styles.sectionTitle}>{mealLabels[meal]}</Text>
              </View>
              {entries.length === 0 && <Text style={styles.muted}>No foods logged.</Text>}
              {entries.map((entry) => (
                <View key={entry.id} style={styles.entry}>
                  <Body>{entryName(entry)} · {formatDisplayNumber(entry.calories ?? 0)} kcal</Body>
                  <Action title="Remove" variant="text" disabled={remove.isPending}
                    onPress={() => confirmRemoval(entry.id, entryName(entry))} />
                </View>
              ))}
              <Action title={`Add to ${mealLabels[meal].toLowerCase()}`} variant="outline" onPress={() => router.push({
                pathname: '/food/search', params: { date, meal },
              })} />
            </Card>
          );
        })}
        <Card>
          <Body>Water · {data.waterLog?.amountMl ?? 0} ml</Body>
          <Action title="Open water log" onPress={() => router.push('/water')} />
        </Card>
        {features.exercise && <Card>
          <Body>Exercise</Body>
          {!data.exercises?.length && <Body>No workout logged.</Body>}
          {data.exercises?.map((item) => <Body key={item.id}>
            {item.name} · {item.duration} min · {item.caloriesBurned} kcal
          </Body>)}
          <Action title="Open exercise log" onPress={() => router.push('/exercise')} />
        </Card>}
        <DiaryNote key={date} initial={data.note ?? ''} disabled={Boolean(data.isCompleted) || update.isPending}
          save={(note) => update.mutate({ dateKey: date, note })} />
        <Action title={data.isCompleted ? 'Diary completed' : 'Complete diary'}
          disabled={Boolean(data.isCompleted) || update.isPending} onPress={() => update.mutate({ dateKey: date })} />
      </>}
    </Screen>
  );
}

function DiaryNote({ initial, disabled, save }: { initial: string; disabled: boolean; save(note: string): void }) {
  const [note, setNote] = useState(initial);
  return (
    <Card>
      <Field label="Notes" value={note} onChangeText={setNote} editable={!disabled} multiline />
      <Action title="Save note" disabled={disabled || note.trim() === initial} onPress={() => save(note)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  dates: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8,
    borderRadius: 16, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, paddingHorizontal: 4 },
  dateButton: { minWidth: 44, height: 48, justifyContent: 'center', alignItems: 'center' },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 },
  calories: { color: colors.action, fontSize: 22, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14 },
  mealTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entry: { gap: 6, alignItems: 'flex-start' },
});
