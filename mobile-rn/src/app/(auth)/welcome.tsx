import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../../components/ui';
import { authCopy } from '../../features/account/auth-copy';
import { languageNames, onboardingCopy } from '../../features/account/onboarding-copy';
import { showNumber, todayCopy } from '../../features/diary/today-copy';
import { type LabelLanguage, useLabelLanguage } from '../../features/labels/language';
import { weekCopy } from '../../features/progress/week-copy';

const macroExamples = [
  { macro: 'protein', grams: 32, color: '#FFC078' },
  { macro: 'fat', grams: 20, color: '#DAA6FA' },
  { macro: 'carbs', grams: 57, color: '#79E3CC' },
] as const;

type PreviewProps = { language: LabelLanguage };

function ProteinPreview({ language }: PreviewProps) {
  return (
    <LinearGradient colors={['#64B5F6', '#1976D2']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.art}>
      <MaterialIcons name="person" size={200} color="rgba(255,255,255,0.30)" />
      <View style={styles.proteinPanel}>
        <Text style={styles.artTitle}>{todayCopy[language].protein}</Text>
        <Text style={styles.artSubtitle}>{weekCopy[language].thisWeek}</Text>
        <View style={styles.bars}>
          {authCopy[language].welcome.weekdays.map((label, index) => (
            <View key={index} style={styles.barColumn}>
              <View style={[styles.bar, { height: 18 + index * 5 }]} />
              <Text style={styles.barLabel}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
    </LinearGradient>
  );
}

function DashboardPreview({ language }: PreviewProps) {
  const t = authCopy[language].welcome;
  return (
    <LinearGradient colors={['#FF7770', '#FFE66D', '#4ECDC4']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.art}>
      <View style={styles.phone}>
        <View style={styles.phoneHeader}>
          <View style={styles.phoneAvatar}><MaterialIcons name="person" size={15} color={colors.surface} /></View>
          <Text style={styles.phoneBrand}>Calorie Counter</Text>
        </View>
        <Text style={styles.phoneToday}>{todayCopy[language].tabs.today}</Text>
        <View style={styles.calorieRing}>
          <Text style={styles.calorieValue}>{showNumber(language, 850)}</Text>
          <Text style={styles.statLabel}>{t.remaining}</Text>
        </View>
        <View style={styles.stats}>
          {[
            { label: t.baseGoal, value: 1500 },
            { label: t.food, value: 650 },
          ].map(({ label, value }) => <View key={label} style={styles.stat}>
            <Text style={styles.statLabel}>{label}</Text>
            <Text style={styles.statValue}>{showNumber(language, value)}</Text>
          </View>)}
        </View>
      </View>
    </LinearGradient>
  );
}

function NutritionPreview({ language }: PreviewProps) {
  return (
    <View style={[styles.art, styles.nutritionArt]}>
      <Image source={require('../../../assets/welcome-nutrition.png')} style={styles.nutritionImage} resizeMode="cover" />
      <View style={styles.macroPanel}>
        {macroExamples.map(({ macro, grams, color }) => <View key={macro} style={styles.macro}>
          <View style={[styles.macroRing, { borderColor: color }]}><Text style={styles.macroValue}>{grams}</Text></View>
          <Text style={styles.macroLabel}>{todayCopy[language][macro]}</Text>
        </View>)}
      </View>
    </View>
  );
}

const artwork = [ProteinPreview, DashboardPreview, NutritionPreview];

export default function Welcome() {
  const { language, setLanguage } = useLabelLanguage();
  const t = authCopy[language].welcome;
  const { height } = useWindowDimensions();
  const carousel = useRef<ScrollView>(null);
  const [slideWidth, setSlideWidth] = useState(0);
  const [selected, setSelected] = useState(0);
  const artHeight = Math.min(430, Math.max(232, height - 360));

  function goToSlide(index: number) {
    setSelected(index);
    carousel.current?.scrollTo({ x: index * slideWidth, animated: true });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View accessibilityRole="radiogroup" accessibilityLabel={onboardingCopy[language].language} style={styles.languages}>
          <MaterialIcons name="language" size={20} color={colors.muted} />
          {(Object.keys(languageNames) as LabelLanguage[]).map((value) => <Pressable key={value} accessibilityRole="radio"
            accessibilityState={{ checked: language === value }} onPress={() => setLanguage(value)}
            style={({ pressed }) => [styles.language, pressed && styles.pressed]}>
            <Text style={[styles.languageName, language === value && styles.chosenLanguage]}>{languageNames[value]}</Text>
          </Pressable>)}
        </View>
        <View style={styles.intro}>
          <Text style={styles.welcome}>{t.welcome}</Text>
          <Text accessibilityRole="header" style={styles.title}>Calorie Counter</Text>
        </View>
        <View onLayout={({ nativeEvent: { layout } }) => {
          if (layout.width !== slideWidth) {
            setSlideWidth(layout.width);
            carousel.current?.scrollTo({ x: selected * layout.width, animated: false });
          }
        }}>
          {slideWidth > 0 && <ScrollView ref={carousel} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={({ nativeEvent }) => {
              const index = Math.round(nativeEvent.contentOffset.x / slideWidth);
              setSelected(Math.min(Math.max(index, 0), t.slides.length - 1));
            }}>
            {t.slides.map((description, index) => {
              const SlideArt = artwork[index];
              return <View key={index} style={[styles.slide, { width: slideWidth }]}
                accessibilityElementsHidden={selected !== index}
                importantForAccessibility={selected === index ? 'auto' : 'no-hide-descendants'}>
                <View style={[styles.artFrame, { height: artHeight }]}
                  accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <SlideArt language={language} />
                </View>
                <Text style={styles.description}>{description}</Text>
              </View>;
            })}
          </ScrollView>}
        </View>
        <View style={styles.pagination}>
          {t.slides.map((description, index) => <Pressable key={index} accessibilityRole="button"
            accessibilityLabel={t.showSlide(index + 1, t.slides.length)}
            accessibilityState={{ selected: selected === index }} onPress={() => goToSlide(index)} style={styles.pageButton}>
            <View style={[styles.dot, selected === index && styles.activeDot]} />
          </Pressable>)}
        </View>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/sign-in')}
            style={({ pressed }) => [styles.button, styles.login, pressed && styles.pressed]}>
            <Text style={styles.loginLabel}>{t.logIn}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/register')}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
            <Text style={styles.registerLabel}>{t.register}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const welcomeBlue = '#1976D2';
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  page: { flexGrow: 1, width: '100%', maxWidth: 540, alignSelf: 'center' },
  languages: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 4,
    paddingHorizontal: 12, paddingTop: 4 },
  language: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  languageName: { fontSize: 15, color: colors.muted },
  chosenLanguage: { fontWeight: '700', color: welcomeBlue, textDecorationLine: 'underline' },
  intro: { alignItems: 'center', gap: 2, paddingTop: 6, paddingBottom: 20 },
  welcome: { fontSize: 20, color: colors.muted },
  title: { fontSize: 24, fontWeight: '700', color: welcomeBlue },
  slide: { paddingHorizontal: 20, gap: 14 },
  artFrame: { borderRadius: 20, backgroundColor: '#64B5F6', elevation: 5,
    shadowColor: '#18273B', shadowOpacity: 0.16, shadowOffset: { width: 0, height: 6 }, shadowRadius: 12 },
  art: { flex: 1, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  description: { fontSize: 20, fontWeight: '700', color: colors.ink, lineHeight: 25, textAlign: 'center',
    minHeight: 50, paddingHorizontal: 12, textAlignVertical: 'center' },
  pagination: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', minHeight: 44 },
  pageButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.line },
  activeDot: { width: 21, backgroundColor: welcomeBlue },
  actions: { marginTop: 'auto', paddingHorizontal: 24, paddingTop: 6, paddingBottom: 24, gap: 14 },
  button: { minHeight: 48, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2,
    borderColor: welcomeBlue, paddingVertical: 8, paddingHorizontal: 14 },
  login: { backgroundColor: welcomeBlue },
  loginLabel: { fontSize: 17, fontWeight: '700', color: colors.surface },
  registerLabel: { fontSize: 17, fontWeight: '700', color: welcomeBlue },
  pressed: { opacity: 0.68 },
  proteinPanel: { position: 'absolute', left: '9%', bottom: '13%', padding: 15, borderRadius: 12,
    backgroundColor: 'rgba(9, 31, 66, 0.82)' },
  artTitle: { fontSize: 18, fontWeight: '700', color: colors.surface },
  artSubtitle: { fontSize: 12, color: '#D5E6F8' },
  bars: { marginTop: 8, flexDirection: 'row', alignItems: 'flex-end', gap: 5 },
  barColumn: { alignItems: 'center', gap: 4 },
  bar: { width: 9, borderRadius: 2, backgroundColor: '#FFB352' },
  barLabel: { fontSize: 10, color: colors.surface },
  phone: { width: '72%', maxWidth: 220, borderRadius: 20, padding: 14, gap: 10, backgroundColor: colors.surface,
    elevation: 4, shadowColor: '#1F232B', shadowOpacity: 0.25, shadowOffset: { width: 0, height: 6 }, shadowRadius: 10 },
  phoneHeader: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  phoneAvatar: { width: 22, height: 22, borderRadius: 11, backgroundColor: welcomeBlue,
    alignItems: 'center', justifyContent: 'center' },
  phoneBrand: { flex: 1, fontSize: 11, fontWeight: '700', color: colors.ink },
  phoneToday: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  calorieRing: { width: 78, height: 78, borderRadius: 39, borderWidth: 6, borderColor: welcomeBlue, borderLeftColor: colors.track,
    alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  calorieValue: { fontSize: 15, fontWeight: '700', color: colors.ink },
  stats: { flexDirection: 'row', justifyContent: 'space-around', gap: 5 },
  stat: { alignItems: 'center' },
  statLabel: { color: colors.muted, fontSize: 9 },
  statValue: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  nutritionArt: { backgroundColor: '#E8F5E8' },
  // The upper part of the picture has English words in it, so it stays outside the frame.
  nutritionImage: { position: 'absolute', top: '-75%', width: '100%', height: '175%' },
  macroPanel: { position: 'absolute', left: '9%', top: '14%', padding: 14, gap: 8, borderRadius: 12,
    backgroundColor: 'rgba(22, 35, 34, 0.84)' },
  macro: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  macroRing: { width: 29, height: 29, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  macroLabel: { fontSize: 13, fontWeight: '600', color: colors.surface },
  macroValue: { fontSize: 10, fontWeight: '700', color: colors.surface },
});
