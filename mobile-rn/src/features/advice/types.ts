import type { LabelLanguage } from '../labels/language';

export type AdviceFeedback = 'helpful' | 'not_for_me';
export type LimitSource = 'japan_2025' | 'condition_rule' | 'custom';

export type AdviceFood = { name: string; saltG: number | null; saturatedFatG: number | null; calories: number };

/** What the server answers for today. The sentences and figures are ready to show, in `language`. */
export type AdviceView = {
  /** null when this advice was not saved. */
  id: number | null;
  origin: 'ai' | 'fixed' | 'figures_only' | 'not_enough_data';
  language: LabelLanguage;
  dateKey: string;
  topic: 'salt' | 'saturated_fat' | 'energy' | 'weight' | 'water' | 'habit' | null;
  title: string | null;
  observation: string | null;
  action: string | null;
  figures: { kind: string; text: string }[];
  /** Amounts are for one diary entry and are minimums. null: not known. */
  foods: AdviceFood[];
  /** From 0 to 1: the share of the logged energy that comes from foods with a known amount. */
  coverage: number | null;
  limitSource: LimitSource | null;
  sources: { title: string; url: string | null }[];
  daysNeeded: number;
  hasAllergies: boolean;
  askDoctor: boolean;
  /** null: not asked yet. */
  consent: boolean | null;
  aiAvailable: boolean;
  canGenerate: boolean;
  feedback: AdviceFeedback | null;
};
