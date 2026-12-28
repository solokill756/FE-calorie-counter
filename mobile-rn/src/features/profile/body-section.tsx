import { useState } from 'react';
import { Body, Field, Message } from '../../components/ui';
import { choices, formatNumber, parseNumber, same, validAge, validHeight, validKg } from '../account/form-values';
import { activityLevels, adultAge, genderOptions, underweight } from '../account/onboarding';
import { onboardingCopy } from '../account/onboarding-copy';
import { optionLabel, profileOptionsCopy } from '../account/profile-options-copy';
import { useLabelLanguage } from '../labels/language';
import type { HealthProfilePatch } from './api';
import { Choice, Choices, CloseForm, Hint, InfoRow, Note, SaveRow, Section } from './parts';
import { profileCopy } from './profile-copy';
import { type SectionProps, useReportPending } from './unsaved';
import { useProfileSave } from './use-profile-save';
import { useTyping } from './use-typing';

type Edits = { age?: string; gender?: string; heightCm?: string; activityLevel?: string; goalWeightKg?: string };

const stored = (value?: string | null) => (value ? [value] : []);
/** Compared as numbers, because the text of a stored one changes with the language. */
const numberChanged = (text: string | undefined, saved?: number | null) =>
  text !== undefined && (text.trim() ? parseNumber(text) !== saved : Boolean(saved));

export function BodySection({ profile, report, startOpen = false }: SectionProps) {
  const { language } = useLabelLanguage();
  const copy = profileCopy[language];
  const setup = onboardingCopy[language];
  const options = profileOptionsCopy[language];
  const [open, setOpen] = useState(startOpen);
  const [edits, setEdits] = useState<Edits>({});
  const { typing, watch, stopTyping } = useTyping<'age' | 'heightCm' | 'goalWeightKg'>();
  const save = useProfileSave<HealthProfilePatch>((service, patch) => service.updateHealthProfile(patch), () => setEdits({}));

  const age = edits.age ?? formatNumber(profile.age, language);
  const height = edits.heightCm ?? formatNumber(profile.heightCm, language);
  const goalWeight = edits.goalWeightKg ?? formatNumber(profile.goalWeightKg, language);
  const gender = edits.gender ?? profile.gender ?? '';
  const activity = edits.activityLevel ?? profile.activityLevel ?? '';
  const weight = profile.currentWeightKg;

  const ageChanged = numberChanged(edits.age, profile.age);
  const heightChanged = numberChanged(edits.heightCm, profile.heightCm);
  const goalWeightChanged = numberChanged(edits.goalWeightKg, profile.goalWeightKg);
  const patch: HealthProfilePatch = {
    ...(ageChanged && { age: parseNumber(age) }),
    ...(gender && !same(gender, profile.gender ?? '') && { gender }),
    ...(heightChanged && { heightCm: parseNumber(height) }),
    ...(activity && !same(activity, profile.activityLevel ?? '') && { activityLevel: activity }),
    ...(goalWeightChanged && { goalWeightKg: goalWeight.trim() ? parseNumber(goalWeight) : null }),
  };
  const changed = Object.keys(patch).length > 0;
  useReportPending('body', changed, save.saving, report);

  const invalid = [
    ageChanged && !validAge(age) && 'age',
    heightChanged && !validHeight(height) && 'heightCm',
    goalWeightChanged && Boolean(goalWeight.trim()) && !validKg(goalWeight) && 'goalWeightKg',
  ].filter(Boolean);
  const minor = validAge(age) && parseNumber(age) < adultAge;
  const lowGoalWeight = Boolean(weight) && parseNumber(goalWeight) < Number(weight);
  const lowGoalAsMinor = minor && lowGoalWeight;
  const lowGoalAsThin = !minor && lowGoalWeight && validHeight(height) && underweight(Number(weight), parseNumber(height));
  // One that is stored already does not hold up other changes.
  const newGoalAsThin = lowGoalAsThin && goalWeightChanged;
  const losingAsMinor = minor && profile.goalType === 'weight_loss';
  const ownCaloriesAsMinor = minor && profile.nutritionTargets?.customCalories === true;
  // Only the sentences wait for a number to be finished ("3" on the way to "35"), what is allowed does not.
  const unfinished = (typing === 'age' && age.trim().length < 2) || (typing === 'goalWeightKg' && goalWeight.trim().length < 2);
  const problem = (!unfinished && ((lowGoalAsMinor && setup.minorGoalWeight) || (newGoalAsThin && setup.changeGoalWeight)
    || (losingAsMinor && copy.goal.minor) || (ownCaloriesAsMinor && copy.goal.minorOwnCalories)))
    || (invalid.some((name) => name !== typing) && setup.invalidNumber);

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
  const numberField = (name: 'age' | 'heightCm' | 'goalWeightKg') => ({
    onChangeText: (value: string) => edit({ [name]: value }),
    ...watch(name),
    editable: !save.saving,
  });

  const facts = [
    profile.gender && optionLabel(options.sex, profile.gender),
    profile.age && copy.rows.age(formatNumber(profile.age, language)),
    profile.heightCm && `${formatNumber(profile.heightCm, language)} cm`,
  ].filter(Boolean).join(' · ');

  return (
    <Section title={copy.body.title} editLabel={copy.rows.editBody} open={open} onOpen={() => setOpen(true)}
      lines={[facts || '—', profile.activityLevel ? optionLabel(options.activity, profile.activityLevel) : '—']}>
      {open ? <>
        <InfoRow label={copy.body.currentWeight} value={weight ? `${formatNumber(weight, language)} kg` : '—'} />
        <InfoRow label={copy.body.bmi} value={weight && profile.heightCm
          ? formatNumber(Math.round(weight / (profile.heightCm / 100) ** 2 * 10) / 10, language) : '—'} />
        <Field label={setup.age} value={age} keyboardType="number-pad" {...numberField('age')} />
        <Body>{setup.sex}</Body>
        <Choices label={setup.sex}>
          {choices(genderOptions, stored(profile.gender)).map((value) => (
            <Choice key={value} label={optionLabel(options.sex, value)} selected={same(gender, value)} disabled={save.saving}
              onPress={() => edit({ gender: value })} />
          ))}
        </Choices>
        <Field label={setup.height} value={height} keyboardType="decimal-pad" {...numberField('heightCm')} />
        <Field label={copy.body.goalWeight} value={goalWeight} keyboardType="decimal-pad" {...numberField('goalWeightKg')} />
        {lowGoalAsThin && !unfinished && <Note>{setup.underweight}</Note>}
        <Body>{copy.body.activity}</Body>
        <Hint>{setup.steps.activity.description}</Hint>
        <Choices label={copy.body.activity}>
          {choices(activityLevels, stored(profile.activityLevel)).map((value) => (
            <Choice key={value} label={optionLabel(options.activity, value)} selected={same(activity, value)}
              disabled={save.saving} onPress={() => edit({ activityLevel: value })} />
          ))}
        </Choices>
        <SaveRow title={copy.body.save} problem={problem} error={save.errorText} saving={save.saving}
          saved={save.saved}
          disabled={!changed || invalid.length > 0 || lowGoalAsMinor || newGoalAsThin || losingAsMinor || ownCaloriesAsMinor
            || save.busy}
          onPress={() => save.save(patch)} />
        <CloseForm changed={changed} disabled={save.saving} onPress={close} />
      </> : <>
        {lowGoalAsThin && <Note>{setup.underweight}</Note>}
        <Message error={problem} />
      </>}
    </Section>
  );
}
