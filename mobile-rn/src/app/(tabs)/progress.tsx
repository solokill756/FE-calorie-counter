import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline } from 'react-native-svg';
import { Action, Body, Card, ChoiceTabs, colors, Loading, Message, Screen, SectionTitle, type MaterialIconName } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createProgressApi, weightChart } from '../../features/progress/api';
import { localDateKey, nextDate } from '../../lib/local-date';

const sections = ['Trends', 'Body'] as const;
type PlotPoint = { date: string; value: number | null };
type Trends = Awaited<ReturnType<ReturnType<typeof createProgressApi>['trends']>>;

function insight({ days = [], summary }: Trends) {
  if (!days.some((day) => day.caloriesIn > 0 || day.waterMl > 0 || day.diaryCompleted || day.weightKg != null)) {
    return 'Log meals, water, weight, or mark your diary complete to see trends over this period.';
  }
  if (summary.adherenceScore >= 80) return 'Strong consistency across your diary, hydration and calorie goals.';
  if (summary.currentStreak >= 5) return 'Your diary streak makes long-term progress easier to see.';
  if (summary.adherenceScore < 45) return 'Try completing the diary more often and moving water closer to your daily target.';
  return 'Check net calories against your target and adjust one habit at a time.';
}

function TrendCard({ title, icon, data, unit, color = colors.action, startAtZero = false }: {
  title: string; icon: MaterialIconName; data: PlotPoint[]; unit: string; color?: string; startAtZero?: boolean;
}) {
  const numeric = data.flatMap(({ value }, index) => value != null && Number.isFinite(value) ? [{ value, index }] : []);
  const values = numeric.map(({ value }) => value);
  const minimum = Math.min(...values, ...(startAtZero ? [0] : []));
  const maximum = Math.max(...values, ...(startAtZero ? [0] : []));
  const range = maximum - minimum;
  const points = numeric.map(({ value, index }) => ({
    x: data.length === 1 ? 150 : 8 + (284 * index) / (data.length - 1),
    y: range > 0 ? 12 + 104 * (maximum - value) / range : 64,
  }));
  const line = points.map(({ x, y }) => x + ',' + y).join(' ');
  const first = points[0];
  const last = points.at(-1);
  return <Card>
    <SectionTitle icon={icon}>{title}</SectionTitle>
    {first && last ? <>
      <View accessible accessibilityRole="image" accessibilityLabel={numeric.map(({ index, value }) =>
        data[index].date + ': ' + value + ' ' + unit).join(', ')}>
        <Svg height={128} width="100%" viewBox="0 0 300 128" preserveAspectRatio="none">
          {[12, 38, 64, 90, 116].map((y) => <Line key={y} x1={0} x2={300} y1={y} y2={y} stroke={colors.line} />)}
          {points.length > 1 && <>
            <Polygon points={first.x + ',116 ' + line + ' ' + last.x + ',116'} fill={color} fillOpacity={0.10} />
            <Polyline points={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
          </>}
          {points.map(({ x, y }) => <Circle key={x} cx={x} cy={y} r={3} fill={color} stroke={colors.surface} strokeWidth={1} />)}
        </Svg>
      </View>
      <View style={styles.ends}>
        <Text style={styles.date}>{data[0].date}</Text>
        {data.length > 1 && <Text style={styles.date}>{data[data.length - 1].date}</Text>}
      </View>
    </> : <Body>No data available.</Body>}
  </Card>;
}

export default function Progress() {
  const { api } = useSession();
  const service = createProgressApi(api);
  const today = localDateKey(new Date());
  const [section, setSection] = useState<(typeof sections)[number]>('Trends');
  const weights = useInfiniteQuery({
    queryKey: ['progress', 'weights'],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => service.list(pageParam),
    getNextPageParam: (page, pages) => page.items.length === 30 && pages.length * 30 < page.total ? pages.length + 1 : undefined,
  });
  const trends = useQuery({ queryKey: ['progress', 'trends', today], queryFn: () => service.trends(nextDate(today, -29), today) });
  const all = weights.data?.pages.flatMap((page) => page.items) ?? [];
  const weightPoints = weightChart(all.slice(0, 20)).map((item) =>
    ({ date: localDateKey(new Date(item.recordedAt)), value: item.weightKg }));
  const days = trends.data?.days ?? [];
  const summary = trends.data?.summary;

  return (
    <Screen>
      <ChoiceTabs options={sections} value={section} onChange={setSection} />
      {section === 'Trends' ? <>
        {trends.isPending && <Loading />}
        <Message error={trends.error} retry={() => void trends.refetch()} />
        {summary && <Card>
          <View style={styles.stats}>
            {[
              { label: 'Adherence', value: summary.adherenceScore + '%' },
              { label: 'Diary streak', value: summary.currentStreak + ' d' },
              { label: 'Best streak', value: summary.bestStreak + ' d' },
            ].map(({ label, value }) => <View key={label} style={styles.stat}>
              <Text style={styles.date}>{label}</Text><Text style={styles.statValue}>{value}</Text>
            </View>)}
          </View>
        </Card>}
        {trends.data && <>
          <Card><SectionTitle icon="insights">Insight</SectionTitle><Body>{insight(trends.data)}</Body></Card>
          <TrendCard title="Net calories (in − burned)" icon="local-fire-department" unit="kcal" startAtZero
            data={days.map((day) => ({ date: day.date, value: day.netCalories }))} />
          <TrendCard title="Water (ml)" icon="water-drop" unit="ml" color={colors.tertiary} startAtZero
            data={days.map((day) => ({ date: day.date, value: day.waterMl }))} />
          <TrendCard title="Weight (kg)" icon="monitor-weight" unit="kg" color={colors.secondary}
            data={days.map((day) => ({ date: day.date, value: day.weightKg }))} />
        </>}
      </> : <>
        <Action title="Record weight" icon="add" onPress={() => router.push('/weight/form')} />
        {weights.isPending && <Loading />}
        <Message error={weights.error} retry={() => void weights.refetch()} />
        {weights.isSuccess && weightPoints.length === 0 && <Card><Body>No weights recorded.</Body></Card>}
        {weightPoints.length > 0 && <TrendCard title="Recent weight trend" icon="show-chart" data={weightPoints} unit="kg" />}
        {all.map((item) => <Card key={item.id}>
          <Body>{localDateKey(new Date(item.recordedAt))} · {item.weightKg} kg</Body>
          <Action title="Edit entry" icon="edit" variant="outline"
            onPress={() => router.push({ pathname: '/weight/form', params: { id: String(item.id) } })} />
        </Card>)}
        {weights.hasNextPage && <Action title="Load more" variant="outline" disabled={weights.isFetchingNextPage}
          onPress={() => void weights.fetchNextPage()} />}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { flex: 1, minWidth: 80, gap: 5 },
  statValue: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  date: { color: colors.muted, fontSize: 12 },
});
