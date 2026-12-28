import type { LabelLanguage } from '../labels/language';

type NutritionCopy = {
  title: string;
  calories: string;
  nutrients: string;
  macros: string;
  day: string;
  week: string;
  range: (from: string, to: string) => string;
  previous: string;
  next: string;
  noData: string;
  noMacros: string;
  dailyGoal: string;
  weeklyGoal: string;
  nutrient: string;
  total: string;
  goal: string;
  left: string;
  goalAmount: (grams: string) => string;
  showAll: string;
  showMain: string;
  export: string;
  exportTitle: string;
  nothingToExport: string;
  noSharing: string;
  exportFailed: string;
  date: string;
  foodName: string;
};

export const nutritionCopy: Record<LabelLanguage, NutritionCopy> = {
  vi: {
    title: 'Dinh dưỡng',
    calories: 'Calo',
    nutrients: 'Các chất',
    macros: '3 chất chính',
    day: 'Ngày',
    week: 'Tuần',
    range: (from, to) => `${from} – ${to}`,
    previous: 'Khoảng thời gian trước',
    next: 'Khoảng thời gian sau',
    noData: 'Chưa có số liệu dinh dưỡng trong thời gian này.',
    noMacros: 'Chưa có số liệu đạm, béo, bột đường trong thời gian này',
    dailyGoal: 'Mục tiêu ngày',
    weeklyGoal: 'Mục tiêu tuần',
    nutrient: 'Chất',
    total: 'Đã ăn',
    goal: 'Mức',
    left: 'Còn lại',
    goalAmount: (grams) => `Mục tiêu ${grams} g`,
    showAll: 'Xem tất cả',
    showMain: 'Thu gọn',
    export: 'Xuất file CSV',
    exportTitle: 'Xuất nhật ký dinh dưỡng',
    nothingToExport: 'Không có món nào để xuất trong thời gian này.',
    noSharing: 'Điện thoại này không chia sẻ được file.',
    exportFailed: 'Chưa xuất được file. Hãy thử lại.',
    date: 'Ngày',
    foodName: 'Tên món',
  },
  ja: {
    title: '栄養',
    calories: 'カロリー',
    nutrients: '栄養素',
    macros: 'PFCバランス',
    day: '日',
    week: '週',
    range: (from, to) => `${from}〜${to}`,
    previous: '前の期間',
    next: '次の期間',
    noData: 'この期間の栄養データはありません。',
    noMacros: 'この期間のPFCのデータはありません',
    dailyGoal: '1日の目標',
    weeklyGoal: '1週間の目標',
    nutrient: '栄養素',
    total: '摂取量',
    goal: '目安',
    left: '残り',
    goalAmount: (grams) => `目標 ${grams} g`,
    showAll: 'すべて表示',
    showMain: '主な項目だけ表示',
    export: 'CSVを書き出す',
    exportTitle: '栄養の記録を書き出す',
    nothingToExport: 'この期間に書き出せる食事の記録はありません。',
    noSharing: 'この端末ではファイルを共有できません。',
    exportFailed: '書き出せませんでした。もう一度お試しください。',
    date: '日付',
    foodName: '食品名',
  },
  en: {
    title: 'Nutrition',
    calories: 'Calories',
    nutrients: 'Nutrients',
    macros: 'Macros',
    day: 'Day',
    week: 'Week',
    range: (from, to) => `${from} – ${to}`,
    previous: 'Previous period',
    next: 'Next period',
    noData: 'No nutrition data for this period.',
    noMacros: 'No macros for this period',
    dailyGoal: 'Daily goal',
    weeklyGoal: 'Weekly goal',
    nutrient: 'Nutrient',
    total: 'Total',
    goal: 'Goal',
    left: 'Left',
    goalAmount: (grams) => `Goal ${grams} g`,
    showAll: 'Show all',
    showMain: 'Show main only',
    export: 'Export CSV',
    exportTitle: 'Nutrition export',
    nothingToExport: 'There are no foods to export for this period.',
    noSharing: 'File sharing is unavailable on this device.',
    exportFailed: 'The file could not be exported. Please try again.',
    date: 'Date',
    foodName: 'Food name',
  },
};
