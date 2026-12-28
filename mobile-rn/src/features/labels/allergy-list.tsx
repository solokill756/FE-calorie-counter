import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, colors, SectionTitle, Text } from '../../components/ui';
import { optionLabel, profileOptionsCopy } from '../account/profile-options-copy';
import { withUnit } from '../food/food-copy';
import { labelCopy, listed } from './copy';
import { useLabelLanguage } from './language';
import type { AllergyCheck, LabelView } from './types';

const warns = ({ status }: AllergyCheck) => status === 'contains' || status === 'may_contain';

/** What the label says about the declared allergies, and which other allergens it names. Nothing here ever reads as safe. */
export function AllergyList({ view }: { view: LabelView }) {
  const { language } = useLabelLanguage();
  const t = labelCopy[language];
  const checks = [...view.allergyChecks].sort((a, b) => Number(warns(b)) - Number(warns(a)));
  const hit = new Set(checks.flatMap(({ hits }) => hits.map(({ key }) => key)));
  const others = [...new Set(view.allergens.map(({ key }) => key))].filter((key) => !hit.has(key));
  const onlyMay = (other: string) => view.allergens.every(({ key, level }) => key !== other || level === 'may_contain');

  const entry = (check: AllergyCheck) => <View accessible style={styles.plain}>
    <View style={styles.row}>
      {warns(check) && <MaterialIcons name="warning" size={20} color={colors.saltText} accessibilityElementsHidden importantForAccessibility="no" />}
      <Text style={styles.name}>{optionLabel(profileOptionsCopy[language].allergies, check.label)}</Text>
    </View>
    <Text style={warns(check) && styles.strong}>{t.status[check.status]}</Text>
    {check.hits.map(({ key, evidence, level }, index) => <Text key={index}>
      {t.allergenNames[key]}{level === 'may_contain' && check.status === 'contains' && ` · ${t.status.may_contain}`}{' '}
      <Text accessibilityLanguage="ja">「{evidence}」</Text>
    </Text>)}
    {check.status === 'not_seen' && check.optionalOnLabels && <Text style={styles.note}>{t.optionalOnLabels}</Text>}
    {check.cashewNote && <Text style={styles.note}>{t.cashewNote}</Text>}
  </View>;

  return <View style={styles.list}>
    {checks.length > 0 && <SectionTitle>{t.declared}</SectionTitle>}
    {checks.map((check) => (warns(check)
      ? <Card key={check.label} tone="salt">{entry(check)}</Card>
      : <Fragment key={check.label}>{entry(check)}</Fragment>))}
    {others.length > 0 && <>
      <SectionTitle>{checks.length > 0 ? t.alsoOnLabel : t.allergens}</SectionTitle>
      <Text style={styles.text}>{listed(language, others.map((key) => (
        onlyMay(key) ? withUnit(language, t.allergenNames[key], t.status.may_contain) : t.allergenNames[key])))}</Text>
    </>}
    {!view.allergens.length && !hit.size
      && <Text style={styles.text}>{view.ingredientsJa.trim() ? t.noneFound : t.notChecked}</Text>}
    <Text style={styles.note}>{t.checkOriginal}</Text>
  </View>;
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  plain: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flexShrink: 1, fontSize: 16, lineHeight: 23, fontWeight: '600' },
  text: { fontSize: 16, lineHeight: 23 },
  strong: { fontWeight: '600' },
  note: { color: colors.ink, fontSize: 13, lineHeight: 19 },
});
