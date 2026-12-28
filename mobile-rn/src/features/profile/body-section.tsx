import { useState } from 'react';
import { Body, Card, Field, SectionTitle } from '../../components/ui';
import { choices, formatNumber, parseNumber, same, validAge, validHeight, validKg } from '../account/form-values';
import { activityOptions, adultAge, genderOptions } from '../account/onboarding';
import { onboardingCopy } from '../account/onboarding-copy';
import { optionLabel, profileOptionsCopy } from '../account/profile-options-copy';
import { useLabelLanguage } from '../labels/language';
import type { HealthProfilePatch } from './api';
import { Choice, Choices, Hint, InfoRow, SaveRow } from './parts';
import { profileCopy } from './profile-copy';
import { type SectionProps, useReportUnsaved } from './unsaved';
import { useProfileSave } from './use-profile-save';

type Edits = { age?: string; gender?: string; heightCm?: string; activityLevel?: string; goalWeightKg?: string };

const activityLevels = activityOptions.map(([value]) => value);
const stored = (value?: string | null) => (value ? [value] : []);
/** Compared as numbers, because the text of a stored one changes with the language. */
const numberChanged = (text: string | undefined, saved?: number | null) =>
  text !== undefined && (text.trim() ? parseNumber(text) !== saved : Boolean(saved));

export function BodySection({ profile, report }: SectionProps) {
  const { language } = useLabelLanguage();
  const copy = profileCopy[language];
  const setup = onboardingCopy[language];
  const options = profileOptionsCopy[language];
  const [edits, setEdits] = useState<Edits>({});
  const [focused, setFocused] = useState<'age' | 'heightCm'>();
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
  useReportUnsaved('body', changed, report);

  const invalidAge = ageChanged && !validAge(age);
  const invalidHeight = heightChanged && !validHeight(height);
  const invalid = invalidAge || invalidHeight || (goalWeightChanged && Boolean(goalWeight.trim()) && !validKg(goalWeight));
  const minor = validAge(age) && parseNumber(age) < adultAge;
  const lowGoalAsMinor = minor && Boolean(weight) && parseNumber(goalWeight) < Number(weight);
  const losingAsMinor = minor && profile.goalType === 'weight_loss';
  // Only the sentences wait for a number to be finished, what is allowed does not.
  const typing = (focused === 'age' && age.trim().length < 2) || (focused === 'heightCm' && !height.trim());
  const problem = !typing && ((lowGoalAsMinor && setup.minorGoalWeight) || (losingAsMinor && copy.goal.minor)
    || (invalid && setup.invalidNumber));

  function edit(change: Edits) {
    save.reset();
    setEdits((previous) => ({ ...previous, ...change }));
  }
  const numberField = (name: 'age' | 'heightCm' | 'goalWeightKg') => ({
    onChangeText: (value: string) => edit({ [name]: value }),
    onFocus: () => setFocused(name === 'goalWeightKg' ? undefined : name),
    onBlur: () => setFocused(undefined),
    editable: !save.saving,
  });

  return (
    <Card>
      <SectionTitle icon="straighten">{copy.body.title}</SectionTitle>
      <InfoRow label={copy.body.currentWeight} value={weight ? `${formatNumber(weight, language)} kg` : '—'} />
      <InfoRow label={copy.body.bmi} value={weight && profile.heightCm
        ? formatNumber(Math.round(weight / (profile.heightCm / 100) ** 2 * 10) / 10, language) : '—'} />
      <Field label={setup.age} value={age} keyboardType="number-pad" {...numberField('age')} />
      <Body>{setup.sex}</Body>
      <Choices>
        {choices(genderOptions, stored(profile.gender)).map((value) => (
          <Choice key={value} label={optionLabel(options.sex, value)} selected={same(gender, value)} disabled={save.saving}
            onPress={() => edit({ gender: value })} />
        ))}
      </Choices>
      <Field label={setup.height} value={height} keyboardType="decimal-pad" {...numberField('heightCm')} />
      <Field label={copy.body.goalWeight} value={goalWeight} keyboardType="decimal-pad" {...numberField('goalWeightKg')} />
      <Body>{copy.body.activity}</Body>
      <Hint>{setup.steps.activity.description}</Hint>
      <Choices>
        {choices(activityLevels, stored(profile.activityLevel)).map((value) => (
          <Choice key={value} label={optionLabel(options.activity, value)} selected={same(activity, value)}
            disabled={save.saving} onPress={() => edit({ activityLevel: value })} />
        ))}
      </Choices>
      <SaveRow title={copy.body.save} problem={problem} error={save.error && setup.saveError} saving={save.saving}
        saved={save.saved} disabled={!changed || invalid || lowGoalAsMinor || losingAsMinor || save.busy}
        onPress={() => save.save(patch)} />
    </Card>
  );
}
