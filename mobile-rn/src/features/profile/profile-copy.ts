import type { LabelLanguage } from '../labels/language';

type NutrientName = 'fiber' | 'sugars' | 'saturatedfat' | 'cholesterol' | 'potassium' | 'calcium' | 'iron' | 'magnesium'
  | 'phosphorus' | 'zinc' | 'vitamina' | 'vitaminc' | 'vitamind' | 'vitamine' | 'vitamink' | 'vitaminb6' | 'vitaminb12'
  | 'folatedfe';

type ProfileCopy = {
  title: string;
  loadError: string;
  saved: string;
  leaveTitle: string;
  leaveBody: string;
  stay: string;
  leave: string;
  account: {
    edit: string;
    save: string;
    photo: string;
    choosePhoto: string;
    photoError: string;
    shortName: string;
    shortPassword: string;
    emailTaken: string;
  };
  body: { title: string; currentWeight: string; bmi: string; activity: string; goalWeight: string; save: string };
  goal: {
    title: string;
    minor: string;
    calories: string;
    auto: string;
    custom: string;
    customField: string;
    customError: string;
    save: string;
    levels: string;
    energy: string;
    protein: string;
    fat: string;
    carbs: string;
    salt: string;
    more: string;
    less: string;
    nutrients: Record<NutrientName, string>;
  };
  health: {
    title: string;
    save: string;
    splits: string;
    splitsNote: string;
    splitsError: string;
    splitsTotal: string;
    splitsReset: string;
    meals: Record<'breakfast' | 'lunch' | 'dinner' | 'snack', string>;
  };
  reminder: {
    title: string;
    toggle: string;
    hour: string;
    minute: string;
    timeError: string;
    save: string;
    blocked: string;
    openSettings: string;
    saveError: string;
    settingsError: string;
  };
  appSettings: string;
};

export const profileCopy: Record<LabelLanguage, ProfileCopy> = {
  vi: {
    title: 'Hồ sơ',
    loadError: 'Chưa tải được hồ sơ. Kiểm tra kết nối rồi thử lại.',
    saved: 'Đã lưu.',
    leaveTitle: 'Rời khỏi hồ sơ?',
    leaveBody: 'Bạn có thay đổi chưa lưu. Nếu rời đi, các thay đổi đó sẽ mất.',
    stay: 'Ở lại',
    leave: 'Rời đi',
    account: {
      edit: 'Sửa tài khoản',
      save: 'Lưu tài khoản',
      photo: 'Ảnh hồ sơ',
      choosePhoto: 'Chọn ảnh',
      photoError: 'Không mở được ảnh. Hãy thử lại.',
      shortName: 'Tên cần ít nhất 2 ký tự.',
      shortPassword: 'Mật khẩu cần ít nhất 8 ký tự.',
      emailTaken: 'Email này đã có tài khoản khác.',
    },
    body: {
      title: 'Cơ thể', currentWeight: 'Cân nặng hiện tại', bmi: 'BMI', activity: 'Mức vận động',
      goalWeight: 'Cân nặng mục tiêu (kg, không bắt buộc)', save: 'Lưu phần cơ thể',
    },
    goal: {
      title: 'Mục tiêu',
      minor: 'Dưới 18 tuổi, app không đặt mục tiêu giảm cân. Hãy chọn mục tiêu khác ở phần Mục tiêu rồi lưu.',
      calories: 'Calo mỗi ngày',
      auto: 'Để app tính',
      custom: 'Tự đặt',
      customField: 'Calo tự đặt (kcal)',
      customError: 'Nhập số nguyên từ 1200 đến 4000 kcal.',
      save: 'Lưu mục tiêu',
      levels: 'Mức mỗi ngày',
      energy: 'Năng lượng',
      protein: 'Đạm',
      fat: 'Béo',
      carbs: 'Bột đường',
      salt: 'Muối',
      more: 'Xem thêm',
      less: 'Thu gọn',
      nutrients: {
        fiber: 'Chất xơ', sugars: 'Đường', saturatedfat: 'Chất béo bão hoà', cholesterol: 'Cholesterol', potassium: 'Kali',
        calcium: 'Canxi', iron: 'Sắt', magnesium: 'Magiê', phosphorus: 'Phốt pho', zinc: 'Kẽm', vitamina: 'Vitamin A',
        vitaminc: 'Vitamin C', vitamind: 'Vitamin D', vitamine: 'Vitamin E', vitamink: 'Vitamin K',
        vitaminb6: 'Vitamin B6', vitaminb12: 'Vitamin B12', folatedfe: 'Folate',
      },
    },
    health: {
      title: 'Sức khoẻ',
      save: 'Lưu phần sức khoẻ',
      splits: 'Chia calo theo bữa',
      splitsNote: 'Nhập phần trăm nguyên cho từng bữa. Tổng phải là 100%.',
      splitsError: 'Nhập bốn số phần trăm nguyên có tổng là 100%.',
      splitsTotal: 'Tổng',
      splitsReset: 'Dùng cách chia mặc định',
      meals: { breakfast: 'Bữa sáng', lunch: 'Bữa trưa', dinner: 'Bữa tối', snack: 'Bữa phụ' },
    },
    reminder: {
      title: 'Nhắc ghi món',
      toggle: 'Nhắc tôi mỗi ngày',
      hour: 'Giờ (0–23)',
      minute: 'Phút (0–59)',
      timeError: 'Nhập giờ từ 0 đến 23 và phút từ 0 đến 59.',
      save: 'Lưu giờ nhắc',
      blocked: 'Điện thoại đang chặn thông báo của app, nên lời nhắc không hiện. Hãy bật thông báo trong cài đặt điện thoại.',
      openSettings: 'Mở cài đặt điện thoại',
      saveError: 'Chưa lưu được lời nhắc. Hãy thử lại.',
      settingsError: 'Không mở được cài đặt điện thoại. Hãy tự mở phần cài đặt.',
    },
    appSettings: 'Cài đặt app',
  },
  ja: {
    title: 'プロフィール',
    loadError: 'プロフィールを読み込めませんでした。接続を確認して、もう一度お試しください。',
    saved: '保存しました。',
    leaveTitle: 'プロフィールを閉じますか？',
    leaveBody: '保存していない変更があります。閉じると、その変更は失われます。',
    stay: '編集を続ける',
    leave: '閉じる',
    account: {
      edit: 'アカウントを編集',
      save: 'アカウントを保存',
      photo: 'プロフィール写真',
      choosePhoto: '写真を選ぶ',
      photoError: '写真を開けませんでした。もう一度お試しください。',
      shortName: '名前は2文字以上で入力してください。',
      shortPassword: 'パスワードは8文字以上で入力してください。',
      emailTaken: 'このメールアドレスは別のアカウントで使われています。',
    },
    body: {
      title: '体', currentWeight: '現在の体重', bmi: 'BMI', activity: '活動量',
      goalWeight: '目標体重（kg、任意）', save: '体の情報を保存',
    },
    goal: {
      title: '目標',
      minor: '18歳未満の場合、減量の目標は設定しません。「目標」で別の目標を選んで保存してください。',
      calories: '1日のカロリー',
      auto: 'アプリで計算する',
      custom: '自分で設定する',
      customField: '自分で設定するカロリー（kcal）',
      customError: '1200〜4000 kcalの整数を入力してください。',
      save: '目標を保存',
      levels: '1日の目安',
      energy: 'エネルギー',
      protein: 'たんぱく質',
      fat: '脂質',
      carbs: '炭水化物',
      salt: '食塩',
      more: 'もっと見る',
      less: '閉じる',
      nutrients: {
        fiber: '食物繊維', sugars: '糖類', saturatedfat: '飽和脂肪酸', cholesterol: 'コレステロール', potassium: 'カリウム',
        calcium: 'カルシウム', iron: '鉄', magnesium: 'マグネシウム', phosphorus: 'リン', zinc: '亜鉛', vitamina: 'ビタミンA',
        vitaminc: 'ビタミンC', vitamind: 'ビタミンD', vitamine: 'ビタミンE', vitamink: 'ビタミンK',
        vitaminb6: 'ビタミンB6', vitaminb12: 'ビタミンB12', folatedfe: '葉酸',
      },
    },
    health: {
      title: '健康',
      save: '健康の情報を保存',
      splits: '食事ごとのカロリー配分',
      splitsNote: '食事ごとの割合を整数で入力してください。合計は100%です。',
      splitsError: '合計が100%になるように、4つの整数を入力してください。',
      splitsTotal: '合計',
      splitsReset: '標準の配分に戻す',
      meals: { breakfast: '朝食', lunch: '昼食', dinner: '夕食', snack: '間食' },
    },
    reminder: {
      title: '記録のお知らせ',
      toggle: '毎日お知らせする',
      hour: '時（0〜23）',
      minute: '分（0〜59）',
      timeError: '時は0〜23、分は0〜59で入力してください。',
      save: 'お知らせの時刻を保存',
      blocked: 'スマートフォンでこのアプリの通知がオフになっているため、お知らせは表示されません。スマートフォンの設定で通知をオンにしてください。',
      openSettings: 'スマートフォンの設定を開く',
      saveError: 'お知らせを保存できませんでした。もう一度お試しください。',
      settingsError: 'スマートフォンの設定を開けませんでした。設定アプリを直接開いてください。',
    },
    appSettings: 'アプリの設定',
  },
  en: {
    title: 'Profile',
    loadError: 'Your profile could not be loaded. Check your connection and try again.',
    saved: 'Saved.',
    leaveTitle: 'Leave your profile?',
    leaveBody: 'You have changes that are not saved. They are lost if you leave.',
    stay: 'Stay',
    leave: 'Leave',
    account: {
      edit: 'Edit account',
      save: 'Save account',
      photo: 'Profile photo',
      choosePhoto: 'Choose photo',
      photoError: 'The photo could not be opened. Please try again.',
      shortName: 'Your name needs at least 2 characters.',
      shortPassword: 'Your password needs at least 8 characters.',
      emailTaken: 'Another account already uses this email.',
    },
    body: {
      title: 'Body', currentWeight: 'Current weight', bmi: 'BMI', activity: 'Activity level',
      goalWeight: 'Goal weight (kg, optional)', save: 'Save body details',
    },
    goal: {
      title: 'Goal',
      minor: 'Under 18, the app sets no weight-loss goal. Choose another goal under Goal, then save it.',
      calories: 'Daily calories',
      auto: 'Let the app work it out',
      custom: 'Set my own',
      customField: 'My daily calories (kcal)',
      customError: 'Enter a whole number from 1200 to 4000 kcal.',
      save: 'Save goal',
      levels: 'Daily levels',
      energy: 'Energy',
      protein: 'Protein',
      fat: 'Fat',
      carbs: 'Carbs',
      salt: 'Salt',
      more: 'Show more',
      less: 'Show less',
      nutrients: {
        fiber: 'Fiber', sugars: 'Sugars', saturatedfat: 'Saturated fat', cholesterol: 'Cholesterol', potassium: 'Potassium',
        calcium: 'Calcium', iron: 'Iron', magnesium: 'Magnesium', phosphorus: 'Phosphorus', zinc: 'Zinc',
        vitamina: 'Vitamin A', vitaminc: 'Vitamin C', vitamind: 'Vitamin D', vitamine: 'Vitamin E', vitamink: 'Vitamin K',
        vitaminb6: 'Vitamin B6', vitaminb12: 'Vitamin B12', folatedfe: 'Folate',
      },
    },
    health: {
      title: 'Health',
      save: 'Save health details',
      splits: 'Meal calorie split',
      splitsNote: 'Enter a whole percentage for each meal. The total must be 100%.',
      splitsError: 'Enter four whole percentages that add up to 100%.',
      splitsTotal: 'Total',
      splitsReset: 'Use the default split',
      meals: { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' },
    },
    reminder: {
      title: 'Meal reminder',
      toggle: 'Remind me every day',
      hour: 'Hour (0–23)',
      minute: 'Minute (0–59)',
      timeError: 'Enter an hour from 0 to 23 and a minute from 0 to 59.',
      save: 'Save reminder time',
      blocked: 'Your phone blocks notifications from this app, so the reminder does not show. Turn them on in the phone settings.',
      openSettings: 'Open phone settings',
      saveError: 'The reminder could not be saved. Please try again.',
      settingsError: 'The phone settings could not be opened. Please open them yourself.',
    },
    appSettings: 'App settings',
  },
};
