import { router } from 'expo-router';
import { ScrollView, StyleSheet, type TextProps, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Bar, Ring } from '../../components/figures';
import { Action, Card, colors, Text } from '../../components/ui';
import { authCopy } from '../../features/account/auth-copy';
import { showNumber } from '../../features/diary/today-copy';
import { type LabelLanguage, useLabelLanguage } from '../../features/labels/language';
import { suggestionCopy } from '../../features/meal-suggestion/copy';
import { LanguagePills } from '../../features/profile/parts';
import { profileCopy } from '../../features/profile/profile-copy';

const example = { target: 1732, left: 1381 };
const bars = [
  { name: 'salt', eaten: 4.9, target: 7.5, decimals: 1, unit: ' g', color: colors.salt },
  { name: 'protein', eaten: 10.5, target: 126, decimals: 0, unit: '', color: colors.protein },
  { name: 'fat', eaten: 14.6, target: 56, decimals: 0, unit: '', color: colors.fat },
  { name: 'carbs', eaten: 44.5, target: 181, decimals: 0, unit: '', color: colors.carbs },
] as const;

/** Written in the picture. It keeps its size like the rest of the picture, and nothing in it has to be read. */
function Drawn(props: TextProps) {
  return <Text allowFontScaling={false} {...props} />;
}

function NoodleBowl({ width }: { width: number }) {
  return <Svg width={width} height={width * 92 / 104} viewBox="0 0 104 92" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <Path d="M38 22c-5-6 4-9 0-16M54 20c-5-6 4-9 0-16" stroke={colors.adviceNote} strokeWidth={3} opacity={0.7} />
    <Path d="M62 38L98 8M70 40l32-24" stroke={colors.saltText} strokeWidth={4} />
    <Path d="M8 42h84c0 22-14 36-30 38v5H38v-5C22 78 8 64 8 42z" fill={colors.ink} />
    <Path d="M15 48h70c-1 5-3 9-5 13H20c-2-4-4-8-5-13z" fill={colors.salt} />
    <Path d="M26 54c5-4 9 4 14 0s9 4 14 0 9 4 14 0" stroke={colors.ink} strokeWidth={3.5} />
  </Svg>;
}

/** What the first screen of the app looks like, with an example in it. */
function Picture({ language, small }: { language: LabelLanguage; small: boolean }) {
  const t = authCopy[language].welcome;
  const ring = small ? 116 : 168;
  return <View aria-hidden style={styles.picture}>
    <Card tone="advice">
      <View style={styles.advice}>
        <View style={styles.adviceTexts}>
          <Drawn style={styles.adviceLabel}>{suggestionCopy[language].mealTitle.lunch}</Drawn>
          <Drawn style={[styles.adviceText, small && styles.smallAdvice]}>{t.suggestion}</Drawn>
        </View>
        <NoodleBowl width={small ? 72 : 104} />
      </View>
    </Card>
    <View style={[styles.figures, small && styles.smallFigures]}>
      <Ring value={example.target - example.left} max={example.target} color={colors.action} size={ring}>
        <Drawn numberOfLines={1} adjustsFontSizeToFit style={[styles.left, small && styles.smallLeft]}>
          {showNumber(language, example.left)}
        </Drawn>
        <Drawn style={[styles.leftNote, small && styles.smallText]}>{t.left}</Drawn>
      </Ring>
      <View style={[styles.bars, small && styles.smallBars]}>
        {bars.map(({ name, eaten, target, decimals, unit, color }) => <View key={name} style={styles.bar}>
          <View style={styles.barTexts}>
            <Drawn style={[styles.barName, small && styles.smallText]}>{profileCopy[language].goal[name]}</Drawn>
            <Drawn style={[styles.barFigures, small && styles.smallText]}>
              {`${showNumber(language, eaten, 1)}/${showNumber(language, target, decimals)}${unit}`}
            </Drawn>
          </View>
          <Bar value={eaten} max={target} color={color} />
        </View>)}
      </View>
    </View>
  </View>;
}

export default function Welcome() {
  const { language } = useLabelLanguage();
  const { width, height } = useWindowDimensions();
  const t = authCopy[language].welcome;
  const small = width < 360 || height < 760;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={[styles.page, small && styles.smallPage]}>
        <LanguagePills />
        <Picture language={language} small={small} />
        <View style={styles.words}>
          <Text accessibilityRole="header" style={[styles.title, small && styles.smallTitle]}>{t.title}</Text>
          <Text style={[styles.note, small && styles.smallNote]}>{t.note}</Text>
        </View>
      </ScrollView>
      {/* Outside of what scrolls: both are on the screen of the smallest phone and in the largest text. */}
      <View style={styles.actions}>
        <Action title={t.register} onPress={() => router.push('/register')} />
        <Action title={t.logIn} variant="soft" onPress={() => router.push('/sign-in')} />
      </View>
    </SafeAreaView>
  );
}

const column = { width: '100%', maxWidth: 540, alignSelf: 'center' } as const;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  page: { ...column, padding: 16, gap: 22 },
  smallPage: { paddingVertical: 8, gap: 12 },
  picture: { gap: 12 },
  advice: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  adviceTexts: { flex: 1, gap: 6 },
  adviceLabel: { fontSize: 14, lineHeight: 20, color: colors.adviceNote },
  adviceText: { fontSize: 19, lineHeight: 27, fontWeight: '600' },
  smallAdvice: { fontSize: 16, lineHeight: 22 },
  figures: { flexDirection: 'row', alignItems: 'center', gap: 22, paddingVertical: 10, paddingHorizontal: 8 },
  smallFigures: { gap: 14, paddingVertical: 0, paddingHorizontal: 4 },
  left: { fontSize: 34, lineHeight: 40, fontWeight: '600', letterSpacing: -1 },
  smallLeft: { fontSize: 24, lineHeight: 30 },
  leftNote: { fontSize: 13, lineHeight: 20, textAlign: 'center', color: colors.muted },
  bars: { flex: 1, gap: 11 },
  smallBars: { gap: 7 },
  bar: { gap: 5 },
  barTexts: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  barName: { fontSize: 14, lineHeight: 20 },
  barFigures: { fontSize: 14, lineHeight: 20, color: colors.muted },
  smallText: { fontSize: 12, lineHeight: 17 },
  words: { gap: 8, paddingHorizontal: 8 },
  title: { fontSize: 27, lineHeight: 36, fontWeight: '600' },
  smallTitle: { fontSize: 22, lineHeight: 30 },
  note: { fontSize: 16, lineHeight: 24, color: colors.muted },
  smallNote: { fontSize: 15, lineHeight: 22 },
  actions: { ...column, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 8 },
});
