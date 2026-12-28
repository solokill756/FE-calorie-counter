import { useState } from 'react';
import { Action, Body, Field, Message, SectionTitle } from '../../components/ui';
import type { UserProfile } from '../account/api';
import { formatNumber } from '../account/form-values';
import { adultAge, mainGoals, underweight } from '../account/onboarding';
import { onboardingCopy } from '../account/onboarding-copy';
import { optionLabel, profileOptionsCopy } from '../account/profile-options-copy';
import { shortNumber, showNumber } from '../diary/today-copy';
import { type LabelLanguage, useLabelLanguage } from '../labels/language';
import { nutrientKey, ownLevels } from '../nutrition/own-levels';
import { saltG } from '../nutrition/salt';
import type { GoalType } from './api';
import { Choice, Choices, CloseForm, InfoRow, Note, SaveRow, Section } from './parts';
import { profileCopy } from './profile-copy';
import { type SectionProps, useReportPending } from './unsaved';
import { useProfileSave } from './use-profile-save';
import { useTyping } from './use-typing';

type Edits = { goal?: GoalType; custom?: boolean; calories?: string };
type Limit = NonNullable<UserProfile['nutritionalThresholds']>[number];

/** Whole calories from 1200 to 4000, also when typed as 1.800 or 1,800. */
function parseCalories(text: string) {
  const value = /^\d[.,]?\d{3}$/.test(text.trim()) ? Number(text.trim().replace(/[.,]/, '')) : NaN;
  return value >= 1200 && value <= 4000 ? value : NaN;
}

export function GoalSection({ profile, report, startOpen = false }: SectionProps) {
  const { language } = useLabelLanguage();
  const copy = profileCopy[language].goal;
  const options = profileOptionsCopy[language];
  const [open, setOpen] = useState(startOpen);
  const [edits, setEdits] = useState<Edits>({});
  const { typing, watch, stopTyping } = useTyping<'calories'>();
  const save = useProfileSave<{ goal: GoalType; calories?: number }>(
    (service, { goal, calories }) => service.updateGoal(goal, calories), () => setEdits({}));

  const targets = profile.nutritionTargets;
  // A goal of an earlier version stays as a fifth choice until another one is saved.
  const savedGoal = profile.goalType as GoalType | undefined;
  const goal = edits.goal ?? savedGoal;
  const minor = Boolean(profile.age) && Number(profile.age) < adultAge;
  const savedCustom = targets?.customCalories === true;
  // Under 18 only the app works out the calories: own ones that are stored are replaced by any save.
  const custom = !minor && (edits.custom ?? savedCustom);
  const caloriesText = edits.calories ?? formatNumber(targets?.targetCalories, language);
  const calories = parseCalories(caloriesText);

  const { heightCm, currentWeightKg } = profile;
  const thin = !minor && Boolean(heightCm && currentWeightKg) && underweight(Number(currentWeightKg), Number(heightCm));
  const noLoss = minor || thin;
  const losing = noLoss && goal === 'weight_loss';
  const goals = [...mainGoals, ...(savedGoal && !mainGoals.some((value) => value === savedGoal) ? [savedGoal] : [])]
    .filter((value) => !(noLoss && value === 'weight_loss'));

  // Calories set by hand in an earlier version are not marked as such, so choosing "let the app" always counts.
  const edited = goal !== savedGoal || edits.custom === false
    || (custom && (!savedCustom || calories !== targets?.targetCalories));
  const changed = edited || (minor && savedCustom);
  const invalid = custom && Number.isNaN(calories);
  useReportPending('goal', edited, save.saving, report);
  const problem = (losing && (minor ? copy.minor : copy.chooseGoal)) || (!goal && changed && copy.chooseGoal)
    || (invalid && !typing && copy.customError);

  function edit(change: Edits) {
    save.reset();
    setEdits((previous) => ({ ...previous, ...change }));
  }

  function close() {
    save.reset();
    setEdits({});
    stopTyping();
    setOpen(false);
  }

  const own = ownLevels(profile);
  const grams = ([['protein', own.targets?.proteinG], ['fat', own.targets?.fatG], ['carbs', own.targets?.carbsG]] as const)
    .flatMap(([name, value]) => (value ? `${copy[name]} ${shortNumber(language, value)} g` : [])).join(' · ');

  const saltMax = sodiumOf(own.limits)?.maxAmount;
  const { rows } = profileCopy[language];

  return (
    <Section title={copy.title} editLabel={rows.editGoal} open={open} onOpen={() => setOpen(true)}
      lines={[savedGoal ? optionLabel(options.goals, savedGoal) : '—', ...(grams ? [grams] : []),
        ...(saltMax ? [rows.saltLimit(showNumber(language, saltG(saltMax), 1))] : [])]}>
      {open ? <>
        <Choices label={copy.title}>
          {goals.map((value) => (
            <Choice key={value} label={optionLabel(options.goals, value)} selected={goal === value}
              disabled={save.saving} onPress={() => edit({ goal: value })} />
          ))}
        </Choices>
        {thin && <Note>{onboardingCopy[language].underweight}</Note>}
        <Body>{copy.calories}</Body>
        <Choices label={copy.calories}>
          <Choice label={copy.auto} selected={!custom} disabled={save.saving} onPress={() => edit({ custom: false })} />
          {!minor && <Choice label={copy.custom} selected={custom} disabled={save.saving}
            onPress={() => edit({ custom: true, calories: caloriesText })} />}
        </Choices>
        {minor && savedCustom && <Note>{copy.minorCalories}</Note>}
        {custom && <Field label={copy.customField} value={caloriesText} keyboardType="number-pad" editable={!save.saving}
          onChangeText={(value) => edit({ calories: value })} {...watch('calories')} />}
        <SaveRow title={copy.save} saving={save.saving} saved={save.saved} error={save.errorText}
          problem={problem}
          disabled={!goal || !changed || losing || invalid || save.busy}
          onPress={() => { if (goal) save.save({ goal, calories: custom ? calories : undefined }); }} />
        <CloseForm changed={edited} disabled={save.saving} onPress={close} />
        <DailyLevels profile={profile} language={language} />
      </> : <>
        {thin && <Note>{onboardingCopy[language].underweight}</Note>}
        {minor && savedCustom && <Note>{copy.minorCalories}</Note>}
        <Message error={problem} />
        {own.noLevels && <Note>{options.noConditionLimit}</Note>}
      </>}
    </Section>
  );
}

const sodiumOf = (limits: Limit[]) => limits.find(({ nutrient }) => nutrientKey(nutrient) === 'sodium');

function DailyLevels({ profile, language }: { profile: UserProfile; language: LabelLanguage }) {
  const copy = profileCopy[language].goal;
  const [showAll, setShowAll] = useState(false);
  const { noLevels, targets, limits } = ownLevels(profile);
  const amount = (value: number) => shortNumber(language, value);
  const target = (value: number | undefined, unit: string) => (value ? `${amount(value)} ${unit}` : '—');
  const range = ({ minAmount: min, maxAmount: max, unit }: Limit) => {
    if (min == null && max == null) return '—';
    const text = min == null ? `≤ ${amount(max!)}` : max == null ? `≥ ${amount(min)}` : `${amount(min)}–${amount(max)}`;
    return `${text} ${unit === 'ug' ? 'µg' : unit ?? 'g'}`;
  };

  // Labels and limits in Japan count grams of salt.
  const sodium = sodiumOf(limits);
  const inSalt = (mg?: number | null) => (mg == null ? null : saltG(mg));
  const elsewhere = ['calories', 'protein', 'fat', 'carbs', 'sodium'];
  const others = limits.filter(({ nutrient }) => !elsewhere.includes(nutrientKey(nutrient)));
  const names: Partial<Record<string, string>> = copy.nutrients;

  return <>
    <SectionTitle>{copy.levels}</SectionTitle>
    {noLevels && <Note>{profileOptionsCopy[language].noConditionLimit}</Note>}
    <InfoRow label={copy.energy} value={targets?.targetCalories ? `${showNumber(language, targets.targetCalories)} kcal` : '—'} />
    {!noLevels && <InfoRow label={copy.protein} value={target(targets?.proteinG, 'g')} />}
    <InfoRow label={copy.fat} value={target(targets?.fatG, 'g')} />
    <InfoRow label={copy.carbs} value={target(targets?.carbsG, 'g')} />
    <InfoRow label={copy.salt} value={sodium
      ? range({ ...sodium, minAmount: inSalt(sodium.minAmount), maxAmount: inSalt(sodium.maxAmount), unit: 'g' }) : '—'} />
    {showAll && others.map((limit) => (
      <InfoRow key={limit.nutrient} label={names[nutrientKey(limit.nutrient)] ?? limit.nutrient} value={range(limit)} />
    ))}
    <Action title={showAll ? copy.less : copy.more} variant="text" expanded={showAll} onPress={() => setShowAll(!showAll)} />
  </>;
}
