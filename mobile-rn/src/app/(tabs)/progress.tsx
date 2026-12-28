import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline } from 'react-native-svg';
import { BarChart, FigureTile, TileRow } from '../../components/figures';
import {
  Action, Body, Card, ChoiceTabs, colors, IconAction, Loading, Message, Screen, SectionTitle, Text,
} from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createDiaryApi, known, knownSaltG } from '../../features/diary/api';
import { keyDay, showNumber, todayCopy } from '../../features/diary/today-copy';
import { useLabelLanguage } from '../../features/labels/language';
import { nutrientNames } from '../../features/nutrition/nutrient-names';
import { saltG, saltGExact } from '../../features/nutrition/salt';
import { createProgressApi, weightChart } from '../../features/progress/api';
import { weekOf } from '../../features/progress/chart-days';
import { weekCopy } from '../../features/progress/week-copy';
import { weekSummary } from '../../features/progress/week';
import { localDateKey, nextDate } from '../../lib/local-date';
import { useTodayKey } from '../../lib/use-today';

type PlotPoint = { date: string; value: number | null };

function WeightChart({ title, data, format, empty }: {
  title: string; data: PlotPoint[]; format: (value: number) => string; empty: string;
}) {
  const { language } = useLabelLanguage();
  const dayName = (key: string) => keyDay(language, key);
  const numeric = data.flatMap(({ value }, index) => value != null && Number.isFinite(value) ? [{ value, index }] : []);
  const values = numeric.map(({ value }) => value);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = maximum - minimum;
  const points = numeric.map(({ value, index }) => ({
    x: data.length === 1 ? 150 : 8 + (284 * index) / (data.length - 1),
    y: range > 0 ? 12 + 104 * (maximum - value) / range : 64,
  }));
  const line = points.map(({ x, y }) => x + ',' + y).join(' ');
  const first = points[0];
  const last = points.at(-1);
  return <Card>
    <SectionTitle>{title}</SectionTitle>
    {first && last ? <>
      <View accessible accessibilityRole="image" accessibilityLabel={numeric.map(({ index, value }) =>
        dayName(data[index].date) + ': ' + format(value) + ' kg').join(', ')}>
        <Svg height={128} width="100%" viewBox="0 0 300 128" preserveAspectRatio="none">
          {[12, 38, 64, 90, 116].map((y) => <Line key={y} x1={0} x2={300} y1={y} y2={y} stroke={colors.line} />)}
          {points.length > 1 && <>
            <Polygon points={first.x + ',116 ' + line + ' ' + last.x + ',116'} fill={colors.action} fillOpacity={0.10} />
            <Polyline points={line} fill="none" stroke={colors.action} strokeWidth={2.5} strokeLinejoin="round" />
          </>}
          {points.map(({ x, y }) => <Circle key={x} cx={x} cy={y} r={3} fill={colors.action} stroke={colors.surface} strokeWidth={1} />)}
        </Svg>
      </View>
      <View style={styles.ends}>
        <Text style={styles.date}>{dayName(data[0].date)}</Text>
        {data.length > 1 && <Text style={styles.date}>{dayName(data[data.length - 1].date)}</Text>}
      </View>
    </> : <Body>{empty}</Body>}
  </Card>;
}

export default function Progress() {
  const { api } = useSession();
  const { language } = useLabelLanguage();
  const t = weekCopy[language];
  const words = todayCopy[language];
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
  // Where "Today" has its limits from.
  const limits = useQuery({ queryKey: ['dashboard', today], queryFn: () => createDiaryApi(api).getDashboard(today) });
  const all = weights.data?.pages.flatMap((page) => page.items) ?? [];
  const weightPoints = weightChart(all.slice(0, 20)).map((item) =>
    ({ date: localDateKey(new Date(item.recordedAt)), value: item.weightKg }));
  const days = trends.data?.days ?? [];
  const week = weekSummary(days, today);
  const number = (value: number) => new Intl.NumberFormat(t.locale, { maximumFractionDigits: 2 }).format(value);
  const salt = (value: number) => showNumber(language, value, 1);
  const change = week.weightChangeKg;
  const loggedToday = days.some((day) => day.date === today && day.loggedItems > 0);
  const calorieTarget = known(limits.data?.calories.target) || undefined;
  const saltMax = known(limits.data?.healthNutrients?.sodium.max) || undefined;
  const isSaltOver = saltMax !== undefined && week.averageSaltG !== null && week.averageSaltG > saltG(saltMax);
  const loggedOn = (key: string) => days.find((day) => day.date === key && day.loggedItems > 0);
  // A total of 0 means that no food had a figure.
  const energyDays = weekOf(language, nextDate(today, -7), (key) => loggedOn(key)?.caloriesIn || null);
  const saltDays = weekOf(language, nextDate(today, -7), (key) => {
    const sodiumMg = loggedOn(key)?.sodiumMg ?? 0;
    return knownSaltG(sodiumMg) === undefined ? null : saltGExact(sodiumMg);
  });
  const recordWeight = () => router.push('/weight/form');

  return (
    <Screen>
      <ChoiceTabs options={[t.week, t.weight]} value={t[section]}
        onChange={(label) => setSection(label === t.week ? 'week' : 'weight')} />
      {section === 'week' ? <>
        {trends.isPending && <Loading />}
        <Message error={trends.error && words.loadFailed} retry={() => { void trends.refetch(); void limits.refetch(); }} />
        {trends.data && <>
          <View style={styles.heading}>
            <View style={styles.titleRow}>
              <Text accessibilityRole="header" style={styles.title}>{t.thisWeek}</Text>
              {week.loggedDays > 0 && <Text style={styles.note}>{t.logged(week.loggedDays)}</Text>}
            </View>
            <Text style={styles.note}>{t.period}</Text>
          </View>
          {week.loggedDays > 0 ? <>
            <TileRow>
              <FigureTile label={nutrientNames[language].calories} value={showNumber(language, week.averageCalories ?? undefined)}
                note={week.averageCalories === null ? undefined : t.kcalPerDay} />
              <FigureTile label={words.salt} tone={isSaltOver ? 'salt' : 'plain'}
                value={week.averageSaltG === null ? '—' : salt(week.averageSaltG) + ' g'}
                note={week.averageSaltG === null ? undefined
                  : [t.perDay, isSaltOver && words.saltOver(salt(saltG(saltMax)))].filter(Boolean).join(language === 'ja' ? '、' : ', ')} />
            </TileRow>
            <Text style={[styles.note, styles.beside]}>{t.atLeastNote}</Text>
            <Card>
              <SectionTitle>{t.saltChart}</SectionTitle>
              {saltDays.some(({ value }) => value !== null) ? <BarChart days={saltDays} over="salt" format={salt}
                limit={saltMax && saltGExact(saltMax)} limitLabel={saltMax ? words.saltLimit(salt(saltG(saltMax))) : undefined} />
                : <Body>{t.noData}</Body>}
            </Card>
            <Card>
              <SectionTitle>{t.energyChart}</SectionTitle>
              <BarChart days={energyDays} over="none" format={(value) => showNumber(language, value)}
                limit={calorieTarget} limitLabel={calorieTarget ? t.energyLimit(showNumber(language, calorieTarget)) : undefined} />
            </Card>
          </> : <Card>
            <Body>{loggedToday ? t.todayOnly : t.emptyWeek}</Body>
            {!loggedToday && <Action title={t.logMeal} icon="add" onPress={() => router.push('/add')} />}
          </Card>}
          <Card>
            <SectionTitle>{t.weightChange}</SectionTitle>
            {change === null ? <Text style={styles.note}>{t.weightNeedsTwo}</Text>
              : <Text style={styles.change}>{(change > 0 ? '+' : '') + number(change) + ' kg'}</Text>}
            <Action title={t.recordWeight} variant="soft" onPress={recordWeight} />
          </Card>
        </>}
      </> : <>
        <Action title={t.recordWeight} icon="add" onPress={recordWeight} />
        {(weights.isPending || trends.isPending) && <Loading />}
        <Message error={(weights.error ?? trends.error) && words.loadFailed} retry={() => {
          if (weights.error) void weights.refetch();
          if (trends.error) void trends.refetch();
        }} />
        {weights.isSuccess && all.length === 0 && <Card><Body>{t.noWeights}</Body></Card>}
        {all.length > 0 && <>
          {trends.data && <WeightChart title={t.weightChart} format={number} empty={t.noData}
            data={days.map((day) => ({ date: day.date, value: day.weightKg }))} />}
          <WeightChart title={t.recentWeights} data={weightPoints} format={number} empty={t.noData} />
          <Card>
            {all.map((item) => {
              const day = keyDay(language, localDateKey(new Date(item.recordedAt)));
              const weight = number(item.weightKg) + ' kg';
              return <View key={item.id} style={styles.row}>
                <View accessible accessibilityLabel={`${day}, ${weight}`} style={styles.entry}>
                  <Text style={styles.day}>{day}</Text>
                  <Text style={styles.weight}>{weight}</Text>
                </View>
                <IconAction label={t.edit} icon="edit"
                  onPress={() => router.push({ pathname: '/weight/form', params: { id: String(item.id) } })} />
              </View>;
            })}
          </Card>
        </>}
        {weights.hasNextPage && <Action title={t.loadMore} variant="soft" disabled={weights.isFetchingNextPage}
          onPress={() => void weights.fetchNextPage()} />}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: 8, paddingTop: 4, gap: 2 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  title: { fontSize: 24, lineHeight: 32, fontWeight: '600' },
  note: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  beside: { paddingHorizontal: 8, fontSize: 13, lineHeight: 20 },
  change: { fontSize: 30, lineHeight: 38, fontWeight: '600', letterSpacing: -0.5 },
  ends: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
  date: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  entry: { flex: 1, minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  day: { fontSize: 15, lineHeight: 22 },
  weight: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
});
