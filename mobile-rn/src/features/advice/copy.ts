import type { LabelLanguage } from '../labels/language';
import type { LimitSource } from './types';

/** The topics whose average is compared with a limit. */
export type Compared = 'salt' | 'saturated_fat' | 'energy';

export type AdviceCopy = {
  consentTitle: string;
  /** Must name everything the server sends to the AI: see `dataBlock` and `rules` in its advice-prompt.ts. */
  consentBody: string;
  consentYes: string;
  consentNo: string;
  adviceTitle: string;
  figuresTitle: string;
  noFigures: string;
  daysNeeded(days: number): string;
  aiNote: string;
  aiWriting: string;
  aiFailed: string;
  /** The AI may not be asked again today. */
  aiUsedUp: string;
  /** After a no. */
  aiOff: string;
  askDoctor: string;
  allergyNote: string;
  why: string;
  foodsTitle: string;
  foodsNote: string;
  /** When each food has a bar. */
  foodsBarNote: Record<Compared, string>;
  eaten: string;
  /** Under what is eaten. */
  eatenNote: Record<Compared, string>;
  limit: string;
  ownLimit: string;
  target: string;
  /** Under the limit. */
  limitNote: Record<Compared, string>;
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
  aiUnavailable: string;
};

export const adviceCopy: Record<LabelLanguage, AdviceCopy> = {
  vi: {
    consentTitle: 'Cho phép AI viết lời khuyên cho bạn?',
    consentBody: 'Để viết lời khuyên, app gửi tới dịch vụ AI bên ngoài: chủ đề hôm nay (ví dụ muối), ngôn ngữ bạn chọn, tên tối đa 5 món trong nhật ký, và các lời khuyên gần đây (có thể có tên món khác). App chọn chủ đề và món dựa trên số liệu trong nhật ký và thông tin bạn đã khai (như tuổi, cân nặng, mục tiêu, dị ứng, bệnh), nhưng không gửi các số liệu và thông tin đó. App cũng không gửi tên, email hay ảnh. Bạn có thể tắt trong Hồ sơ.',
    consentYes: 'Cho phép',
    consentNo: 'Không, cảm ơn',
    adviceTitle: 'Lời khuyên hôm nay',
    figuresTitle: 'Số liệu của bạn',
    noFigures: 'Chưa có số liệu để hiện. Số liệu sẽ hiện ở đây khi nhật ký có đủ dữ liệu.',
    daysNeeded: (days) => `Ghi thêm ${days} ngày để có lời khuyên đầu tiên.`,
    aiNote: 'AI viết lời khuyên này. Không thay cho bác sĩ.',
    aiWriting: 'AI đang viết lời khuyên hôm nay…',
    aiFailed: 'AI chưa viết được lời khuyên.',
    aiUsedUp: 'Ngày mai sẽ có lời khuyên mới.',
    aiOff: 'Bật lời khuyên từ AI trong Hồ sơ.',
    askDoctor: 'Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng về mức phù hợp với bạn.',
    allergyNote: 'Luôn kiểm tra nhãn nếu bạn bị dị ứng.',
    why: 'Vì sao?',
    foodsTitle: 'Món đã ghi',
    foodsNote: 'Lượng trung bình của mỗi lần ghi, ít nhất là:',
    foodsBarNote: {
      salt: 'Muối trung bình của mỗi lần ghi, ít nhất. Thanh đầy là hết mức cả ngày.',
      saturated_fat: 'Chất béo bão hoà trung bình của mỗi lần ghi, ít nhất. Thanh đầy là hết mức cả ngày.',
      energy: 'Năng lượng trung bình của mỗi lần ghi. Thanh đầy là hết mục tiêu cả ngày.',
    },
    eaten: 'Bạn đang ăn',
    eatenNote: { salt: 'muối mỗi ngày, ít nhất', saturated_fat: 'chất béo bão hoà mỗi ngày, ít nhất', energy: 'mỗi ngày, ít nhất' },
    limit: 'Mức khuyên',
    ownLimit: 'Mức bạn đặt',
    target: 'Mục tiêu',
    limitNote: { salt: 'nên dưới mức này', saturated_fat: 'không nên quá mức này', energy: 'mỗi ngày' },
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
    aiUnavailable: 'Hiện chưa có lời khuyên từ AI cho bạn. Lựa chọn này vẫn được lưu.',
  },
  ja: {
    consentTitle: 'AIによるアドバイスの作成を許可しますか？',
    consentBody: 'アドバイスを作るため、次の情報を外部のAIサービスに送信します：今日のテーマ（食塩など）、選んだ言語、記録した食品のうち最大5品の名前、最近のアドバイス（ほかの食品名を含む場合があります）。テーマと食品は、記録した数値や登録した情報（年齢、体重、目標、アレルギー、病気など）をもとにアプリが選びますが、数値や登録した情報そのものは送信しません。氏名、メールアドレス、写真も送信しません。プロフィールでいつでもオフにできます。',
    consentYes: '許可する',
    consentNo: '許可しない',
    adviceTitle: '今日のアドバイス',
    figuresTitle: 'あなたの記録',
    noFigures: '表示できる数値がまだありません。記録が十分にたまると、ここに表示されます。',
    daysNeeded: (days) => `あと${days}日記録すると、最初のアドバイスが届きます。`,
    aiNote: 'このアドバイスはAIが作成しました。医師の診断に代わるものではありません。',
    aiWriting: 'AIが今日のアドバイスを作成しています…',
    aiFailed: 'AIがアドバイスを作成できませんでした。',
    aiUsedUp: '新しいアドバイスは明日届きます。',
    aiOff: 'AIによるアドバイスは、プロフィールでオンにできます。',
    askDoctor: 'ご自身に合った目安は、医師または管理栄養士にご相談ください。',
    allergyNote: 'アレルギーのある方は必ず表示をご確認ください。',
    why: '理由',
    foodsTitle: '記録した食品',
    foodsNote: '記録1回あたりの平均量（わかっている分のみ）',
    foodsBarNote: {
      salt: '記録1回あたりの食塩の平均量（わかっている分のみ）。バーがいっぱいで1日分の目安です。',
      saturated_fat: '記録1回あたりの飽和脂肪酸の平均量（わかっている分のみ）。バーがいっぱいで1日分の目安です。',
      energy: '記録1回あたりのエネルギーの平均。バーがいっぱいで1日分の目標です。',
    },
    eaten: 'とっている量',
    eatenNote: { salt: '食塩・1日あたり、少なくとも', saturated_fat: '飽和脂肪酸・1日あたり、少なくとも', energy: '1日あたり、少なくとも' },
    limit: '目安',
    ownLimit: 'ご自身の設定',
    target: '目標',
    limitNote: { salt: 'これ未満が目安', saturated_fat: 'これ以下が目安', energy: '1日あたり' },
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
    retry: 'もう一度試す',
    aiSwitch: 'AIによるアドバイス',
    aiSwitchError: '設定を保存できませんでした。もう一度お試しください。',
    aiUnavailable: '現在、AIによるアドバイスはご利用いただけません。この設定は保存されます。',
  },
  en: {
    consentTitle: 'Let AI write your advice?',
    consentBody: 'To write advice, the app sends an outside AI service: today\'s topic (such as salt), your chosen language, the names of up to 5 foods from your diary, and recent advice (which may name other foods). The app picks the topic and foods from your diary figures and the details you gave (such as age, weight, goals, allergies and conditions), but does not send those figures or details. It does not send your name, email or photos either. You can turn this off in Profile.',
    consentYes: 'Allow',
    consentNo: 'No thanks',
    adviceTitle: "Today's advice",
    figuresTitle: 'Your figures',
    noFigures: 'No figures to show yet. They appear here once your diary has enough data.',
    daysNeeded: (days) => `Log ${days} more ${days === 1 ? 'day' : 'days'} for your first advice.`,
    aiNote: 'AI wrote this advice. It does not replace a doctor.',
    aiWriting: "AI is writing today's advice…",
    aiFailed: 'AI could not write the advice.',
    aiUsedUp: 'There will be new advice tomorrow.',
    aiOff: 'You can turn on AI advice in Profile.',
    askDoctor: 'Ask a doctor or dietitian what level suits you.',
    allergyNote: 'Always check the label if you have an allergy.',
    why: 'Why?',
    foodsTitle: 'Foods you logged',
    foodsNote: 'Average amount each time you logged it, at least:',
    foodsBarNote: {
      salt: 'Average salt each time you logged it, at least. A full bar is the limit for a whole day.',
      saturated_fat: 'Average saturated fat each time you logged it, at least. A full bar is the limit for a whole day.',
      energy: 'Average energy each time you logged it. A full bar is the target for a whole day.',
    },
    eaten: 'You eat',
    eatenNote: { salt: 'of salt a day, at least', saturated_fat: 'of saturated fat a day, at least', energy: 'a day, at least' },
    limit: 'Advised level',
    ownLimit: 'Your own limit',
    target: 'Your target',
    limitNote: { salt: 'best to stay under this', saturated_fat: 'best not to go over this', energy: 'a day' },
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
    aiUnavailable: 'AI advice is not available to you at the moment. Your choice is still saved.',
  },
};
