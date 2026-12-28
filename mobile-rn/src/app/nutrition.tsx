import { useMutation, useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BarChart } from '../components/figures';
import {
  Action, Body, Card, ChoiceTabs, colors, IconAction, Loading, Message, Screen, SectionTitle, Text,
} from '../components/ui';
import { useSession } from '../features/account/session';
import { hasFood, known, knownTotals, type Diary } from '../features/diary/api';
import { keyDay, showNumber, spoken, todayCopy } from '../features/diary/today-copy';
import { useLabelLanguage } from '../features/labels/language';
import { createNutritionApi } from '../features/nutrition/api';
import { BigRing } from '../features/nutrition/big-ring';
import { nutritionCsv } from '../features/nutrition/export';
import { createExport } from '../features/nutrition/export-files';
import { mainNutrientFields, nutrientFields, otherNutrientFields } from '../features/nutrition/fields';
import { NutrientRow } from '../features/nutrition/nutrient-row';
import { nutrientNames, nutrientUnit } from '../features/nutrition/nutrient-names';
import { nutritionCopy } from '../features/nutrition/nutrition-copy';
import { nutrientKey, ownLevels } from '../features/nutrition/own-levels';
import { leastOf, saltG, saltGExact } from '../features/nutrition/salt';
import { weekOf } from '../features/progress/chart-days';
import { weekCopy } from '../features/progress/week-copy';
import { localDateKey, nextDate, parseLocalDate } from '../lib/local-date';

const macroRows = [
  { label: 'protein', key: 'totalProtein', targetKey: 'proteinG', color: colors.protein, energyPerGram: 4 },
  { label: 'fat', key: 'totalFat', targetKey: 'fatG', color: colors.fat, energyPerGram: 9 },
  { label: 'carbs', key: 'totalCarbs', targetKey: 'carbsG', color: colors.carbs, energyPerGram: 4 },
] as const;
type NutrientField = (typeof nutrientFields)[number];
type TotalKey = NutrientField[1];
/** On the first card, in this order. The energy has the ring. */
const barKeys: readonly TotalKey[] = ['totalSodiumMg', ...macroRows.map(({ key }) => key)];
const barFields = barKeys.flatMap((main) => nutrientFields.filter(([, key]) => key === main));
const energyField = nutrientFields[0];
const moreMainFields = mainNutrientFields.filter((field) => field !== energyField && !barFields.includes(field));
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
  const exportFile = useMutation({
    mutationFn: async () => {
      const logs = await service.logs(start, end);
      if (!logs.length) throw new NoExport('nothingToExport');
      if (!(await Sharing.isAvailableAsync())) throw new NoExport('noSharing');
      await Sharing.shareAsync(createExport(`${start}-${end}`, nutritionCsv(logs, language)),
        { mimeType: 'text/csv', dialogTitle: t.exportTitle });
    },
  });
  const { targets, limits, noLevels } = ownLevels(profile);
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
  const told = new Map<TotalKey, number | undefined>(eaten && [
    ['totalCalories', eaten.calories], ['totalProtein', eaten.protein], ['totalCarbs', eaten.carbs],
    ['totalFat', eaten.fat], ['totalSodiumMg', eaten.sodiumMg],
  ]);
  // An older server does not tell which figures were missing, and adds them as 0.
  const mayMiss = reports.some((day) => !day.incompleteNutrients && hasFood(day as unknown as Diary));
  const isUnknown = (key: TotalKey) => (told.has(key) ? told.get(key) === undefined
    : (mayMiss && total(key) === 0) || reports.every((day) => known(day[key]) === undefined));
  // Totals in which a food had no figure: the real amount may be higher.
  const incomplete = new Set(reports.flatMap((day) => day.incompleteNutrients ?? []));

  function nutrientGoal(key: TotalKey, unit: string) {
    if (key === 'totalCalories') {
      return dailyGoal ? { value: dailyGoal * periodDays, kind: 'target' as const } : undefined;
    }
    // As on Today: the target first, for the limit is only the upper end of the same range.
    const macro = macroRows.find((row) => row.key === key);
    const target = macro && targets?.[macro.targetKey];
    if (target) return { value: target * periodDays, kind: 'target' as const };
    const lookup = thresholdNames[key];
    const rule = lookup && limits.find((threshold) =>
      thresholdName(threshold.nutrient) === lookup && (!threshold.unit || threshold.unit.toLowerCase() === unit));
    if (rule) {
      if (Number(rule.maxAmount) > 0) return { value: Number(rule.maxAmount) * periodDays, kind: 'max' as const };
      if (Number(rule.minAmount) > 0) return { value: Number(rule.minAmount) * periodDays, kind: 'min' as const };
    }
    return undefined;
  }

  /** What is shown of a nutrient: the amount beside its level, and in words how the two stand to each other. */
  function reading([field, key, , unit]: NutrientField) {
    const isSalt = key === 'totalSodiumMg';
    const isEnergy = key === 'totalCalories';
    // Salt is what Japanese labels and limits use; the server counts milligrams of sodium.
    const inUnit = (value: number) => (isSalt ? saltG(value) : isEnergy ? Math.round(value) : value);
    const number = (value: number) => (isSalt || isEnergy ? showNumber(language, value, isSalt ? 1 : 0) : figure(value));
    const withUnit = (value: number) => number(value) + ' ' + nutrientUnit(language, field);

    const raw = total(key);
    const isPart = incomplete.has(key);
    // "At least" is never more than was logged.
    const least = leastOf(isSalt ? saltGExact(raw) : raw, isSalt ? 1 : isEnergy ? 0 : 2);
    const amount = isUnknown(key) ? undefined : isPart ? least : inUnit(raw);
    const atLeast = (text: string) => (isPart && amount !== undefined ? weekCopy[language].atLeast(text) : text);

    const goal = nutrientGoal(key, unit);
    const level = goal && inUnit(goal.value);
    let verdict = '';
    let isOver = false;
    if (goal && level !== undefined && amount !== undefined) {
      const between = Math.abs(level - amount);
      const enough = raw >= goal.value;
      isOver = goal.kind !== 'min' && raw > goal.value;
      if (isOver) {
        // Rounding, down too, may hide the excess.
        verdict = amount <= level || number(between) === number(0) ? words.justOverLimit(number(level), nutrientUnit(language, field))
          : t.over(atLeast(withUnit(between)));
      } else if (goal.kind === 'min' && enough) verdict = t.reached;
      // The missing figures may take it over the limit.
      else if (!isPart) verdict = (goal.kind === 'min' ? t.toGo : t.left)(withUnit(between));
    }
    const figures = amount === undefined ? '—' : atLeast(number(amount));
    return {
      amount, isPart, level, verdict, atLeast, number,
      text: level !== undefined ? `${figures} / ${withUnit(level)}` : amount === undefined ? '—' : atLeast(withUnit(amount)),
      isOverLimit: isOver && goal?.kind === 'max',
      bar: goal && { value: amount === undefined ? undefined : raw, max: goal.value },
    };
  }

  function row(field: NutrientField) {
    const [name, key] = field;
    const { text, verdict, isOverLimit, bar } = reading(field);
    const color = key === 'totalSodiumMg' ? colors.salt : macroRows.find((macro) => macro.key === key)?.color ?? colors.action;
    return <NutrientRow key={key} language={language} name={nutrientNames[language][name]} amount={text} verdict={verdict}
      isOverLimit={isOverLimit} bar={bar && { ...bar, color }} />;
  }

  const energy = reading(energyField);
  const energyFigure = energy.amount === undefined ? '—' : energy.number(energy.amount);
  const goalText = energy.level !== undefined && `${week ? t.weeklyGoal : t.dailyGoal} ${energy.number(energy.level)} kcal`;
  const shares = macroRows.map(({ label, key, energyPerGram }) => ({
    label, known: !isUnknown(key) && !incomplete.has(key), calories: Math.max(0, total(key) * energyPerGram),
  }));
  const shared = shares.reduce((sum, { calories }) => sum + calories, 0);
  const days = weekOf(language, start, (key) => {
    const day = reports.find(({ date: of }) => String(of).slice(0, 10) === key);
    return day && day.itemCount !== 0 ? known(day.totalCalories) || null : null;
  });
  const otherHasLevel = [...moreMainFields, ...otherNutrientFields].some(([, key, , unit]) => nutrientGoal(key, unit));

  return (
    <Screen>
      <Stack.Screen options={{
        title: t.title,
        headerRight: () => <IconAction label={t.export} icon="ios-share" disabled={exportFile.isPending}
          onPress={() => exportFile.mutate()} />,
      }} />
      <ChoiceTabs options={[t.day, t.week]} value={week ? t.week : t.day} onChange={(period) => setWeek(period === t.week)} />
      <View style={styles.period}>
        <IconAction label={t.previous} icon="chevron-left" color={colors.muted} onPress={() => setEnd(nextDate(end, -periodDays))} />
        <Text style={styles.periodLabel}>{week ? t.range(keyDay(language, start), keyDay(language, end)) : keyDay(language, end)}</Text>
        <IconAction label={t.next} icon="chevron-right" color={colors.muted} onPress={() => setEnd(nextDate(end, periodDays))} />
      </View>
      {data.isPending && <Loading />}
      <Message error={data.error && words.loadFailed} retry={() => void data.refetch()} />
      {data.isSuccess && !reports.length && <Card><Body>{t.noData}</Body></Card>}
      {reports.length > 0 && <>
        <View style={styles.energy}>
          <BigRing size={220} color={colors.action} value={energy.amount} max={energy.level} figure={energyFigure}
            words={[energy.isPart && energy.amount !== undefined ? t.eatenAtLeast : t.eaten,
              ...(energy.level === undefined ? [] : [t.level(energy.number(energy.level))])]}
            below={energy.verdict}
            spoken={spoken(language, [`${energy.atLeast(energyFigure)} ${t.eaten}`, goalText, energy.verdict].filter(Boolean).join(', '))} />
        </View>
        {week && days.some(({ value }) => value !== null) && <Card>
          <SectionTitle>{weekCopy[language].energyChart}</SectionTitle>
          <BarChart days={days} limit={dailyGoal} over="none" format={(value) => showNumber(language, value)}
            limitLabel={dailyGoal ? weekCopy[language].energyLimit(showNumber(language, dailyGoal)) : undefined} />
        </Card>}
        <Card>
          <View style={styles.rows}>{barFields.map(row)}</View>
          {shared > 0 && shares.every((share) => share.known) && <Text style={styles.muted}>
            {t.energyFrom(shares.map(({ label, calories }) => `${words[label]} ${Math.round(calories / shared * 100)}%`).join(' · '))}
          </Text>}
        </Card>
        <Card>
          <View>
            <SectionTitle>{t.others}</SectionTitle>
            {!otherHasLevel && !noLevels && <Text style={styles.muted}>{t.noLevels}</Text>}
          </View>
          <View style={styles.rows}>{(showAll ? [...moreMainFields, ...otherNutrientFields] : moreMainFields).map(row)}</View>
          <Action title={showAll ? t.showMain : t.showAll} variant="soft" expanded={showAll}
            onPress={() => setShowAll(!showAll)} />
        </Card>
      </>}
      {exportFile.isPending && <Loading />}
      <Message error={exportFile.error && t[exportFile.error instanceof NoExport ? exportFile.error.reason : 'exportFailed']} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  period: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginVertical: -4 },
  periodLabel: { flex: 1, textAlign: 'center', fontWeight: '600', fontSize: 16, lineHeight: 23 },
  energy: { paddingTop: 4, paddingBottom: 8 },
  // The rows have room of their own.
  rows: { marginVertical: -6 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
});
