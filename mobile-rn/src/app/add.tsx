import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, Screen, Text, type MaterialIconName } from '../components/ui';
import { mealForTime } from '../features/diary/meal-for-time';
import { OtherDay } from '../features/diary/other-day';
import { todayCopy } from '../features/diary/today-copy';
import { foodCopy } from '../features/food/food-copy';
import { labelCopy } from '../features/labels/copy';
import { useLabelLanguage } from '../features/labels/language';
import { weekCopy } from '../features/progress/week-copy';
import { features } from '../lib/features';
import { localDateKey, parseLocalDate } from '../lib/local-date';

function AddOption({ title, icon, color, compact = false, onPress }: {
  title: string; icon: MaterialIconName; color: string; compact?: boolean; onPress(): void;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.option, compact && styles.compact, pressed && styles.pressed]}>
    <View style={styles.icon}>
      <MaterialIcons name={icon} size={24} color={color} />
    </View>
    <Text style={[styles.label, compact && styles.compactLabel]}>{title}</Text>
    {compact && <MaterialIcons name="chevron-right" size={21} color={colors.muted} />}
  </Pressable>;
}

export default function Add() {
  const { language } = useLabelLanguage();
  const t = foodCopy[language].addSheet;
  const { date: asked } = useLocalSearchParams<{ date?: string }>();
  // Fixed when the sheet opens, so midnight does not move what is being added.
  const [date] = useState(() => (asked && parseLocalDate(asked) ? asked : localDateKey(new Date())));
  return (
    <Screen>
      <Stack.Screen options={{ title: todayCopy[language].tabs.add }} />
      <OtherDay date={date} />
      <View style={styles.row}>
        <AddOption title={t.food} icon="restaurant" color={colors.action} onPress={() =>
          router.replace({ pathname: '/food/search', params: { date, meal: mealForTime(new Date()) } })} />
        <AddOption title={t.water} icon="water-drop" color={colors.water}
          onPress={() => router.replace({ pathname: '/water', params: { date } })} />
      </View>
      {features.labelScan && <AddOption title={labelCopy[language].scanLabel} icon="qr-code-scanner" color={colors.action} compact
        onPress={() => router.replace({ pathname: '/labels', params: { date, meal: mealForTime(new Date()) } })} />}
      {features.cooking && <View style={styles.row}>
        <AddOption title={t.suggest} icon="auto-awesome" color={colors.protein}
          onPress={() => router.replace({ pathname: '/recipes', params: { suggest: '1' } })} />
        <AddOption title={t.photo} icon="image-search" color={colors.action}
          onPress={() => router.replace('/recipes/photo')} />
      </View>}
      <AddOption title={weekCopy[language].weight} icon="monitor-weight" color={colors.protein} compact
        onPress={() => router.replace({ pathname: '/weight/form', params: { date } })} />
      {features.exercise && <AddOption title={t.exercise} icon="fitness-center" color={colors.salt} compact
        onPress={() => router.replace('/exercise')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  option: { minHeight: 104, flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12,
    borderRadius: 24, backgroundColor: colors.surface },
  compact: { minHeight: 64, flex: 0, flexDirection: 'row', justifyContent: 'flex-start', paddingHorizontal: 16, gap: 12 },
  pressed: { backgroundColor: colors.track },
  icon: { width: 44, height: 44, backgroundColor: colors.control, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  label: { fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  compactLabel: { flex: 1, textAlign: 'left' },
});
