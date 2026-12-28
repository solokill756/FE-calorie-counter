import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useId, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { Action, Field, Message, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { entryKey, hundredths, meals, refreshDiaryViews, type Meal } from '../../features/diary/api';
import { logNew } from '../../features/diary/log-new';
import { mealForTime } from '../../features/diary/meal-for-time';
import { OtherDay } from '../../features/diary/other-day';
import { failureText, todayCopy } from '../../features/diary/today-copy';
import { createFoodApi } from '../../features/food/api';
import { foodCopy, withUnit } from '../../features/food/food-copy';
import { Columns, FormPage, MealPills } from '../../features/food/log-food-controls';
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
  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [salt, setSalt] = useState('');
  const parse = (value: string) => Number(value.trim().replace(',', '.'));
  const valid = parse(calories) > 0 && [calories, protein, carbs, fat, salt].map(parse).every((value) => Number.isFinite(value) && value >= 0);
  const day = parseLocalDate(date);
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
  function submit() {
    if (saving.current) return;
    saving.current = true;
    Keyboard.dismiss();
    save.mutate();
  }
  const optional = (label: string, value: string, change: (value: string) => void) => <Field label={label}
    accessibilityHint={copy.quick.optional} keyboardType="decimal-pad" value={value} onChangeText={change} />;
  return <FormPage footer={<>
    <Message error={save.isError ? failureText(language, save.error) : !day && copy.search.badDay} />
    <Action title={save.isPending ? t.saving : copy.portion.add} disabled={!canSave} onPress={submit} />
  </>}>
    <Stack.Screen options={{ title: copy.quick.title }} />
    <OtherDay date={date} />
    <MealPills meal={selectedMeal} change={setSelectedMeal} disabled={save.isPending} />
    <Field label={withUnit(language, names.calories, 'kcal')} hint={copy.quick.caloriesHint} keyboardType="decimal-pad"
      value={calories} onChangeText={setCalories} />
    <Field label={copy.quick.name} hint={copy.quick.optional} value={name} onChangeText={setName} />
    <SectionTitle>{copy.quick.ifKnown}</SectionTitle>
    <Columns>
      {optional(withUnit(language, names.sodiumMg, 'g'), salt, setSalt)}
      {optional(withUnit(language, names.proteinG, 'g'), protein, setProtein)}
      {optional(withUnit(language, names.totalFatG, 'g'), fat, setFat)}
      {optional(withUnit(language, names.totalCarbohydratesG, 'g'), carbs, setCarbs)}
    </Columns>
  </FormPage>;
}
