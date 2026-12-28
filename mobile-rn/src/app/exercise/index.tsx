import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Action, Body, Card, ChoiceTabs, colors, Field, IconAction, Loading, Message, Screen, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createDiaryApi, refreshDiaryViews } from '../../features/diary/api';
import { useSendOnce } from '../../features/diary/send-once';
import { createExerciseApi, type Exercise } from '../../features/exercise/api';
import { localDateKey, parseLocalDate } from '../../lib/local-date';

const filters = ['All exercises', 'My exercises'] as const;
const exerciseTypes = ['Cardio', 'Strength'] as const;

export default function ExerciseCatalog() {
  const { api } = useSession();
  const client = useQueryClient();
  const service = createExerciseApi(api);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState(false);
  const [selection, setSelection] = useState<Exercise>();
  const today = localDateKey(new Date());
  const [date, setDate] = useState(today);
  const [minutes, setMinutes] = useState('');
  const [editing, setEditing] = useState<Exercise | 'new'>();
  const listing = useInfiniteQuery({
    queryKey: ['exercises', query, mine], initialPageParam: 1,
    queryFn: ({ pageParam }) => service.list(query, pageParam, mine),
    getNextPageParam: (page, pages) => page.items.length === 20 && pages.length * 20 < page.total ? pages.length + 1 : undefined,
  });
  const summary = useQuery({
    queryKey: ['dashboard', today], queryFn: () => createDiaryApi(api).getDashboard(today),
  });
  const remove = useMutation({
    mutationFn: service.deleteExercise,
    onSuccess: () => client.invalidateQueries({ queryKey: ['exercises'] }),
  });
  const { sendOnce } = useSendOnce();
  const log = useMutation({
    mutationFn: ({ id, duration, when }: { id: number; duration: number; when: Date }) =>
      sendOnce({ id, duration, day: localDateKey(when) }, (requestId) => service.addLog(id, duration, when.toISOString(), requestId)),
    onSuccess: async (_, { when }) => {
      await Promise.all([client.invalidateQueries({ queryKey: ['exercise-logs'] }),
        refreshDiaryViews(client, localDateKey(when))]);
      setSelection(undefined);
      setMinutes('');
    },
  });
  const when = parseLocalDate(date);
  const duration = Number(minutes.trim().replace(',', '.'));
  const entries = listing.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Screen>
      {summary.data?.exercise && <Card>
        <SectionTitle icon="local-fire-department">Today</SectionTitle>
        <Text style={styles.total}>{summary.data.exercise.caloriesBurned} kcal burned</Text>
        <Text style={styles.muted}>{summary.data.exercise.minutes} min · {summary.data.exercise.workoutCount} logs</Text>
      </Card>}
      <View style={styles.actions}>
        <View style={styles.action}><Action title="Workout history" icon="history" variant="outline"
          onPress={() => router.push('/exercise/history')} /></View>
        <View style={styles.action}><Action title="Create exercise" icon="add" variant="outline"
          onPress={() => setEditing('new')} /></View>
      </View>
      {editing && <ExerciseEditor key={editing === 'new' ? 'new' : editing.id}
        exercise={editing === 'new' ? undefined : editing} close={() => setEditing(undefined)} />}
      {selection && <Card>
        <SectionTitle icon="fitness-center">{selection.name}</SectionTitle>
        <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
        <Field label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" />
        <Action title="Log workout" disabled={!when || !Number.isFinite(duration) || duration <= 0 || log.isPending}
          onPress={() => { if (when) log.mutate({ id: selection.id, duration, when }); }} />
        <Action title="Cancel" variant="text" onPress={() => setSelection(undefined)} />
        <Message error={log.error} />
      </Card>}
      <Card>
        <Field label="Search exercises" value={text} onChangeText={setText} returnKeyType="search"
          onSubmitEditing={() => setQuery(text.trim())}
          trailing={<IconAction icon="search" label="Search" onPress={() => setQuery(text.trim())} />} />
        <ChoiceTabs options={filters} value={mine ? 'My exercises' : 'All exercises'}
          onChange={(filter) => setMine(filter === 'My exercises')} />
      </Card>
      {listing.isPending && <Loading />}
      {listing.isSuccess && entries.length === 0 && <Body>No exercises found.</Body>}
      <Message error={listing.error} retry={() => void listing.refetch()} />
      <Message error={remove.error} />
      {entries.map((entry) => <Card key={entry.id}>
        <View style={styles.exercise}>
          <View style={styles.exerciseIcon}>
            <MaterialIcons name={entry.type === 'strength' ? 'fitness-center' : 'directions-run'} size={23} color={colors.action} />
          </View>
          <View style={styles.exerciseText}>
            <Text style={styles.name}>{entry.name}</Text>
            <Text style={styles.muted}>{entry.type === 'strength' ? 'Strength' : 'Cardio'}</Text>
          </View>
        </View>
        {entry.notes && <Body>{entry.notes}</Body>}
        <Action title="Log workout" icon="add" variant="outline" onPress={() => setSelection(entry)} />
        {entry.isOwned && <View style={styles.actions}>
          <View style={styles.action}><Action title="Edit exercise" variant="text" onPress={() => setEditing(entry)} /></View>
          <View style={styles.action}><Action title="Delete exercise" variant="text" disabled={remove.isPending} onPress={() => {
            Alert.alert('Delete exercise?', entry.name, [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(entry.id) },
            ]);
          }} /></View>
        </View>}
      </Card>)}
      {listing.hasNextPage && <Action title="Load more" disabled={listing.isFetchingNextPage} onPress={() => void listing.fetchNextPage()} />}
    </Screen>
  );
}

function ExerciseEditor({ exercise, close }: { exercise?: Exercise; close(): void }) {
  const { api } = useSession();
  const client = useQueryClient();
  const [name, setName] = useState(exercise?.name ?? '');
  const [type, setType] = useState(exercise?.type ?? 'cardio');
  const [notes, setNotes] = useState(exercise?.notes ?? '');
  const [met, setMet] = useState(exercise?.met == null ? '' : String(exercise.met));
  const [rate, setRate] = useState(exercise?.defaultCalPerMin == null ? '' : String(exercise.defaultCalPerMin));
  const parse = (value: string) => value.trim() ? Number(value.replace(',', '.')) : undefined;
  const valid = [parse(met), parse(rate)].every((value) => value === undefined || (Number.isFinite(value) && value > 0));
  const { sendOnce } = useSendOnce();
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), type, notes, met: parse(met), defaultCalPerMin: parse(rate) };
      const service = createExerciseApi(api);
      return exercise ? service.save(body, exercise.id) : sendOnce(body, (requestId) => service.save({ ...body, requestId }));
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['exercises'] });
      close();
    },
  });
  return (
    <Card>
      <SectionTitle icon="fitness-center">{exercise ? 'Edit exercise' : 'New exercise'}</SectionTitle>
      <Field label="Exercise name" value={name} onChangeText={setName} />
      <ChoiceTabs options={exerciseTypes} value={type === 'strength' ? 'Strength' : 'Cardio'}
        onChange={(choice) => setType(choice === 'Strength' ? 'strength' : 'cardio')} />
      <Field label="MET" value={met} onChangeText={setMet} keyboardType="decimal-pad" />
      <Field label="Calories per minute" value={rate} onChangeText={setRate} keyboardType="decimal-pad" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Message error={save.error} />
      <Action title="Save exercise" disabled={!name.trim() || !valid || save.isPending} onPress={() => save.mutate()} />
      <Action title="Cancel" variant="text" onPress={close} />
    </Card>
  );
}

const styles = StyleSheet.create({
  total: { fontSize: 23, fontWeight: '700', color: colors.action },
  muted: { color: colors.muted, fontSize: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  action: { flex: 1, minWidth: 125 },
  exercise: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  exerciseIcon: { width: 41, height: 41, borderRadius: 12, backgroundColor: colors.actionContainer,
    alignItems: 'center', justifyContent: 'center' },
  exerciseText: { flex: 1, gap: 3 },
  name: { color: colors.ink, fontSize: 16, fontWeight: '600' },
});
