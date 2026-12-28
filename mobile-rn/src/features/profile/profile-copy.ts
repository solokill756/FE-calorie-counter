import { ApiError } from '../../lib/api-client';
import type { LabelLanguage } from '../labels/language';

type NutrientName = 'fiber' | 'sugars' | 'saturatedfat' | 'cholesterol' | 'potassium' | 'calcium' | 'iron' | 'magnesium'
  | 'phosphorus' | 'zinc' | 'vitamina' | 'vitaminc' | 'vitamind' | 'vitamine' | 'vitamink' | 'vitaminb6' | 'vitaminb12'
  | 'folatedfe';

type Refusal = 'weightLossUnder18' | 'weightLossUnderweight' | 'goalWeightUnder18' | 'goalWeightUnderweight'
  | 'customCaloriesUnder18';

type ProfileCopy = {
  title: string;
  loadError: string;
  saved: string;
  leaveTitle: string;
  leaveBody: string;
  leaveSaving: string;
  rejected: string;
  /** Why the server refuses a goal, a goal weight or own calories. The names are the ends of its keys. */
  refusals: Record<Refusal, string>;
  stay: string;
  leave: string;
  account: {
    edit: string;
    save: string;
    photo: string;
    choosePhoto: string;
    photoError: string;
    noName: string;
    shortPassword: string;
    emailTaken: string;
    passwordChanged: string;
  };
  body: { title: string; currentWeight: string; bmi: string; activity: string; goalWeight: string; save: string };
  goal: {
    title: string;
    minor: string;
    minorCalories: string;
    minorOwnCalories: string;
    chooseGoal: string;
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
    neverAsked: string;
    matched: string;
    splits: string;
    splitsNote: string;
    splitsError: string;
    splitsTotal: string;
    splitsReset: string;
    meals: Record<'breakfast' | 'lunch' | 'dinner' | 'snack', string>;
  };
  reminder: {
    title: string;
    notification: { title: string; body: string };
    toggle: string;
    hour: string;
    minute: string;
    timeError: string;
    save: string;
    savedOff: string;
    savedBlocked: string;
    blocked: string;
    openSettings: string;
    saveError: string;
    settingsError: string;
  };
  /** The page itself: the figures on top, and each part while its form is closed. */
  rows: {
    byApp: string;
    byYou: string;
    weight: string;
    goalWeight: (kg: string) => string;
    account: string;
    edit: string;
    /** What a screen reader says for `edit`, which these contain. */
    editBody: string;
    editGoal: string;
    editHealth: string;
    editTime: string;
    age: (years: string) => string;
    allergies: (names: string[]) => string;
    conditions: (names: string[]) => string;
    /** With the goal, a day. */
    saltLimit: (grams: string) => string;
    time: (time: string) => string;
  };
};

export const profileCopy: Record<LabelLanguage, ProfileCopy> = {
  vi: {
    title: 'Hồ sơ',
    loadError: 'Chưa tải được hồ sơ. Kiểm tra kết nối rồi thử lại.',
    saved: 'Đã lưu.',
    leaveTitle: 'Rời khỏi hồ sơ?',
    leaveBody: 'Bạn có thay đổi chưa lưu. Nếu rời đi, các thay đổi đó sẽ mất.',
    leaveSaving: 'Đang lưu. Nếu rời đi bây giờ, bạn sẽ không thấy kết quả lưu.',
    rejected: 'Máy chủ không nhận thay đổi này. Hãy kiểm tra lại các mục bạn vừa sửa.',
    refusals: {
      weightLossUnder18: 'Ở tuổi của bạn, app không đặt mục tiêu giảm cân. Hãy chọn mục tiêu khác. Nếu bạn lo về cân nặng, hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng.',
      weightLossUnderweight: 'Cân nặng của bạn đang dưới mức khuyên dùng, nên app không đặt mục tiêu giảm cân. Hãy chọn mục tiêu khác. Nếu bạn muốn giảm cân, hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng trước.',
      goalWeightUnder18: 'Ở tuổi của bạn, cân nặng mục tiêu không được thấp hơn cân nặng hiện tại. Hãy sửa hoặc để trống mục này. Nếu bạn lo về cân nặng, hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng.',
      goalWeightUnderweight: 'Cân nặng của bạn đang dưới mức khuyên dùng, nên cân nặng mục tiêu không được thấp hơn cân nặng hiện tại. Hãy sửa hoặc để trống mục này. Nếu bạn muốn giảm cân, hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng trước.',
      customCaloriesUnder18: 'Ở tuổi của bạn, app tự tính calo mỗi ngày. Hãy chọn “Để app tính” rồi lưu lại. Nếu có thắc mắc, hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng.',
    },
    stay: 'Ở lại',
    leave: 'Rời đi',
    account: {
      edit: 'Sửa tài khoản',
      save: 'Lưu tài khoản',
      photo: 'Ảnh hồ sơ',
      choosePhoto: 'Chọn ảnh',
      photoError: 'Không mở được ảnh. Hãy thử lại.',
      noName: 'Hãy nhập tên.',
      shortPassword: 'Mật khẩu cần ít nhất 8 ký tự.',
      emailTaken: 'Email này đã có tài khoản khác.',
      passwordChanged: 'Đã đổi mật khẩu.',
    },
    body: {
      title: 'Cơ thể', currentWeight: 'Cân nặng hiện tại', bmi: 'BMI', activity: 'Mức vận động',
      goalWeight: 'Cân nặng mục tiêu (kg, không bắt buộc)', save: 'Lưu phần cơ thể',
    },
    goal: {
      title: 'Mục tiêu',
      minor: 'Dưới 18 tuổi, app không đặt mục tiêu giảm cân. Hãy chọn mục tiêu khác ở phần Mục tiêu rồi lưu.',
      minorCalories: 'Dưới 18 tuổi, app tự tính calo mỗi ngày. Khi bạn lưu, mức calo tự đặt trước đây sẽ được thay.',
      minorOwnCalories: 'Dưới 18 tuổi, app tự tính calo. Hãy chọn “Để app tính” ở phần Mục tiêu rồi lưu.',
      chooseGoal: 'Hãy chọn mục tiêu trước.',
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
      neverAsked: 'Nếu bạn chưa khai mục này, hãy chọn lại cho đúng.',
      matched: 'Dị ứng bạn đã nhập được ghép với tên trong danh sách. Hãy lưu để giữ lại.',
      splits: 'Chia calo theo bữa',
      splitsNote: 'Nhập phần trăm nguyên cho từng bữa. Tổng phải là 100%.',
      splitsError: 'Nhập bốn số phần trăm nguyên có tổng là 100%.',
      splitsTotal: 'Tổng',
      splitsReset: 'Dùng cách chia mặc định',
      meals: { breakfast: 'Bữa sáng', lunch: 'Bữa trưa', dinner: 'Bữa tối', snack: 'Bữa phụ' },
    },
    reminder: {
      title: 'Nhắc ghi món',
      notification: { title: 'Ghi món đã ăn', body: 'Thêm những gì bạn đã ăn hôm nay.' },
      toggle: 'Nhắc tôi mỗi ngày',
      hour: 'Giờ (0–23)',
      minute: 'Phút (0–59)',
      timeError: 'Nhập giờ từ 0 đến 23 và phút từ 0 đến 59.',
      save: 'Lưu giờ nhắc',
      savedOff: 'Đã lưu. Lời nhắc đang tắt nên sẽ không có thông báo.',
      savedBlocked: 'Đã lưu giờ, nhưng lời nhắc không hiện khi điện thoại còn chặn thông báo.',
      blocked: 'Điện thoại đang chặn thông báo của app, nên lời nhắc không hiện. Hãy bật thông báo trong cài đặt điện thoại.',
      openSettings: 'Mở cài đặt điện thoại',
      saveError: 'Chưa lưu được lời nhắc. Hãy thử lại.',
      settingsError: 'Không mở được cài đặt điện thoại. Hãy tự mở phần cài đặt.',
    },
    rows: {
      byApp: 'kcal, app tính', byYou: 'kcal, tự đặt', weight: 'Cân nặng', goalWeight: (kg) => `mục tiêu ${kg} kg`,
      account: 'Tài khoản', edit: 'Sửa', editBody: 'Sửa phần cơ thể', editGoal: 'Sửa phần mục tiêu',
      editHealth: 'Sửa phần sức khoẻ', editTime: 'Sửa giờ nhắc',
      age: (years) => `${years} tuổi`,
      allergies: (names) => `Dị ứng: ${names.join(', ') || 'chưa khai hoặc không có'}`,
      conditions: (names) => `Bệnh: ${names.join(', ') || 'chưa khai hoặc không có'}`,
      saltLimit: (grams) => `Muối: dưới ${grams} g`,
      time: (time) => `Giờ nhắc: ${time}`,
    },
  },
  ja: {
    title: 'プロフィール',
    loadError: 'プロフィールを読み込めませんでした。接続を確認して、もう一度お試しください。',
    saved: '保存しました。',
    leaveTitle: 'プロフィールを閉じますか？',
    leaveBody: '保存していない変更があります。閉じると、その変更は失われます。',
    leaveSaving: '保存中です。今閉じると、保存の結果は表示されません。',
    rejected: 'サーバーがこの変更を受け付けませんでした。変更した項目を確認してください。',
    refusals: {
      weightLossUnder18: '現在の年齢では、減量の目標は設定できません。別の目標を選んでください。体重が気になる場合は、医師か管理栄養士にご相談ください。',
      weightLossUnderweight: '今の体重は推奨される範囲を下回っているため、減量の目標は設定できません。別の目標を選んでください。減量したい場合は、先に医師か管理栄養士にご相談ください。',
      goalWeightUnder18: '現在の年齢では、今の体重より低い目標体重は設定できません。目標体重を直すか、空欄にしてください。体重が気になる場合は、医師か管理栄養士にご相談ください。',
      goalWeightUnderweight: '今の体重は推奨される範囲を下回っているため、それより低い目標体重は設定できません。目標体重を直すか、空欄にしてください。減量したい場合は、先に医師か管理栄養士にご相談ください。',
      customCaloriesUnder18: '現在の年齢では、毎日のカロリーはアプリが計算します。「アプリで計算する」を選んで、もう一度保存してください。気になることがあれば、医師か管理栄養士にご相談ください。',
    },
    stay: '編集を続ける',
    leave: '閉じる',
    account: {
      edit: 'アカウントを編集',
      save: 'アカウントを保存',
      photo: 'プロフィール写真',
      choosePhoto: '写真を選ぶ',
      photoError: '写真を開けませんでした。もう一度お試しください。',
      noName: '名前を入力してください。',
      shortPassword: 'パスワードは8文字以上で入力してください。',
      emailTaken: 'このメールアドレスは別のアカウントで使われています。',
      passwordChanged: 'パスワードを変更しました。',
    },
    body: {
      title: '体', currentWeight: '現在の体重', bmi: 'BMI', activity: '活動量',
      goalWeight: '目標体重（kg、任意）', save: '体の情報を保存',
    },
    goal: {
      title: '目標',
      minor: '18歳未満の場合、減量の目標は設定しません。「目標」で別の目標を選んで保存してください。',
      minorCalories: '18歳未満の場合、1日のカロリーはアプリが計算します。保存すると、以前自分で設定した値は置き換えられます。',
      minorOwnCalories: '18歳未満の場合、カロリーはアプリが計算します。「目標」で「アプリで計算する」を選んで保存してください。',
      chooseGoal: '先に目標を選んでください。',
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
      neverAsked: 'まだ回答していない場合は、当てはまるものを選んでください。',
      matched: '入力済みのアレルギーを一覧の名前に合わせました。保存すると反映されます。',
      splits: '食事ごとのカロリー配分',
      splitsNote: '食事ごとの割合を整数で入力してください。合計は100%です。',
      splitsError: '合計が100%になるように、4つの整数を入力してください。',
      splitsTotal: '合計',
      splitsReset: '標準の配分に戻す',
      meals: { breakfast: '朝食', lunch: '昼食', dinner: '夕食', snack: '間食' },
    },
    reminder: {
      title: '記録のお知らせ',
      notification: { title: '食事の記録', body: '今日食べたものを追加しましょう。' },
      toggle: '毎日お知らせする',
      hour: '時（0〜23）',
      minute: '分（0〜59）',
      timeError: '時は0〜23、分は0〜59で入力してください。',
      save: 'お知らせの時刻を保存',
      savedOff: '保存しました。お知らせはオフのため、通知は届きません。',
      savedBlocked: '時刻を保存しましたが、スマートフォンで通知がオフの間はお知らせが表示されません。',
      blocked: 'スマートフォンでこのアプリの通知がオフになっているため、お知らせは表示されません。スマートフォンの設定で通知をオンにしてください。',
      openSettings: 'スマートフォンの設定を開く',
      saveError: 'お知らせを保存できませんでした。もう一度お試しください。',
      settingsError: 'スマートフォンの設定を開けませんでした。設定アプリを直接開いてください。',
    },
    rows: {
      byApp: 'kcal（アプリが計算）', byYou: 'kcal（自分で設定）', weight: '体重', goalWeight: (kg) => `目標 ${kg} kg`,
      account: 'アカウント', edit: '編集', editBody: '体の情報を編集', editGoal: '目標を編集',
      editHealth: '健康の情報を編集', editTime: 'お知らせの時刻を編集',
      age: (years) => `${years}歳`,
      allergies: (names) => `アレルギー：${names.join('、') || 'なし、または未回答'}`,
      conditions: (names) => `病気：${names.join('、') || 'なし、または未回答'}`,
      saltLimit: (grams) => `食塩：${grams} g 未満`,
      time: (time) => `お知らせの時刻：${time}`,
    },
  },
  en: {
    title: 'Profile',
    loadError: 'Your profile could not be loaded. Check your connection and try again.',
    saved: 'Saved.',
    leaveTitle: 'Leave your profile?',
    leaveBody: 'You have changes that are not saved. They are lost if you leave.',
    leaveSaving: 'Saving. If you leave now, you will not see whether it was saved.',
    rejected: 'The server did not accept this change. Check what you just edited.',
    refusals: {
      weightLossUnder18: 'At your age, the app sets no weight-loss goal. Please choose another goal. If your weight worries you, please ask a doctor or dietitian.',
      weightLossUnderweight: 'Your weight is below the recommended range, so the app sets no weight-loss goal. Please choose another goal. If you want to lose weight, please ask a doctor or dietitian first.',
      goalWeightUnder18: 'At your age, the goal weight cannot be below your current weight. Please change it or leave it empty. If your weight worries you, please ask a doctor or dietitian.',
      goalWeightUnderweight: 'Your weight is below the recommended range, so the goal weight cannot be below your current weight. Please change it or leave it empty. If you want to lose weight, please ask a doctor or dietitian first.',
      customCaloriesUnder18: 'At your age, the app works out your daily calories. Please choose “Let the app work it out”, then save again. If you have questions, please ask a doctor or dietitian.',
    },
    stay: 'Stay',
    leave: 'Leave',
    account: {
      edit: 'Edit account',
      save: 'Save account',
      photo: 'Profile photo',
      choosePhoto: 'Choose photo',
      photoError: 'The photo could not be opened. Please try again.',
      noName: 'Enter your name.',
      shortPassword: 'Your password needs at least 8 characters.',
      emailTaken: 'Another account already uses this email.',
      passwordChanged: 'Your password was changed.',
    },
    body: {
      title: 'Body', currentWeight: 'Current weight', bmi: 'BMI', activity: 'Activity level',
      goalWeight: 'Goal weight (kg, optional)', save: 'Save body details',
    },
    goal: {
      title: 'Goal',
      minor: 'Under 18, the app sets no weight-loss goal. Choose another goal under Goal, then save it.',
      minorCalories: 'Under 18, the app works out your daily calories. When you save, the calories set earlier are replaced.',
      minorOwnCalories: 'Under 18, the app works out the calories. Choose “Let the app work it out” under Goal, then save it.',
      chooseGoal: 'Choose a goal first.',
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
      neverAsked: 'If you never answered this, please choose what applies.',
      matched: 'The allergies you typed were matched to the names in the list. Save to keep that.',
      splits: 'Meal calorie split',
      splitsNote: 'Enter a whole percentage for each meal. The total must be 100%.',
      splitsError: 'Enter four whole percentages that add up to 100%.',
      splitsTotal: 'Total',
      splitsReset: 'Use the default split',
      meals: { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' },
    },
    reminder: {
      title: 'Meal reminder',
      notification: { title: 'Log your meals', body: 'Add what you ate today.' },
      toggle: 'Remind me every day',
      hour: 'Hour (0–23)',
      minute: 'Minute (0–59)',
      timeError: 'Enter an hour from 0 to 23 and a minute from 0 to 59.',
      save: 'Save reminder time',
      savedOff: 'Saved. The reminder is off, so no notification comes.',
      savedBlocked: 'The time is saved, but no reminder shows while your phone blocks notifications.',
      blocked: 'Your phone blocks notifications from this app, so the reminder does not show. Turn them on in the phone settings.',
      openSettings: 'Open phone settings',
      saveError: 'The reminder could not be saved. Please try again.',
      settingsError: 'The phone settings could not be opened. Please open them yourself.',
    },
    rows: {
      byApp: 'kcal, set by the app', byYou: 'kcal, set by you', weight: 'Weight', goalWeight: (kg) => `goal ${kg} kg`,
      account: 'Account', edit: 'Edit', editBody: 'Edit body details', editGoal: 'Edit goal',
      editHealth: 'Edit health details', editTime: 'Edit reminder time',
      age: (years) => `${years} years old`,
      allergies: (names) => `Allergies: ${names.join(', ') || 'none or not answered'}`,
      conditions: (names) => `Conditions: ${names.join(', ') || 'none or not answered'}`,
      saltLimit: (grams) => `Salt: under ${grams} g`,
      time: (time) => `Reminder time: ${time}`,
    },
  },
};

/** The reason of a refusal, when it is one of the above. */
export function refusalText(language: LabelLanguage, error: unknown) {
  const reason = error instanceof ApiError && error.key?.replace('users.errors.', '');
  const refusals: Partial<Record<string, string>> = profileCopy[language].refusals;
  return reason ? refusals[reason] : undefined;
}
