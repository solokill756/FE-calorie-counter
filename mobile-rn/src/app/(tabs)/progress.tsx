import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline } from 'react-native-svg';
import { Action, Body, Card, ChoiceTabs, colors, Loading, Message, Screen, SectionTitle, type MaterialIconName } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { showNumber, todayCopy } from '../../features/diary/today-copy';
import { useLabelLanguage } from '../../features/labels/language';
import { saltG } from '../../features/nutrition/salt';
import { createProgressApi, weightChart } from '../../features/progress/api';
import { weekCopy } from '../../features/progress/week-copy';
import { weekSummary } from '../../features/progress/week';
import { localDateKey, nextDate, parseLocalDate } from '../../lib/local-date';
import { useTodayKey } from '../../lib/use-today';

type PlotPoint = { date: string; value: number | null };

function TrendCard({ title, icon, data, unit, format, empty, color = colors.action, startAtZero = false }: {
  title: string; icon: MaterialIconName; data: PlotPoint[]; unit: string; format: (value: number) => string;
  empty: string; color?: string; startAtZero?: boolean;
}) {
  const { language } = useLabelLanguage();
  const dayName = (key: string) => {
    const date = parseLocalDate(key);
    if (!date) return key;
    const { day, dayWithYear } = todayCopy[language];
    return date.getFullYear() === new Date().getFullYear() ? day(date) : dayWithYear(date);
  };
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
        dayName(data[index].date) + ': ' + format(value) + ' ' + unit).join(', ')}>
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
        <Text style={styles.date}>{dayName(data[0].date)}</Text>
        {data.length > 1 && <Text style={styles.date}>{dayName(data[data.length - 1].date)}</Text>}
      </View>
    </> : <Body>{empty}</Body>}
  </Card>;
}

function Figure({ label, value }: { label: string; value: string }) {
  return <View accessible style={styles.figure}>
    <Text style={styles.date}>{label}</Text><Text style={styles.figureValue}>{value}</Text>
  </View>;
}

export default function Progress() {
  const { api } = useSession();
  const { language } = useLabelLanguage();
  const t = weekCopy[language];
  const service = createProgressApi(api);
  const today = useTodayKey();
  const [section, setSection] = useState<'week' | 'weight'>('week');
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
  const week = weekSummary(days, today);
  const number = (value: number) => new Intl.NumberFormat(t.locale, { maximumFractionDigits: 2 }).format(value);
  const salt = (value: number) => new Intl.NumberFormat(t.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    .format(value);
  const change = week.weightChangeKg;
  const loggedToday = days.some((day) => day.date === today && day.loggedItems > 0);

  return (
    <Screen>
      <ChoiceTabs options={[t.week, t.weight]} value={t[section]}
        onChange={(label) => setSection(label === t.week ? 'week' : 'weight')} />
      {section === 'week' ? <>
        {trends.isPending && <Loading />}
        <Message error={trends.error} />
        {trends.error && <Action title={t.retry} onPress={() => void trends.refetch()} />}
        {trends.data && <>
          <Card>
            <SectionTitle icon="insights">{t.thisWeek}</SectionTitle>
            <Text style={styles.date}>{t.period}</Text>
            {week.loggedDays > 0 ? <>
              <Body>{t.logged(week.loggedDays)}</Body>
              <Figure label={t.energy} value={week.averageCalories == null ? '—'
                : t.atLeast(number(week.averageCalories) + ' kcal')} />
              <Figure label={t.salt} value={week.averageSaltG == null ? '—' : t.atLeast(salt(week.averageSaltG) + ' g')} />
            </> : loggedToday ? <Body>{t.todayOnly}</Body> : <>
              <Body>{t.emptyWeek}</Body>
              <Action title={t.logMeal} icon="add" onPress={() => router.push('/add')} />
            </>}
            <Figure label={t.weightChange}
              value={change == null ? '—' : (change > 0 ? '+' : '') + number(change) + ' kg'} />
            {change == null && <Text style={styles.date}>{t.weightNeedsTwo}</Text>}
            {week.loggedDays > 0 && <Text style={styles.date}>{t.atLeastNote}</Text>}
          </Card>
          <TrendCard title={t.energyChart} icon="local-fire-department" unit="kcal" startAtZero
            format={(value) => showNumber(language, value)}
            empty={t.noData}
            data={days.map((day) => ({ date: day.date, value: day.loggedItems > 0 ? day.caloriesIn : null }))} />
          <TrendCard title={t.saltChart} icon="grain" unit="g" color={colors.tertiary} startAtZero format={salt}
            empty={t.noData}
            data={days.map((day) => ({ date: day.date, value: day.sodiumMg > 0 ? saltG(day.sodiumMg) : null }))} />
          <TrendCard title={t.weightChart} icon="monitor-weight" unit="kg" color={colors.secondary} format={number}
            empty={t.noData}
            data={days.map((day) => ({ date: day.date, value: day.weightKg }))} />
        </>}
      </> : <>
        <Action title={t.recordWeight} icon="add" onPress={() => router.push('/weight/form')} />
        {weights.isPending && <Loading />}
        <Message error={weights.error} />
        {weights.error && <Action title={t.retry} onPress={() => void weights.refetch()} />}
        {weights.isSuccess && weightPoints.length === 0 && <Card><Body>{t.noWeights}</Body></Card>}
        {weightPoints.length > 0 && <TrendCard title={t.recentWeights} icon="show-chart" data={weightPoints} unit="kg"
          format={number} empty={t.noData} />}
        {all.map((item) => <Card key={item.id}>
          <Body>{localDateKey(new Date(item.recordedAt))} · {number(item.weightKg)} kg</Body>
          <Action title={t.edit} icon="edit" variant="outline"
            onPress={() => router.push({ pathname: '/weight/form', params: { id: String(item.id) } })} />
        </Card>)}
        {weights.hasNextPage && <Action title={t.loadMore} variant="outline" disabled={weights.isFetchingNextPage}
          onPress={() => void weights.fetchNextPage()} />}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  figure: { gap: 2 },
  figureValue: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  date: { color: colors.muted, fontSize: 12 },
});
