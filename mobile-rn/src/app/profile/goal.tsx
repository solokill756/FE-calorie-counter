import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Body, Card, colors, Message, Screen, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createProfileApi, goalOptions, type GoalType } from '../../features/profile/api';

export default function Goal() {
  const { api, profile, setProfile } = useSession();
  const client = useQueryClient();
  const [goal, setGoal] = useState<GoalType | undefined>(
    goalOptions.find(([value]) => value === profile?.goalType)?.[0],
  );
  const update = useMutation({
    mutationFn: (value: GoalType) => createProfileApi(api).updateGoal(value),
    onSuccess: async (next) => {
      setProfile(next);
      await client.invalidateQueries();
    },
  });
  const targets = profile?.nutritionTargets;

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.safe}>
      <Stack.Screen options={{
        title: 'Your goal',
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { fontSize: 18, fontWeight: '600' },
        headerRight: () => <Action title={update.isPending ? 'Saving…' : 'Save'} variant="text"
          disabled={!goal || update.isPending} onPress={() => { if (goal) update.mutate(goal); }} />,
      }} />
      <Screen padded>
        <Text style={styles.description}>
          Choose your primary goal. Daily calorie and macro targets are recalculated when you save.
        </Text>
        <View accessibilityRole="radiogroup" style={styles.choices}>
          <SectionTitle>Primary goal</SectionTitle>
          {goalOptions.map(([value, label]) => {
            const selected = goal === value;
            return <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: selected }}
              disabled={update.isPending} onPress={() => setGoal(value)}
              style={({ pressed }) => [styles.choice, selected && styles.selected, pressed && styles.pressed]}>
              <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
              {selected && <MaterialIcons name="check-circle" size={22} color={colors.action} />}
            </Pressable>;
          })}
        </View>
        <Message error={update.error} />
        {update.isSuccess && <Body>Goal saved.</Body>}
        {targets && <Card>
          <SectionTitle>Nutrition targets</SectionTitle>
          <Body>{targets.targetCalories} kcal/day</Body>
          <Body>Protein {targets.proteinG} g · Carbs {targets.carbsG} g · Fat {targets.fatG} g</Body>
        </Card>}
      </Screen>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  description: { color: colors.muted, fontSize: 14, lineHeight: 20, marginBottom: 4 },
  choices: { gap: 8 },
  choice: { minHeight: 50, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  selected: { borderColor: colors.action, borderWidth: 2, paddingHorizontal: 15, paddingVertical: 11 },
  pressed: { opacity: 0.72 },
  label: { flex: 1, color: colors.ink, fontWeight: '500', fontSize: 15 },
  selectedLabel: { color: colors.action, fontWeight: '600' },
});
