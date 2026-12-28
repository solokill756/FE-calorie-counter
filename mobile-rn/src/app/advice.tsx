import { Stack } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';
import { Bar, FigureTile, TileRow } from '../components/figures';
import { Action, Body, Card, colors, Loading, Screen, SectionTitle, Text } from '../components/ui';
import { AdvicePanel } from '../features/advice/advice-card';
import { type AdviceCopy, adviceCopy, type Compared } from '../features/advice/copy';
import type { AdviceFood, AdviceView } from '../features/advice/types';
import { useAdvice } from '../features/advice/use-advice';
import { spoken } from '../features/diary/today-copy';
import { type LabelLanguage, useLabelLanguage } from '../features/labels/language';

function grams(value: number | null, language: LabelLanguage) {
  if (value === null) return '—';
  return `${new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)} g`;
}

const kcal = (value: number, language: LabelLanguage) =>
  `${new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(value)} kcal`;

/** The salt of a food and, when the advice is about something else, that too. */
function amounts({ saltG, saturatedFatG, calories }: AdviceFood, { topic, language }: AdviceView, copy: AdviceCopy) {
  const salt = `${copy.salt} ${grams(saltG, language)}`;
  if (topic === 'energy') return `${salt} · ${kcal(calories, language)}`;
  return topic === 'saturated_fat' ? `${salt} · ${copy.saturatedFat} ${grams(saturatedFatG, language)}` : salt;
}

/** The figure in a sentence of the server, such as "ít nhất 9,8 g muối mỗi ngày". The Japanese ones have a "1日" before it. */
function readFigure(text: string | undefined, language: LabelLanguage) {
  const [, digits, unit] = text?.match(/(\d[\d.,]*)\s?(kcal|g)/) ?? [];
  if (!digits) return undefined;
  const value = Number(language === 'vi' ? digits.replaceAll('.', '').replace(',', '.') : digits.replaceAll(',', ''));
  return value > 0 ? { value, shown: `${digits} ${unit}` } : undefined;
}

const pairs: Record<Compared, [average: string, limit: string]> = {
  salt: ['salt_avg', 'salt_limit'],
  saturated_fat: ['sat_fat_avg', 'sat_fat_limit'],
  energy: ['energy_avg', 'energy_target'],
};

/** What is eaten and its limit, when the server gives both. */
function comparison({ topic, figures, language }: AdviceView) {
  const kinds = pairs[topic as Compared];
  if (!kinds) return undefined;
  const [eaten, limit] = kinds.map((wanted) => readFigure(figures.find(({ kind }) => kind === wanted)?.text, language));
  return eaten && limit && { of: topic as Compared, kinds, eaten, limit };
}

/** Rounded down, so that only a complete diary shows 100 %. */
function coverageText({ topic, coverage }: AdviceView, copy: AdviceCopy) {
  if (coverage === null) return null;
  const percent = Math.floor(Number((coverage * 100).toFixed(6)));
  return topic === 'saturated_fat' ? copy.saturatedFatCoverage(percent) : copy.saltCoverage(percent);
}

const barColors: Record<Compared, string> = { salt: colors.salt, saturated_fat: colors.fat, energy: colors.action };

function Food({ food, view, copy, of, limit }: {
  food: AdviceFood; view: AdviceView; copy: AdviceCopy; of?: Compared; limit?: number;
}) {
  const { language } = view;
  const all = amounts(food, view, copy);
  const label = spoken(language, `${food.name}, ${all}`);
  if (!of) return <View accessible accessibilityLabel={label} style={styles.food}>
    <Body>{food.name}</Body>
    <Text style={styles.note}>{all}</Text>
  </View>;

  const value = { salt: food.saltG, saturated_fat: food.saturatedFatG, energy: food.calories }[of];
  return <View accessible accessibilityLabel={label} style={styles.food}>
    <View style={styles.line}>
      <Text style={styles.name}>{food.name}</Text>
      <Text style={styles.value}>{of === 'energy' ? kcal(food.calories, language) : grams(value, language)}</Text>
    </View>
    {of !== 'salt' && <Text style={styles.note}>{`${copy.salt} ${grams(food.saltG, language)}`}</Text>}
    <Bar value={value ?? undefined} max={limit} color={barColors[of]} />
  </View>;
}

function Reasons({ view }: { view: AdviceView }) {
  const { origin, foods, limitSource, sources } = view;
  const copy = adviceCopy[view.language];
  const coverage = coverageText(view, copy);
  const compared = comparison(view);
  // Without advice the figures are already in the panel.
  const figures = origin === 'figures_only' ? [] : view.figures.filter(({ kind }) => !compared?.kinds.includes(kind));
  const limitLabel = compared?.of === 'energy' ? copy.target : limitSource === 'custom' ? copy.ownLimit : copy.limit;

  return <>
    <AdvicePanel view={view} page figuresBelow={Boolean(compared)} />
    {compared && <TileRow>
      <FigureTile label={copy.eaten} value={compared.eaten.shown} note={copy.eatenNote[compared.of]}
        tone={compared.of === 'salt' ? 'salt' : 'plain'} />
      <FigureTile label={limitLabel} value={compared.limit.shown} note={copy.limitNote[compared.of]} />
    </TileRow>}
    {figures.length > 0 && <Card>
      <SectionTitle>{copy.figuresTitle}</SectionTitle>
      {figures.map(({ kind, text }) => <Body key={kind}>{text}</Body>)}
    </Card>}
    {foods.length > 0 && <Card>
      <View>
        <SectionTitle>{copy.foodsTitle}</SectionTitle>
        <Text style={styles.note}>{compared ? copy.foodsBarNote[compared.of] : copy.foodsNote}</Text>
      </View>
      {foods.map((food, index) => <Food key={index} food={food} view={view} copy={copy} of={compared?.of}
        limit={compared?.limit.value} />)}
    </Card>}
    {(limitSource || coverage) && <View style={styles.source}>
      {limitSource && <>
        <SectionTitle>{copy.limitSourceTitle}</SectionTitle>
        <Text style={styles.sourceName}>{copy.limitSources[limitSource]}</Text>
      </>}
      {coverage && <Text style={styles.note}>{coverage}</Text>}
    </View>}
    {sources.length > 0 && <Card>
      <SectionTitle>{copy.sourcesTitle}</SectionTitle>
      {sources.map(({ title, url }, index) => (url && /^https:\/\/[^\s/]/i.test(url)
        ? <Text key={index} accessibilityRole="link" style={styles.link}
          onPress={() => { void Linking.openURL(url).catch(() => undefined); }}>{title}</Text>
        : <Body key={index}>{title}</Body>))}
    </Card>}
  </>;
}

export default function AdviceReasons() {
  const { language } = useLabelLanguage();
  const { query } = useAdvice();
  const copy = adviceCopy[language];

  return (
    <Screen>
      <Stack.Screen options={{ title: copy.why }} />
      {query.isPending && <Loading />}
      {query.data ? <Reasons view={query.data} /> : query.isError && <Card>
        <Text accessibilityRole="alert" style={styles.note}>{copy.loadError}</Text>
        <Action title={copy.retry} onPress={() => void query.refetch()} />
      </Card>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  food: { gap: 6, paddingTop: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  name: { flexShrink: 1, fontSize: 15, lineHeight: 22 },
  value: { flexShrink: 0, fontSize: 15, lineHeight: 22, fontWeight: '600' },
  source: { paddingHorizontal: 8, paddingVertical: 4 },
  sourceName: { fontSize: 15, lineHeight: 22 },
  link: { color: colors.action, fontSize: 16, lineHeight: 23, paddingVertical: 10, textDecorationLine: 'underline' },
});
