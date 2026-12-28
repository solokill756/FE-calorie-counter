import { uiCopy } from '../../components/ui-copy';
import { isServing } from '../food/serving-unit';
import { parseLocalDate } from '../../lib/local-date';
import type { LabelLanguage } from '../labels/language';
import type { Meal, RecentEntry } from './api';
import { isReusedId, UnknownOutcomeError } from './confirm-save';

type TodayCopy = {
  locale: string;
  tabs: { today: string; add: string; more: string };
  day: (date: Date) => string;
  dayWithYear: (date: Date) => string;
  previousDay: string;
  nextDay: string;
  left: (kcal: string) => string;
  over: (kcal: string) => string;
  /** Under the number in the ring. */
  kcalLeft: string;
  kcalOver: string;
  /** When a food had no figure. */
  kcalOverAtLeast: string;
  kcalEaten: string;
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
  addTo: (meal: string) => string;
  unnamed: string;
  remove: string;
  /** What a tap on an entry opens. */
  editEntry: string;
  removeQuestion: string;
  cancel: string;
  water: string;
  addWater: (ml: number) => string;
  waterHistory: string;
  notes: string;
  /** Opens the field; `writeNote` is what a screen reader says for it. */
  write: string;
  writeNote: string;
  saveNote: string;
  noteUnsaved: string;
  loadFailed: string;
  retry: string;
  saveFailed: string;
  removeFailed: string;
  saveUnknown: string;
  removeUnknown: string;
  close: string;
  servings: string;
  lessServings: string;
  moreServings: string;
  /** How much of the day's salt limit one entry is. */
  saltShare: (percent: string) => string;
  saltShareOver: (grams: string) => string;
  servingSize: (unit?: string) => string;
  meal: string;
  save: string;
  saving: string;
  entryGone: string;
  /** Copies a meal from the day before the one on screen. */
  copyYesterday: string;
  copyFrom: (day: string) => string;
  copyFailed: string;
  copyUnknown: string;
  copyNothing: string;
  again: string;
  againEntry: (name: string) => string;
  againEmpty: string;
  portions: (count: string) => string;
  /** `place` comes from `mealPlace`. */
  added: (name: string, place: string) => string;
  /** An earlier try, whose reply was lost, had arrived. */
  alreadyThere: (name: string, place: string) => string;
  /** The same for water, whose earlier try got no answer. */
  waterCounted: string;
  addFailed: (name: string, place: string) => string;
  addUnknown: (name: string, place: string) => string;
  /** What the server takes as one addition of water. */
  waterRange: string;
  /** The question before a day goes over its limits. */
  overLimits: string;
  overLimit: (amount: string, limit: string, unit: string) => string;
  /** When both numbers look the same after rounding. */
  justOverLimit: (limit: string, unit: string) => string;
  addAnyway: string;
};

const weekdays = {
  vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
};
/** The short name of the weekday, as under a chart. */
export function weekday(language: LabelLanguage, date: Date) {
  return language === 'en' ? englishWeekday.format(date) : weekdays[language][date.getDay()];
}
const englishWeekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const englishDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

export const todayCopy: Record<LabelLanguage, TodayCopy> = {
  vi: {
    locale: 'vi-VN',
    tabs: { today: 'Hôm nay', add: 'Thêm', more: 'Thêm nữa' },
    day: (date) => `${weekdays.vi[date.getDay()]} ${date.getDate()}/${date.getMonth() + 1}`,
    dayWithYear: (date) => `${todayCopy.vi.day(date)}/${date.getFullYear()}`,
    previousDay: 'Ngày trước',
    nextDay: 'Ngày sau',
    left: (kcal) => `còn ${kcal} kcal`,
    over: (kcal) => `vượt ${kcal} kcal`,
    kcalLeft: 'kcal còn lại',
    kcalOver: 'kcal vượt mức',
    kcalOverAtLeast: 'kcal vượt mức, ít nhất',
    kcalEaten: 'kcal đã ăn',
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
    addTo: (meal) => `Thêm vào ${meal.toLowerCase()}`,
    unnamed: 'Món không tên',
    remove: 'Xoá',
    editEntry: 'Sửa hoặc xoá',
    removeQuestion: 'Xoá món này?',
    cancel: 'Huỷ',
    water: 'Nước',
    addWater: (ml) => `Thêm ${ml} ml nước`,
    waterHistory: 'Mở lịch sử nước',
    notes: 'Ghi chú',
    write: 'Viết',
    writeNote: 'Viết ghi chú',
    saveNote: 'Lưu ghi chú',
    noteUnsaved: 'Ghi chú của ngày này chưa lưu.',
    loadFailed: 'Chưa tải được số liệu mới nhất.',
    retry: 'Thử lại',
    saveFailed: 'Chưa lưu được. Hãy thử lại.',
    removeFailed: 'Chưa xoá được. Hãy thử lại.',
    saveUnknown: 'Chưa rõ đã lưu chưa. Hãy kiểm tra lại.',
    removeUnknown: 'Chưa rõ đã xoá chưa. Hãy kiểm tra lại.',
    close: 'Đóng',
    servings: 'Số phần',
    lessServings: 'Bớt nửa phần',
    moreServings: 'Thêm nửa phần',
    saltShare: (percent) => `Bằng ${percent}% mức muối cả ngày`,
    saltShareOver: (grams) => `Riêng món này đã vượt mức muối cả ngày (${grams} g)`,
    servingSize: (unit) => `Lượng mỗi phần${unit ? ` (${unit})` : ''}`,
    meal: 'Bữa',
    save: 'Lưu',
    saving: 'Đang lưu',
    entryGone: 'Món này không còn trong nhật ký.',
    copyYesterday: 'Chép từ hôm qua',
    copyFrom: (day) => `Chép từ ${day}`,
    copyFailed: 'Chưa chép được. Hãy thử lại.',
    copyUnknown: 'Mất kết nối, chưa rõ đã chép hay chưa. Thử lại cũng chỉ chép một lần.',
    copyNothing: 'Chưa chép được: bữa này của ngày trước đó không còn món nào.',
    again: 'Ăn lại',
    againEntry: (name) => `Ăn lại ${name}`,
    againEmpty: 'Chưa ghi món nào trong 30 ngày qua.',
    portions: (count) => `${count} phần`,
    added: (name, place) => `Đã thêm ${name} vào ${place}.`,
    alreadyThere: (name, place) => `${name} đã có trong ${place} từ lần bấm trước. Hãy thêm lại nếu bạn muốn một phần nữa.`,
    waterCounted: 'Nước của lần bấm trước đã được tính một lần. Bấm lại nếu bạn muốn thêm nữa.',
    addFailed: (name, place) => `Chưa thêm được ${name} vào ${place}. Hãy thử lại.`,
    addUnknown: (name, place) => `Mất kết nối, chưa rõ đã thêm ${name} vào ${place} hay chưa. Thử lại cũng chỉ thêm một lần.`,
    waterRange: 'Mỗi lần thêm được từ 50 đến 3.000 ml.',
    overLimits: 'Vượt mức trong ngày',
    overLimit: (amount, limit, unit) => `${amount} ${unit}, mức là ${limit} ${unit}`,
    justOverLimit: (limit, unit) => `nhỉnh hơn mức ${limit} ${unit}`,
    addAnyway: 'Vẫn ghi',
  },
  ja: {
    locale: 'ja-JP',
    tabs: { today: '今日', add: '追加', more: 'その他' },
    day: (date) => `${date.getMonth() + 1}/${date.getDate()}(${weekdays.ja[date.getDay()]})`,
    dayWithYear: (date) => `${date.getFullYear()}/${todayCopy.ja.day(date)}`,
    previousDay: '前の日',
    nextDay: '次の日',
    left: (kcal) => `残り ${kcal} kcal`,
    over: (kcal) => `${kcal} kcal 超過`,
    kcalLeft: '残り kcal',
    kcalOver: 'kcal 超過',
    kcalOverAtLeast: 'kcal 以上超過',
    kcalEaten: 'kcal 摂取',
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
    addTo: (meal) => `${meal}に追加`,
    unnamed: '名前のない食品',
    remove: '削除',
    editEntry: '編集または削除',
    removeQuestion: 'この記録を削除しますか？',
    cancel: 'キャンセル',
    water: '水分',
    addWater: (ml) => `水を${ml} ml追加`,
    waterHistory: '水分の履歴を開く',
    notes: 'メモ',
    write: '書く',
    writeNote: 'メモを書く',
    saveNote: 'メモを保存',
    noteUnsaved: 'この日のメモはまだ保存されていません。',
    loadFailed: '最新のデータを読み込めませんでした。',
    retry: 'もう一度試す',
    saveFailed: '保存できませんでした。もう一度お試しください。',
    removeFailed: '削除できませんでした。もう一度お試しください。',
    saveUnknown: '保存できたか確認できません。もう一度ご確認ください。',
    removeUnknown: '削除できたか確認できません。もう一度ご確認ください。',
    close: '閉じる',
    servings: '数量（食分）',
    lessServings: '0.5食分減らす',
    moreServings: '0.5食分増やす',
    saltShare: (percent) => `1日の食塩の目安の${percent}%`,
    saltShareOver: (grams) => `この食品だけで1日の食塩の目安（${grams} g）を超えています`,
    servingSize: (unit) => `1食分の量${unit ? `（${unit}）` : ''}`,
    meal: '食事',
    save: '保存',
    saving: '保存中',
    entryGone: 'この記録はもうありません。',
    copyYesterday: '昨日からコピー',
    copyFrom: (day) => `${day}からコピー`,
    copyFailed: 'コピーできませんでした。もう一度お試しください。',
    copyUnknown: '通信が切れたため、コピーできたか確認できません。もう一度試しても、二重にはコピーされません。',
    copyNothing: 'コピーできませんでした。前の日のこの食事には、もう記録がありません。',
    again: 'もう一度食べる',
    againEntry: (name) => `${name}をもう一度追加`,
    againEmpty: '過去30日間の食事の記録はありません。',
    portions: (count) => `${count}食分`,
    added: (name, place) => `${place}に${name}を追加しました。`,
    alreadyThere: (name, place) => `${name}は前回の操作で${place}に追加済みです。もう1つ追加する場合は、もう一度追加してください。`,
    waterCounted: '前回押した分の水は1回分だけ記録されています。さらに追加する場合は、もう一度押してください。',
    addFailed: (name, place) => `${place}に${name}を追加できませんでした。もう一度お試しください。`,
    addUnknown: (name, place) =>
      `通信が切れたため、${place}に${name}を追加できたか確認できません。もう一度試しても、二重には追加されません。`,
    waterRange: '1回に追加できるのは50〜3,000 mlです。',
    overLimits: '1日の目安を超えます',
    overLimit: (amount, limit, unit) => `${amount} ${unit}（目安 ${limit} ${unit}）`,
    justOverLimit: (limit, unit) => `目安の ${limit} ${unit} をわずかに超過`,
    addAnyway: 'それでも記録する',
  },
  en: {
    locale: 'en-US',
    tabs: { today: 'Today', add: 'Add', more: 'More' },
    day: (date) => englishDay.format(date),
    dayWithYear: (date) => `${englishDay.format(date)}, ${date.getFullYear()}`,
    previousDay: 'Previous day',
    nextDay: 'Next day',
    left: (kcal) => `${kcal} kcal left`,
    over: (kcal) => `${kcal} kcal over`,
    kcalLeft: 'kcal left',
    kcalOver: 'kcal over',
    kcalOverAtLeast: 'kcal over, at least',
    kcalEaten: 'kcal eaten',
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
    addTo: (meal) => `Add to ${meal.toLowerCase()}`,
    unnamed: 'Unnamed food',
    remove: 'Remove',
    editEntry: 'Edit or remove',
    removeQuestion: 'Remove this food?',
    cancel: 'Cancel',
    water: 'Water',
    addWater: (ml) => `Add ${ml} ml of water`,
    waterHistory: 'Opens water history',
    notes: 'Notes',
    write: 'Write',
    writeNote: 'Write a note',
    saveNote: 'Save note',
    noteUnsaved: 'The note for this day is not saved yet.',
    loadFailed: 'Could not load the latest figures.',
    retry: 'Try again',
    saveFailed: 'Could not save. Please try again.',
    removeFailed: 'Could not remove it. Please try again.',
    saveUnknown: 'Not sure whether it was saved. Please check.',
    removeUnknown: 'Not sure whether it was removed. Please check.',
    close: 'Close',
    servings: 'Servings',
    lessServings: 'Half a serving less',
    moreServings: 'Half a serving more',
    saltShare: (percent) => `${percent}% of the salt limit for a day`,
    saltShareOver: (grams) => `This food alone is over the salt limit for a day (${grams} g)`,
    servingSize: (unit) => `Serving size${unit ? ` (${unit})` : ''}`,
    meal: 'Meal',
    save: 'Save',
    saving: 'Saving',
    entryGone: 'This food is no longer in the diary.',
    copyYesterday: 'Copy from yesterday',
    copyFrom: (day) => `Copy from ${day}`,
    copyFailed: 'Could not copy it. Please try again.',
    copyUnknown: 'The connection was lost, so it may have been copied already. Trying again will not copy it twice.',
    copyNothing: 'Could not copy it: this meal has no food left on the day before.',
    again: 'Eat again',
    againEntry: (name) => `Eat ${name} again`,
    againEmpty: 'Nothing logged in the last 30 days.',
    portions: (count) => `${count} ${count === '1' ? 'serving' : 'servings'}`,
    added: (name, place) => `Added ${name} to ${place}.`,
    alreadyThere: (name, place) => `${name} is already in ${place} from your earlier tap. Add it again if you want another.`,
    waterCounted: 'The water from your earlier tap has been counted once. Tap again to add more.',
    addFailed: (name, place) => `Could not add ${name} to ${place}. Please try again.`,
    addUnknown: (name, place) =>
      `The connection was lost, so ${name} may already be in ${place}. Trying again will not add it twice.`,
    waterRange: 'You can add 50 to 3,000 ml at a time.',
    overLimits: 'Daily limits exceeded',
    overLimit: (amount, limit, unit) => `${amount} of ${limit} ${unit}`,
    justOverLimit: (limit, unit) => `just over ${limit} ${unit}`,
    addAnyway: 'Log anyway',
  },
};

/** The day of a date key, with its year when that is another one. */
export function keyDay(language: LabelLanguage, key: string) {
  const date = parseLocalDate(key);
  if (!date) return key;
  const { day, dayWithYear } = todayCopy[language];
  return date.getFullYear() === new Date().getFullYear() ? day(date) : dayWithYear(date);
}

/** Whole numbers, or a fixed number of decimals. "—" when the value is not known. */
export function showNumber(language: LabelLanguage, value: number | undefined, decimals = 0) {
  if (value === undefined) return '—';
  return new Intl.NumberFormat(todayCopy[language].locale, {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  }).format(value);
}

/** With one decimal at most. */
export function shortNumber(language: LabelLanguage, value: number) {
  return new Intl.NumberFormat(todayCopy[language].locale, { maximumFractionDigits: 1 }).format(value);
}

/** The same text for a screen reader, which would skip the dash of an unknown value. */
export function spoken(language: LabelLanguage, text: string) {
  return text.replaceAll('—', todayCopy[language].unknown);
}

/** A number for an input: no grouping, and the decimal sign of the language. */
export function typedNumber(language: LabelLanguage, value: number) {
  return language === 'vi' ? String(value).replace('.', ',') : String(value);
}

/** Energy and salt, for an entry. */
export function figuresText(language: LabelLanguage, calories: number | undefined, saltGrams: number | undefined) {
  const salt = showNumber(language, saltGrams, 1) + (saltGrams === undefined ? '' : ' g');
  return `${showNumber(language, calories)} kcal · ${todayCopy[language].salt} ${salt}`;
}

export function amountText(language: LabelLanguage, { servings, size, unit }: RecentEntry['amount']) {
  const count = typedNumber(language, servings);
  // A saved meal is logged with the unit "meal" and size 1.
  if (size === undefined || unit === 'meal' || (size === 1 && isServing(unit))) return todayCopy[language].portions(count);
  const serving = isServing(unit) ? todayCopy[language].portions(typedNumber(language, size))
    : [typedNumber(language, size), unit].filter(Boolean).join(' ');
  return servings === 1 ? serving : `${count} × ${serving}`;
}

/** A meal inside a sentence, with its day when that is not today (`useOtherDay`). */
export function mealPlace(language: LabelLanguage, meal: Meal, otherDay?: string) {
  return todayCopy[language].meals[meal].toLowerCase() + (otherDay ? ` (${otherDay})` : '');
}

/** What to say about a failed `confirmSave`. */
export function failureText(language: LabelLanguage, error: unknown, action: 'save' | 'remove' | 'copy' = 'save') {
  if (isReusedId(error)) return uiCopy[language].reused;
  return todayCopy[language][`${action}${error instanceof UnknownOutcomeError ? 'Unknown' : 'Failed'}`];
}
