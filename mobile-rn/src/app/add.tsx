import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, Screen, type MaterialIconName } from '../components/ui';
import { mealForTime } from '../features/diary/meal-for-time';
import { OtherDay } from '../features/diary/other-day';
import { features } from '../lib/features';
import { localDateKey, parseLocalDate } from '../lib/local-date';

function AddOption({ title, icon, color, compact = false, onPress }: {
  title: string; icon: MaterialIconName; color: string; compact?: boolean; onPress(): void;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.option, compact && styles.compact, pressed && styles.pressed]}>
    <View style={[styles.icon, { backgroundColor: color + '16' }]}>
      <MaterialIcons name={icon} size={compact ? 22 : 26} color={color} />
    </View>
    <Text style={[styles.label, compact && styles.compactLabel]}>{title}</Text>
    {compact && <MaterialIcons name="chevron-right" size={21} color={colors.muted} />}
  </Pressable>;
}

export default function Add() {
  const { date: asked } = useLocalSearchParams<{ date?: string }>();
  // Fixed when the sheet opens, so midnight does not move what is being added.
  const [date] = useState(() => (asked && parseLocalDate(asked) ? asked : localDateKey(new Date())));
  return (
    <Screen>
      <OtherDay date={date} />
      <View style={styles.row}>
        <AddOption title="Log Food" icon="restaurant" color={colors.action} onPress={() =>
          router.replace({ pathname: '/food/search', params: { date, meal: mealForTime(new Date()) } })} />
        <AddOption title="Log Water" icon="water-drop" color={colors.tertiary}
          onPress={() => router.replace({ pathname: '/water', params: { date } })} />
      </View>
      {features.cooking && <View style={styles.row}>
        <AddOption title="AI Suggest Recipe" icon="auto-awesome" color={colors.secondary}
          onPress={() => router.replace({ pathname: '/recipes', params: { suggest: '1' } })} />
        <AddOption title="AI Photo Recipe" icon="image-search" color={colors.action}
          onPress={() => router.replace('/recipes/photo')} />
      </View>}
      <AddOption title="Weight" icon="monitor-weight" color={colors.secondary} compact
        onPress={() => router.replace({ pathname: '/weight/form', params: { date } })} />
      {features.exercise && <AddOption title="Exercise" icon="fitness-center" color="#C4471F" compact
        onPress={() => router.replace('/exercise')} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  option: { minHeight: 91, flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8,
    borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  compact: { minHeight: 55, flex: 0, flexDirection: 'row', justifyContent: 'flex-start', paddingHorizontal: 12, gap: 12 },
  pressed: { backgroundColor: colors.track },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  compactLabel: { flex: 1, textAlign: 'left' },
});
