import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ring } from '../components/figures';
import { Action, Body, Card, colors, Field, Message, PickRow, Screen, SectionTitle, Text } from '../components/ui';
import {
  choices, formatNumber as format, parseNumber as parse, same, splitTyped, toggled, unique, validAge, validHeight, validKg,
} from '../features/account/form-values';
import {
  activityLevels, adultAge, allergyOptions, conditions, createOnboardingApi, genderOptions, mainGoals, underweight, type OnboardingData,
} from '../features/account/onboarding';
import { onboardingCopy } from '../features/account/onboarding-copy';
import { allergyValuesOf, conditionsWithoutLimit, optionLabel, profileOptionsCopy } from '../features/account/profile-options-copy';
import { useSession } from '../features/account/session';
import { shortNumber, showNumber, spoken } from '../features/diary/today-copy';
import { useLabelLanguage } from '../features/labels/language';
import type { GoalType } from '../features/profile/api';
import { Choice, Choices, Heading, Hint, LanguagePills, Pills } from '../features/profile/parts';
import { profileCopy, refusalText } from '../features/profile/profile-copy';

// An empty stored list may mean "never asked", so it is not taken as "none".
const answered = (values: string[] | undefined, stored: (value: string) => string | string[]) =>
  values?.length ? unique(values.flatMap(stored)) : null;
const toggle = (selected: string[] | null, value: string) => {
  const next = toggled(selected ?? [], value);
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
  const { language } = useLabelLanguage();
  const copy = onboardingCopy[language];
  const options = profileOptionsCopy[language];
  const { fontScale } = useWindowDimensions();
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
    () => answered(draft?.conditionTypes, (value) => conditions.find((key) => same(key, value)) ?? value));

  const age = ageText ?? format(draft?.age, language);
  const height = heightText ?? format(draft?.heightCm, language);
  const weight = weightText ?? format(draft?.currentWeightKg, language);
  const goalWeight = goalWeightText ?? format(draft?.goalWeightKg, language);
  const ageOk = validAge(age);
  const heightOk = validHeight(height);
  const weightOk = validKg(weight);
  const goalWeightOk = !goalWeight.trim() || validKg(goalWeight);
  const invalidNumber = (age.trim() && !ageOk) || (height.trim() && !heightOk) ||
    (weight.trim() && !weightOk) || !goalWeightOk;
  const minor = ageOk && parse(age) < adultAge;
  const thin = !minor && heightOk && weightOk && underweight(parse(weight), parse(height));
  const noLoss = minor || thin;
  const losing = noLoss && chosenGoal === 'weight_loss';
  const goalType: GoalType = losing ? 'maintenance' : chosenGoal;
  const lowGoalWeight = noLoss && weightOk && parse(goalWeight) < parse(weight);
  // Only the sentences wait for the age to be finished ("3" on the way to "35"), what is allowed does not.
  const typingAge = stepIndex === 1 && ageFocused && age.trim().length < 2;

  const typed = splitTyped(otherAllergy);
  const barriers = typed.length
    ? unique([...(allergies ?? []), ...typed.flatMap(allergyValuesOf)]) : allergies;

  const data: OnboardingData = {
    displayName: name.trim(), gender, age: parse(age), heightCm: parse(height), currentWeightKg: parse(weight),
    goalWeightKg: goalWeight.trim() ? parse(goalWeight) : undefined,
    goalType, activityLevel, conditionTypes: selectedConditions ?? [], barriers: barriers ?? [],
  };
  const bodyReady = Boolean(gender && ageOk && heightOk && weightOk && goalWeightOk && !lowGoalWeight);
  const healthReady = barriers !== null && selectedConditions !== null;
  const valid = Boolean(data.displayName && bodyReady && activityLevel && healthReady);
  const noLevels = selectedConditions?.some((value) => conditionsWithoutLimit.includes(value)) ?? false;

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
  const calories = showNumber(language, estimatedCalories ?? undefined);
  const plan = { ...preview.data, ...preview.data?.nutritionPlan };
  // The server gives no limit for salt before the profile is saved, and with some conditions no level for protein.
  const macros = ([
    { name: 'protein', grams: noLevels ? null : plan.proteinG, color: colors.protein },
    { name: 'fat', grams: plan.fatG, color: colors.fat },
    { name: 'carbs', grams: plan.carbsG, color: colors.carbs },
  ] as const).flatMap(({ grams, ...macro }) => (grams ? [{ ...macro, grams }] : []));
  const busy = save.isPending;
  const notice = minor ? losing && !typingAge && copy.minor : thin && (losing || lowGoalWeight) && copy.underweight;
  const goalText = <Text style={styles.resultText}>{copy.forGoal(options.goals[goalType])}</Text>;
  // Two fields share a row until the text of the phone is large.
  const half = [styles.half, { flexBasis: 130 * fontScale }];
  const noLossNotice = notice && <Text accessibilityRole="alert" style={styles.note}>{notice}</Text>;

  const steps: (typeof copy.steps.goal & { content: ReactNode; ready: boolean })[] = [
    {
      ...copy.steps.goal, ready: Boolean(data.displayName),
      content: <>
        <SectionTitle>{copy.language}</SectionTitle>
        <LanguagePills />
        <Field label={copy.name} value={name} onChangeText={setName} maxLength={120}
          autoComplete="given-name" autoCapitalize="words" />
        <SectionTitle>{copy.goal}</SectionTitle>
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.goal} style={styles.answers}>
          {mainGoals.filter((goal) => !(noLoss && goal === 'weight_loss')).map((goal) => (
            <PickRow key={goal} label={options.goals[goal]} selected={goalType === goal} onPress={() => setGoal(goal)} />
          ))}
        </View>
        {thin ? <Text accessibilityRole="alert" style={styles.note}>{copy.underweight}</Text> : noLossNotice}
      </>,
    },
    {
      ...copy.steps.body, ready: bodyReady,
      content: <>
        <Body>{copy.sex}</Body>
        <Pills label={copy.sex} options={options.sex} value={gender} onChange={setGender} />
        <View style={styles.pair}>
          <View style={half}><Field label={copy.age} value={age} onChangeText={setAge} keyboardType="number-pad"
            onFocus={() => setAgeFocused(true)} onBlur={() => setAgeFocused(false)} /></View>
          <View style={half}><Field label={copy.height} value={height} onChangeText={setHeight} keyboardType="decimal-pad" /></View>
        </View>
        <View style={styles.pair}>
          <View style={half}><Field label={copy.weight} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" /></View>
          <View style={half}><Field label={copy.goalWeight} hint={copy.optional} value={goalWeight} onChangeText={setGoalWeight}
            keyboardType="decimal-pad" /></View>
        </View>
        {lowGoalWeight && !typingAge && <Message error={minor ? copy.minorGoalWeight : copy.changeGoalWeight} />}
        {Boolean(invalidNumber) && <Message error={copy.invalidNumber} />}
        {noLossNotice}
      </>,
    },
    {
      ...copy.steps.activity, ready: Boolean(activityLevel),
      content: <View accessibilityRole="radiogroup" accessibilityLabel={copy.steps.activity.heading} style={styles.answers}>
        {activityLevels.map((value) => (
          <PickRow key={value} label={options.activity[value]} selected={activityLevel === value}
            onPress={() => setActivityLevel(value)} />
        ))}
      </View>,
    },
    {
      ...copy.steps.health, ready: healthReady,
      content: <>
        <SectionTitle>{copy.allergies}</SectionTitle>
        <Hint>{copy.allergyNote}</Hint>
        <Choices>
          <Choice label={copy.none} accessibilityLabel={copy.noAllergies} selected={barriers?.length === 0}
            onPress={() => { setAllergies([]); setOtherAllergy(''); }} />
          {choices(allergyOptions, allergies).map((value) => (
            <Choice key={value} label={optionLabel(options.allergies, value)} multiple
              selected={barriers?.some((item) => same(item, value)) ?? false}
              onPress={() => { setAllergies(toggle(barriers, value)); setOtherAllergy(''); }} />
          ))}
        </Choices>
        <Field label={copy.otherAllergy} hint={copy.otherAllergyHint} value={otherAllergy} onChangeText={setOtherAllergy} />
        <SectionTitle>{copy.conditions}</SectionTitle>
        <Choices>
          <Choice label={copy.none} accessibilityLabel={copy.noConditions} selected={selectedConditions?.length === 0}
            onPress={() => setConditions([])} />
          {choices(conditions, selectedConditions).map((value) => (
            <Choice key={value} label={optionLabel(options.conditions, value)} multiple
              selected={selectedConditions?.includes(value) ?? false}
              onPress={() => setConditions(toggle(selectedConditions, value))} />
          ))}
        </Choices>
        {noLevels && <Text accessibilityRole="alert" style={styles.note}>{options.noConditionLimit}</Text>}
      </>,
    },
    {
      ...copy.steps.result, ready: valid,
      content: <>
        {noLossNotice}
        <View accessible accessibilityLabel={`${copy.dailyCalories}: ${preview.isFetching ? copy.calculating
          : spoken(language, `${calories} ${copy.forGoal(options.goals[goalType])}`)}`} style={styles.result}>
          <Text style={styles.resultText}>{copy.dailyCalories}</Text>
          <Ring value={preview.isFetching ? undefined : estimatedCalories} max={estimatedCalories} color={colors.action} size={210}>
            {preview.isFetching ? <Text style={styles.resultText}>{copy.calculating}</Text> : <>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.calories}>{calories}</Text>
              {fontScale <= 1.3 && goalText}
            </>}
          </Ring>
          {(preview.isFetching || fontScale > 1.3) && goalText}
        </View>
        {!preview.isFetching && macros.length > 0 && <Card>
          {macros.map(({ name, grams, color }) => <View key={name} accessible style={styles.macro}>
            <View style={[styles.dot, { backgroundColor: color }]} />
            <Text style={styles.macroName}>{profileCopy[language].goal[name]}</Text>
            <Text style={styles.macroGrams}>{`${shortNumber(language, grams)} g`}</Text>
          </View>)}
        </Card>}
        {preview.error && !preview.isFetching && <>
          <Message error={copy.calculateError} />
          <Action title={copy.retry} variant="soft" onPress={() => void preview.refetch()} />
        </>}
        {save.error && <Message error={refusalText(language, save.error) ?? copy.saveError} />}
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
        title: copy.step(stepIndex + 1, steps.length),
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
        {steps.map((_, index) => <View key={index} style={[styles.progressPart, index <= stepIndex && styles.progressDone]} />)}
      </View>
      <Screen key={stepIndex}>
        <Heading title={step.heading} note={step.description} />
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

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  headerButton: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  progress: { flexDirection: 'row', gap: 6, marginHorizontal: 24, marginTop: 4, marginBottom: 8 },
  progressPart: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.track },
  progressDone: { backgroundColor: colors.action },
  fields: { gap: 12 },
  answers: { gap: 10 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  half: { flexGrow: 1, flexShrink: 1, maxWidth: '100%' },
  note: { fontSize: 15, lineHeight: 21 },
  result: { alignItems: 'center', gap: 10, paddingBottom: 8 },
  resultText: { fontSize: 15, lineHeight: 20, textAlign: 'center', color: colors.muted },
  calories: { fontSize: 48, lineHeight: 57, fontWeight: '600', letterSpacing: -1 },
  macro: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 38 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  macroName: { flex: 1, fontSize: 16, lineHeight: 22 },
  macroGrams: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },
  footerRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  footerBack: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.control },
  pressed: { opacity: 0.65 },
  primaryButton: { flex: 1 },
});
