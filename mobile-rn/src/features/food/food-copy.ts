import { ApiError } from '../../lib/api-client';
import { uiCopy } from '../../components/ui-copy';
import { isRefusal, isReusedId } from '../diary/confirm-save';
import type { FoodKind, Meal } from '../diary/api';
import { todayCopy } from '../diary/today-copy';
import type { LabelLanguage } from '../labels/language';
import { isServing } from './serving-unit';

type Kind = 'food' | 'meal';
type KindCopy = {
  label: string;
  add: (name: string) => string;
  edit: (name: string) => string;
  remove: (name: string) => string;
  removeQuestion: string;
};

type FoodCopy = {
  /** The sheet behind the "+" of the tab bar. */
  addSheet: { food: string; water: string; suggest: string; photo: string; exercise: string };
  search: {
    title: string;
    badDay: string;
    /** Opens the person's own foods and meals, and names that list. */
    mine: string;
    chooseMeal: string;
    placeholder: string;
    clear: string;
    suggestions: string;
    empty: string;
    chooseKind: string;
    kinds: Record<FoodKind, string>;
    /** Instead of `empty` when only one kind was searched. */
    noneOfKind: string;
    allKinds: string;
    loadFailed: string;
    more: string;
    add: (name: string) => string;
    /** For narrow buttons; `todayCopy.meals` has the whole names. */
    shortMeals: Record<Meal, string>;
    /** Heard where a high figure has another colour. */
    highSalt: string;
  };
  portion: {
    close: string; add: string; facts: string; less: string; more: string;
    saltShare: (percent: string) => string;
    /** One portion is more than the whole day should have. */
    saltOver: (grams: string) => string;
    /** Under the figures of a food from the Japanese tables. */
    source: string;
    /** The same for a shop food. Must change before shop foods also come from photos of labels. */
    shopSource: string;
  };
  quick: { title: string; name: string; caloriesHint: string; optional: string; ifKnown: string };
  mine: {
    createFood: string;
    createMeal: string;
    copyPrevious: string;
    /** The name of the copy, which the person can change later. */
    copyName: (meal: string) => string;
    copied: string;
    /** An earlier try without an answer had arrived, so nothing was copied now. */
    copiedBefore: string;
    nothingToCopy: string;
    copyUnknown: string;
    placeholder: string;
    foodsFailed: string;
    mealsFailed: string;
    empty: string;
    emptyHint: string;
    unknownEnergy: string;
    remove: string;
    kinds: Record<Kind, KindCopy>;
  };
  form: {
    back: string;
    /** A new food or meal whose reply was lost: saving it again after a change makes a second one. */
    saveUnknown: string;
    refused: string;
    loadFailed: string;
    list: (names: string[]) => string;
  };
  food: {
    create: string;
    edit: string;
    save: string;
    name: string;
    nameHint: string;
    brand: string;
    servingUnit: string;
    serving: string;
    perContainer: string;
    perServing: string;
    aboveZero: (fields: string) => string;
    notNumbers: (fields: string) => string;
    needsCalories: string;
    savedAsZero: (fields: string) => string;
    notRemoved: (fields: string) => string;
    more: string;
    less: string;
  };
  meal: {
    create: string;
    edit: string;
    save: string;
    details: string;
    name: string;
    directions: string;
    photo: string;
    choosePhoto: string;
    photoNotSent: string;
    ingredients: string;
    quantity: string;
    updateQuantity: string;
    removeItem: string;
    find: string;
    search: string;
    changeFailed: string;
    changeUnknown: string;
  };
  filters: {
    title: string;
    active: (count: number) => string;
    hint: string;
    min: (name: string, unit: string) => string;
    max: (name: string, unit: string) => string;
    notNumbers: (name: string) => string;
    minAboveMax: (name: string) => string;
    apply: string;
    clear: string;
  };
};

export const foodCopy: Record<LabelLanguage, FoodCopy> = {
  vi: {
    addSheet: {
      food: 'Ghi món ăn', water: 'Ghi nước uống', suggest: 'AI gợi ý công thức', photo: 'AI tạo công thức từ ảnh',
      exercise: 'Vận động',
    },
    search: {
      title: 'Tìm món',
      badDay: 'Hãy chọn một ngày trong nhật ký trước.',
      mine: 'Của tôi',
      chooseMeal: 'Chọn bữa',
      placeholder: 'Tìm món',
      clear: 'Xoá từ khoá',
      suggestions: 'Gợi ý',
      empty: 'Không tìm thấy kết quả nào',
      chooseKind: 'Chọn nhóm',
      kinds: { all: 'Tất cả', ready: 'Ăn ngay', ingredient: 'Nguyên liệu' },
      noneOfKind: 'Không có kết quả trong nhóm này',
      allKinds: 'Xem tất cả',
      loadFailed: 'Chưa tải được danh sách món. Kiểm tra kết nối rồi thử lại.',
      more: 'Xem thêm',
      add: (name) => `Thêm ${name}`,
      shortMeals: { breakfast: 'Sáng', lunch: 'Trưa', dinner: 'Tối', snack: 'Phụ' },
      highSalt: 'nhiều muối',
    },
    portion: {
      close: 'Đóng chi tiết món', add: 'Thêm vào nhật ký', facts: 'Thành phần dinh dưỡng',
      less: 'Bớt nửa phần', more: 'Thêm nửa phần',
      saltShare: (percent) => `Bằng ${percent}% mức muối cả ngày`,
      saltOver: (grams) => `Riêng món này đã vượt mức muối cả ngày (${grams} g)`,
      source: 'Nguồn: Bảng thành phần thực phẩm Nhật Bản (MEXT)',
      shopSource: 'Nguồn: tính từ Bảng thành phần thực phẩm Nhật Bản (MEXT)',
    },
    quick: { title: 'Thêm nhanh', name: 'Tên', caloriesHint: 'Nhập số kcal', optional: 'Không bắt buộc', ifKnown: 'Nếu bạn biết thêm' },
    mine: {
      createFood: 'Tạo món',
      createMeal: 'Tạo bữa ăn',
      copyPrevious: 'Chép bữa đã lưu gần nhất',
      copyName: (meal) => `Bản sao ${meal.toLowerCase()}`,
      copied: 'Đã chép bữa đã lưu gần nhất vào “Của tôi”.',
      copiedBefore: 'Bản chép của lần bấm trước đã có trong “Của tôi”. Bấm lại nếu bạn muốn chép thêm.',
      nothingToCopy: 'Bạn chưa lưu bữa ăn nào để chép.',
      copyUnknown: 'Mất kết nối, chưa rõ đã chép hay chưa.',
      placeholder: 'Tìm trong món và bữa ăn của bạn',
      foodsFailed: 'Chưa tải được món của bạn. Kiểm tra kết nối rồi thử lại.',
      mealsFailed: 'Chưa tải được bữa ăn đã lưu. Kiểm tra kết nối rồi thử lại.',
      empty: 'Bạn chưa lưu món hay bữa ăn nào.',
      emptyHint: 'Lưu những món bạn nấu thường xuyên để lần sau chỉ cần một lần bấm.',
      unknownEnergy: 'chưa biết năng lượng',
      remove: 'Xoá',
      kinds: {
        food: {
          label: 'Món', add: (name) => `Thêm món: ${name}`, edit: (name) => `Sửa món: ${name}`,
          remove: (name) => `Xoá món: ${name}`, removeQuestion: 'Xoá món này?',
        },
        meal: {
          label: 'Bữa ăn', add: (name) => `Thêm bữa ăn: ${name}`, edit: (name) => `Sửa bữa ăn: ${name}`,
          remove: (name) => `Xoá bữa ăn: ${name}`, removeQuestion: 'Xoá bữa ăn này?',
        },
      },
    },
    form: {
      back: 'Quay lại',
      saveUnknown: 'Mất kết nối, chưa rõ đã lưu hay chưa. Hãy xem trong “Của tôi” trước khi lưu lại.',
      refused: 'Chưa lưu được. Hãy kiểm tra lại các mục đã nhập.',
      loadFailed: 'Chưa mở được. Kiểm tra kết nối rồi thử lại.',
      list: (names) => names.join(', '),
    },
    food: {
      create: 'Tạo món',
      edit: 'Sửa món',
      save: 'Lưu món',
      name: 'Tên món',
      nameHint: 'Ví dụ: Phở gà',
      brand: 'Thương hiệu',
      servingUnit: 'Đơn vị',
      serving: 'phần',
      perContainer: 'Số phần mỗi gói',
      perServing: 'Dinh dưỡng mỗi phần',
      aboveZero: (fields) => `Nhập số lớn hơn 0 cho: ${fields}.`,
      notNumbers: (fields) => `Nhập số cho: ${fields}.`,
      needsCalories: 'Hãy nhập cả năng lượng: món này có đạm, béo hoặc bột đường.',
      savedAsZero: (fields) => `Nếu để trống, các mục này được lưu là 0: ${fields}.`,
      notRemoved: (fields) => `Số đã lưu có thể sửa nhưng không xoá được. Các mục này giữ nguyên: ${fields}.`,
      more: 'Thêm chất dinh dưỡng',
      less: 'Thu gọn',
    },
    meal: {
      create: 'Tạo bữa ăn',
      edit: 'Sửa bữa ăn',
      save: 'Lưu bữa ăn',
      details: 'Thông tin bữa ăn',
      name: 'Tên bữa ăn',
      directions: 'Cách làm',
      photo: 'Ảnh',
      choosePhoto: 'Chọn ảnh bữa ăn',
      photoNotSent: 'Chưa gửi được ảnh nên bữa ăn chưa được lưu. Hãy thử lại.',
      ingredients: 'Nguyên liệu',
      quantity: 'Số lượng dùng khi thêm hoặc sửa',
      updateQuantity: 'Đổi số lượng',
      removeItem: 'Bỏ khỏi bữa ăn',
      find: 'Tìm nguyên liệu',
      search: 'Tìm',
      changeFailed: 'Chưa đổi được nguyên liệu. Hãy thử lại.',
      changeUnknown: 'Mất kết nối, chưa rõ đã đổi nguyên liệu hay chưa. Hãy xem lại danh sách trước khi thử lại.',
    },
    filters: {
      title: 'Lọc theo dinh dưỡng',
      active: (count) => `đang lọc ${count} chất`,
      hint: 'Tính cho mỗi phần. Để trống mức nào thì bỏ qua mức đó.',
      min: (name, unit) => `${name} tối thiểu (${unit})`,
      max: (name, unit) => `${name} tối đa (${unit})`,
      notNumbers: (name) => `${name}: mức phải là số từ 0 trở lên.`,
      minAboveMax: (name) => `${name}: mức tối thiểu không được lớn hơn mức tối đa.`,
      apply: 'Áp dụng',
      clear: 'Bỏ lọc',
    },
  },
  ja: {
    addSheet: {
      food: '食事を記録', water: '水分を記録', suggest: 'AIがレシピを提案', photo: '写真からAIでレシピ作成', exercise: '運動',
    },
    search: {
      title: '食品を探す',
      badDay: '先に「今日」の画面で日付を選んでください。',
      mine: 'マイリスト',
      chooseMeal: '食事を選ぶ',
      placeholder: '食品を検索',
      clear: '検索をクリア',
      suggestions: 'おすすめ',
      empty: '見つかりませんでした',
      chooseKind: 'グループを選ぶ',
      kinds: { all: 'すべて', ready: 'そのまま食べる', ingredient: '食材' },
      noneOfKind: 'このグループには見つかりませんでした',
      allKinds: 'すべて表示',
      loadFailed: '食品を読み込めませんでした。接続を確認して、もう一度お試しください。',
      more: 'もっと見る',
      add: (name) => `${name}を追加`,
      shortMeals: todayCopy.ja.meals,
      highSalt: '食塩が多め',
    },
    portion: {
      close: '食品の詳細を閉じる', add: '記録に追加', facts: '栄養成分', less: '0.5食分減らす', more: '0.5食分増やす',
      saltShare: (percent) => `1日の食塩の目安の${percent}%`,
      saltOver: (grams) => `この食品だけで1日の食塩の目安（${grams} g）を超えます`,
      source: '出典：日本食品標準成分表',
      shopSource: '出典：日本食品標準成分表をもとに計算',
    },
    quick: { title: 'クイック追加', name: '名前', caloriesHint: 'kcalを入力', optional: '任意', ifKnown: 'わかる場合は入力' },
    mine: {
      createFood: '食品を作成',
      createMeal: 'セットを作成',
      copyPrevious: 'セットを複製',
      copyName: (meal) => `${meal}のコピー`,
      copied: '最後に作成した食事セットをコピーしました。',
      copiedBefore: '前回押した分のコピーは「マイリスト」に追加済みです。さらにコピーする場合は、もう一度押してください。',
      nothingToCopy: 'コピーできる食事セットがまだありません。',
      copyUnknown: '通信が切れたため、コピーできたか確認できません。',
      placeholder: 'マイリストを検索',
      foodsFailed: '登録した食品を読み込めませんでした。接続を確認して、もう一度お試しください。',
      mealsFailed: '食事セットを読み込めませんでした。接続を確認して、もう一度お試しください。',
      empty: '登録した食品や食事セットはまだありません。',
      emptyHint: 'よく作る料理を登録しておくと、次からはワンタップで記録できます。',
      unknownEnergy: 'エネルギー不明',
      remove: '削除',
      kinds: {
        food: {
          label: '食品', add: (name) => `食品を追加：${name}`, edit: (name) => `食品を編集：${name}`,
          remove: (name) => `食品を削除：${name}`, removeQuestion: 'この食品を削除しますか？',
        },
        meal: {
          label: '食事セット', add: (name) => `食事セットを追加：${name}`, edit: (name) => `食事セットを編集：${name}`,
          remove: (name) => `食事セットを削除：${name}`, removeQuestion: 'この食事セットを削除しますか？',
        },
      },
    },
    form: {
      back: '戻る',
      saveUnknown: '通信が切れたため、保存できたか確認できません。もう一度保存する前に「マイリスト」をご確認ください。',
      refused: '保存できませんでした。入力した内容をご確認ください。',
      loadFailed: '開けませんでした。接続を確認して、もう一度お試しください。',
      list: (names) => names.join('、'),
    },
    food: {
      create: '食品を作成',
      edit: '食品を編集',
      save: '食品を保存',
      name: '食品名',
      nameHint: '例：親子丼',
      brand: 'ブランド',
      servingUnit: '単位',
      serving: '食分',
      perContainer: '1袋（1箱）あたりの食数',
      perServing: '1食分の栄養成分',
      aboveZero: (fields) => `0より大きい数を入力してください：${fields}`,
      notNumbers: (fields) => `数字を入力してください：${fields}`,
      needsCalories: 'エネルギーも入力してください。この食品にはたんぱく質、脂質、または炭水化物が含まれています。',
      savedAsZero: (fields) => `空欄のままにすると、次の項目は0として保存されます：${fields}`,
      notRemoved: (fields) => `保存済みの数値は変更できますが、削除はできません。次の項目は元のままです：${fields}`,
      more: 'ほかの栄養素を表示',
      less: '閉じる',
    },
    meal: {
      create: '食事セットを作成',
      edit: '食事セットを編集',
      save: '食事セットを保存',
      details: '食事セットの情報',
      name: '食事セット名',
      directions: '作り方',
      photo: '写真',
      choosePhoto: '写真を選ぶ',
      photoNotSent: '写真を送信できなかったため、食事セットは保存されていません。もう一度お試しください。',
      ingredients: '材料',
      quantity: '追加・変更するときの数量',
      updateQuantity: '数量を変更',
      removeItem: '食事セットから外す',
      find: '材料を探す',
      search: '検索',
      changeFailed: '材料を変更できませんでした。もう一度お試しください。',
      changeUnknown: '通信が切れたため、材料を変更できたか確認できません。もう一度試す前に一覧をご確認ください。',
    },
    filters: {
      title: '栄養素で絞り込む',
      active: (count) => `${count}件を適用中`,
      hint: '1食分あたりの量です。空欄の条件は使われません。',
      min: (name, unit) => `${name}の下限（${unit}）`,
      max: (name, unit) => `${name}の上限（${unit}）`,
      notNumbers: (name) => `${name}は0以上の数字で入力してください。`,
      minAboveMax: (name) => `${name}の下限は上限以下にしてください。`,
      apply: '絞り込む',
      clear: '条件をクリア',
    },
  },
  en: {
    addSheet: {
      food: 'Log Food', water: 'Log Water', suggest: 'AI Suggest Recipe', photo: 'AI Photo Recipe', exercise: 'Exercise',
    },
    search: {
      title: 'Find food',
      badDay: 'Choose a day in your diary first.',
      mine: 'Mine',
      chooseMeal: 'Select a meal',
      placeholder: 'Search foods',
      clear: 'Clear search',
      suggestions: 'Suggestions',
      empty: 'No results found',
      chooseKind: 'Choose a group',
      kinds: { all: 'All', ready: 'Ready to eat', ingredient: 'Ingredients' },
      noneOfKind: 'Nothing in this group',
      allKinds: 'See all',
      loadFailed: 'Could not load the foods. Check your connection and try again.',
      more: 'Load more',
      add: (name) => `Add ${name}`,
      shortMeals: todayCopy.en.meals,
      highSalt: 'high in salt',
    },
    portion: {
      close: 'Close food details', add: 'Add to diary', facts: 'Nutrition Facts',
      less: 'Half a serving less', more: 'Half a serving more',
      saltShare: (percent) => `${percent}% of the salt limit for a day`,
      saltOver: (grams) => `This food alone is over the salt limit for a day (${grams} g)`,
      source: 'Source: Standard Tables of Food Composition in Japan (MEXT)',
      shopSource: 'Source: calculated from the Standard Tables of Food Composition in Japan (MEXT)',
    },
    quick: { title: 'Quick add', name: 'Name', caloriesHint: 'Enter kcal', optional: 'Optional', ifKnown: 'If you know more' },
    mine: {
      createFood: 'Create a Food',
      createMeal: 'Create a Meal',
      copyPrevious: 'Copy Previous Meal',
      copyName: (meal) => `Copy of ${meal}`,
      copied: 'Copied previous meal.',
      copiedBefore: 'The copy from your earlier tap is already under “Mine”. Tap again to make another.',
      nothingToCopy: 'You have no saved meal to copy yet.',
      copyUnknown: 'The connection was lost, so it may or may not have been copied.',
      placeholder: 'Search my foods and meals',
      foodsFailed: 'Could not load your foods. Check your connection and try again.',
      mealsFailed: 'Could not load your saved meals. Check your connection and try again.',
      empty: 'No saved foods or meals.',
      emptyHint: 'Save what you cook often, and next time one tap is enough.',
      unknownEnergy: 'energy unknown',
      remove: 'Delete',
      kinds: {
        food: {
          label: 'Food', add: (name) => `Add food: ${name}`, edit: (name) => `Edit food: ${name}`,
          remove: (name) => `Delete food: ${name}`, removeQuestion: 'Delete food?',
        },
        meal: {
          label: 'Meal', add: (name) => `Add meal: ${name}`, edit: (name) => `Edit meal: ${name}`,
          remove: (name) => `Delete meal: ${name}`, removeQuestion: 'Delete meal?',
        },
      },
    },
    form: {
      back: 'Go back',
      saveUnknown: 'The connection was lost, so it may have been saved already. Look under “Mine” before you save again.',
      refused: 'Could not save. Please check what you entered.',
      loadFailed: 'Could not open it. Check your connection and try again.',
      list: (names) => names.join(', '),
    },
    food: {
      create: 'Create Food',
      edit: 'Edit Food',
      save: 'Save food',
      name: 'Food name',
      nameHint: 'e.g. Chicken soup',
      brand: 'Brand',
      servingUnit: 'Serving unit',
      serving: 'serving',
      perContainer: 'Servings per container',
      perServing: 'Nutrition per serving',
      aboveZero: (fields) => `Enter a number above 0 for: ${fields}.`,
      notNumbers: (fields) => `Enter a number for: ${fields}.`,
      needsCalories: 'Enter the energy too: this food has protein, fat or carbs.',
      savedAsZero: (fields) => `Left empty, these are saved as 0: ${fields}.`,
      notRemoved: (fields) => `A saved number can be changed but not removed. These stay as they were: ${fields}.`,
      more: 'More nutrients',
      less: 'Fewer nutrients',
    },
    meal: {
      create: 'Create Meal',
      edit: 'Edit Meal',
      save: 'Save meal',
      details: 'Meal details',
      name: 'Meal name',
      directions: 'Directions',
      photo: 'Photo',
      choosePhoto: 'Choose meal photo',
      photoNotSent: 'The photo could not be sent, so the meal was not saved. Please try again.',
      ingredients: 'Ingredients',
      quantity: 'Quantity for next add or update',
      updateQuantity: 'Update quantity',
      removeItem: 'Remove from meal',
      find: 'Find an ingredient',
      search: 'Search ingredients',
      changeFailed: 'Could not change the ingredients. Please try again.',
      changeUnknown: 'The connection was lost, so the ingredients may have changed already. Check the list before you try again.',
    },
    filters: {
      title: 'Nutrient filters',
      active: (count) => `${count} active`,
      hint: 'Amounts per serving. Leave either limit blank to skip it.',
      min: (name, unit) => `Minimum ${name} (${unit})`,
      max: (name, unit) => `Maximum ${name} (${unit})`,
      notNumbers: (name) => `${name} limits must be non-negative numbers.`,
      minAboveMax: (name) => `${name} minimum must be at most the maximum.`,
      apply: 'Apply filters',
      clear: 'Clear filters',
    },
  },
};

/** With two decimals at most, to read; an input takes `typedNumber`. */
export const foodNumber = (language: LabelLanguage, value: number | string) =>
  new Intl.NumberFormat(todayCopy[language].locale, { maximumFractionDigits: 2 }).format(Number(value));

/** A label with its unit, in the brackets of the language. */
export const withUnit = (language: LabelLanguage, name: string, unit: string) =>
  language === 'ja' ? `${name}（${unit}）` : `${name} (${unit})`;

/** The size of one serving, or the quantity of an ingredient. */
export function sizeText(language: LabelLanguage, size?: number | string | null, unit?: string | null) {
  const amount = size ? foodNumber(language, size) : '';
  if (isServing(unit)) return amount ? todayCopy[language].portions(amount) : foodCopy[language].food.serving;
  return [amount, unit].filter(Boolean).join(' ');
}

/** What to say when a food or a saved meal was not saved. */
export function formFailure(language: LabelLanguage, error: unknown, isNew: boolean) {
  if (!isRefusal(error)) return isNew ? foodCopy[language].form.saveUnknown : todayCopy[language].saveUnknown;
  if (isReusedId(error)) return uiCopy[language].reused;
  if (error instanceof ApiError && [400, 422].includes(error.status)) return foodCopy[language].form.refused;
  return todayCopy[language].saveFailed;
}
