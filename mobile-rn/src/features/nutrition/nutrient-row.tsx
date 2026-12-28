import { StyleSheet, View } from 'react-native';
import { Bar } from '../../components/figures';
import { colors, Text } from '../../components/ui';
import { spoken } from '../diary/today-copy';
import type { LabelLanguage } from '../labels/language';

/** A nutrient with what was eaten. With a level it has a bar, and `verdict` says how the amount stands to it. */
export function NutrientRow({ language, name, amount, verdict, isOverLimit = false, bar }: {
  language: LabelLanguage; name: string; amount: string; verdict: string;
  /** A passed limit looks the same for every nutrient. */
  isOverLimit?: boolean;
  bar?: { value?: number; max: number; color: string };
}) {
  return <View accessible accessibilityLabel={spoken(language, [name, amount, verdict].filter(Boolean).join(', '))}
    style={bar ? styles.withBar : styles.plain}>
    <View style={styles.line}>
      <Text style={[styles.name, bar && styles.strong]}>{name}</Text>
      {bar ? verdict !== '' && <Text style={[styles.verdict, isOverLimit && styles.overLimit]}>
        {verdict}
      </Text> : <Text style={styles.amount}>{amount}</Text>}
    </View>
    {bar && <>
      <Bar {...bar} color={isOverLimit ? colors.salt : bar.color} />
      <Text style={styles.ofLevel}>{amount}</Text>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  withBar: { gap: 7, paddingVertical: 9 },
  plain: { minHeight: 44, paddingVertical: 6, justifyContent: 'center' },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  name: { flexShrink: 1, fontSize: 15, lineHeight: 22 },
  strong: { fontSize: 16, lineHeight: 23, fontWeight: '500' },
  verdict: { flexShrink: 1, fontSize: 15, lineHeight: 22 },
  overLimit: { color: colors.saltText, fontWeight: '600' },
  amount: { flexShrink: 1, fontSize: 15, lineHeight: 22, fontWeight: '600' },
  ofLevel: { color: colors.muted, fontSize: 13, lineHeight: 18 },
});
