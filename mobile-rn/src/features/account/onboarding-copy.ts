import type { LabelLanguage } from '../labels/language';

type Heading = { heading: string; description?: string };

type OnboardingCopy = {
  setup: string;
  signOut: string;
  logOutTitle: string;
  logOutMessage: string;
  cancel: string;
  logOut: string;
  previousStep: string;
  back: string;
  progress: string;
  loading: string;
  retry: string;
  next: string;
  save: string;
  saving: string;
  language: string;
  steps: { goal: Heading; body: Heading; activity: Heading; health: Heading; result: Heading };
  name: string;
  goal: string;
  sex: string;
  age: string;
  height: string;
  weight: string;
  goalWeight: string;
  invalidNumber: string;
  minorGoalWeight: string;
  underweight: string;
  /** What to do about a goal weight that `underweight` rules out. */
  changeGoalWeight: string;
  loadError: string;
  calculateError: string;
  saveError: string;
  reloadError: string;
  allergies: string;
  allergyNote: string;
  otherAllergy: string;
  noAllergies: string;
  conditions: string;
  noConditions: string;
  none: string;
  minor: string;
  calculating: string;
  dailyCalories: string;
  step: (number: number, count: number) => string;
  /** Under the goal weight. */
  optional: string;
  otherAllergyHint: string;
  /** Under the calories of the result. */
  forGoal: (goal: string) => string;
};

export const languageNames: Record<LabelLanguage, string> = { vi: 'Tiếng Việt', ja: '日本語', en: 'English' };

export const onboardingCopy: Record<LabelLanguage, OnboardingCopy> = {
  vi: {
    setup: 'Thiết lập hồ sơ',
    signOut: 'Đăng xuất',
    logOutTitle: 'Đăng xuất?',
    logOutMessage: 'Bạn có thể đăng nhập lại để thiết lập hồ sơ.',
    cancel: 'Huỷ',
    logOut: 'Đăng xuất',
    previousStep: 'Bước trước',
    back: 'Quay lại bước trước',
    progress: 'Tiến độ thiết lập hồ sơ',
    loading: 'Đang tải',
    retry: 'Thử lại',
    next: 'Tiếp',
    save: 'Lưu hồ sơ',
    saving: 'Đang lưu…',
    language: 'Ngôn ngữ',
    steps: {
      goal: { heading: 'Tên và mục tiêu của bạn', description: 'Chọn một mục tiêu chính.' },
      body: { heading: 'Một chút về bạn', description: 'Dùng để tính mức calo mỗi ngày.' },
      activity: { heading: 'Bạn vận động ở mức nào?', description: 'Tính cả tập luyện' },
      health: { heading: 'Dị ứng và bệnh', description: 'App không thay cho bác sĩ.' },
      result: { heading: 'Kết quả của bạn', description: 'Xem lại rồi lưu hồ sơ.' },
    },
    name: 'Tên của bạn',
    goal: 'Mục tiêu',
    sex: 'Giới tính dùng để tính dinh dưỡng',
    age: 'Tuổi',
    height: 'Chiều cao (cm)',
    weight: 'Cân nặng (kg)',
    goalWeight: 'Mục tiêu (kg)',
    invalidNumber: 'Kiểm tra lại: tuổi là số nguyên từ 1 đến 130, chiều cao từ 1 đến 300 cm, cân nặng từ 20 đến 400 kg.',
    minorGoalWeight: 'Dưới 18 tuổi, app không nhận cân nặng mục tiêu thấp hơn cân nặng hiện tại, hãy sửa hoặc để trống.',
    underweight: 'Cân nặng của bạn đang dưới mức khuyên dùng, nên app không đặt mục tiêu giảm cân. Hãy hỏi bác sĩ nếu bạn muốn giảm.',
    changeGoalWeight: 'Hãy sửa hoặc để trống cân nặng mục tiêu.',
    loadError: 'Chưa tải được phần thiết lập. Kiểm tra kết nối rồi thử lại.',
    calculateError: 'Chưa tính được kết quả. Kiểm tra kết nối rồi thử lại.',
    saveError: 'Chưa lưu được hồ sơ. Kiểm tra kết nối rồi thử lại.',
    reloadError: 'Đã lưu nhưng chưa tải lại được hồ sơ. Kiểm tra kết nối rồi thử lại.',
    allergies: 'Dị ứng thực phẩm',
    allergyNote: 'App chỉ dùng mục này để gợi ý bữa ăn, không kiểm tra món bạn ghi. Hãy luôn đọc nhãn.',
    otherAllergy: 'Dị ứng khác',
    noAllergies: 'Không có dị ứng',
    conditions: 'Bệnh đang có',
    noConditions: 'Không có bệnh',
    none: 'Không có',
    minor: 'Bạn dưới 18 tuổi nên app không đặt mục tiêu giảm cân. Mục tiêu đã chuyển thành giữ cân.',
    calculating: 'Đang tính…',
    dailyCalories: 'Calo mỗi ngày',
    step: (number, count) => `Bước ${number} trên ${count}`,
    optional: 'Không bắt buộc',
    otherAllergyHint: 'Cách nhau bằng dấu phẩy',
    forGoal: (goal) => `kcal, để ${goal.toLowerCase()}`,
  },
  ja: {
    setup: 'プロフィール設定',
    signOut: 'ログアウト',
    logOutTitle: 'ログアウトしますか？',
    logOutMessage: 'もう一度ログインすると、プロフィールを設定できます。',
    cancel: 'キャンセル',
    logOut: 'ログアウト',
    previousStep: '前のステップ',
    back: '前のステップに戻る',
    progress: 'プロフィール設定の進み具合',
    loading: '読み込み中',
    retry: '再試行',
    next: '次へ',
    save: 'プロフィールを保存',
    saving: '保存中…',
    language: '言語',
    steps: {
      goal: { heading: 'お名前と目標を教えてください', description: '主な目標を一つ選んでください。' },
      body: { heading: 'あなたについて', description: '1日のカロリーの計算に使います。' },
      activity: { heading: 'ふだんの活動量は？', description: '運動も含めて選んでください' },
      health: { heading: 'アレルギーと病気', description: 'このアプリは医師の代わりにはなりません。' },
      result: { heading: '計算結果', description: '確認してプロフィールを保存してください。' },
    },
    name: 'お名前',
    goal: '目標',
    sex: '栄養計算に使う性別',
    age: '年齢',
    height: '身長（cm）',
    weight: '体重（kg）',
    goalWeight: '目標体重（kg）',
    invalidNumber: '入力を確認してください。年齢は1〜130の整数、身長は1〜300cm、体重は20〜400kgです。',
    minorGoalWeight: '18歳未満の場合、今の体重より低い目標体重は設定できないため、直すか空欄にしてください。',
    underweight: '今の体重は推奨される範囲を下回っているため、減量の目標は設定しません。減量したい場合は医師に相談してください。',
    changeGoalWeight: '目標体重を直すか、空欄にしてください。',
    loadError: '設定を読み込めませんでした。接続を確認して、もう一度お試しください。',
    calculateError: '計算できませんでした。接続を確認して、もう一度お試しください。',
    saveError: 'プロフィールを保存できませんでした。接続を確認して、もう一度お試しください。',
    reloadError: '保存しましたが、プロフィールを再読み込みできませんでした。接続を確認して、もう一度お試しください。',
    allergies: '食物アレルギー',
    allergyNote: 'この項目は食事のおすすめにだけ使い、記録した食品の確認はしません。必ず食品表示を読んでください。',
    otherAllergy: 'その他のアレルギー',
    noAllergies: 'アレルギーなし',
    conditions: '現在の病気',
    noConditions: '病気なし',
    none: 'なし',
    minor: '18歳未満のため、減量の目標は設定しません。目標を「体重を維持する」に変更しました。',
    calculating: '計算中…',
    dailyCalories: '1日のカロリー',
    step: (number, count) => `ステップ ${number}/${count}`,
    optional: '任意',
    otherAllergyHint: '読点（、）で区切ってください',
    forGoal: (goal) => `kcal（${goal}）`,
  },
  en: {
    setup: 'Set up your profile',
    signOut: 'Sign out',
    logOutTitle: 'Log out?',
    logOutMessage: 'You can sign back in to set up your profile.',
    cancel: 'Cancel',
    logOut: 'Log out',
    previousStep: 'Previous step',
    back: 'Go back a step',
    progress: 'Profile setup progress',
    loading: 'Loading',
    retry: 'Try again',
    next: 'Next',
    save: 'Save profile',
    saving: 'Saving…',
    language: 'Language',
    steps: {
      goal: { heading: 'Your name and goal', description: 'Choose one primary goal.' },
      body: { heading: 'A little about you', description: 'Used to work out your daily calories.' },
      activity: { heading: 'How active are you?', description: 'Include your workouts' },
      health: { heading: 'Allergies and conditions', description: 'This app does not replace a doctor.' },
      result: { heading: 'Your result', description: 'Check it, then save your profile.' },
    },
    name: 'Your name',
    goal: 'Goal',
    sex: 'Sex for nutrition calculation',
    age: 'Age',
    height: 'Height (cm)',
    weight: 'Weight (kg)',
    goalWeight: 'Goal weight (kg)',
    invalidNumber: 'Check your numbers: age is a whole number from 1 to 130, height 1 to 300 cm, weight 20 to 400 kg.',
    minorGoalWeight: 'Under 18, the app takes no goal weight below your current weight, so change it or leave it empty.',
    underweight: 'Your weight is below the recommended range, so the app sets no weight-loss goal. Ask your doctor if you want to lose weight.',
    changeGoalWeight: 'Change the goal weight or leave it empty.',
    loadError: 'Setup could not be loaded. Check your connection and try again.',
    calculateError: 'Your result could not be calculated. Check your connection and try again.',
    saveError: 'Your profile could not be saved. Check your connection and try again.',
    reloadError: 'Saved, but your profile could not be reloaded. Check your connection and try again.',
    allergies: 'Food allergies',
    allergyNote: 'The app uses this only for meal ideas and does not check the foods you log. Always read the label.',
    otherAllergy: 'Other allergies',
    noAllergies: 'None, no allergies',
    conditions: 'Medical conditions',
    noConditions: 'None, no conditions',
    none: 'None',
    minor: 'You are under 18, so the app sets no weight-loss goal. Your goal is now to maintain weight.',
    calculating: 'Calculating…',
    dailyCalories: 'Daily calories',
    step: (number, count) => `Step ${number} of ${count}`,
    optional: 'Optional',
    otherAllergyHint: 'Separate them with commas',
    forGoal: (goal) => `kcal, to ${goal.toLowerCase()}`,
  },
};
