import type { LabelLanguage } from '../labels/language';
import type { Meal } from './api';
import { UnknownOutcomeError } from './confirm-save';

type TodayCopy = {
  locale: string;
  tabs: { today: string; add: string; more: string };
  day: (date: Date) => string;
  previousDay: string;
  nextDay: string;
  left: (kcal: string) => string;
  over: (kcal: string) => string;
  protein: string;
  fat: string;
  carbs: string;
  salt: string;
  saltLimit: (grams: string) => string;
  saltOver: (grams: string) => string;
  /** When both numbers look the same after rounding. */
  saltJustOver: (grams: string) => string;
  unknown: string;
  loading: string;
  details: string;
  meals: Record<Meal, string>;
  add: string;
  addTo: (meal: string) => string;
  unnamed: string;
  remove: string;
  removeEntry: (name: string) => string;
  removeQuestion: string;
  cancel: string;
  water: string;
  addWater: (ml: number) => string;
  waterHistory: string;
  notes: string;
  saveNote: string;
  noteUnsaved: string;
  loadFailed: string;
  retry: string;
  saveFailed: string;
  removeFailed: string;
  saveUnknown: string;
  removeUnknown: string;
};

const weekdays = {
  vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
};
const englishDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

export const todayCopy: Record<LabelLanguage, TodayCopy> = {
  vi: {
    locale: 'vi-VN',
    tabs: { today: 'Hôm nay', add: 'Thêm', more: 'Thêm nữa' },
    day: (date) => `${weekdays.vi[date.getDay()]} ${date.getDate()}/${date.getMonth() + 1}`,
    previousDay: 'Ngày trước',
    nextDay: 'Ngày sau',
    left: (kcal) => `còn ${kcal} kcal`,
    over: (kcal) => `vượt ${kcal} kcal`,
    protein: 'Đạm',
    fat: 'Béo',
    carbs: 'Bột đường',
    salt: 'Muối',
    saltLimit: (grams) => `mức nên dưới ${grams} g`,
    saltOver: (grams) => `vượt mức ${grams} g`,
    saltJustOver: (grams) => `nhỉnh hơn mức ${grams} g`,
    unknown: 'chưa biết',
    loading: 'Đang tải',
    details: 'Mở chi tiết dinh dưỡng',
    meals: { breakfast: 'Bữa sáng', lunch: 'Bữa trưa', dinner: 'Bữa tối', snack: 'Bữa phụ' },
    add: '+ Thêm',
    addTo: (meal) => `Thêm vào ${meal.toLowerCase()}`,
    unnamed: 'Món không tên',
    remove: 'Xoá',
    removeEntry: (name) => `Xoá ${name}`,
    removeQuestion: 'Xoá món này?',
    cancel: 'Huỷ',
    water: 'Nước',
    addWater: (ml) => `Thêm ${ml} ml nước`,
    waterHistory: 'Mở lịch sử nước',
    notes: 'Ghi chú',
    saveNote: 'Lưu ghi chú',
    noteUnsaved: 'Ghi chú của ngày này chưa lưu.',
    loadFailed: 'Chưa tải được số liệu mới nhất.',
    retry: 'Thử lại',
    saveFailed: 'Chưa lưu được. Hãy thử lại.',
    removeFailed: 'Chưa xoá được. Hãy thử lại.',
    saveUnknown: 'Chưa rõ đã lưu chưa. Hãy kiểm tra lại.',
    removeUnknown: 'Chưa rõ đã xoá chưa. Hãy kiểm tra lại.',
  },
  ja: {
    locale: 'ja-JP',
    tabs: { today: '今日', add: '追加', more: 'その他' },
    day: (date) => `${date.getMonth() + 1}/${date.getDate()}(${weekdays.ja[date.getDay()]})`,
    previousDay: '前の日',
    nextDay: '次の日',
    left: (kcal) => `残り ${kcal} kcal`,
    over: (kcal) => `${kcal} kcal 超過`,
    protein: 'たんぱく質',
    fat: '脂質',
    carbs: '炭水化物',
    salt: '食塩相当量',
    saltLimit: (grams) => `目安 ${grams} g 未満`,
    saltOver: (grams) => `目安の ${grams} g を超過`,
    saltJustOver: (grams) => `目安の ${grams} g をわずかに超過`,
    unknown: '不明',
    loading: '読み込み中',
    details: '栄養の詳細を開く',
    meals: { breakfast: '朝食', lunch: '昼食', dinner: '夕食', snack: '間食' },
    add: '+ 追加',
    addTo: (meal) => `${meal}に追加`,
    unnamed: '名前のない食品',
    remove: '削除',
    removeEntry: (name) => `${name}を削除`,
    removeQuestion: 'この記録を削除しますか？',
    cancel: 'キャンセル',
    water: '水分',
    addWater: (ml) => `水を${ml} ml追加`,
    waterHistory: '水分の履歴を開く',
    notes: 'メモ',
    saveNote: 'メモを保存',
    noteUnsaved: 'この日のメモはまだ保存されていません。',
    loadFailed: '最新のデータを読み込めませんでした。',
    retry: 'もう一度試す',
    saveFailed: '保存できませんでした。もう一度お試しください。',
    removeFailed: '削除できませんでした。もう一度お試しください。',
    saveUnknown: '保存できたか確認できません。もう一度ご確認ください。',
    removeUnknown: '削除できたか確認できません。もう一度ご確認ください。',
  },
  en: {
    locale: 'en-US',
    tabs: { today: 'Today', add: 'Add', more: 'More' },
    day: (date) => englishDay.format(date),
    previousDay: 'Previous day',
    nextDay: 'Next day',
    left: (kcal) => `${kcal} kcal left`,
    over: (kcal) => `${kcal} kcal over`,
    protein: 'Protein',
    fat: 'Fat',
    carbs: 'Carbs',
    salt: 'Salt',
    saltLimit: (grams) => `best under ${grams} g`,
    saltOver: (grams) => `over the ${grams} g limit`,
    saltJustOver: (grams) => `just over the ${grams} g limit`,
    unknown: 'unknown',
    loading: 'Loading',
    details: 'Opens nutrition details',
    meals: { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' },
    add: '+ Add',
    addTo: (meal) => `Add to ${meal.toLowerCase()}`,
    unnamed: 'Unnamed food',
    remove: 'Remove',
    removeEntry: (name) => `Remove ${name}`,
    removeQuestion: 'Remove this food?',
    cancel: 'Cancel',
    water: 'Water',
    addWater: (ml) => `Add ${ml} ml of water`,
    waterHistory: 'Opens water history',
    notes: 'Notes',
    saveNote: 'Save note',
    noteUnsaved: 'The note for this day is not saved yet.',
    loadFailed: 'Could not load the latest figures.',
    retry: 'Try again',
    saveFailed: 'Could not save. Please try again.',
    removeFailed: 'Could not remove it. Please try again.',
    saveUnknown: 'Not sure whether it was saved. Please check.',
    removeUnknown: 'Not sure whether it was removed. Please check.',
  },
};

/** Whole numbers, or a fixed number of decimals. "—" when the value is not known. */
export function showNumber(language: LabelLanguage, value: number | undefined, decimals = 0) {
  if (value === undefined) return '—';
  return new Intl.NumberFormat(todayCopy[language].locale, {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  }).format(value);
}

/** The same text for a screen reader, which would skip the dash of an unknown value. */
export function spoken(language: LabelLanguage, text: string) {
  return text.replaceAll('—', todayCopy[language].unknown);
}

/** What to say about a failed `confirmSave`. */
export function failureText(language: LabelLanguage, error: unknown, action: 'save' | 'remove' = 'save') {
  return todayCopy[language][`${action}${error instanceof UnknownOutcomeError ? 'Unknown' : 'Failed'}`];
}
