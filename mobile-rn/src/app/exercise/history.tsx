import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Action, Body, Card, ChoiceTabs, colors, Field, IconAction, Loading, Message, Screen, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { refreshDiaryViews } from '../../features/diary/api';
import { createExerciseApi } from '../../features/exercise/api';
import { localDateKey, nextDate, parseLocalDate } from '../../lib/local-date';

const historyDate = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const historyFilters = ['Today', '7 days', '30 days', 'Custom'] as const;
type HistoryFilter = (typeof historyFilters)[number];

export default function WorkoutHistory() {
  const { api } = useSession();
  const client = useQueryClient();
  const service = createExerciseApi(api);
  const today = localDateKey(new Date());
  const [filter, setFilter] = useState<HistoryFilter>('Today');
  const [from, setFrom] = useState(nextDate(today, -7));
  const [to, setTo] = useState(today);
  const [custom, setCustom] = useState({ from, to });
  const presetDays = filter === '7 days' ? 6 : filter === '30 days' ? 29 : 0;
  const range = filter === 'Custom' ? custom : { from: nextDate(today, -presetDays), to: today };
  const canApply = Boolean(parseLocalDate(from) && parseLocalDate(to) && from <= to && to <= today);
  const history = useInfiniteQuery({
    queryKey: ['exercise-logs', range.from, range.to], initialPageParam: 1,
    queryFn: ({ pageParam }) => service.logs(pageParam, range),
    getNextPageParam: (page, pages) => page.items.length === 20 && pages.length * 20 < page.total ? pages.length + 1 : undefined,
  });
  const remove = useMutation({
    mutationFn: ({ id }: { id: number; date: string }) => service.removeLog(id),
    onSuccess: (_, { date }) => Promise.all([
      client.invalidateQueries({ queryKey: ['exercise-logs'] }), refreshDiaryViews(client, date),
    ]),
  });
  const items = history.data?.pages.flatMap((page) => page.items.map((item) => {
    const day = new Date(item.startedAt);
    return { ...item, date: localDateKey(day), label: Number.isFinite(day.getTime()) ? historyDate.format(day) : 'Workout' };
  })) ?? [];
  return (
    <Screen>
      <Card>
        <ChoiceTabs options={historyFilters} value={filter} onChange={setFilter} />
        {filter === 'Custom' && <>
          <Field label="From (YYYY-MM-DD)" value={from} onChangeText={setFrom} autoCapitalize="none" />
          <Field label="To (YYYY-MM-DD)" value={to} onChangeText={setTo} autoCapitalize="none" />
          <Action title="Apply dates" variant="outline" disabled={!canApply} onPress={() => setCustom({ from, to })} />
        </>}
      </Card>
      {history.isPending && <Loading />}
      {history.isSuccess && items.length === 0 && <Body>No workouts logged.</Body>}
      <Message error={history.error} retry={() => void history.refetch()} />
      <Message error={remove.error} />
      {items.map((item, index) => <Fragment key={item.id}>
        {items[index - 1]?.date !== item.date && <SectionTitle>{item.label}</SectionTitle>}
        <Card>
          <View style={styles.row}>
            <View style={styles.icon}><MaterialIcons name="fitness-center" size={22} color={colors.action} /></View>
            <View style={styles.entry}>
              <Text style={styles.name}>{item.exerciseName}</Text>
              <Text style={styles.meta}>{item.minutesPerformed} min · {item.caloriesBurned} kcal</Text>
            </View>
            <IconAction label={`Remove workout: ${item.exerciseName}`} icon="delete-outline" color={colors.error}
              disabled={remove.isPending} onPress={() => {
                Alert.alert('Remove this workout?', item.exerciseName, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Remove', style: 'destructive', onPress: () => remove.mutate({ id: item.id, date: item.date }) },
                ]);
              }} />
          </View>
        </Card>
      </Fragment>)}
      {history.hasNextPage && <Action title="Load more" variant="outline" disabled={history.isFetchingNextPage}
        onPress={() => void history.fetchNextPage()} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.actionContainer,
    alignItems: 'center', justifyContent: 'center' },
  entry: { flex: 1, gap: 4 },
  name: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 14 },
});
