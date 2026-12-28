import { useState } from 'react';
import { Action, Body, Card, Field, SectionTitle } from '../../components/ui';
import type { UserProfile } from '../account/api';
import { formatNumber } from '../account/form-values';
import { adultAge, mainGoals } from '../account/onboarding';
import { onboardingCopy } from '../account/onboarding-copy';
import { optionLabel, profileOptionsCopy } from '../account/profile-options-copy';
import { type LabelLanguage, useLabelLanguage } from '../labels/language';
import { saltG } from '../nutrition/salt';
import type { GoalType } from './api';
import { Choice, Choices, InfoRow, SaveRow } from './parts';
import { profileCopy } from './profile-copy';
import { type SectionProps, useReportUnsaved } from './unsaved';
import { useProfileSave } from './use-profile-save';

type Edits = { goal?: GoalType; custom?: boolean; calories?: string };
type Limit = NonNullable<UserProfile['nutritionalThresholds']>[number];

/** Whole calories from 1200 to 4000, also when typed as 1.800 or 1,800. */
function parseCalories(text: string) {
  const value = /^\d[.,]?\d{3}$/.test(text.trim()) ? Number(text.trim().replace(/[.,]/, '')) : NaN;
  return value >= 1200 && value <= 4000 ? value : NaN;
}

export function GoalSection({ profile, report }: SectionProps) {
  const { language } = useLabelLanguage();
  const copy = profileCopy[language].goal;
  const setup = onboardingCopy[language];
  const [edits, setEdits] = useState<Edits>({});
  const [typing, setTyping] = useState(false);
  const save = useProfileSave<{ goal: GoalType; calories?: number }>(
    (service, { goal, calories }) => service.updateGoal(goal, calories), () => setEdits({}));

  const targets = profile.nutritionTargets;
  // A goal of an earlier version stays as a fifth choice until another one is saved.
  const savedGoal = profile.goalType as GoalType | undefined;
  const goal = edits.goal ?? savedGoal;
  const savedCustom = targets?.customCalories === true;
  const custom = edits.custom ?? savedCustom;
  const caloriesText = edits.calories ?? formatNumber(targets?.targetCalories, language);
  const calories = parseCalories(caloriesText);

  const minor = Boolean(profile.age) && Number(profile.age) < adultAge;
  const losingAsMinor = minor && goal === 'weight_loss';
  const goals = [...mainGoals, ...(savedGoal && !mainGoals.some((value) => value === savedGoal) ? [savedGoal] : [])]
    .filter((value) => !(minor && value === 'weight_loss'));

  const changed = goal !== savedGoal || custom !== savedCustom || (custom && calories !== targets?.targetCalories);
  const invalid = custom && Number.isNaN(calories);
  useReportUnsaved('goal', changed, report);

  function edit(change: Edits) {
    save.reset();
    setEdits((previous) => ({ ...previous, ...change }));
  }

  return (
    <Card>
      <SectionTitle icon="flag">{copy.title}</SectionTitle>
      <Choices>
        {goals.map((value) => (
          <Choice key={value} label={optionLabel(profileOptionsCopy[language].goals, value)} selected={goal === value}
            disabled={save.saving} onPress={() => edit({ goal: value })} />
        ))}
      </Choices>
      <Body>{copy.calories}</Body>
      <Choices>
        <Choice label={copy.auto} selected={!custom} disabled={save.saving} onPress={() => edit({ custom: false })} />
        <Choice label={copy.custom} selected={custom} disabled={save.saving} onPress={() => edit({ custom: true })} />
      </Choices>
      {custom && <Field label={copy.customField} value={caloriesText} keyboardType="number-pad" editable={!save.saving}
        onChangeText={(value) => edit({ calories: value })} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} />}
      <SaveRow title={copy.save} saving={save.saving} saved={save.saved} error={save.error && setup.saveError}
        problem={(losingAsMinor && copy.minor) || (invalid && !(typing && caloriesText.trim().length < 4) && copy.customError)}
        disabled={!goal || !changed || losingAsMinor || invalid || save.busy}
        onPress={() => { if (goal) save.save({ goal, calories: custom ? calories : undefined }); }} />
      <DailyLevels profile={profile} language={language} />
    </Card>
  );
}

const nutrientKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

function DailyLevels({ profile, language }: { profile: UserProfile; language: LabelLanguage }) {
  const copy = profileCopy[language].goal;
  const [showAll, setShowAll] = useState(false);
  const targets = profile.nutritionTargets;
  const limits = profile.nutritionalThresholds ?? [];
  const amount = (value: number) => String(Math.round(value * 10) / 10).replace('.', language === 'vi' ? ',' : '.');
  const target = (value: number | undefined, unit: string) => (value ? `${amount(value)} ${unit}` : '—');
  const range = ({ minAmount: min, maxAmount: max, unit }: Limit) => {
    if (min == null && max == null) return '—';
    const text = min == null ? `≤ ${amount(max!)}` : max == null ? `≥ ${amount(min)}` : `${amount(min)}–${amount(max)}`;
    return `${text} ${unit === 'ug' ? 'µg' : unit ?? 'g'}`;
  };

  // Labels and limits in Japan count grams of salt.
  const sodium = limits.find(({ nutrient }) => nutrientKey(nutrient) === 'sodium');
  const inSalt = (mg?: number | null) => (mg == null ? null : saltG(mg));
  const shown = ['calories', 'protein', 'fat', 'carbs', 'sodium'];
  const names: Partial<Record<string, string>> = copy.nutrients;

  return <>
    <SectionTitle>{copy.levels}</SectionTitle>
    <InfoRow label={copy.energy} value={target(targets?.targetCalories, 'kcal')} />
    <InfoRow label={copy.protein} value={target(targets?.proteinG, 'g')} />
    <InfoRow label={copy.fat} value={target(targets?.fatG, 'g')} />
    <InfoRow label={copy.carbs} value={target(targets?.carbsG, 'g')} />
    <InfoRow label={copy.salt} value={sodium
      ? range({ ...sodium, minAmount: inSalt(sodium.minAmount), maxAmount: inSalt(sodium.maxAmount), unit: 'g' }) : '—'} />
    {showAll && limits.filter(({ nutrient }) => !shown.includes(nutrientKey(nutrient))).map((limit) => (
      <InfoRow key={limit.nutrient} label={names[nutrientKey(limit.nutrient)] ?? limit.nutrient} value={range(limit)} />
    ))}
    <Action title={showAll ? copy.less : copy.more} variant="text" expanded={showAll} onPress={() => setShowAll(!showAll)} />
  </>;
}
