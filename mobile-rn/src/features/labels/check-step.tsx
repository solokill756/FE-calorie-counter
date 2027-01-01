import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { Action, Body, Field, Message, SectionTitle, Text } from '../../components/ui';
import { todayCopy } from '../diary/today-copy';
import { foodCopy, withUnit } from '../food/food-copy';
import { Columns, FormPage } from '../food/log-food-controls';
import { Choice, Choices, Hint, Note, Pills } from '../profile/parts';
import type { LabelPhoto } from './api';
import { fieldName, labelCopy, listed, nutrientUnitOf, printedNames } from './copy';
import {
  amountFields, draftInput, energyMismatch, hasIngredients, invalidFields, mainFields, nutrientFieldsOf, unitOf,
  type LabelDraft, type NumberField,
} from './draft';
import { suggestionsOn } from './kind';
import { KindQuestion } from './kind-question';
import { LabelPhotoView } from './label-photo';
import { useLabelLanguage } from './language';
import type { AllergenHit, SaveLabelInput } from './types';

const basisKinds = ['package', 'serving', '100g', '100ml'] as const;

export function CheckStep({ draft, change, photos, saving, error, onMorePhotos, onSave }: {
  draft: LabelDraft;
  change(draft: LabelDraft): void;
  photos: LabelPhoto[];
  saving: boolean;
  /** Already in the chosen language. */
  error?: string;
  /** Left out when no photo can be added. */
  onMorePhotos?(): void;
  onSave(input: SaveLabelInput): void;
}) {
  const { language } = useLabelLanguage();
  const t = labelCopy[language];
  const { width } = useWindowDimensions();
  const client = useQueryClient();
  // Once, so that the question does not come or go while the person is here.
  const [asksKind] = useState(() => suggestionsOn(client));
  const { reading, source, basisKind } = draft;
  const ingredients = hasIngredients(draft);
  const translation = { vi: reading.ingredientsVi, ja: '', en: reading.ingredientsEn }[language].trim();
  const missing = source === 'ai' ? [
    ...(mainFields.every((key) => reading.nutrients[key] === null) ? [t.check.nutritionTable] : []),
    ...(ingredients ? [] : [t.check.ingredientBox]),
  ] : [];
  const question = draft.storedIngredients ? t.confirmStored : t.confirmIngredients;
  const invalid = invalidFields(draft);
  const input = draftInput(draft, language, asksKind);
  const unanswered = ingredients && draft.ingredientsConfirmed === null;
  const type = (key: NumberField) => (text: string) => change({ ...draft, fields: { ...draft.fields, [key]: text } });
  const images = photos.map((photo, index) => <LabelPhotoView key={photo.uri} uri={photo.uri} number={index + 1}
    // Narrower than the screen, so that the next one can be seen.
    width={photos.length > 1 ? width * 0.8 : '100%'} />);
  const needed = [
    !draft.name.trim() && t.needed.name, !draft.fields.calories.trim() && t.needed.energy, unanswered && t.needed.answer,
  ].find(Boolean);

  return <FormPage footer={<>
    <Message error={invalid.length > 0
      && foodCopy[language].food.notNumbers(listed(language, invalid.map((key) => fieldName(language, key))))} />
    <Message error={error} />
    {!invalid.length && needed && <Hint>{needed}</Hint>}
    <Action title={saving ? todayCopy[language].saving : t.matchesLabel} disabled={saving || !input || unanswered}
      onPress={() => { if (input) onSave(input); }} />
  </>}>
    {photos.length > 1 ? <ScrollView horizontal style={styles.photos} contentContainerStyle={styles.row}>{images}</ScrollView>
      : images}
    {source === 'ai' && <Body>{t.check.compare}</Body>}
    <Hint>{t.check.empty}</Hint>
    {missing.length > 0 && <>
      <Note>{t.check.missing(listed(language, missing))}</Note>
      {onMorePhotos && <Action title={t.check.morePhotos} variant="soft" onPress={onMorePhotos} />}
    </>}
    <Field label={t.check.name} maxLength={200} value={draft.name} onChangeText={(name) => change({ ...draft, name })} />
    <SectionTitle>{t.check.basis}</SectionTitle>
    <Choices label={t.check.basis}>
      {basisKinds.map((kind) => <Choice key={kind} label={t.check.basisKinds[kind]} selected={basisKind === kind}
        onPress={() => change({ ...draft, basisKind: kind })} />)}
    </Choices>
    {(basisKind === 'package' || basisKind === 'serving') && <Pills label={t.check.unit} options={{ g: 'g', ml: 'ml' }}
      value={draft.amountUnit} onChange={(amountUnit) => change({ ...draft, amountUnit })} />}
    <Columns>
      {amountFields(basisKind).map((key) => <Field key={key} keyboardType="decimal-pad" value={draft.fields[key]}
        onChangeText={type(key)}
        label={key === 'servingsPerPackage' ? fieldName(language, key)
          : withUnit(language, fieldName(language, key), unitOf(draft))} />)}
    </Columns>
    <Columns>
      {nutrientFieldsOf(draft).map((key) => <Field key={key} keyboardType="decimal-pad" value={draft.fields[key]}
        onChangeText={type(key)} label={withUnit(language, fieldName(language, key), nutrientUnitOf(key))}
        // How to find it on the label, for those who cannot read it.
        hint={language === 'ja' ? undefined : printedNames[key]}
        accessibilityHint={listed(language, [
          ...(language === 'ja' ? [] : [printedNames[key]]), ...(draft.fields[key].trim() ? [] : [todayCopy[language].unknown]),
        ])}
        placeholder={source === 'ai' && reading.nutrients[key] === null ? '—' : undefined} />)}
    </Columns>
    {energyMismatch(draft) && <Note>{t.check.mismatch}</Note>}
    {ingredients && <>
      <SectionTitle>{t.ingredients}</SectionTitle>
      <Text accessibilityLanguage="ja" style={styles.text}>{reading.ingredientsJa}</Text>
      {Boolean(translation) && <Body>{translation}</Body>}
      <SectionTitle>{t.allergens}</SectionTitle>
      <Body>{allergenText(reading.allergens) || t.noneFound}</Body>
      <Text style={styles.question}>{question}</Text>
      <Choices label={question}>
        {[true, false].map((answer) => <Choice key={String(answer)} label={answer ? t.yes : t.no}
          selected={draft.ingredientsConfirmed === answer}
          onPress={() => change({ ...draft, ingredientsConfirmed: answer })} />)}
      </Choices>
    </>}
    {asksKind && <KindQuestion kind={draft.kind} disabled={saving} change={(kind) => change({ ...draft, kind })} />}
  </FormPage>;

  /** Each once; "may be present" only when no hit of it says more. */
  function allergenText(hits: AllergenHit[]) {
    return listed(language, [...new Set(hits.map(({ key }) => key))].map((key) => (
      hits.some((hit) => hit.key === key && hit.level === 'contains') ? t.allergenNames[key]
        : withUnit(language, t.allergenNames[key], t.status.may_contain))));
  }
}

const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 23 },
  question: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  // A scroll view inside another would else take what room is left.
  photos: { flexGrow: 0 },
  row: { gap: 8 },
});
