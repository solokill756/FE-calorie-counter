import type { LabelLanguage } from '../labels/language';

/** Given as they are in every language. */
export const foodTables = {
  name: '日本食品標準成分表（八訂）増補2023年（文部科学省）',
  quoted: '日本食品標準成分表（八訂）増補2023年から引用',
};
export const appFont = {
  name: 'Be Vietnam Pro',
  license: 'SIL Open Font License, Version 1.1',
  copyright: 'Copyright 2021 The Be Vietnam Pro Project Authors (https://github.com/bettergui/BeVietnamPro)',
};

type SourcesCopy = {
  title: string;
  foods: string;
  /** What the Japanese name above it says. */
  tables: string;
  processed: string;
  font: string;
};

export const sourcesCopy: Record<LabelLanguage, SourcesCopy> = {
  vi: {
    title: 'Nguồn dữ liệu',
    foods: 'Thực phẩm Nhật Bản',
    tables: 'Bảng thành phần thực phẩm Nhật Bản của Bộ Giáo dục, Văn hoá, Thể thao, Khoa học và Công nghệ Nhật Bản (MEXT).',
    processed: 'Số liệu đã được xử lý cho app này. Tên món tiếng Việt do chúng tôi tự dịch.',
    font: 'Phông chữ',
  },
  ja: {
    title: 'データの出典',
    foods: '日本の食品',
    tables: '日本の食品の栄養成分は、この成分表をもとにしています。',
    processed: '数値はこのアプリ用に加工しています。ベトナム語の食品名は当アプリ独自の翻訳です。',
    font: 'フォント',
  },
  en: {
    title: 'Data sources',
    foods: 'Japanese foods',
    tables: 'Standard Tables of Food Composition in Japan, by the Ministry of Education, Culture, Sports, Science and Technology (MEXT).',
    processed: 'The figures were processed for this app. The Vietnamese names are our own translation.',
    font: 'Font',
  },
};
