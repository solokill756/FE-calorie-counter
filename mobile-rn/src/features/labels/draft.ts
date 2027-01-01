import { typedNumber } from '../diary/today-copy';
import { draftKind, savedKind, type DraftKind } from './kind';
import type { LabelLanguage } from './language';
import type { LabelBasis, LabelNutrients, LabelReading, LabelView, SaveLabelInput } from './types';

export type NutrientField = keyof LabelNutrients;
export type AmountField = 'servingAmount' | 'servingsPerPackage' | 'packageAmount';
export type NumberField = NutrientField | AmountField;

/** In the order of a Japanese label. These five are on every one. */
export const mainFields = ['calories', 'proteinG', 'fatG', 'carbsG', 'saltG'] as const satisfies readonly NutrientField[];
const extraFields = ['saturatedFatG', 'sugarsG', 'fiberG'] as const satisfies readonly NutrientField[];

const nameKeys = { vi: 'nameVi', ja: 'nameJa', en: 'nameEn' } as const;

/** What was read or stored, and what the person made of it. */
export type LabelDraft = {
  reading: LabelReading;
  source: 'ai' | 'manual';
  barcode: string | null;
  name: string;
  basisKind: LabelBasis['kind'];
  amountUnit: 'g' | 'ml';
  fields: Record<NumberField, string>;
  /** The ingredients are not from the photos of now, but from what is stored. */
  storedIngredients: boolean;
  /** `null`: not answered yet. */
  ingredientsConfirmed: boolean | null;
  kind: DraftKind;
};

const emptyReading: LabelReading = {
  nameJa: '', nameVi: '', nameEn: '', brand: '',
  basis: { kind: 'package', servingAmount: null, servingsPerPackage: null, packageAmount: null, amountUnit: null },
  nutrients: {
    calories: null, proteinG: null, fatG: null, carbsG: null, saltG: null, sugarsG: null, fiberG: null, saturatedFatG: null,
  },
  estimated: false, ingredientsJa: '', ingredientsVi: '', ingredientsEn: '', allergens: [], ingredientsComplete: false,
};

/** In the chosen language when there is one, else in Japanese, Vietnamese or English. */
export function displayName(label: Pick<LabelReading, 'nameJa' | 'nameVi' | 'nameEn'>, language: LabelLanguage) {
  return [label[nameKeys[language]], label.nameJa, label.nameVi, label.nameEn].map((name) => name.trim()).find(Boolean) ?? '';
}

/** `reading` is null when the person types everything. */
export function draftFrom(reading: LabelReading | null, language: LabelLanguage, barcode: string | null): LabelDraft {
  const label = reading ?? emptyReading;
  const { basis, nutrients } = label;
  const { servingAmount, servingsPerPackage, packageAmount } = basis;
  const typed = Object.entries({ ...nutrients, servingAmount, servingsPerPackage, packageAmount })
    .map(([key, value]) => [key, value === null ? '' : typedNumber(language, value)]);
  return {
    reading: label,
    source: reading ? 'ai' : 'manual',
    barcode,
    name: displayName(label, language),
    basisKind: basis.kind,
    amountUnit: basis.amountUnit ?? 'g',
    fields: Object.fromEntries(typed) as LabelDraft['fields'],
    storedIngredients: false,
    ingredientsConfirmed: null,
    kind: draftKind(label.kind && { ...label.kind, by: 'ai' }),
  };
}

export function draftFromView(view: LabelView, language: LabelLanguage): LabelDraft {
  return {
    ...draftFrom({ ...view, kind: null }, language, view.barcode), source: view.source, storedIngredients: true,
    ingredientsConfirmed: view.ingredientsConfirmed, kind: draftKind(view.kind),
  };
}

/**
 * The new reading of the same product with what the person had corrected in the old one. When the numbers are now read for
 * another amount, the corrected ones do not fit it.
 */
export function keepCorrections(old: LabelDraft | undefined, next: LabelDraft, language: LabelLanguage): LabelDraft {
  if (!old) return next;
  const { name, basisKind, amountUnit, fields } = draftFrom(old.reading, language, null);
  const result = {
    ...next,
    name: old.name === name ? next.name : old.name,
    basisKind: old.basisKind === basisKind ? next.basisKind : old.basisKind,
    amountUnit: old.amountUnit === amountUnit ? next.amountUnit : old.amountUnit,
    kind: old.kind.by === 'person' ? old.kind : next.kind,
  };
  if (result.basisKind !== old.basisKind) return result;
  const corrected = Object.entries(old.fields).filter(([key, value]) => value !== fields[key as NumberField]);
  return { ...result, fields: { ...next.fields, ...Object.fromEntries(corrected) } };
}

/** New photos without the ingredients must not take known allergens away. The person is asked about them again. */
export function keepIngredients(stored: LabelView, next: LabelDraft): LabelDraft {
  if (hasIngredients(next)) return next;
  const { ingredientsJa, ingredientsVi, ingredientsEn, allergens, ingredientsComplete } = stored;
  return {
    ...next, storedIngredients: true,
    reading: { ...next.reading, ingredientsJa, ingredientsVi, ingredientsEn, allergens, ingredientsComplete },
  };
}

export const hasIngredients = ({ reading }: LabelDraft) => reading.ingredientsJa.trim() !== '';

/** `null` when it is empty, `undefined` when it is no number from 0 up. A comma is a decimal sign, also a wide one. */
export function typedValue(text: string): number | null | undefined {
  const plain = text.normalize('NFKC').trim().replace(/[,、]/, '.').replace('。', '.');
  if (!plain) return null;
  return /^(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : undefined;
}

/** The amounts that belong to what the numbers are given for. */
export function amountFields(kind: LabelBasis['kind']): AmountField[] {
  return kind === 'serving' ? ['servingAmount', 'servingsPerPackage', 'packageAmount'] : ['packageAmount'];
}

/** The other nutrients only when they were read: what is not shown must not be saved unseen. */
export function nutrientFieldsOf({ reading }: LabelDraft): NutrientField[] {
  return [...mainFields, ...extraFields.filter((key) => reading.nutrients[key] !== null)];
}

export function invalidFields(draft: LabelDraft): NumberField[] {
  return [...nutrientFieldsOf(draft), ...amountFields(draft.basisKind)].filter((key) => typedValue(draft.fields[key]) === undefined);
}

export const unitOf = ({ basisKind, amountUnit }: LabelDraft) =>
  (basisKind === '100g' ? 'g' : basisKind === '100ml' ? 'ml' : amountUnit);

/** What to save, or null while something is missing or is no number. `withKind`: the person was asked what the food is. */
export function draftInput(draft: LabelDraft, language: LabelLanguage, withKind = false): SaveLabelInput | null {
  const { reading, basisKind: kind, fields, source, barcode } = draft;
  const name = draft.name.trim();
  if (!name || invalidFields(draft).length || typedValue(fields.calories) === null) return null;
  const amounts = amountFields(kind);
  const amount = (key: AmountField) => (amounts.includes(key) ? typedValue(fields[key]) ?? null : null);
  const basis = {
    kind, servingAmount: amount('servingAmount'), servingsPerPackage: amount('servingsPerPackage'),
    packageAmount: amount('packageAmount'),
  };
  const shown = nutrientFieldsOf(draft);
  const nutrients = Object.fromEntries((Object.keys(reading.nutrients) as NutrientField[])
    .map((key) => [key, shown.includes(key) ? typedValue(fields[key]) ?? null : null])) as LabelNutrients;
  const { nameJa, nameVi, nameEn, brand, estimated, ingredientsJa, ingredientsVi, ingredientsEn, allergens, ingredientsComplete } = reading;
  return {
    nameJa, nameVi, nameEn,
    // A name shown in place of a missing one is not that one.
    ...(name !== displayName(reading, language) && { [nameKeys[language]]: name }),
    brand,
    basis: { ...basis, amountUnit: basis.servingAmount === null && basis.packageAmount === null ? null : unitOf(draft) },
    nutrients, estimated, ingredientsJa, ingredientsVi, ingredientsEn, allergens, ingredientsComplete,
    ingredientsConfirmed: hasIngredients(draft) && draft.ingredientsConfirmed === true,
    barcode, source,
    ...(withKind && { kind: savedKind(draft.kind) }),
  };
}

/** Whether protein, fat and carbs give another energy than the label. Fibre, alcohol and sweeteners can do that too. */
export function energyMismatch({ fields }: LabelDraft) {
  const [energy, protein, fat, carbs] = (['calories', 'proteinG', 'fatG', 'carbsG'] as const).map((key) => typedValue(fields[key]));
  if (energy == null || protein == null || fat == null || carbs == null) return false;
  const difference = Math.abs(4 * protein + 9 * fat + 4 * carbs - energy);
  return difference > 10 && difference > energy * 0.2;
}
