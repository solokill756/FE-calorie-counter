import { Alert } from 'react-native';
import type { UserProfile } from '../account/api';
import type { Diary } from '../diary/api';
import { todayCopy } from '../diary/today-copy';
import type { LabelLanguage } from '../labels/language';
import { projectedWarnings, type Additions } from './warnings';

/** Asks before a day goes over its limits. A day that could not be read asks nothing. */
export async function confirmNutritionLog(
  language: LabelLanguage, diary: Diary | undefined, values: Additions, profile?: UserProfile | null,
) {
  const warnings = diary ? projectedWarnings(language, diary, values, profile) : [];
  if (!warnings.length) return true;
  const t = todayCopy[language];
  return new Promise<boolean>((resolve) => {
    Alert.alert(t.overLimits, warnings.join('\n'), [
      { text: t.cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: t.addAnyway, onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

/** For a request that can be tried again: who agreed once is not asked again. */
export async function agreeOnce(
  request: { agreed?: boolean }, language: LabelLanguage, diary: Diary | undefined, values: Additions, profile?: UserProfile | null,
) {
  if (!diary || request.agreed) return true;
  if (!(await confirmNutritionLog(language, diary, values, profile))) return false;
  request.agreed = projectedWarnings(language, diary, values, profile).length > 0;
  return true;
}
