import { useState } from 'react';
import { Action, Body, Field } from '../../components/ui';
import { features } from '../../lib/features';
import type { MealSplits } from '../account/api';
import { choices, same, splitTyped, toggled, unique } from '../account/form-values';
import { allergyOptions, conditions } from '../account/onboarding';
import { onboardingCopy } from '../account/onboarding-copy';
import { allergyValuesOf, conditionsWithoutLimit, optionLabel, profileOptionsCopy } from '../account/profile-options-copy';
import { useLabelLanguage } from '../labels/language';
import type { HealthProfilePatch } from './api';
import { Choice, Choices, CloseForm, Hint, Note, SaveRow, Section } from './parts';
import { profileCopy } from './profile-copy';
import { type SectionProps, useReportPending } from './unsaved';
import { useProfileSave } from './use-profile-save';

const meals = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const defaultSplits: MealSplits = { breakfast: 25, lunch: 35, dinner: 30, snack: 10 };
type SplitTexts = Record<keyof MealSplits, string>;
/** `mealSplits: null` goes back to the default. */
type Edits = { conditions?: string[]; allergies?: string[]; mealSplits?: SplitTexts | null };

const splitTexts = (splits: MealSplits) =>
  Object.fromEntries(meals.map((meal) => [meal, String(splits[meal])])) as SplitTexts;
const sameList = (first: string[], second: string[]) =>
  first.length === second.length && first.every((value) => second.some((other) => same(value, other)));

export function HealthSection({ profile, report, startOpen = false }: SectionProps) {
  const { language } = useLabelLanguage();
  const copy = profileCopy[language].health;
  const { rows } = profileCopy[language];
  const setup = onboardingCopy[language];
  const options = profileOptionsCopy[language];
  const [open, setOpen] = useState(startOpen);
  const [edits, setEdits] = useState<Edits>({});
  const [otherAllergy, setOtherAllergy] = useState('');
  const save = useProfileSave<HealthProfilePatch>((service, patch) => service.updateHealthProfile(patch), () => {
    setEdits({});
    setOtherAllergy('');
  });

  const savedConditions = profile.conditionTypes ?? [];
  const selectedConditions = edits.conditions ?? savedConditions;
  // Older typed names are matched too, as in setup. The server only knows the listed ones, so it gets them with any save.
  const storedAllergies = profile.barriers ?? [];
  const savedAllergies = unique(storedAllergies.flatMap(allergyValuesOf));
  const matched = !sameList(savedAllergies, storedAllergies);
  const listedAllergies = edits.allergies ?? savedAllergies;
  const typed = splitTyped(otherAllergy).flatMap(allergyValuesOf);
  const allergies = typed.length ? unique([...listedAllergies, ...typed]) : listedAllergies;

  const savedSplits = profile.mealSplits ?? defaultSplits;
  const splits = edits.mealSplits === null ? splitTexts(defaultSplits) : edits.mealSplits ?? splitTexts(savedSplits);
  const splitValues = Object.fromEntries(meals.map((meal) => [meal, Number(splits[meal])])) as MealSplits;
  const total = meals.reduce((sum, meal) => sum + splitValues[meal], 0);
  const invalidSplits = Boolean(edits.mealSplits)
    && !(total === 100 && meals.every((meal) => /^\d+$/.test(splits[meal]) && splitValues[meal] <= 100));

  const edited: HealthProfilePatch = {
    ...(!sameList(selectedConditions, savedConditions) && { conditionTypes: selectedConditions }),
    ...(!sameList(allergies, savedAllergies) && { allergies }),
    ...(edits.mealSplits === null && { mealSplits: null }),
    ...(edits.mealSplits && meals.some((meal) => splitValues[meal] !== savedSplits[meal]) && { mealSplits: splitValues }),
  };
  const patch: HealthProfilePatch = { ...(matched && { allergies }), ...edited };
  useReportPending('health', Object.keys(edited).length > 0, save.saving, report);

  function edit(change: Edits) {
    save.reset();
    setEdits((previous) => ({ ...previous, ...change }));
  }
  function chooseAllergies(values: string[]) {
    edit({ allergies: values });
    setOtherAllergy('');
  }

  function close() {
    save.reset();
    setEdits({});
    setOtherAllergy('');
    setOpen(false);
  }

  const noLimit = selectedConditions.some((value) => conditionsWithoutLimit.includes(value.toLowerCase()));

  return (
    <Section title={copy.title} editLabel={rows.editHealth} open={open} onOpen={() => setOpen(true)} last lines={[
      rows.allergies(savedAllergies.map((value) => optionLabel(options.allergies, value))),
      rows.conditions(savedConditions.map((value) => optionLabel(options.conditions, value))),
    ]}>
      {open ? <>
        <Hint>{setup.steps.health.description}</Hint>
        <Body>{setup.conditions}</Body>
        {!savedConditions.length && !edits.conditions && <Hint>{copy.neverAsked}</Hint>}
        <Choices>
          <Choice label={setup.none} accessibilityLabel={setup.noConditions} selected={!selectedConditions.length}
            disabled={save.saving} onPress={() => edit({ conditions: [] })} />
          {choices(conditions, [...savedConditions, ...selectedConditions]).map((value) => (
            <Choice key={value} label={optionLabel(options.conditions, value)} multiple disabled={save.saving}
              selected={selectedConditions.some((item) => same(item, value))}
              onPress={() => edit({ conditions: toggled(selectedConditions, value) })} />
          ))}
        </Choices>
        {noLimit && <Note>{options.noConditionLimit}</Note>}
        <Body>{setup.allergies}</Body>
        <Hint>{setup.allergyNote}</Hint>
        {!storedAllergies.length && !edits.allergies && !typed.length && <Hint>{copy.neverAsked}</Hint>}
        <Choices>
          <Choice label={setup.none} accessibilityLabel={setup.noAllergies} selected={!allergies.length}
            disabled={save.saving} onPress={() => chooseAllergies([])} />
          {choices(allergyOptions, [...savedAllergies, ...listedAllergies]).map((value) => (
            <Choice key={value} label={optionLabel(options.allergies, value)} multiple disabled={save.saving}
              selected={allergies.some((item) => same(item, value))}
              onPress={() => chooseAllergies(toggled(allergies, value))} />
          ))}
        </Choices>
        <Field label={setup.otherAllergy} hint={setup.otherAllergyHint} value={otherAllergy} maxLength={120} editable={!save.saving}
          onChangeText={(value) => { save.reset(); setOtherAllergy(value); }} />
        {/* The split per meal only feeds recipe suggestions. */}
        {features.cooking && <>
          <Body>{copy.splits}</Body>
          <Hint>{copy.splitsNote}</Hint>
          {meals.map((meal) => <Field key={meal} label={`${copy.meals[meal]} (%)`} value={splits[meal]}
            keyboardType="number-pad" editable={!save.saving}
            onChangeText={(value) => edit({ mealSplits: { ...splits, [meal]: value } })} />)}
          <Body>{`${copy.splitsTotal} · ${Number.isFinite(total) ? `${total}%` : '—'}`}</Body>
          <Action title={copy.splitsReset} variant="text" disabled={save.saving} onPress={() => edit({ mealSplits: null })} />
        </>}
        {matched && <Note>{copy.matched}</Note>}
        <SaveRow title={copy.save} problem={invalidSplits && copy.splitsError} error={save.errorText}
          saving={save.saving} saved={save.saved} disabled={!Object.keys(patch).length || invalidSplits || save.busy}
          onPress={() => save.save(patch)} />
        <CloseForm changed={Object.keys(edited).length > 0} disabled={save.saving} onPress={close} />
      </> : <>
        {/* An empty list may also mean that the question was never answered. */}
        {(!savedConditions.length || !storedAllergies.length) && <Hint>{copy.neverAsked}</Hint>}
        {savedAllergies.length > 0 && <Hint>{setup.allergyNote}</Hint>}
        {noLimit && <Note>{options.noConditionLimit}</Note>}
        {matched && <Note>{copy.matched}</Note>}
      </>}
    </Section>
  );
}
