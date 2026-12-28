import type { UserProfile } from '../account/api';
import { conditionsWithoutLimit } from '../account/profile-options-copy';

export const nutrientKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Any condition the person declared: the general advice to drink more may be wrong for it. */
export const hasCondition = (profile?: UserProfile | null) =>
  Boolean(profile?.conditionTypes?.some((condition) => condition.trim()));

const setByDoctor = ['protein', 'potassium', 'phosphorus'];

/**
 * The daily targets and limits that may be shown as a person's own. The server has no levels for some conditions, only
 * general ones, and a general minimum may be wrong for them.
 */
export function ownLevels(profile?: UserProfile | null) {
  const targets = profile?.nutritionTargets;
  const limits = profile?.nutritionalThresholds ?? [];
  const noLevels = Boolean(profile?.conditionTypes?.some((value) => conditionsWithoutLimit.includes(value.toLowerCase())));
  if (!noLevels) return { noLevels, targets, limits };
  return {
    noLevels,
    targets: targets && { ...targets, proteinG: undefined },
    limits: limits.flatMap((limit) => {
      const key = nutrientKey(limit.nutrient);
      if (key === 'sodium') return [{ ...limit, minAmount: null }];
      return setByDoctor.includes(key) || limit.minAmount != null ? [] : [limit];
    }),
  };
}
