import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Body, Card, colors, Field, Loading, type MaterialIconName, Message, Screen } from '../components/ui';
import { activityOptions, conditions, createOnboardingApi, genderOptions, type OnboardingData } from '../features/account/onboarding';
import { useSession } from '../features/account/session';
import { goalOptions, type GoalType } from '../features/profile/api';

const allergyOptions = ['Peanuts', 'Tree nuts', 'Milk or lactose', 'Eggs', 'Fish', 'Shellfish', 'Soy', 'Wheat or gluten', 'Sesame'];
const mealOptions = ['never', 'rarely', 'occasionally', 'frequently', 'always'];
const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const isPositive = (value: number) => Number.isFinite(value) && value > 0;

export default function Onboarding() {
  const { api, profile } = useSession();
  const draft = useQuery({
    queryKey: ['onboarding', profile?.id],
    queryFn: () => createOnboardingApi(api).draft(),
  });
  if (draft.isPending) return <Screen title="Set up your profile"><Loading /></Screen>;
  if (draft.error) {
    return <Screen title="Set up your profile"><Message error={draft.error} retry={() => void draft.refetch()} /></Screen>;
  }
  return <OnboardingForm draft={draft.data?.draftData} />;
}

function OnboardingForm({ draft }: { draft?: Partial<OnboardingData> }) {
  const { api, profile, restore, signOut } = useSession();
  const [stepIndex, setStepIndex] = useState(0);
  const [name, setName] = useState(draft?.displayName ?? profile?.displayName ?? '');
  const [gender, setGender] = useState(draft?.gender ?? '');
  const [age, setAge] = useState(draft?.age ? String(draft.age) : '');
  const [height, setHeight] = useState(draft?.heightCm ? String(draft.heightCm) : '');
  const [weight, setWeight] = useState(draft?.currentWeightKg ? String(draft.currentWeightKg) : '');
  const [goalWeight, setGoalWeight] = useState(draft?.goalWeightKg ? String(draft.goalWeightKg) : '');
  const [activityLevel, setActivityLevel] = useState(draft?.activityLevel ?? '');
  const [goalType, setGoal] = useState<GoalType>(draft?.goalType ?? 'maintenance');
  const [selectedConditions, setConditions] = useState<string[]>(draft?.conditionTypes ?? []);
  const [mealFrequency, setFrequency] = useState(draft?.mealFrequency ?? '');
  const [allergies, setAllergies] = useState(draft?.barriers?.join(', ') ?? '');
  const parse = (value: string) => Number(value.trim().replace(',', '.'));
  const data: OnboardingData = {
    displayName: name.trim(), gender, age: parse(age), heightCm: parse(height), currentWeightKg: parse(weight),
    goalWeightKg: goalWeight.trim() ? parse(goalWeight) : undefined,
    goalType, activityLevel, conditionTypes: selectedConditions, mealFrequency: mealFrequency || undefined,
    barriers: [...new Set(allergies.split(',').map((value) => value.trim()).filter(Boolean))],
  };
  const valid = Boolean(data.displayName && data.gender && data.activityLevel &&
    [data.age, data.heightCm, data.currentWeightKg, data.goalWeightKg ?? 1].every(isPositive));
  const service = createOnboardingApi(api);
  const preview = useMutation({ mutationFn: () => service.preview(data) });
  const save = useMutation({ mutationFn: () => service.save(data), onSuccess: restore });
  const estimatedCalories = preview.data?.nutritionPlan?.targetCalories ?? preview.data?.targetCalories;

  const busy = save.isPending || preview.isPending;
  const steps: {
    title: string;
    icon: MaterialIconName;
    heading: string;
    description?: string;
    content: ReactNode;
    ready?: boolean;
  }[] = [
    {
      title: 'Welcome', icon: 'person-outline', heading: 'First, what can we call you?',
      description: 'We’d like to get to know you better.', ready: Boolean(data.displayName),
      content: <Field label="Preferred first name" value={name} onChangeText={setName}
        autoComplete="given-name" autoCapitalize="words" />,
    },
    {
      title: 'Goals', icon: 'flag', heading: `Hey, ${data.displayName}. Let’s start with your goal.`,
      description: 'Choose one primary goal.',
      content: goalOptions.map(([value, label]) => (
        <Choice key={value} label={label} selected={goalType === value} onPress={() => setGoal(value)} />
      )),
    },
    {
      title: 'Goals', icon: 'no-food', heading: 'Do you have any food allergies or intolerances?',
      description: 'Select all that apply so we can tailor meal recommendations.',
      content: <>
        {allergyOptions.map((label) => {
          const selected = data.barriers?.some((value) => value.toLowerCase() === label.toLowerCase()) ?? false;
          return <Choice key={label} label={label} selected={selected} multiple onPress={() => {
            const values = data.barriers ?? [];
            setAllergies((selected ? values.filter((value) => value.toLowerCase() !== label.toLowerCase()) : [...values, label]).join(', '));
          }} />;
        })}
        <Field label="Food allergies (comma-separated)" value={allergies} onChangeText={setAllergies} />
      </>,
    },
    {
      title: 'Health', icon: 'medical-services', heading: 'Any medical conditions?',
      description: 'This helps us adjust your nutrition targets.',
      content: <>
        <Choice label="None — I have no conditions to report" selected={selectedConditions.length === 0}
          onPress={() => setConditions([])} />
        {conditions.map(([value, label]) => (
          <Choice key={value} label={label} selected={selectedConditions.includes(value)} multiple
            onPress={() => setConditions((current) => current.includes(value)
              ? current.filter((condition) => condition !== value) : [...current, value])} />
        ))}
      </>,
    },
    {
      title: 'Goals', icon: 'restaurant-menu', heading: 'How often do you plan your meals in advance?',
      description: 'Planning helps you stay on track with your goals.',
      content: mealOptions.map((value) => (
        <Choice key={value} label={capitalize(value)} selected={mealFrequency === value} onPress={() => setFrequency(value)} />
      )),
    },
    {
      title: 'Goals', icon: 'directions-run', heading: 'What is your baseline activity level?',
      description: 'Exclude workouts. Those are counted separately.', ready: Boolean(data.activityLevel),
      content: activityOptions.map(([value, label]) => (
        <Choice key={value} label={label} selected={activityLevel === value} onPress={() => setActivityLevel(value)} />
      )),
    },
    {
      title: 'You', icon: 'person-outline', heading: 'Tell us a little bit about yourself',
      description: 'This helps us calculate your personalized calorie needs.', ready: Boolean(gender && isPositive(data.age)),
      content: <>
        <Body>Sex for nutrition calculation</Body>
        <View style={styles.gender}>
          {genderOptions.map((value) => (
            <View key={value} style={styles.genderOption}>
              <Choice label={capitalize(value)} selected={gender === value} onPress={() => setGender(value)} />
            </View>
          ))}
        </View>
        <Field label="Age" value={age} onChangeText={setAge} keyboardType="number-pad" />
      </>,
    },
    {
      title: 'You', icon: 'straighten', heading: 'Just a few more questions',
      description: 'Your measurements help us calculate your daily calorie goal.', ready: valid,
      content: <>
        <Field label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" />
        <Field label="Current weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
        <Field label="Goal weight (kg)" value={goalWeight} onChangeText={setGoalWeight} keyboardType="decimal-pad" />
      </>,
    },
    {
      title: 'Your plan', icon: 'celebration', heading: `One step closer, ${data.displayName}!`,
      description: 'Review your estimated daily calorie goal and save your profile.',
      content: <>
        {estimatedCalories != null && <Card>
          <Text style={styles.planLabel}>Your daily net calorie goal is</Text>
          <Text style={styles.planValue}>{estimatedCalories} kcal</Text>
        </Card>}
        <Message error={preview.error ?? save.error} />
      </>,
    },
  ];
  const step = steps[stepIndex];
  const isReview = stepIndex === steps.length - 1;

  function goBack() {
    if (isReview) {
      preview.reset();
      save.reset();
    }
    Keyboard.dismiss();
    setStepIndex((index) => Math.max(0, index - 1));
  }

  function confirmSignOut() {
    Alert.alert('Log out?', 'You can sign back in to set up your profile.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => void signOut().catch(() => undefined) },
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
          <Pressable accessibilityRole="button" accessibilityLabel="Previous step" disabled={busy}
            style={styles.headerButton} onPress={goBack}>
            <MaterialIcons name="arrow-back" size={24} color={colors.ink} />
          </Pressable>
        ) : undefined,
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Sign out" disabled={busy}
            style={styles.headerButton} onPress={confirmSignOut}>
            <MaterialIcons name="logout" size={24} color={colors.error} />
          </Pressable>
        ),
      }} />
      <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel="Profile setup progress"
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
        {isReview && <Action title={preview.isPending ? 'Calculating…' : 'Preview nutrition goals'} variant="outline"
          disabled={!valid || busy} onPress={() => preview.mutate()} />}
        <View style={styles.footerRow}>
          {stepIndex > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Go back a step"
            disabled={busy} style={[styles.footerBack, busy && styles.pressed]} onPress={goBack}>
            <MaterialIcons name="arrow-back" size={24} color={colors.ink} />
          </Pressable>}
          <View style={styles.primaryButton}>
            {isReview ? <Action title={save.isPending ? 'Saving…' : 'Save profile'}
              disabled={!valid || busy} onPress={() => save.mutate()} />
              : <Action title="Next" disabled={step.ready === false} onPress={() => {
                Keyboard.dismiss();
                setStepIndex((index) => Math.min(index + 1, steps.length - 1));
              }} />}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

function Choice({ label, selected, multiple = false, onPress }: {
  label: string;
  selected: boolean;
  multiple?: boolean;
  onPress(): void;
}) {
  return (
    <Pressable accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityState={{ checked: selected }}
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
  gender: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  genderOption: { flex: 1, minWidth: 110 },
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
