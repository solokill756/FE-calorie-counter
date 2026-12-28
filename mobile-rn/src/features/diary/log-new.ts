import type { ApiClient } from '../../lib/api-client';
import type { UserProfile } from '../account/api';
import { confirmNutritionLog } from '../food/warning-dialog';
import type { Additions } from '../food/warnings';
import type { LabelLanguage } from '../labels/language';
import { createDiaryApi, type LoggedFood, type Meal } from './api';
import { confirmSave, entryCounter } from './confirm-save';
import type { Outcome } from './request-ids';

/**
 * Adds a new entry to a meal, after asking about the limits of the day. The server has no request ids for these, so after
 * a lost reply one more entry that `matches` than before tells that it arrived.
 */
export async function logNew({ api, profile, language, day, meal, nutrients, matches, save }: {
  api: ApiClient; profile?: UserProfile | null; language: LabelLanguage; day: string; meal: Meal;
  nutrients: Additions; matches(entry: LoggedFood): boolean; save(): Promise<unknown>;
}): Promise<Outcome> {
  const { count, arrived } = entryCounter(meal, matches);
  const diary = await createDiaryApi(api).getDiary(day).catch(() => undefined);
  if (!(await confirmNutritionLog(language, diary, nutrients, profile))) return 'cancelled';
  await confirmSave({ api, day, save, arrived: (after) => arrived(after, diary && count(diary)) });
  return 'added';
}
