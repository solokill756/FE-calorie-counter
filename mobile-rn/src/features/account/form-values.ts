import type { LabelLanguage } from '../labels/language';

/** A typed number with a decimal comma or point, NaN when it is not one. */
export const parseNumber = (value: string) =>
  /^\d+([.,]\d+)?$/.test(value.trim()) ? Number(value.trim().replace(',', '.')) : NaN;

/** A stored number as it is typed in this language, empty when unknown. */
export const formatNumber = (value: number | null | undefined, language: LabelLanguage) =>
  value ? String(value).replace('.', language === 'vi' ? ',' : '.') : '';

export const validAge = (value: string) =>
  /^\d+$/.test(value.trim()) && parseNumber(value) >= 1 && parseNumber(value) <= 130;
export const validHeight = (value: string) => parseNumber(value) >= 1 && parseNumber(value) <= 300;
export const validKg = (value: string) => parseNumber(value) >= 20 && parseNumber(value) <= 400;

export const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const unique = (values: string[]) =>
  values.filter((value, index) => values.findIndex((other) => same(value, other)) === index);

/** The offered options, then the chosen values that are not among them. */
export const choices = (options: readonly string[], selected: string[] | null) =>
  unique([...options, ...(selected ?? [])]);

export const toggled = (selected: string[], value: string) =>
  selected.some((item) => same(item, value)) ? selected.filter((item) => !same(item, value)) : [...selected, value];

/** The names in a typed list. */
export const splitTyped = (value: string) =>
  value.split(/[,、，・･]/).map((part) => part.trim()).filter(Boolean);
