import type { LabelLanguage } from '../labels/language';
import type { LimitSource } from './types';

export type AdviceCopy = {
  adviceTitle: string;
  figuresTitle: string;
  noFigures: string;
  daysNeeded(days: number): string;
  aiNote: string;
  askDoctor: string;
  allergyNote: string;
  why: string;
  helpful: string;
  notForMe: string;
  foodsTitle: string;
  foodsNote: string;
  salt: string;
  saturatedFat: string;
  saltCoverage(percent: number): string;
  saturatedFatCoverage(percent: number): string;
  limitSourceTitle: string;
  limitSources: Record<LimitSource, string>;
  sourcesTitle: string;
  loadError: string;
  retry: string;
  aiSwitch: string;
  aiSwitchError: string;
};

export const adviceCopy: Record<LabelLanguage, AdviceCopy> = {
  vi: {
    adviceTitle: 'Lời khuyên hôm nay',
    figuresTitle: 'Số liệu của bạn',
    noFigures: 'Chưa có số liệu để hiện. Số liệu sẽ hiện ở đây khi nhật ký có đủ dữ liệu.',
    daysNeeded: (days) => `Ghi thêm ${days} ngày để có lời khuyên đầu tiên.`,
    aiNote: 'AI viết lời khuyên này. Không thay cho bác sĩ.',
    askDoctor: 'Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng về mức phù hợp với bạn.',
    allergyNote: 'Luôn kiểm tra nhãn nếu bạn bị dị ứng.',
    why: 'Vì sao?',
    helpful: 'Hữu ích',
    notForMe: 'Không hợp',
    foodsTitle: 'Món đã ghi',
    foodsNote: 'Lượng trung bình của mỗi lần ghi, ít nhất là:',
    salt: 'Muối',
    saturatedFat: 'Chất béo bão hoà',
    saltCoverage: (percent) => `Các món có số muối chiếm ${percent}% năng lượng đã ghi.`,
    saturatedFatCoverage: (percent) => `Các món có số chất béo bão hoà chiếm ${percent}% năng lượng đã ghi.`,
    limitSourceTitle: 'Nguồn mức khuyên',
    limitSources: {
      japan_2025: 'Bộ Y tế Nhật, 2025',
      condition_rule: 'Mức theo bệnh bạn đã khai',
      custom: 'Mức bạn tự đặt',
    },
    sourcesTitle: 'Tài liệu AI đã dùng',
    loadError: 'Chưa tải được lời khuyên.',
    retry: 'Thử lại',
    aiSwitch: 'Lời khuyên từ AI',
    aiSwitchError: 'Chưa lưu được lựa chọn này. Hãy thử lại.',
  },
  ja: {
    adviceTitle: '今日のアドバイス',
    figuresTitle: 'あなたの記録',
    noFigures: '表示できる数値がまだありません。記録が十分にたまると、ここに表示されます。',
    daysNeeded: (days) => `あと${days}日記録すると、最初のアドバイスが届きます。`,
    aiNote: 'このアドバイスはAIが作成しました。医師の診断に代わるものではありません。',
    askDoctor: 'ご自身に合った目安は、医師または管理栄養士にご相談ください。',
    allergyNote: 'アレルギーのある方は必ず表示をご確認ください。',
    why: '理由',
    helpful: '役に立った',
    notForMe: '合わない',
    foodsTitle: '記録した食品',
    foodsNote: '記録1回あたりの平均量（少なくとも）：',
    salt: '食塩',
    saturatedFat: '飽和脂肪酸',
    saltCoverage: (percent) => `食塩の量がわかる食品は、記録したエネルギーの${percent}%です。`,
    saturatedFatCoverage: (percent) => `飽和脂肪酸の量がわかる食品は、記録したエネルギーの${percent}%です。`,
    limitSourceTitle: '目安の出典',
    limitSources: {
      japan_2025: '厚生労働省（2025年）',
      condition_rule: '登録した病気に応じた目安',
      custom: 'ご自身で設定した値',
    },
    sourcesTitle: 'AIが参考にした資料',
    loadError: 'アドバイスを読み込めませんでした。',
    retry: '再試行',
    aiSwitch: 'AIによるアドバイス',
    aiSwitchError: '設定を保存できませんでした。もう一度お試しください。',
  },
  en: {
    adviceTitle: "Today's advice",
    figuresTitle: 'Your figures',
    noFigures: 'No figures to show yet. They appear here once your diary has enough data.',
    daysNeeded: (days) => `Log ${days} more days for your first advice.`,
    aiNote: 'AI wrote this advice. It does not replace a doctor.',
    askDoctor: 'Ask a doctor or dietitian what level suits you.',
    allergyNote: 'Always check the label if you have an allergy.',
    why: 'Why?',
    helpful: 'Helpful',
    notForMe: 'Not for me',
    foodsTitle: 'Foods you logged',
    foodsNote: 'Average amount each time you logged it, at least:',
    salt: 'Salt',
    saturatedFat: 'Saturated fat',
    saltCoverage: (percent) => `Foods with a known salt amount make up ${percent}% of the energy you logged.`,
    saturatedFatCoverage: (percent) => `Foods with a known saturated fat amount make up ${percent}% of the energy you logged.`,
    limitSourceTitle: 'Where the advised level comes from',
    limitSources: {
      japan_2025: 'Ministry of Health, Labour and Welfare of Japan, 2025',
      condition_rule: 'Level for the conditions you entered',
      custom: 'Level you set yourself',
    },
    sourcesTitle: 'Documents the AI used',
    loadError: 'The advice could not be loaded.',
    retry: 'Try again',
    aiSwitch: 'AI advice',
    aiSwitchError: 'Your choice could not be saved. Please try again.',
  },
};
