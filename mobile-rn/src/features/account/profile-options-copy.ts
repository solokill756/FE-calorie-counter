import type { LabelLanguage } from '../labels/language';
import type { GoalType } from '../profile/api';
import type { activityOptions, allergyNames, conditions, genderOptions } from './onboarding';

type Keys<List extends readonly (readonly [string, string])[]> = List[number][0];

type OptionsCopy = {
  sex: Record<(typeof genderOptions)[number], string>;
  goals: Record<GoalType, string>;
  activity: Record<Keys<typeof activityOptions>, string>;
  allergies: Record<(typeof allergyNames)[number], string>;
  conditions: Record<Keys<typeof conditions>, string>;
  noConditionLimit: string;
};

export const conditionsWithoutLimit: readonly string[] = ['kidney_disease', 'thyroid'];

export const profileOptionsCopy: Record<LabelLanguage, OptionsCopy> = {
  vi: {
    sex: { male: 'Nam', female: 'Nữ' },
    goals: {
      weight_loss: 'Giảm cân', maintenance: 'Giữ cân', weight_gain: 'Tăng cân', muscle_gain: 'Tăng cơ',
      modify_diet: 'Điều chỉnh chế độ ăn', plan_meals: 'Lên thực đơn', manage_stress: 'Kiểm soát căng thẳng',
      stay_active: 'Duy trì vận động',
    },
    activity: {
      sedentary: 'Ít vận động', light: 'Vận động nhẹ', moderate: 'Vận động vừa', active: 'Vận động nhiều',
      very_active: 'Vận động rất nhiều',
    },
    allergies: {
      Peanuts: 'Đậu phộng', 'Tree nuts': 'Các loại hạt (hạt điều, hạnh nhân, óc chó…)', 'Milk or lactose': 'Sữa hoặc lactose', Eggs: 'Trứng',
      Fish: 'Cá', Shellfish: 'Tôm, cua, sò, ốc', Soy: 'Đậu nành', 'Wheat or gluten': 'Lúa mì hoặc gluten',
      Sesame: 'Mè (vừng)', 'Buckwheat (soba)': 'Kiều mạch (mì soba)',
    },
    conditions: {
      hypertension: 'Tăng huyết áp', diabetes: 'Tiểu đường', heart_disease: 'Bệnh tim',
      kidney_disease: 'Bệnh thận', thyroid: 'Bệnh tuyến giáp', high_cholesterol: 'Mỡ máu cao',
    },
    noConditionLimit: 'App không có mức riêng cho bệnh này. Hãy hỏi bác sĩ.',
  },
  ja: {
    sex: { male: '男性', female: '女性' },
    goals: {
      weight_loss: '体重を減らす', maintenance: '体重を維持する', weight_gain: '体重を増やす', muscle_gain: '筋肉をつける',
      modify_diet: '食事を見直す', plan_meals: '献立を立てる', manage_stress: 'ストレスを管理する', stay_active: '活動的に過ごす',
    },
    activity: {
      sedentary: 'ほとんど動かない（座っていることが多い）', light: '少し動く', moderate: 'ふつうに動く', active: 'よく動く',
      very_active: 'とてもよく動く',
    },
    allergies: {
      Peanuts: 'ピーナッツ', 'Tree nuts': '木の実類', 'Milk or lactose': '乳・乳糖', Eggs: '卵', Fish: '魚',
      Shellfish: 'えび・かに・貝類', Soy: '大豆', 'Wheat or gluten': '小麦・グルテン', Sesame: 'ごま',
      'Buckwheat (soba)': 'そば',
    },
    conditions: {
      hypertension: '高血圧', diabetes: '糖尿病', heart_disease: '心臓病', kidney_disease: '腎臓病',
      thyroid: '甲状腺の病気', high_cholesterol: '高コレステロール',
    },
    noConditionLimit: 'このアプリには、この病気向けの目安はありません。医師に相談してください。',
  },
  en: {
    sex: { male: 'Male', female: 'Female' },
    goals: {
      weight_loss: 'Lose weight', maintenance: 'Maintain weight', weight_gain: 'Gain weight', muscle_gain: 'Gain muscle',
      modify_diet: 'Modify my diet', plan_meals: 'Plan meals', manage_stress: 'Manage stress', stay_active: 'Stay active',
    },
    activity: {
      sedentary: 'Sedentary', light: 'Lightly active', moderate: 'Moderately active', active: 'Very active',
      very_active: 'Extremely active',
    },
    allergies: {
      Peanuts: 'Peanuts', 'Tree nuts': 'Tree nuts', 'Milk or lactose': 'Milk or lactose', Eggs: 'Eggs', Fish: 'Fish',
      Shellfish: 'Shellfish', Soy: 'Soy', 'Wheat or gluten': 'Wheat or gluten', Sesame: 'Sesame',
      'Buckwheat (soba)': 'Buckwheat (soba)',
    },
    conditions: {
      hypertension: 'High blood pressure', diabetes: 'Diabetes', heart_disease: 'Heart disease',
      kidney_disease: 'Kidney disease', thyroid: 'Thyroid disorder', high_cholesterol: 'High cholesterol',
    },
    noConditionLimit: 'The app has no separate limits for this condition. Ask your doctor.',
  },
};

// Width, case, how an accent is composed and the two kana scripts do not change which food is named. Accents do.
const plain = (value: string) => value.normalize('NFKC').trim().toLowerCase()
  .replace(/[ァ-ヶ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) - 0x60));

// Names no label lists.
const synonyms: [string, (typeof allergyNames)[number]][] = [
  ['蕎麦', 'Buckwheat (soba)'], ['たまご', 'Eggs'], ['玉子', 'Eggs'], ['egg', 'Eggs'], ['牛乳', 'Milk or lactose'],
  ['くるみ', 'Tree nuts'], ['peanut', 'Peanuts'], ['lạc', 'Peanuts'], ['落花生', 'Peanuts'], ['ピーナツ', 'Peanuts'],
  ['胡麻', 'Sesame'],
];

const seafood = ['hải sản', 'đồ biển', 'seafood', 'シーフード', '魚介', '魚介類', '海鮮'];

/** A label, what stands before and inside its brackets, and each of the names it lists. */
const namesIn = (label: string) =>
  [label, ...label.split(/[()（）,、・…]| or | hoặc /)].map(plain).filter(Boolean);

const allergyValues = new Map<string, readonly string[]>([
  ...Object.values(profileOptionsCopy).flatMap(({ allergies }) => Object.entries(allergies).flatMap(([value, label]) =>
    [...namesIn(value), ...namesIn(label)].map((name) => [name, [value]] as const))),
  ...synonyms.map(([name, value]) => [plain(name), [value]] as const),
  ...seafood.map((name) => [plain(name), ['Fish', 'Shellfish']] as const),
]);

/**
 * The values to store for a typed allergy: the listed ones when it is named in any of the three languages, so that the
 * server knows them. Anything else stays as typed.
 */
export function allergyValuesOf(typed: string): string[] {
  return [...(allergyValues.get(plain(typed)) ?? [typed.trim()])];
}

/** The label of a stored value. A value the app does not offer, such as a typed allergy, is shown as it is. */
export function optionLabel(labels: Record<string, string>, value: string) {
  const key = Object.keys(labels).find((name) => name.toLowerCase() === value.toLowerCase());
  return key ? labels[key] : value.replaceAll('_', ' ');
}
