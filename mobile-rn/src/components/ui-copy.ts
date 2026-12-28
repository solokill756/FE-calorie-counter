import { isReusedId } from '../features/diary/confirm-save';
import type { LabelLanguage } from '../features/labels/language';
import { ApiError } from '../lib/api-client';

type UiCopy = {
  retry: string;
  loading: string;
  back: string;
  offline: string;
  tooMany: string;
  failed: string;
  /** The server knows the id of the request from an earlier one with other content. */
  reused: string;
  /** Under the name of the app while it starts. */
  tagline: string;
  /** Headers of screens until they set their own. */
  titles: { nutrition: string; water: string; quick: string; food: string; meal: string; search: string };
};

export const uiCopy: Record<LabelLanguage, UiCopy> = {
  vi: {
    retry: 'Thử lại',
    loading: 'Đang tải',
    back: 'Quay lại',
    offline: 'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    tooMany: 'Bạn đã thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.',
    failed: 'Có lỗi xảy ra. Hãy thử lại.',
    reused: 'Lần này chưa lưu, vì nội dung khác với lần gửi trước. Hãy xem lần trước đã được lưu chưa rồi lưu lại.',
    tagline: 'TRỢ LÝ DINH DƯỠNG AI',
    titles: {
      nutrition: 'Dinh dưỡng', water: 'Lịch sử nước', quick: 'Thêm nhanh', food: 'Món ăn', meal: 'Bữa ăn', search: 'Tìm món',
    },
  },
  ja: {
    retry: 'もう一度試す',
    loading: '読み込み中',
    back: '戻る',
    offline: '接続できません。ネットワークを確認して、もう一度お試しください。',
    tooMany: '試行回数が多すぎます。しばらく待ってから、もう一度お試しください。',
    failed: 'エラーが発生しました。もう一度お試しください。',
    reused: '前回送信した内容と異なるため、今回は保存されませんでした。前回の分が保存されているか確認してから、もう一度保存してください。',
    tagline: 'AI栄養コーチ',
    titles: {
      nutrition: '栄養', water: '水分の履歴', quick: 'クイック追加', food: '食品', meal: '食事セット', search: '食品を探す',
    },
  },
  en: {
    retry: 'Try again',
    loading: 'Loading',
    back: 'Back',
    offline: 'Could not connect. Check your network and try again.',
    tooMany: 'Too many tries. Wait a while, then try again.',
    failed: 'Something went wrong. Please try again.',
    reused: 'This was not saved, because it differs from what was sent before. Check whether the earlier one was saved, then save again.',
    tagline: 'AI NUTRITION COACH',
    titles: {
      nutrition: 'Nutrition', water: 'Water history', quick: 'Quick add', food: 'Food', meal: 'Meal', search: 'Find food',
    },
  },
};

/** What to say about an error. Its own words are English, for developers. */
export function errorText(language: LabelLanguage, error: Error) {
  const t = uiCopy[language];
  // fetch rejects with a TypeError when there is no connection.
  if (error instanceof TypeError) return t.offline;
  if (isReusedId(error)) return t.reused;
  return error instanceof ApiError && error.status === 429 ? t.tooMany : t.failed;
}
