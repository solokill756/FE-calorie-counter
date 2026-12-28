import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Body, Card, colors, Field, type MaterialIconName, Message, Screen, SectionTitle } from '../components/ui';
import {
  activityOptions, adultAge, allergyOptions, conditions, createOnboardingApi, genderOptions, mainGoals, type OnboardingData,
} from '../features/account/onboarding';
import { languageNames, onboardingCopy } from '../features/account/onboarding-copy';
import { allergyValuesOf, conditionsWithoutLimit, optionLabel, profileOptionsCopy } from '../features/account/profile-options-copy';
import { useSession } from '../features/account/session';
import { type LabelLanguage, useLabelLanguage } from '../features/labels/language';
import type { GoalType } from '../features/profile/api';

const languages: readonly LabelLanguage[] = ['vi', 'ja', 'en'];

const parse = (value: string) => /^\d+([.,]\d+)?$/.test(value.trim()) ? Number(value.trim().replace(',', '.')) : NaN;
const format = (value: number | null | undefined, language: LabelLanguage) =>
  value ? String(value).replace('.', language === 'vi' ? ',' : '.') : '';
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const unique = (values: string[]) => values.filter((value, index) => values.findIndex((other) => same(value, other)) === index);
// An empty stored list may mean "never asked", so it is not taken as "none".
const answered = (values: string[] | undefined, stored: (value: string) => string | string[]) =>
  values?.length ? unique(values.flatMap(stored)) : null;
const validKg = (value: string) => parse(value) >= 20 && parse(value) <= 400;
/** The offered options, then the chosen values that are not among them. */
const choices = (options: readonly string[], selected: string[] | null) =>
  unique([...options, ...(selected ?? [])]);
const toggle = (selected: string[] | null, value: string) => {
  const values = selected ?? [];
  const next = values.some((item) => same(item, value))
    ? values.filter((item) => !same(item, value)) : [...values, value];
  return next.length ? next : null;
};

export default function Onboarding() {
  const { api, profile } = useSession();
  const { language } = useLabelLanguage();
  const copy = onboardingCopy[language];
  const draft = useQuery({
    queryKey: ['onboarding', profile?.id],
    queryFn: () => createOnboardingApi(api).draft(),
  });
  if (draft.data) return <OnboardingForm draft={draft.data.draftData} />;
  return (
    <Screen title={copy.setup}>
      {draft.error ? <>
        <Message error={copy.loadError} />
        <Action title={copy.retry} onPress={() => void draft.refetch()} />
      </> : <ActivityIndicator accessibilityLabel={copy.loading} color={colors.action} />}
    </Screen>
  );
}

function OnboardingForm({ draft }: { draft?: Partial<OnboardingData> }) {
  const { api, profile, restore, signOut, error: sessionError } = useSession();
  const { language, setLanguage } = useLabelLanguage();
  const copy = onboardingCopy[language];
  const options = profileOptionsCopy[language];
  const [stepIndex, setStepIndex] = useState(0);
  const [name, setName] = useState(draft?.displayName ?? profile?.displayName ?? '');
  const [chosenGoal, setGoal] = useState<GoalType>(mainGoals.find((goal) => goal === draft?.goalType) ?? 'maintenance');
  const [gender, setGender] = useState<string>(genderOptions.find((value) => value === draft?.gender) ?? '');
  // Numbers stay undefined until typed, so that a saved one follows the language.
  const [ageText, setAge] = useState<string>();
  const [heightText, setHeight] = useState<string>();
  const [weightText, setWeight] = useState<string>();
  const [goalWeightText, setGoalWeight] = useState<string>();
  // Not taken from the draft: the question used to leave workouts out, so it is asked again.
  const [activityLevel, setActivityLevel] = useState('');
  const [ageFocused, setAgeFocused] = useState(false);
  const steppedAt = useRef(0);
  const storedGoalWeight = useRef(Boolean(draft?.goalWeightKg));
  // null: not answered yet. []: the person said "none".
  const [allergies, setAllergies] = useState(() => answered(draft?.barriers, allergyValuesOf));
  const [otherAllergy, setOtherAllergy] = useState('');
  const [selectedConditions, setConditions] = useState(
    () => answered(draft?.conditionTypes, (value) => conditions.find(([key]) => same(key, value))?.[0] ?? value));

  const age = ageText ?? format(draft?.age, language);
  const height = heightText ?? format(draft?.heightCm, language);
  const weight = weightText ?? format(draft?.currentWeightKg, language);
  const goalWeight = goalWeightText ?? format(draft?.goalWeightKg, language);
  const validAge = /^\d+$/.test(age.trim()) && parse(age) >= 1 && parse(age) <= 130;
  const validHeight = parse(height) >= 1 && parse(height) <= 300;
  const validWeight = validKg(weight);
  const validGoalWeight = !goalWeight.trim() || validKg(goalWeight);
  const invalidNumber = (age.trim() && !validAge) || (height.trim() && !validHeight) ||
    (weight.trim() && !validWeight) || !validGoalWeight;
  const minor = validAge && parse(age) < adultAge;
  const losingAsMinor = minor && chosenGoal === 'weight_loss';
  const goalType: GoalType = losingAsMinor ? 'maintenance' : chosenGoal;
  const lowGoalAsMinor = minor && validWeight && parse(goalWeight) < parse(weight);
  // Only the sentences wait for the age to be finished ("3" on the way to "35"), what is allowed does not.
  const typingAge = stepIndex === 1 && ageFocused && age.trim().length < 2;

  const typed = otherAllergy.split(/[,、，・･]/).map((value) => value.trim()).filter(Boolean);
  const barriers = typed.length
    ? unique([...(allergies ?? []), ...typed.flatMap(allergyValuesOf)]) : allergies;

  const data: OnboardingData = {
    displayName: name.trim(), gender, age: parse(age), heightCm: parse(height), currentWeightKg: parse(weight),
    goalWeightKg: goalWeight.trim() ? parse(goalWeight) : undefined,
    goalType, activityLevel, conditionTypes: selectedConditions ?? [], barriers: barriers ?? [],
  };
  const bodyReady = Boolean(gender && validAge && validHeight && validWeight && validGoalWeight && !lowGoalAsMinor);
  const healthReady = barriers !== null && selectedConditions !== null;
  const valid = Boolean(data.displayName && bodyReady && activityLevel && healthReady);

  const service = createOnboardingApi(api);
  const isReview = stepIndex === 4;
  const preview = useQuery({
    queryKey: ['onboarding-preview', profile?.id, data.gender, data.age, data.heightCm, data.currentWeightKg,
      data.goalWeightKg, data.activityLevel, data.goalType, data.conditionTypes],
    queryFn: () => service.preview(data),
    enabled: isReview && valid,
  });
  const save = useMutation({
    mutationFn: () => {
      const clearGoalWeight = !data.goalWeightKg && storedGoalWeight.current;
      if (data.goalWeightKg) storedGoalWeight.current = true;
      return service.save(data, clearGoalWeight);
    },
    onSuccess: restore,
  });
  const estimatedCalories = preview.data?.nutritionPlan?.targetCalories ?? preview.data?.targetCalories;
  const busy = save.isPending;
  const minorNotice = losingAsMinor && !typingAge && <Text accessibilityRole="alert" style={styles.note}>{copy.minor}</Text>;

  const steps: (typeof copy.steps.goal & { icon: MaterialIconName; content: ReactNode; ready: boolean })[] = [
    {
      ...copy.steps.goal, icon: 'flag', ready: Boolean(data.displayName),
      content: <>
        <SectionTitle>{copy.language}</SectionTitle>
        <View style={styles.row}>
          {languages.map((value) => (
            <View key={value} style={styles.rowOption}>
              <Choice label={languageNames[value]} selected={language === value} onPress={() => setLanguage(value)} />
            </View>
          ))}
        </View>
        <Field label={copy.name} value={name} onChangeText={setName} maxLength={120}
          autoComplete="given-name" autoCapitalize="words" />
        <SectionTitle>{copy.goal}</SectionTitle>
        {mainGoals.filter((goal) => !(minor && goal === 'weight_loss')).map((goal) => (
          <Choice key={goal} label={options.goals[goal]} selected={goalType === goal} onPress={() => setGoal(goal)} />
        ))}
        {minorNotice}
      </>,
    },
    {
      ...copy.steps.body, icon: 'straighten', ready: bodyReady,
      content: <>
        <Body>{copy.sex}</Body>
        <View style={styles.row}>
          {genderOptions.map((value) => (
            <View key={value} style={styles.rowOption}>
              <Choice label={options.sex[value]} selected={gender === value} onPress={() => setGender(value)} />
            </View>
          ))}
        </View>
        <Field label={copy.age} value={age} onChangeText={setAge} keyboardType="number-pad"
          onFocus={() => setAgeFocused(true)} onBlur={() => setAgeFocused(false)} />
        <Field label={copy.height} value={height} onChangeText={setHeight} keyboardType="decimal-pad" />
        <Field label={copy.weight} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
        <Field label={copy.goalWeight} value={goalWeight} onChangeText={setGoalWeight} keyboardType="decimal-pad" />
        {lowGoalAsMinor && !typingAge && <Message error={copy.minorGoalWeight} />}
        {Boolean(invalidNumber) && <Message error={copy.invalidNumber} />}
        {minorNotice}
      </>,
    },
    {
      ...copy.steps.activity, icon: 'directions-run', ready: Boolean(activityLevel),
      content: activityOptions.map(([value]) => (
        <Choice key={value} label={options.activity[value]} selected={activityLevel === value}
          onPress={() => setActivityLevel(value)} />
      )),
    },
    {
      ...copy.steps.health, icon: 'medical-services', ready: healthReady,
      content: <>
        <SectionTitle>{copy.allergies}</SectionTitle>
        <Choice label={copy.none} accessibilityLabel={copy.noAllergies} selected={barriers?.length === 0}
          onPress={() => { setAllergies([]); setOtherAllergy(''); }} />
        {choices(allergyOptions, allergies).map((value) => (
          <Choice key={value} label={optionLabel(options.allergies, value)} multiple
            selected={barriers?.some((item) => same(item, value)) ?? false}
            onPress={() => { setAllergies(toggle(barriers, value)); setOtherAllergy(''); }} />
        ))}
        <Field label={copy.otherAllergy} value={otherAllergy} onChangeText={setOtherAllergy} />
        <SectionTitle>{copy.conditions}</SectionTitle>
        <Choice label={copy.none} accessibilityLabel={copy.noConditions} selected={selectedConditions?.length === 0}
          onPress={() => setConditions([])} />
        {choices(conditions.map(([value]) => value), selectedConditions).map((value) => (
          <Choice key={value} label={optionLabel(options.conditions, value)} multiple
            selected={selectedConditions?.includes(value) ?? false}
            onPress={() => setConditions(toggle(selectedConditions, value))} />
        ))}
        {selectedConditions?.some((value) => conditionsWithoutLimit.includes(value)) &&
          <Text accessibilityRole="alert" style={styles.note}>{options.noConditionLimit}</Text>}
      </>,
    },
    {
      ...copy.steps.result, icon: 'celebration', ready: valid,
      content: <>
        {minorNotice}
        <Card>
          <Text style={styles.planLabel}>{options.goals[goalType]}</Text>
          <Text style={styles.planLabel}>{copy.dailyCalories}</Text>
          <Text style={styles.planValue}>
            {preview.isFetching ? copy.calculating : estimatedCalories != null ? `${estimatedCalories} kcal` : '—'}
          </Text>
        </Card>
        {preview.error && !preview.isFetching && <>
          <Message error={copy.calculateError} />
          <Action title={copy.retry} variant="outline" onPress={() => void preview.refetch()} />
        </>}
        {save.error && <Message error={copy.saveError} />}
        {save.isSuccess && sessionError && <Message error={copy.reloadError} />}
      </>,
    },
  ];
  const step = steps[stepIndex];

  // The second tap of a double tap lands on the next step's button.
  const justStepped = () => Date.now() - steppedAt.current < 500;

  function goTo(index: number) {
    if (justStepped()) return;
    steppedAt.current = Date.now();
    Keyboard.dismiss();
    setAgeFocused(false);
    setStepIndex(index);
  }

  function goBack() {
    save.reset();
    goTo(Math.max(0, stepIndex - 1));
  }

  function confirmSignOut() {
    Alert.alert(copy.logOutTitle, copy.logOutMessage, [
      { text: copy.cancel, style: 'cancel' },
      { text: copy.logOut, style: 'destructive', onPress: () => void signOut().catch(() => undefined) },
    ]);
  }

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.safe}>
      <Stack.Screen options={{
        title: step.title,
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { fontSize: 18, fontWeight: '600' },
        headerBackVisible: false,
        headerLeft: stepIndex > 0 ? () => (
          <Pressable accessibilityRole="button" accessibilityLabel={copy.previousStep} disabled={busy}
            style={styles.headerButton} onPress={goBack}>
            <MaterialIcons name="arrow-back" size={24} color={colors.ink} />
          </Pressable>
        ) : undefined,
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel={copy.signOut} disabled={busy}
            style={styles.headerButton} onPress={confirmSignOut}>
            <MaterialIcons name="logout" size={24} color={colors.error} />
          </Pressable>
        ),
      }} />
      <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel={copy.progress}
        accessibilityValue={{ min: 0, max: steps.length, now: stepIndex + 1 }}>
        <View style={[styles.progressFill, { width: `${(stepIndex + 1) / steps.length * 100}%` }]} />
      </View>
      <Screen key={stepIndex} white padded>
        <View style={styles.intro}>
          <View style={styles.icon}><MaterialIcons name={step.icon} size={25} color={colors.surface} /></View>
          <Text accessibilityRole="header" style={styles.heading}>{step.heading}</Text>
          {step.description && <Text style={styles.description}>{step.description}</Text>}
        </View>
        <View style={styles.fields}>{step.content}</View>
      </Screen>
      <View style={styles.footer}>
        <View style={styles.footerRow}>
          {stepIndex > 0 && <Pressable accessibilityRole="button" accessibilityLabel={copy.back}
            disabled={busy} style={[styles.footerBack, busy && styles.pressed]} onPress={goBack}>
            <MaterialIcons name="arrow-back" size={24} color={colors.ink} />
          </Pressable>}
          <View style={styles.primaryButton}>
            {isReview ? <Action title={save.isPending ? copy.saving : copy.save}
              disabled={!valid || busy || preview.isFetching}
              onPress={() => { if (!justStepped()) save.mutate(); }} />
              : <Action title={copy.next} disabled={!step.ready} onPress={() => goTo(stepIndex + 1)} />}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

function Choice({ label, accessibilityLabel, selected, multiple = false, onPress }: {
  label: string;
  accessibilityLabel?: string;
  selected: boolean;
  multiple?: boolean;
  onPress(): void;
}) {
  return (
    <Pressable accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityState={{ checked: selected }}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress} style={({ pressed }) => [styles.choice, selected && styles.selected, pressed && styles.pressed]}>
      <Text style={[styles.choiceText, selected && styles.selectedText]}>{label}</Text>
      <MaterialIcons name={selected ? 'check-circle' : multiple ? 'check-box-outline-blank' : 'radio-button-unchecked'}
        color={selected ? colors.action : colors.line} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  headerButton: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  progress: { height: 4, marginHorizontal: 24, marginVertical: 12, backgroundColor: colors.track,
    borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#4CAF50' },
  intro: { gap: 8 },
  icon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.action,
    alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  heading: { fontSize: 26, lineHeight: 32, fontWeight: '700', color: colors.ink },
  description: { fontSize: 15, lineHeight: 21, color: colors.muted },
  fields: { gap: 10, marginTop: 8 },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  rowOption: { flex: 1, minWidth: 110 },
  note: { fontSize: 15, lineHeight: 21, color: colors.ink },
  choice: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16,
    paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  selected: { borderColor: colors.action, backgroundColor: colors.background },
  pressed: { opacity: 0.72 },
  choiceText: { flex: 1, fontSize: 16, fontWeight: '500', color: colors.ink },
  selectedText: { fontWeight: '600', color: colors.action },
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16, gap: 12,
    backgroundColor: colors.surface, borderTopColor: colors.track, borderTopWidth: StyleSheet.hairlineWidth },
  footerRow: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  footerBack: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.track },
  primaryButton: { flex: 1, borderRadius: 24, overflow: 'hidden' },
  planLabel: { color: colors.muted, fontSize: 15, textAlign: 'center' },
  planValue: { color: colors.action, fontSize: 36, fontWeight: '700', textAlign: 'center' },
});
