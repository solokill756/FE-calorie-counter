import type { LabelLanguage } from '../labels/language';

type WeightCopy = {
  title: string;
  addTitle: string;
  editTitle: string;
  save: string;
  more: string;
  less: string;
  field: string;
  checking: string;
  /** `keeps`: an entry being moved keeps the other one; a new one replaces it. */
  notChecked: (day: string, keeps: boolean) => string;
  taken: (kg: string, day: string, keeps: boolean) => string;
  photoKept: string;
  dateField: string;
  badDate: string;
  photo: string;
  optional: string;
  camera: string;
  library: string;
  cameraDenied: string;
  uploadFailed: string;
  last: string;
  goal: string;
  toGo: (kg: string) => string;
};

export const weightCopy: Record<LabelLanguage, WeightCopy> = {
  vi: {
    title: 'Cân nặng',
    addTitle: 'Ghi cân nặng',
    editTitle: 'Sửa cân nặng',
    save: 'Lưu cân nặng',
    more: 'Xem thêm',
    less: 'Thu gọn',
    field: 'Cân nặng (kg)',
    checking: 'Đang kiểm tra ngày đó…',
    notChecked: (day, keeps) => `Chưa kiểm tra được ${day} đã có cân nặng chưa. Nếu có rồi, `
      + (keeps ? 'cả hai đều được giữ.' : 'số mới sẽ thay số cũ.'),
    taken: (kg, day, keeps) => `Bạn đã ghi ${kg} kg cho ${day}. `
      + (keeps ? 'Chuyển lần cân này sang ngày đó thì cả hai đều được giữ.' : 'Nếu lưu, số mới sẽ thay số cũ.'),
    photoKept: 'Ảnh cũ được giữ nếu bạn không thêm ảnh mới.',
    dateField: 'Ngày (năm-tháng-ngày)',
    badDate: 'Ngày không hợp lệ. Nhập năm-tháng-ngày, ví dụ 2026-12-28.',
    photo: 'Ảnh vóc dáng',
    optional: 'Không bắt buộc',
    camera: 'Máy ảnh',
    library: 'Thư viện ảnh',
    cameraDenied: 'App chưa được phép dùng máy ảnh. Hãy cho phép trong cài đặt điện thoại.',
    uploadFailed: 'Chưa tải được ảnh lên nên cân nặng cũng chưa được lưu. Hãy thử lại.',
    last: 'Lần gần nhất',
    goal: 'Mục tiêu',
    toGo: (kg) => `còn ${kg}`,
  },
  ja: {
    title: '体重',
    addTitle: '体重を記録',
    editTitle: '体重を編集',
    save: '体重を保存',
    more: 'もっと見る',
    less: '閉じる',
    field: '体重 (kg)',
    checking: 'その日の記録を確認しています…',
    notChecked: (day, keeps) => `${day}に体重の記録があるか確認できませんでした。記録がある場合、`
      + (keeps ? '両方とも残ります。' : '保存すると置き換わります。'),
    taken: (kg, day, keeps) => `${day}にはすでに${kg} kgの記録があります。`
      + (keeps ? 'この記録を移すと、両方とも残ります。' : '保存すると置き換わります。'),
    photoKept: '新しい写真を追加しなければ、前の写真は残ります。',
    dateField: '日付 (年-月-日)',
    badDate: '正しい日付を「2026-12-28」の形で入力してください。',
    photo: '体型の記録写真',
    optional: '任意',
    camera: 'カメラ',
    library: 'アルバム',
    cameraDenied: 'アプリにカメラの使用が許可されていません。スマートフォンの設定で許可してください。',
    uploadFailed: '写真をアップロードできなかったため、体重も保存されていません。もう一度お試しください。',
    last: '前回の体重',
    goal: '目標',
    toGo: (kg) => `あと ${kg}`,
  },
  en: {
    title: 'Weight',
    addTitle: 'Record weight',
    editTitle: 'Edit weight',
    save: 'Save weight',
    more: 'More',
    less: 'Less',
    field: 'Weight (kg)',
    checking: 'Checking that day…',
    notChecked: (day, keeps) => `Could not check whether ${day} already has a weight. If it does, `
      + (keeps ? 'both are kept.' : 'saving replaces it.'),
    taken: (kg, day, keeps) => `You already logged ${kg} kg on ${day}. `
      + (keeps ? 'Moving this entry there keeps both.' : 'Saving replaces it.'),
    photoKept: 'Its photo is kept unless you add a new one.',
    dateField: 'Date (YYYY-MM-DD)',
    badDate: 'Enter a valid date as YYYY-MM-DD.',
    photo: 'Progress photo',
    optional: 'Optional',
    camera: 'Camera',
    library: 'Gallery',
    cameraDenied: 'The app may not use the camera. Allow it in the phone settings.',
    uploadFailed: 'The photo could not be uploaded, so the weight is not saved either. Please try again.',
    last: 'Last weight',
    goal: 'Goal',
    toGo: (kg) => `${kg} to go`,
  },
};
