import { Stack } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';
import { Action, Body, Card, colors, Loading, Screen, SectionTitle, Text } from '../components/ui';
import { AdviceText } from '../features/advice/advice-card';
import { type AdviceCopy, adviceCopy } from '../features/advice/copy';
import type { AdviceFood, AdviceView } from '../features/advice/types';
import { useAdvice } from '../features/advice/use-advice';
import { type LabelLanguage, useLabelLanguage } from '../features/labels/language';

function grams(value: number | null, language: LabelLanguage) {
  if (value === null) return '—';
  return `${new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)} g`;
}

function amounts({ saltG, saturatedFatG, calories }: AdviceFood, { topic, language }: AdviceView, copy: AdviceCopy) {
  const salt = `${copy.salt} ${grams(saltG, language)}`;
  if (topic === 'energy') return `${salt} · ${new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(calories)} kcal`;
  return topic === 'saturated_fat' ? `${salt} · ${copy.saturatedFat} ${grams(saturatedFatG, language)}` : salt;
}

/** Rounded down, so that only a complete diary shows 100 %. */
function coverageText({ topic, coverage }: AdviceView, copy: AdviceCopy) {
  if (coverage === null) return null;
  const percent = Math.floor(Number((coverage * 100).toFixed(6)));
  return topic === 'saturated_fat' ? copy.saturatedFatCoverage(percent) : copy.saltCoverage(percent);
}

function Reasons({ view }: { view: AdviceView }) {
  const { origin, figures, foods, limitSource, sources } = view;
  const copy = adviceCopy[view.language];
  const coverage = coverageText(view, copy);

  return <>
    <Card><AdviceText view={view} /></Card>
    {/* Without advice the figures are already above. */}
    {origin !== 'figures_only' && figures.length > 0 && <Card>
      <SectionTitle>{copy.figuresTitle}</SectionTitle>
      {figures.map(({ kind, text }) => <Body key={kind}>{text}</Body>)}
    </Card>}
    {foods.length > 0 && <Card>
      <SectionTitle>{copy.foodsTitle}</SectionTitle>
      <Text style={styles.note}>{copy.foodsNote}</Text>
      {foods.map((food, index) => <View key={index} style={styles.food}>
        <Body>{food.name}</Body>
        <Text style={styles.note}>{amounts(food, view, copy)}</Text>
      </View>)}
    </Card>}
    {coverage && <Text style={styles.note}>{coverage}</Text>}
    {limitSource && <Card>
      <SectionTitle>{copy.limitSourceTitle}</SectionTitle>
      <Body>{copy.limitSources[limitSource]}</Body>
    </Card>}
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
  note: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  food: { gap: 2 },
  link: { color: colors.action, fontSize: 16, lineHeight: 23, paddingVertical: 10, textDecorationLine: 'underline' },
});
