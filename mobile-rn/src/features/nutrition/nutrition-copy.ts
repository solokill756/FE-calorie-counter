import type { LabelLanguage } from '../labels/language';

type NutritionCopy = {
  title: string;
  day: string;
  week: string;
  range: (from: string, to: string) => string;
  previous: string;
  next: string;
  noData: string;
  dailyGoal: string;
  weeklyGoal: string;
  showAll: string;
  showMain: string;
  export: string;
  exportTitle: string;
  nothingToExport: string;
  noSharing: string;
  exportFailed: string;
  date: string;
  foodName: string;
  eaten: string;
  /** When a food had no figure. */
  eatenAtLeast: string;
  level: (kcal: string) => string;
  left: (amount: string) => string;
  over: (amount: string) => string;
  /** For what one should reach, such as fiber. */
  toGo: (amount: string) => string;
  reached: string;
  energyFrom: (shares: string) => string;
  others: string;
  noLevels: string;
};

export const nutritionCopy: Record<LabelLanguage, NutritionCopy> = {
  vi: {
    title: 'Dinh dưỡng',
    day: 'Ngày',
    week: 'Tuần',
    range: (from, to) => `${from} – ${to}`,
    previous: 'Khoảng thời gian trước',
    next: 'Khoảng thời gian sau',
    noData: 'Chưa có số liệu dinh dưỡng trong thời gian này.',
    dailyGoal: 'Mục tiêu ngày',
    weeklyGoal: 'Mục tiêu tuần',
    showAll: 'Xem tất cả',
    showMain: 'Thu gọn',
    export: 'Xuất file CSV',
    exportTitle: 'Xuất nhật ký dinh dưỡng',
    nothingToExport: 'Không có món nào để xuất trong thời gian này.',
    noSharing: 'Điện thoại này không chia sẻ được file.',
    exportFailed: 'Chưa xuất được file. Hãy thử lại.',
    date: 'Ngày',
    foodName: 'Tên món',
    eaten: 'kcal đã ăn',
    eatenAtLeast: 'kcal đã ăn, ít nhất',
    level: (kcal) => `mức ${kcal}`,
    left: (amount) => `còn ${amount}`,
    over: (amount) => `vượt ${amount}`,
    toGo: (amount) => `cần thêm ${amount}`,
    reached: 'đã đủ',
    energyFrom: (shares) => `Năng lượng từ: ${shares}`,
    others: 'Chất khác',
    noLevels: 'Bạn chưa đặt mức cho các chất này.',
  },
  ja: {
    title: '栄養',
    day: '日',
    week: '週',
    range: (from, to) => `${from}〜${to}`,
    previous: '前の期間',
    next: '次の期間',
    noData: 'この期間の栄養データはありません。',
    dailyGoal: '1日の目標',
    weeklyGoal: '1週間の目標',
    showAll: 'すべて表示',
    showMain: '主な項目だけ表示',
    export: 'CSVを書き出す',
    exportTitle: '栄養の記録を書き出す',
    nothingToExport: 'この期間に書き出せる食事の記録はありません。',
    noSharing: 'この端末ではファイルを共有できません。',
    exportFailed: '書き出せませんでした。もう一度お試しください。',
    date: '日付',
    foodName: '食品名',
    eaten: 'kcal 摂取',
    eatenAtLeast: 'kcal 以上を摂取',
    level: (kcal) => `目標 ${kcal}`,
    left: (amount) => `残り ${amount}`,
    over: (amount) => `${amount} 超過`,
    toGo: (amount) => `あと ${amount}`,
    reached: '達成',
    energyFrom: (shares) => `PFCバランス: ${shares}`,
    others: 'その他の栄養素',
    noLevels: 'これらの栄養素の目安は設定されていません。',
  },
  en: {
    title: 'Nutrition',
    day: 'Day',
    week: 'Week',
    range: (from, to) => `${from} – ${to}`,
    previous: 'Previous period',
    next: 'Next period',
    noData: 'No nutrition data for this period.',
    dailyGoal: 'Daily goal',
    weeklyGoal: 'Weekly goal',
    showAll: 'Show all',
    showMain: 'Show main only',
    export: 'Export CSV',
    exportTitle: 'Nutrition export',
    nothingToExport: 'There are no foods to export for this period.',
    noSharing: 'File sharing is unavailable on this device.',
    exportFailed: 'The file could not be exported. Please try again.',
    date: 'Date',
    foodName: 'Food name',
    eaten: 'kcal eaten',
    eatenAtLeast: 'kcal eaten, at least',
    level: (kcal) => `goal ${kcal}`,
    left: (amount) => `${amount} left`,
    over: (amount) => `${amount} over`,
    toGo: (amount) => `${amount} to go`,
    reached: 'reached',
    energyFrom: (shares) => `Energy from: ${shares}`,
    others: 'Other nutrients',
    noLevels: 'You have not set levels for these.',
  },
};
