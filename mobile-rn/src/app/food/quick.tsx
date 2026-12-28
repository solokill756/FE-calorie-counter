import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, Message } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { entryKey, hundredths, mealLabels, meals, refreshDiaryViews, type Meal } from '../../features/diary/api';
import { UnknownOutcomeError } from '../../features/diary/confirm-save';
import { logNew } from '../../features/diary/log-new';
import { mealForTime } from '../../features/diary/meal-for-time';
import { OtherDay, useOtherDay } from '../../features/diary/other-day';
import { todayCopy } from '../../features/diary/today-copy';
import { createFoodApi } from '../../features/food/api';
import { useLabelLanguage } from '../../features/labels/language';
import { sodiumMgFromSalt } from '../../features/nutrition/salt';
import { parseLocalDate } from '../../lib/local-date';

export default function QuickFood() {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const { date = '', meal } = useLocalSearchParams<{ date?: string; meal?: string }>();
  const [selectedMeal, setSelectedMeal] = useState<Meal>(() => meals.find((value) => value === meal) ?? mealForTime(new Date()));
  const [showMeals, setShowMeals] = useState(false);
  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [salt, setSalt] = useState('');
  const parse = (value: string) => Number(value.trim().replace(',', '.'));
  const valid = parse(calories) > 0 && [calories, protein, carbs, fat, salt].map(parse).every((value) => Number.isFinite(value) && value >= 0);
  const day = parseLocalDate(date);
  const otherDay = useOtherDay(date);
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: async () => {
      const values = {
        calories: parse(calories), proteinG: parse(protein), totalCarbohydratesG: parse(carbs), totalFatG: parse(fat),
        ...(salt.trim() ? { sodiumMg: sodiumMgFromSalt(parse(salt)) } : {}),
      };
      const foodName = name.trim() || undefined;
      const key = entryKey({ id: 0, foodName, calories: hundredths(values.calories), numberOfServings: 1 });
      return logNew({
        api, profile, language, day: date, meal: selectedMeal, nutrients: values, matches: (entry) => entryKey(entry) === key,
        save: () => createFoodApi(api).quickAdd(date, selectedMeal, foodName ? { ...values, foodName } : values),
      });
    },
    onSuccess: async (saved) => {
      if (saved === 'cancelled') {
        saving.current = false;
        return;
      }
      await refreshDiaryViews(client, date);
      router.back();
    },
    onError: () => {
      saving.current = false;
      void refreshDiaryViews(client, date);
    },
  });
  const canSave = Boolean(valid && day && !save.isPending);
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{
        title: 'Quick Add',
        headerStyle: { backgroundColor: colors.surface },
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Add to diary" disabled={!canSave}
            style={styles.headerAction} onPress={() => {
              if (saving.current) return;
              saving.current = true;
              Keyboard.dismiss();
              save.mutate();
            }}>
            {save.isPending ? <ActivityIndicator color={colors.action} /> :
              <MaterialIcons name="check" size={25} color={canSave ? colors.action : '#9E9E9E'} />}
          </Pressable>
        ),
      }} />
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Select meal, ${mealLabels[selectedMeal]}`} accessibilityValue={{ text: otherDay }}
          style={[styles.row, styles.mealRow]} disabled={save.isPending}
          onPress={() => { Keyboard.dismiss(); setShowMeals(true); }}>
          <Text style={styles.label}>Meal</Text>
          <View><Text style={styles.selectedMeal}>{mealLabels[selectedMeal]}</Text><OtherDay date={date} /></View>
        </Pressable>
        <View style={styles.fields}>
          <QuickField label="Name" value={name} onChangeText={setName} text />
          <QuickField label="Calories" value={calories} onChangeText={setCalories} required />
          <QuickField label="Total Fat (g)" value={fat} onChangeText={setFat} />
          <QuickField label="Total Carbohydrates (g)" value={carbs} onChangeText={setCarbs} />
          <QuickField label="Protein (g)" value={protein} onChangeText={setProtein} />
          <QuickField label="Salt (g)" value={salt} onChangeText={setSalt} />
        </View>
        {Boolean(save.error || !day) && <View style={styles.feedback}>
          <Message error={save.error instanceof UnknownOutcomeError ? todayCopy[language].saveUnknown : save.error ?? (!day && 'Choose a day in your diary first.')} />
        </View>}
      </ScrollView>
      <Modal visible={showMeals} transparent animationType="slide" onRequestClose={() => setShowMeals(false)}>
        <View style={styles.overlay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close meal selector"
            style={StyleSheet.absoluteFill} onPress={() => setShowMeals(false)} />
          <SafeAreaView edges={['bottom']} style={styles.sheet} accessibilityViewIsModal>
            <View style={styles.handle} />
            <Text accessibilityRole="header" style={styles.sheetTitle}>Select Meal</Text>
            {meals.map((option) => {
              const selected = option === selectedMeal;
              const color = selected ? colors.action : colors.ink;
              return (
                <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected }}
                  style={styles.mealOption} onPress={() => { setSelectedMeal(option); setShowMeals(false); }}>
                  <MaterialIcons name={mealIcons[option]} size={24} color={color} />
                  <Text style={[styles.optionLabel, { color }]}>{mealLabels[option]}</Text>
                  {selected && <MaterialIcons name="check" size={20} color={colors.action} />}
                </Pressable>
              );
            })}
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

function QuickField({ label, value, onChangeText, required, text }: {
  label: string; value: string; onChangeText(value: string): void; required?: boolean; text?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} keyboardType={text ? 'default' : 'decimal-pad'}
        placeholder={required ? 'Enter calorie amount' : 'Optional'} placeholderTextColor="#757575"
        value={value} onChangeText={onChangeText} style={styles.input} />
    </View>
  );
}

const mealIcons = {
  breakfast: 'wb-sunny', lunch: 'light-mode', dinner: 'nights-stay', snack: 'local-cafe',
} as const;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAFAFA' },
  content: { paddingBottom: 28 },
  headerAction: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  row: { backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 16, gap: 12 },
  mealRow: { minHeight: 52, justifyContent: 'space-between' },
  label: { flex: 2, color: colors.ink, fontSize: 16, fontWeight: '500' },
  selectedMeal: { color: colors.action, fontSize: 16, fontWeight: '500' },
  fields: { marginTop: 8, gap: StyleSheet.hairlineWidth, backgroundColor: '#EEEEEE' },
  input: { flex: 3, minHeight: 48, textAlign: 'right', fontSize: 16, color: colors.ink },
  feedback: { padding: 16 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000052' },
  sheet: { paddingTop: 16, backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  handle: { width: 40, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: '#BDBDBD' },
  sheetTitle: { color: colors.ink, fontSize: 18, fontWeight: '600', textAlign: 'center', marginVertical: 20 },
  mealOption: { paddingHorizontal: 24, paddingVertical: 15, flexDirection: 'row', gap: 16, alignItems: 'center' },
  optionLabel: { flex: 1, fontWeight: '500', fontSize: 16 },
});
