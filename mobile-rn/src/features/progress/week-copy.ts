import type { LabelLanguage } from '../labels/language';

type WeekCopy = {
  locale: string;
  week: string;
  weight: string;
  thisWeek: string;
  period: string;
  logged: (days: number) => string;
  energy: string;
  salt: string;
  atLeast: (value: string) => string;
  atLeastNote: string;
  weightChange: string;
  firstMeal: string;
  firstMealAction: string;
  energyChart: string;
  saltChart: string;
  weightChart: string;
  noData: string;
  recordWeight: string;
  noWeights: string;
  recentWeights: string;
  edit: string;
  loadMore: string;
  retry: string;
};

export const weekCopy: Record<LabelLanguage, WeekCopy> = {
  vi: {
    locale: 'vi-VN',
    week: 'Tuần này',
    weight: 'Cân nặng',
    thisWeek: '7 ngày qua',
    period: 'Tính 7 ngày trước hôm nay.',
    logged: (days) => `${days} trên 7 ngày có ghi`,
    energy: 'Năng lượng trung bình một ngày',
    salt: 'Muối trung bình một ngày',
    atLeast: (value) => `Ít nhất ${value}`,
    atLeastNote: '“Ít nhất” vì chỉ tính những gì bạn đã ghi, và món không có số liệu muối thì không được cộng.',
    weightChange: 'Thay đổi cân nặng',
    firstMeal: 'Chưa có món nào trong 7 ngày qua.',
    firstMealAction: 'Ghi bữa đầu tiên',
    energyChart: 'Năng lượng (kcal)',
    saltChart: 'Muối (g)',
    weightChart: 'Cân nặng (kg)',
    noData: 'Chưa có số liệu.',
    recordWeight: 'Ghi cân nặng',
    noWeights: 'Chưa ghi lần cân nào.',
    recentWeights: 'Các lần cân gần đây (kg)',
    edit: 'Sửa lần cân',
    loadMore: 'Xem thêm',
    retry: 'Thử lại',
  },
  ja: {
    locale: 'ja-JP',
    week: '今週',
    weight: '体重',
    thisWeek: '直近7日間',
    period: '今日より前の7日間です。',
    logged: (days) => `7日中${days}日記録`,
    energy: '1日の平均エネルギー',
    salt: '1日の平均食塩相当量',
    atLeast: (value) => `少なくとも${value}`,
    atLeastNote: '「少なくとも」は、記録した分だけを数え、食塩のデータがない食品は含まれないためです。',
    weightChange: '体重の変化',
    firstMeal: '直近7日間の食事の記録はまだありません。',
    firstMealAction: '最初の食事を記録',
    energyChart: 'エネルギー (kcal)',
    saltChart: '食塩相当量 (g)',
    weightChart: '体重 (kg)',
    noData: 'データがありません。',
    recordWeight: '体重を記録',
    noWeights: '体重の記録はまだありません。',
    recentWeights: '最近の体重 (kg)',
    edit: '記録を編集',
    loadMore: 'もっと見る',
    retry: 'もう一度試す',
  },
  en: {
    locale: 'en-US',
    week: 'This week',
    weight: 'Weight',
    thisWeek: 'Last 7 days',
    period: 'The 7 days before today.',
    logged: (days) => `${days} of 7 days logged`,
    energy: 'Average energy per day',
    salt: 'Average salt per day',
    atLeast: (value) => `At least ${value}`,
    atLeastNote: '“At least” because only what you logged counts, and foods without salt data are not added.',
    weightChange: 'Weight change',
    firstMeal: 'No food logged in the last 7 days.',
    firstMealAction: 'Log your first meal',
    energyChart: 'Energy (kcal)',
    saltChart: 'Salt (g)',
    weightChart: 'Weight (kg)',
    noData: 'No data yet.',
    recordWeight: 'Record weight',
    noWeights: 'No weights recorded.',
    recentWeights: 'Recent weights (kg)',
    edit: 'Edit entry',
    loadMore: 'Load more',
    retry: 'Try again',
  },
};
