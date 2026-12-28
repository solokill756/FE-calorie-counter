import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useId, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, Message } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { entryKey, hundredths, meals, refreshDiaryViews, type Meal } from '../../features/diary/api';
import { logNew } from '../../features/diary/log-new';
import { mealForTime } from '../../features/diary/meal-for-time';
import { OtherDay, useOtherDay } from '../../features/diary/other-day';
import { failureText, todayCopy } from '../../features/diary/today-copy';
import { createFoodApi } from '../../features/food/api';
import { foodCopy, withUnit } from '../../features/food/food-copy';
import { useLabelLanguage } from '../../features/labels/language';
import { nutrientNames } from '../../features/nutrition/nutrient-names';
import { sodiumMgFromSalt } from '../../features/nutrition/salt';
import { parseLocalDate } from '../../lib/local-date';

export default function QuickFood() {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  const copy = foodCopy[language];
  const names = nutrientNames[language];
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
  // The same entry in a form that is opened again is meant as another one.
  const form = useId();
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
      const at = parseLocalDate(date);
      const input = foodName ? { ...values, foodName } : values;
      return logNew({
        api, profile, language, day: date, meal: selectedMeal, what: ['quick', form, input],
        nutrients: values, matches: (entry) => entryKey(entry) === key,
        save: (requestId) => createFoodApi(api).quickAdd(date, selectedMeal, input, requestId, at),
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
        title: copy.quick.title,
        headerStyle: { backgroundColor: colors.surface },
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel={copy.portion.add} disabled={!canSave}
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
        <Pressable accessibilityRole="button" accessibilityLabel={copy.search.chosenMeal(t.meals[selectedMeal])} accessibilityValue={{ text: otherDay }}
          style={[styles.row, styles.mealRow]} disabled={save.isPending}
          onPress={() => { Keyboard.dismiss(); setShowMeals(true); }}>
          <Text style={styles.label}>{t.meal}</Text>
          <View><Text style={styles.selectedMeal}>{t.meals[selectedMeal]}</Text><OtherDay date={date} /></View>
        </Pressable>
        <View style={styles.fields}>
          <QuickField label={copy.quick.name} hint={copy.quick.optional} value={name} onChangeText={setName} text />
          <QuickField label={withUnit(language, names.calories, 'kcal')} hint={copy.quick.caloriesHint} value={calories} onChangeText={setCalories} />
          <QuickField label={withUnit(language, names.totalFatG, 'g')} hint={copy.quick.optional} value={fat} onChangeText={setFat} />
          <QuickField label={withUnit(language, names.totalCarbohydratesG, 'g')} hint={copy.quick.optional} value={carbs} onChangeText={setCarbs} />
          <QuickField label={withUnit(language, names.proteinG, 'g')} hint={copy.quick.optional} value={protein} onChangeText={setProtein} />
          <QuickField label={withUnit(language, names.sodiumMg, 'g')} hint={copy.quick.optional} value={salt} onChangeText={setSalt} />
        </View>
        {(save.isError || !day) && <View style={styles.feedback}>
          <Message error={save.isError ? failureText(language, save.error) : copy.search.badDay} />
        </View>}
      </ScrollView>
      <Modal visible={showMeals} transparent animationType="slide" onRequestClose={() => setShowMeals(false)}>
        <View style={styles.overlay}>
          <Pressable accessibilityRole="button" accessibilityLabel={t.close}
            style={StyleSheet.absoluteFill} onPress={() => setShowMeals(false)} />
          <SafeAreaView edges={['bottom']} style={styles.sheet} accessibilityViewIsModal>
            <View style={styles.handle} />
            <Text accessibilityRole="header" style={styles.sheetTitle}>{copy.search.chooseMeal}</Text>
            {meals.map((option) => {
              const selected = option === selectedMeal;
              const color = selected ? colors.action : colors.ink;
              return (
                <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected }}
                  style={styles.mealOption} onPress={() => { setSelectedMeal(option); setShowMeals(false); }}>
                  <MaterialIcons name={mealIcons[option]} size={24} color={color} />
                  <Text style={[styles.optionLabel, { color }]}>{t.meals[option]}</Text>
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

function QuickField({ label, hint, value, onChangeText, text }: {
  label: string; hint: string; value: string; onChangeText(value: string): void; text?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} keyboardType={text ? 'default' : 'decimal-pad'}
        placeholder={hint} placeholderTextColor="#757575"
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
