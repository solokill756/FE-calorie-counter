import { useMutation, useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Action, Body, Card, ChoiceTabs, colors, IconAction, Loading, Message, Screen, SectionTitle } from '../components/ui';
import { useSession } from '../features/account/session';
import { knownTotals, type Diary } from '../features/diary/api';
import { keyDay, showNumber, todayCopy } from '../features/diary/today-copy';
import { useLabelLanguage } from '../features/labels/language';
import { createNutritionApi } from '../features/nutrition/api';
import { nutritionCsv } from '../features/nutrition/export';
import { createExport } from '../features/nutrition/export-files';
import { mainNutrientFields, nutrientFields, otherNutrientFields } from '../features/nutrition/fields';
import { nutrientNames, nutrientUnit } from '../features/nutrition/nutrient-names';
import { nutritionCopy } from '../features/nutrition/nutrition-copy';
import { nutrientKey, ownLevels } from '../features/nutrition/own-levels';
import { saltG } from '../features/nutrition/salt';
import { localDateKey, nextDate, parseLocalDate } from '../lib/local-date';

const sections = ['calories', 'nutrients', 'macros'] as const;
const weekdays = {
  vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};
const macroRows = [
  { label: 'protein', key: 'totalProtein', targetKey: 'proteinG', color: '#1565C0', energyPerGram: 4 },
  { label: 'carbs', key: 'totalCarbs', targetKey: 'carbsG', color: '#E65100', energyPerGram: 4 },
  { label: 'fat', key: 'totalFat', targetKey: 'fatG', color: '#6A1B9A', energyPerGram: 9 },
] as const;
type TotalKey = (typeof nutrientFields)[number][1];
const thresholdNames: Partial<Record<TotalKey, string>> = {
  totalCarbs: 'carbs', totalProtein: 'protein', totalFat: 'fat',
  totalSodiumMg: 'sodium', totalDietaryFibersG: 'fiber', totalSugarsG: 'sugars',
  totalSaturatedFatG: 'saturatedfat', totalCholesterolMg: 'cholesterol', totalPotassiumMg: 'potassium',
};

function thresholdName(value: string) {
  const normalized = nutrientKey(value);
  return normalized === 'dietaryfiber' || normalized === 'dietaryfibers' ? 'fiber' : normalized;
}

/** Why there is no file, said in the language of the screen. */
class NoExport extends Error {
  constructor(readonly reason: 'nothingToExport' | 'noSharing') {
    super(reason);
  }
}

function NutritionMeter({ consumed, target, color }: { consumed: number; target: number; color: string }) {
  const width: `${number}%` = `${Math.min(100, Math.max(0, consumed / Math.max(1, target) * 100))}%`;
  return <View style={styles.track}><View style={[styles.fill, { width, backgroundColor: color }]} /></View>;
}

function MacroRing({ slices, empty }: { slices: { label: string; color: string; calories: number }[]; empty: string }) {
  const total = slices.reduce((sum, slice) => sum + slice.calories, 0);
  const ringLength = 2 * Math.PI * 49;
  let offset = 0;
  const arcs = slices.filter((slice) => slice.calories > 0).map((slice) => {
    const fraction = slice.calories / total;
    const arc = { ...slice, fraction, offset };
    offset += fraction;
    return arc;
  });

  return <View accessible accessibilityRole="image"
    accessibilityLabel={arcs.length ? arcs.map(({ label, fraction }) => label + ' ' + Math.round(fraction * 100) + '%').join(', ')
      : empty} style={styles.ring}>
    <Svg width={124} height={124} style={StyleSheet.absoluteFill}>
      <Circle cx={62} cy={62} r={49} fill="none" stroke={colors.track} strokeWidth={16} />
      {arcs.map(({ label, color, fraction, offset: start }) => <Circle key={label}
        cx={62} cy={62} r={49} fill="none" stroke={color} strokeWidth={16}
        strokeDasharray={[ringLength * fraction, ringLength * (1 - fraction)]} strokeDashoffset={-ringLength * start}
        rotation={-90} originX={62} originY={62} />)}
    </Svg>
  </View>;
}

export default function Nutrition() {
  const { api, profile } = useSession();
  const service = createNutritionApi(api);
  const { language } = useLabelLanguage();
  const t = nutritionCopy[language];
  const words = todayCopy[language];
  // Up to two decimals, as the figures were logged.
  const figure = (value: number) => new Intl.NumberFormat(words.locale, { maximumFractionDigits: 2 }).format(value);
  const { date } = useLocalSearchParams<{ date?: string }>();
  const [end, setEnd] = useState(() => (date && parseLocalDate(date) ? date : localDateKey(new Date())));
  const [week, setWeek] = useState(false);
  const [section, setSection] = useState<(typeof sections)[number]>('calories');
  const [showAll, setShowAll] = useState(false);
  const start = week ? nextDate(end, -6) : end;
  const data = useQuery({
    queryKey: ['nutrition', start, end],
    queryFn: async () => {
      if (!week) return [await service.day(end)];
      const range = await service.range(start, end);
      return Array.isArray(range) ? range : range.items;
    },
  });
  const share = useMutation({
    mutationFn: async () => {
      const logs = await service.logs(start, end);
      if (!logs.length) throw new NoExport('nothingToExport');
      if (!(await Sharing.isAvailableAsync())) throw new NoExport('noSharing');
      await Sharing.shareAsync(createExport(`${start}-${end}`, nutritionCsv(logs, language)),
        { mimeType: 'text/csv', dialogTitle: t.exportTitle });
    },
  });
  const { targets, limits } = ownLevels(profile);
  const reports = data.data ?? [];
  const periodDays = week ? 7 : 1;
  const dailyGoal = targets?.targetCalories;
  const total = (key: TotalKey) => Math.round(reports.reduce((sum, day) =>
    sum + (Number(day[key]) || 0), 0) * 100) / 100;
  const calorieTotal = total('totalCalories');
  // What the server cannot tell from 0 is unknown, as on "Today".
  const eaten = reports[0] && knownTotals(week ? {
    date: start, totalCalories: calorieTotal, totalProtein: total('totalProtein'), totalCarbs: total('totalCarbs'),
    totalFat: total('totalFat'), totalSodiumMg: total('totalSodiumMg'),
    itemCount: reports.reduce((sum, day) => sum + (Number(day.itemCount) || 0), 0),
  } : reports[0] as unknown as Diary);
  const unknown = new Set<TotalKey>(eaten ? ([
    ['totalCalories', eaten.calories], ['totalProtein', eaten.protein], ['totalCarbs', eaten.carbs],
    ['totalFat', eaten.fat], ['totalSodiumMg', eaten.sodiumMg],
  ] as const).flatMap(([key, value]) => (value === undefined ? [key] : [])) : []);
  const macroValues = macroRows.map((row) => {
    const consumed = total(row.key);
    return { ...row, consumed, calories: Math.max(0, consumed * row.energyPerGram) };
  });
  const dailyCalories = new Map(reports.map((day) => [String(day.date).slice(0, 10), Number(day.totalCalories) || 0]));
  const calorieBars = Array.from({ length: 7 }, (_, index) => {
    const key = nextDate(start, index);
    const day = parseLocalDate(key);
    return { key, label: day ? weekdays[language][day.getDay()] : key, value: dailyCalories.get(key) ?? 0 };
  });
  const maxCalories = Math.max(1, dailyGoal ?? 0, ...calorieBars.map(({ value }) => value));

  function nutrientGoal(key: TotalKey, unit: string) {
    if (key === 'totalCalories') {
      return dailyGoal ? { value: dailyGoal * periodDays, kind: 'target' as const } : undefined;
    }
    const lookup = thresholdNames[key];
    const rule = lookup && limits.find((threshold) =>
      thresholdName(threshold.nutrient) === lookup && (!threshold.unit || threshold.unit.toLowerCase() === unit));
    if (rule) {
      if (Number(rule.maxAmount) > 0) return { value: Number(rule.maxAmount) * periodDays, kind: 'max' as const };
      if (Number(rule.minAmount) > 0) return { value: Number(rule.minAmount) * periodDays, kind: 'min' as const };
    }
    const macro = macroRows.find((row) => row.key === key);
    const value = macro && targets?.[macro.targetKey];
    return value ? { value: value * periodDays, kind: 'target' as const } : undefined;
  }

  return (
    <Screen>
      <Stack.Screen options={{
        title: t.title,
        headerRight: () => <IconAction label={t.export} icon="ios-share" disabled={share.isPending}
          onPress={() => share.mutate()} />,
      }} />
      <ChoiceTabs options={sections.map((name) => t[name])} value={t[section]}
        onChange={(label) => setSection(sections.find((name) => t[name] === label)!)} />
      <Card>
        <ChoiceTabs options={[t.day, t.week]} value={week ? t.week : t.day} onChange={(period) => setWeek(period === t.week)} />
        <View style={styles.period}>
          <IconAction label={t.previous} icon="chevron-left" onPress={() => setEnd(nextDate(end, -periodDays))} />
          <Text style={styles.periodLabel}>{week ? `${keyDay(language, start)} – ${keyDay(language, end)}` : keyDay(language, end)}</Text>
          <IconAction label={t.next} icon="chevron-right" onPress={() => setEnd(nextDate(end, periodDays))} />
        </View>
      </Card>
      {data.isPending && <Loading />}
      <Message error={data.error && words.loadFailed} retry={() => void data.refetch()} />
      {data.isSuccess && !reports.length && <Card><Body>{t.noData}</Body></Card>}
      {reports.length > 0 && section === 'calories' && <Card>
        <SectionTitle icon="local-fire-department">{t.calories}</SectionTitle>
        <Text style={styles.calories}>{unknown.has('totalCalories') ? '—' : figure(calorieTotal)} kcal</Text>
        {dailyGoal != null && <>
          <NutritionMeter consumed={calorieTotal} target={dailyGoal * periodDays} color={colors.action} />
          <Text style={styles.muted}>{week ? t.weeklyGoal : t.dailyGoal} · {figure(dailyGoal * periodDays)} kcal</Text>
        </>}
        {week && <View style={styles.bars}>
          {calorieBars.map(({ key, label, value }) => <View key={key} accessible
            accessibilityLabel={keyDay(language, key) + ', ' + figure(value) + ' kcal'} style={styles.barColumn}>
            <View style={styles.barArea}>
              <View style={[styles.bar, { height: Math.max(2, value / maxCalories * 100),
                backgroundColor: value > 0 ? colors.action : colors.track }]} />
            </View>
            <Text style={styles.barLabel}>{label}</Text>
          </View>)}
        </View>}
      </Card>}
      {reports.length > 0 && section === 'nutrients' && <Card>
        <SectionTitle icon="restaurant">{t.nutrients}</SectionTitle>
        <View style={[styles.tableRow, styles.tableHeader]}>
          <Text style={styles.tableName}>{t.nutrient}</Text>
          <Text style={styles.tableCell}>{t.total}</Text>
          <Text style={styles.tableCell}>{t.goal}</Text>
          <Text style={styles.tableCell}>{t.left}</Text>
        </View>
        {(showAll ? [...mainNutrientFields, ...otherNutrientFields] : mainNutrientFields).map(([field, key, , unit]) => {
          // Salt is what Japanese labels and limits use; the server counts milligrams of sodium.
          const show = (value: number) => (key === 'totalSodiumMg'
            ? showNumber(language, saltG(value), 1) : figure(value)) + ' ' + nutrientUnit(language, field);
          const amount = total(key);
          const goal = nutrientGoal(key, unit);
          return <View key={key} style={styles.tableRow}>
            <Text style={styles.tableName}>{nutrientNames[language][field]}</Text>
            <Text style={[styles.tableCell, goal?.kind === 'max' && amount > goal.value && styles.overLimit]}>
              {unknown.has(key) ? '—' : show(amount)}
            </Text>
            <Text style={styles.tableCell}>{goal
              ? (goal.kind === 'max' ? '≤' : goal.kind === 'min' ? '≥' : '') + show(goal.value)
              : '—'}</Text>
            <Text style={styles.tableCell}>{goal && !unknown.has(key) ? show(Math.max(0, goal.value - amount)) : '—'}</Text>
          </View>;
        })}
        <Action title={showAll ? t.showMain : t.showAll} variant="text" expanded={showAll}
          onPress={() => setShowAll(!showAll)} />
      </Card>}
      {reports.length > 0 && section === 'macros' && <Card>
        <SectionTitle icon="pie-chart">{t.macros}</SectionTitle>
        <MacroRing slices={macroValues.map((row) => ({ ...row, label: words[row.label] }))} empty={t.noMacros} />
        {macroValues.map(({ label, key, targetKey, color, consumed }) => {
          const goal = targets?.[targetKey];
          return <View key={key} style={styles.macro}>
            <View style={styles.nutrient}>
              <Text style={styles.muted}>{words[label]}</Text>
              <Text style={styles.value}>{unknown.has(key) ? '—' : figure(consumed)} g</Text>
            </View>
            {goal != null && <>
              <NutritionMeter consumed={consumed} target={goal * periodDays} color={color} />
              <Text style={styles.muted}>{t.goalAmount(figure(goal * periodDays))}</Text>
            </>}
          </View>;
        })}
      </Card>}
      {share.isPending && <Loading />}
      <Message error={share.error && t[share.error instanceof NoExport ? share.error.reason : 'exportFailed']} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  period: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  periodLabel: { flex: 1, textAlign: 'center', color: colors.ink, fontWeight: '600', fontSize: 14 },
  calories: { color: colors.action, fontSize: 32, fontWeight: '700', fontVariant: ['tabular-nums'] },
  nutrient: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
    flexWrap: 'wrap', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingVertical: 9 },
  macro: { gap: 6, paddingBottom: 6 },
  muted: { color: colors.muted, fontSize: 14 },
  value: { color: colors.ink, fontWeight: '600', fontSize: 15, fontVariant: ['tabular-nums'] },
  tableHeader: { backgroundColor: colors.background, borderRadius: 7 },
  tableRow: { flexDirection: 'row', gap: 6, paddingVertical: 9, paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  tableName: { flex: 1.4, color: colors.ink, fontWeight: '500', fontSize: 13 },
  tableCell: { flex: 1, color: colors.ink, fontSize: 12, textAlign: 'right', fontVariant: ['tabular-nums'] },
  overLimit: { color: colors.error, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  ring: { alignSelf: 'center', width: 124, height: 124, marginVertical: 6 },
  bars: { flexDirection: 'row', gap: 6, marginTop: 8 },
  barColumn: { flex: 1, alignItems: 'center', gap: 6 },
  barArea: { height: 100, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '68%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barLabel: { color: colors.muted, fontSize: 11 },
});
