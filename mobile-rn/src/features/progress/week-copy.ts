import type { LabelLanguage } from '../labels/language';

type WeekCopy = {
  locale: string;
  week: string;
  weight: string;
  thisWeek: string;
  period: string;
  logged: (days: number) => string;
  atLeast: (value: string) => string;
  atLeastNote: string;
  weightChange: string;
  emptyWeek: string;
  logMeal: string;
  todayOnly: string;
  weightNeedsTwo: string;
  weightRange: string;
  energyChart: string;
  saltChart: string;
  weightChart: string;
  noData: string;
  recordWeight: string;
  noWeights: string;
  recentWeights: string;
  edit: string;
  loadMore: string;
  /** Under the average energy and salt of the week. */
  kcalPerDay: string;
  perDay: string;
  energyLimit: (kcal: string) => string;
};

export const weekCopy: Record<LabelLanguage, WeekCopy> = {
  vi: {
    locale: 'vi-VN',
    week: 'Tuần này',
    weight: 'Cân nặng',
    thisWeek: '7 ngày qua',
    period: 'Tính 7 ngày trước hôm nay.',
    logged: (days) => `${days} trên 7 ngày có ghi`,
    atLeast: (value) => `ít nhất ${value}`,
    atLeastNote: '“Ít nhất” vì chỉ tính những gì bạn đã ghi, và món không có số liệu muối thì không được cộng.',
    weightChange: 'Thay đổi cân nặng',
    emptyWeek: 'Chưa có món nào trong 7 ngày qua.',
    logMeal: 'Ghi một bữa ăn',
    todayOnly: 'Hôm nay chưa tính vào đây. Từ ngày mai sẽ có số trung bình.',
    weightNeedsTwo: 'Cần ít nhất hai lần cân trong 7 ngày này.',
    weightRange: 'Nhập cân nặng từ 20 đến 400 kg.',
    energyChart: 'Năng lượng (kcal)',
    saltChart: 'Muối (g)',
    weightChart: 'Cân nặng (kg)',
    noData: 'Chưa có số liệu.',
    recordWeight: 'Ghi cân nặng',
    noWeights: 'Chưa ghi lần cân nào.',
    recentWeights: 'Các lần cân gần đây (kg)',
    edit: 'Sửa lần cân',
    loadMore: 'Xem thêm',
    kcalPerDay: 'kcal mỗi ngày, ít nhất',
    perDay: 'mỗi ngày, ít nhất',
    energyLimit: (kcal) => `mức của bạn ${kcal} kcal`,
  },
  ja: {
    locale: 'ja-JP',
    week: '今週',
    weight: '体重',
    thisWeek: '直近7日間',
    period: '今日を除く直近7日間です。',
    logged: (days) => `7日中${days}日記録`,
    atLeast: (value) => `少なくとも${value}`,
    atLeastNote: '記録した分だけを集計し、食塩のデータがない食品は含めていないため、「少なくとも」と表示しています。',
    weightChange: '体重の変化',
    emptyWeek: '直近7日間の食事の記録はまだありません。',
    logMeal: '食事を記録',
    todayOnly: '今日の分はここには含まれません。明日から平均が表示されます。',
    weightNeedsTwo: 'この7日間に体重の記録が2回以上必要です。',
    weightRange: '体重は20〜400kgで入力してください。',
    energyChart: 'エネルギー (kcal)',
    saltChart: '食塩相当量 (g)',
    weightChart: '体重 (kg)',
    noData: 'データがありません。',
    recordWeight: '体重を記録',
    noWeights: '体重の記録はまだありません。',
    recentWeights: '最近の体重 (kg)',
    edit: '記録を編集',
    loadMore: 'もっと見る',
    kcalPerDay: 'kcal/日（少なくとも）',
    perDay: '1日あたり（少なくとも）',
    energyLimit: (kcal) => `目標 ${kcal} kcal`,
  },
  en: {
    locale: 'en-US',
    week: 'This week',
    weight: 'Weight',
    thisWeek: 'Last 7 days',
    period: 'The 7 days before today.',
    logged: (days) => `${days} of 7 days logged`,
    atLeast: (value) => `at least ${value}`,
    atLeastNote: '“At least” because only what you logged counts, and foods without salt data are not added.',
    weightChange: 'Weight change',
    emptyWeek: 'No food logged in the last 7 days.',
    logMeal: 'Log a meal',
    todayOnly: 'Today is not counted here. Averages start tomorrow.',
    weightNeedsTwo: 'Needs at least two weigh-ins in these 7 days.',
    weightRange: 'Enter a weight from 20 to 400 kg.',
    energyChart: 'Energy (kcal)',
    saltChart: 'Salt (g)',
    weightChart: 'Weight (kg)',
    noData: 'No data yet.',
    recordWeight: 'Record weight',
    noWeights: 'No weights recorded.',
    recentWeights: 'Recent weights (kg)',
    edit: 'Edit entry',
    loadMore: 'Load more',
    kcalPerDay: 'kcal a day, at least',
    perDay: 'a day, at least',
    energyLimit: (kcal) => `your goal ${kcal} kcal`,
  },
};
