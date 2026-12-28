import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ring } from '../../components/figures';
import { colors, Text } from '../../components/ui';

/** The ring on top of a page, read as one sentence. In large text the words go below it, where they have room. */
export function BigRing({ value, max, color, size, figure, words, below, spoken }: {
  value?: number; max?: number; color: string; size: number; figure: string; words: string[];
  /** How the figure stands to `max`, in words. */
  below?: string;
  spoken: string;
}) {
  const { fontScale } = useWindowDimensions();
  const inside = fontScale <= 1.15;
  const lines = words.map((line) => <Text key={line} style={styles.words}>{line}</Text>);
  return <View accessible accessibilityLabel={spoken} accessibilityLiveRegion="polite" style={styles.block}>
    <Ring value={value} max={max} color={color} size={size}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.figure, size > 220 && styles.larger]}>{figure}</Text>
      {inside && lines}
    </Ring>
    {!inside && lines}
    {Boolean(below) && <Text style={styles.below}>{below}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  block: { alignItems: 'center', gap: 2 },
  figure: { alignSelf: 'stretch', textAlign: 'center', fontSize: 50, lineHeight: 59, fontWeight: '600', letterSpacing: -1 },
  larger: { fontSize: 52, lineHeight: 61 },
  below: { marginTop: 8, fontSize: 16, lineHeight: 23, fontWeight: '600', textAlign: 'center' },
  words: { color: colors.muted, fontSize: 15, lineHeight: 20, textAlign: 'center' },
});
