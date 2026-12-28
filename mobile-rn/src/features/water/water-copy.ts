import type { LabelLanguage } from '../labels/language';

type WaterCopy = {
  title: string;
  history: string;
  noHistory: string;
  log: string;
  add: string;
  custom: string;
  field: string;
  addAmount: string;
  setTotal: string;
};

export const waterCopy: Record<LabelLanguage, WaterCopy> = {
  vi: {
    title: 'Lịch sử nước',
    history: '14 ngày qua',
    noHistory: 'Chưa ghi nước trong 14 ngày qua.',
    log: 'Ghi nước',
    add: 'Thêm nước',
    custom: 'Lượng khác',
    field: 'Nước (ml)',
    addAmount: 'Cộng thêm',
    setTotal: 'Đặt làm tổng của ngày',
  },
  ja: {
    title: '水分の履歴',
    history: '過去14日間',
    noHistory: '過去14日間の水分の記録はありません。',
    log: '水分を記録',
    add: '水を追加',
    custom: '量を入力',
    field: '水の量 (ml)',
    addAmount: 'この量を追加',
    setTotal: 'この日の合計にする',
  },
  en: {
    title: 'Water history',
    history: 'Last 14 days',
    noHistory: 'No water logged in the last 14 days.',
    log: 'Log water',
    add: 'Add water',
    custom: 'Custom amount',
    field: 'Water (ml)',
    addAmount: 'Add amount',
    setTotal: "Set the day's total",
  },
};
