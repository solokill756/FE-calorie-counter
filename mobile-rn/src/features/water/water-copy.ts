import type { LabelLanguage } from '../labels/language';

type WaterCopy = {
  title: string;
  history: string;
  noHistory: string;
  add: string;
  custom: string;
  field: string;
  addAmount: string;
  setTotal: string;
  /** After the amount of the day. */
  of: (ml: string) => string;
};

export const waterCopy: Record<LabelLanguage, WaterCopy> = {
  vi: {
    title: 'Nước',
    history: '14 ngày qua',
    noHistory: 'Chưa ghi nước trong 14 ngày qua.',
    add: 'Thêm nước',
    custom: 'Lượng khác',
    field: 'Nước (ml)',
    addAmount: 'Cộng thêm',
    setTotal: 'Đặt làm tổng của ngày',
    of: (ml) => `trên ${ml} ml`,
  },
  ja: {
    title: '水分',
    history: '過去14日間',
    noHistory: '過去14日間の水分の記録はありません。',
    add: '水を追加',
    custom: '量を入力',
    field: '水の量 (ml)',
    addAmount: 'この量を追加',
    setTotal: 'この日の合計にする',
    of: (ml) => `/ 目標 ${ml} ml`,
  },
  en: {
    title: 'Water',
    history: 'Last 14 days',
    noHistory: 'No water logged in the last 14 days.',
    add: 'Add water',
    custom: 'Custom amount',
    field: 'Water (ml)',
    addAmount: 'Add amount',
    setTotal: "Set the day's total",
    of: (ml) => `of ${ml} ml`,
  },
};
