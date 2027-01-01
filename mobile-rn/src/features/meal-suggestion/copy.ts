import { known } from '../diary/api';
import { showNumber, todayCopy } from '../diary/today-copy';
import { labelCopy, listed } from '../labels/copy';
import type { LabelLanguage } from '../labels/language';
import type { MainMeal, MealTotals, SuggestedItem } from './types';

export type SuggestionCopy = {
  mealTitle: Record<MainMeal, string>;
  /** On a card without a meal. */
  title: string;
  about(kcal: string): string;
  protein: string;
  salt: string;
  saturatedFat: string;
  eat: string;
  another: string;
  position(n: number, of: number): string;
  saved(meal: MainMeal): string;
  usual: string;
  aiReason: string;
  doctor: string;
  checkLabels: string;
  saltUnknown: string;
  saturatedFatUnknown: string;
  none: string;
  findFood: string;
  doneToday: string;
  adultsOnly: string;
  openProfile: string;
  condition: string;
  allergy: string;
};

export const suggestionCopy: Record<LabelLanguage, SuggestionCopy> = {
  vi: {
    mealTitle: { breakfast: 'Gợi ý bữa sáng', lunch: 'Gợi ý bữa trưa', dinner: 'Gợi ý bữa tối' },
    title: 'Gợi ý bữa ăn',
    about: (kcal) => `Khoảng ${kcal} kcal`,
    protein: 'đạm',
    salt: 'muối',
    saturatedFat: 'béo bão hoà',
    eat: 'Tôi ăn bữa này',
    another: 'Bữa khác',
    position: (n, of) => `Bữa ${n} trên ${of}`,
    saved: (meal) => `Đã ghi ${todayCopy.vi.meals[meal].toLowerCase()} vào nhật ký.`,
    usual: 'Số thường gặp, gói thật có thể khác.',
    aiReason: 'AI viết lý do.',
    doctor: 'Không thay cho bác sĩ.',
    checkLabels: 'Luôn kiểm tra nhãn nếu bạn bị dị ứng.',
    saltUnknown: 'Hôm nay có món chưa rõ lượng muối.',
    saturatedFatUnknown: 'Hôm nay có món chưa rõ lượng béo bão hoà.',
    none: 'Chưa có bữa nào hợp với bạn lúc này.',
    findFood: 'Tìm món',
    doneToday: 'Sáng mai sẽ có gợi ý mới.',
    adultsOnly: 'App chỉ gợi ý món cho người từ 18 tuổi.',
    openProfile: 'Mở Hồ sơ',
    condition: 'Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng về bữa ăn phù hợp với bạn.',
    allergy: 'App chưa kiểm tra được dị ứng bạn đã khai, nên chưa gợi ý món.',
  },
  ja: {
    mealTitle: { breakfast: '朝食のおすすめ', lunch: '昼食のおすすめ', dinner: '夕食のおすすめ' },
    title: '食事のおすすめ',
    about: (kcal) => `約${kcal} kcal`,
    protein: 'たんぱく質',
    salt: '食塩相当量',
    saturatedFat: '飽和脂肪酸',
    eat: 'これを食べる',
    another: '別の食事',
    position: (n, of) => `${of}件中${n}件目`,
    saved: (meal) => `${todayCopy.ja.meals[meal]}を記録しました。`,
    usual: '一般的な値です。実際の商品とは異なる場合があります。',
    aiReason: '理由の文はAIが作成しました。',
    doctor: '医師の診断に代わるものではありません。',
    checkLabels: 'アレルギーのある方は必ず表示をご確認ください。',
    saltUnknown: '今日の記録に、食塩の量がわからない食品があります。',
    saturatedFatUnknown: '今日の記録に、飽和脂肪酸の量がわからない食品があります。',
    none: '今のあなたに合う食事が見つかりませんでした。',
    findFood: '食品を探す',
    doneToday: '新しいおすすめは明日の朝に届きます。',
    adultsOnly: '食事のおすすめは18歳以上の方が対象です。',
    openProfile: 'プロフィールを開く',
    condition: 'ご自身に合った食事は、医師または管理栄養士にご相談ください。',
    allergy: '登録されたアレルギーをアプリで確認できないため、食事をおすすめできません。',
  },
  en: {
    mealTitle: { breakfast: 'Breakfast idea', lunch: 'Lunch idea', dinner: 'Dinner idea' },
    title: 'Meal ideas',
    about: (kcal) => `About ${kcal} kcal`,
    protein: 'protein',
    salt: 'salt',
    saturatedFat: 'saturated fat',
    eat: "I'll eat this",
    another: 'Another meal',
    position: (n, of) => `Meal ${n} of ${of}`,
    saved: (meal) => `${todayCopy.en.meals[meal]} is in your diary.`,
    usual: 'Typical figures. The real pack may differ.',
    aiReason: 'AI wrote the reason.',
    doctor: 'This does not replace a doctor.',
    checkLabels: 'Always check the label if you have an allergy.',
    saltUnknown: 'Some food you logged today has no salt figure.',
    saturatedFatUnknown: 'Some food you logged today has no saturated fat figure.',
    none: 'No meal fits you right now.',
    findFood: 'Find food',
    doneToday: 'There will be a new idea tomorrow morning.',
    adultsOnly: 'Meal ideas are only for people aged 18 and over.',
    openProfile: 'Open Profile',
    condition: 'Ask a doctor or dietitian which meals suit you.',
    allergy: 'The app cannot check the allergy you entered, so it does not suggest meals.',
  },
};

/** The figures of a meal in one line. A figure that is not known is left out. */
export function totalsText(language: LabelLanguage, totals: MealTotals): string {
  const text = suggestionCopy[language];
  const part = (value: number | null, decimals: number, write: (figure: string) => string) => {
    const figure = known(value);
    return figure === undefined ? [] : [write(showNumber(language, figure, decimals))];
  };
  return [
    ...part(totals.calories, 0, text.about),
    ...part(totals.proteinG, 0, (grams) => `${text.protein} ${grams} g`),
    ...part(totals.saltG, 1, (grams) => `${text.salt} ${grams} g`),
    ...part(totals.saturatedFatG, 1, (grams) => `${text.saturatedFat} ${grams} g`),
  ].join(' · ');
}

export function itemName(language: LabelLanguage, item: SuggestedItem): string {
  const name = language === 'ja' ? item.nameJa : item.name;
  return item.servings === 2 ? `2 × ${name}` : name;
}

/** For a screen reader: with the mark of a scanned food. */
export function spokenItem(language: LabelLanguage, item: SuggestedItem): string {
  const name = itemName(language, item);
  return item.scanned ? listed(language, [name, labelCopy[language].kind.scanned]) : name;
}
