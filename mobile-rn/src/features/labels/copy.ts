import { errorText } from '../../components/ui-copy';
import { ApiError } from '../../lib/api-client';
import { CameraAccessError } from '../../lib/media-upload';
import { isReusedId } from '../diary/confirm-save';
import { todayCopy } from '../diary/today-copy';
import { nutrientNames } from '../nutrition/nutrient-names';
import type { AmountField, NumberField, NutrientField } from './draft';
import type { LabelLanguage } from './language';
import type { PortionKind } from './portions';
import type { AllergenKey, AllergyStatus, LabelBasis, PortionInfo, ShopItemRole, ShopItemStyle } from './types';

type LabelCopy = {
  scanLabel: string;
  code: {
    title: string; hint: string; camera: string; allow: string; openSettings: string; noCamera: string; type: string; typeHint: string;
    find: string; finding: string; without: string; wrong: string; another: string;
  };
  photos: {
    title: string; notice: string; what: string; newCode: string; take: string; choose: string; photo: (number: number) => string;
    remove: (number: number) => string; read: string; reading: string; stop: string; again: string; typeIn: string; cameraRefused: string;
  };
  check: {
    title: string; compare: string; name: string; basis: string; basisKinds: Record<LabelBasis['kind'], string>;
    amounts: Record<AmountField, string>; unit: string; empty: string; mismatch: string;
    missing: (parts: string) => string; nutritionTable: string; ingredientBox: string; morePhotos: string;
    /** What a tap on the photo does. */
    enlarge: string;
  };
  ingredients: string;
  allergens: string;
  confirmIngredients: string;
  /** The same for a stored label, whose photos are gone. */
  confirmStored: string;
  /** Why the main button does not work yet. */
  needed: { name: string; energy: string; answer: string; amount: string };
  /** What the food is in a meal. */
  kind: {
    question: string; guessed: string; empty: string; missing: string; roles: Record<ShopItemRole, string>;
    /** The person does not want it suggested. */
    none: string;
    style: string; styles: Record<ShopItemStyle, string>; vegetables: string; withVegetables: string; withoutVegetables: string;
    /** Names the answer: on the form of a food, whose other changes are not saved yet, "Saved" would say too much. */
    saved: string;
    scanned: string; editWarning: string;
  };
  yes: string;
  no: string;
  matchesLabel: string;
  result: {
    title: string; perLabel: (basis: string) => string; scanned: (day: string) => string; edit: string; retake: string; portion: string;
    kinds: Record<PortionKind, string>; packages: string; amount: (unit: string) => string; log: string;
  };
  estimated: string;
  missingNumbers: string;
  sharedScan: (day: string) => string;
  storeCode: string;
  status: Record<AllergyStatus, string>;
  declared: string;
  alsoOnLabel: string;
  noneFound: string;
  notChecked: string;
  optionalOnLabels: string;
  cashewNote: string;
  checkOriginal: string;
  allergenNames: Record<AllergenKey, string>;
  errors: { unreadable: string; dailyLimit: string; slow: string; ai: string; refused: string; gone: string };
};

export const labelCopy: Record<LabelLanguage, LabelCopy> = {
  vi: {
    scanLabel: 'Quét nhãn',
    code: {
      title: 'Quét mã vạch',
      hint: 'Đưa mã vạch vào khung. Món đã có người quét sẽ mở ra ngay.',
      camera: 'Khung quét mã vạch',
      allow: 'Bật máy ảnh',
      openSettings: 'Mở Cài đặt',
      noCamera: 'App chưa dùng được máy ảnh. Bạn vẫn có thể gõ số dưới mã vạch hoặc chọn ảnh nhãn.',
      type: 'Số dưới mã vạch',
      typeHint: '8 hoặc 13 chữ số',
      find: 'Tìm món',
      finding: 'Đang tìm món',
      without: 'Không có mã, chụp nhãn',
      wrong: 'Mã vạch này không đúng. Hãy quét hoặc gõ lại.',
      another: 'Quét mã khác',
    },
    photos: {
      title: 'Chụp nhãn',
      notice: 'Ảnh nhãn được gửi tới dịch vụ AI bên ngoài để đọc. App không lưu ảnh.',
      what: 'Chụp rõ tên món, bảng dinh dưỡng (栄養成分表示) và khung thành phần (原材料名). Tối đa 3 ảnh.',
      newCode: 'Chưa có ai quét mã này. Hãy chụp nhãn, lần sau chỉ cần quét mã.',
      take: 'Chụp ảnh',
      choose: 'Chọn ảnh',
      photo: (number) => `Ảnh nhãn ${number}`,
      remove: (number) => `Bỏ ảnh ${number}`,
      read: 'Đọc nhãn',
      reading: 'AI đang đọc nhãn. Việc này có thể mất gần một phút.',
      stop: 'Dừng đọc',
      again: 'Xem lại số đã đọc',
      typeIn: 'Tự nhập số',
      cameraRefused: 'App chưa được phép dùng máy ảnh. Bạn có thể bật trong Cài đặt của máy, hoặc chọn ảnh có sẵn.',
    },
    check: {
      title: 'So với nhãn',
      compare: 'AI có thể đọc sai. Hãy so từng số với nhãn và sửa nếu khác.',
      name: 'Tên món',
      basis: 'Số trên nhãn tính cho',
      basisKinds: { package: '1 gói', serving: '1 phần', '100g': '100 g', '100ml': '100 ml' },
      amounts: { servingAmount: 'Lượng một phần', servingsPerPackage: 'Số phần trong gói', packageAmount: 'Lượng cả gói' },
      unit: 'Đơn vị',
      empty: 'Ô trống nghĩa là chưa biết, không phải 0.',
      mismatch: 'Tính từ đạm, béo và bột đường thì năng lượng lệch nhiều so với số đã nhập. Hãy xem lại các số này.',
      missing: (parts) => `Chưa đọc được: ${parts}.`,
      nutritionTable: 'bảng dinh dưỡng',
      ingredientBox: 'khung thành phần',
      morePhotos: 'Chụp thêm ảnh',
      enlarge: 'Mở ảnh lớn',
    },
    ingredients: 'Thành phần',
    allergens: 'Chất gây dị ứng tìm thấy',
    confirmIngredients: 'Ảnh có thấy trọn khung thành phần, từ chữ 原材料名 tới hết không?',
    confirmStored: 'Phần thành phần ở trên có đủ như trên nhãn, từ chữ 原材料名 tới hết không?',
    needed: {
      name: 'Hãy nhập tên món.', energy: 'Hãy nhập năng lượng.', answer: 'Hãy trả lời Có hoặc Không về thành phần.',
      amount: 'Hãy nhập lượng ăn lớn hơn.',
    },
    kind: {
      question: 'Món này là gì trong bữa ăn?',
      guessed: 'AI đoán. Hãy đổi nếu chưa đúng.',
      empty: 'Chọn để app gợi ý món này cho các bữa sau. Bỏ qua cũng được.',
      missing: 'Còn một câu chưa chọn, nên app chưa gợi ý món này.',
      roles: {
        starch: 'Cơm, bánh mì, mì',
        protein: 'Thịt, cá, trứng, đậu phụ',
        vegetable: 'Rau, salad',
        fruit_dairy: 'Trái cây, sữa',
        soup: 'Canh, súp',
        full_meal: 'Món trọn bữa (cơm hộp, bánh mì kẹp, mì ly)',
      },
      none: 'Món khác, đừng gợi ý',
      style: 'Loại nào?',
      styles: { rice: 'Cơm', bread: 'Bánh mì', noodle: 'Mì, bún, phở', other: 'Khác' },
      vegetables: 'Có rau không?',
      withVegetables: 'Có rau',
      withoutVegetables: 'Không có rau',
      saved: 'Đã lưu câu trả lời.',
      scanned: 'món bạn đã quét',
      editWarning: 'Sửa số hoặc đơn vị ở đây thì món không còn khớp nhãn, và app không gợi ý món này nữa. Muốn gợi ý lại, hãy quét lại nhãn.',
    },
    yes: 'Có',
    no: 'Không',
    matchesLabel: 'Đúng với nhãn',
    result: {
      title: 'Kết quả',
      perLabel: (basis) => `Theo nhãn, cho ${basis}`,
      scanned: (day) => `Quét ngày ${day}`,
      edit: 'Sửa số',
      retake: 'Chụp lại nhãn',
      portion: 'Lượng ăn',
      kinds: { package: 'Cả gói', half: 'Nửa gói', servings: 'Số phần', amount: 'Theo lượng' },
      packages: 'Số gói',
      amount: (unit) => `Lượng ăn (${unit})`,
      log: 'Ghi vào nhật ký',
    },
    estimated: 'Số ước tính theo nhãn',
    missingNumbers: 'Món này thiếu số, nên tổng trong ngày có thể thấp hơn thực tế.',
    sharedScan: (day) => `Người khác đã quét ngày ${day}, hãy so với nhãn.`,
    storeCode: 'Mã này do cửa hàng tự in, cửa hàng khác có thể dùng cho món khác. Hãy so với nhãn.',
    status: {
      contains: 'Có trên nhãn', may_contain: 'Có thể lẫn', not_seen: 'Không thấy trên nhãn', unchecked: 'Chưa kiểm tra được',
    },
    declared: 'Dị ứng bạn đã khai',
    alsoOnLabel: 'Trên nhãn còn có',
    noneFound: 'App chưa tìm thấy chất gây dị ứng nào trong phần đã đọc.',
    notChecked: 'Chưa có thành phần nên app chưa kiểm tra dị ứng.',
    optionalOnLabels: 'Nhóm này có chất Nhật không bắt buộc ghi trên nhãn.',
    cashewNote: 'Nhãn sản xuất đến hết tháng 3/2028 có thể chưa ghi hạt điều.',
    checkOriginal: 'Hãy xem lại nhãn gốc nếu bạn bị dị ứng.',
    allergenNames: {
      shrimp: 'tôm', crab: 'cua', walnut: 'hạt óc chó', wheat: 'lúa mì', buckwheat: 'kiều mạch (soba)', egg: 'trứng', milk: 'sữa',
      peanut: 'đậu phộng', cashew: 'hạt điều', soy: 'đậu nành', sesame: 'mè (vừng)', fish: 'cá', mollusc: 'mực, sò, ốc',
      barley_rye: 'đại mạch, lúa mạch đen', other_nut: 'loại hạt khác',
    },
    errors: {
      unreadable: 'Chưa thấy nhãn trong ảnh. Hãy chụp gần hơn, đủ sáng và không bị loá.',
      dailyLimit: 'Hôm nay bạn đã hết 30 lượt đọc nhãn. Bạn vẫn có thể tự nhập số.',
      slow: 'Đọc nhãn quá lâu nên đã dừng. Hãy thử lại, hoặc tự nhập số.',
      ai: 'Dịch vụ đọc nhãn đang lỗi. Hãy thử lại sau, hoặc tự nhập số.',
      refused: 'Chưa lưu được. Có số chưa hợp lý, hãy kiểm tra lại.',
      gone: 'Món này không còn nữa. Hãy quét lại từ đầu.',
    },
  },
  ja: {
    scanLabel: 'ラベルを読み取る',
    code: {
      title: 'バーコードを読み取る',
      hint: 'バーコードを枠に合わせてください。読み取り済みの商品はすぐに表示されます。',
      camera: 'バーコードの読み取り枠',
      allow: 'カメラを使う',
      openSettings: '設定を開く',
      noCamera: 'カメラを使用できません。バーコードの下の数字を入力するか、ラベルの写真を選んでください。',
      type: 'バーコードの下の数字',
      typeHint: '8桁または13桁',
      find: '商品を探す',
      finding: '商品を検索中',
      without: 'バーコードなしでラベルを撮影',
      wrong: 'バーコードの番号が正しくありません。もう一度読み取るか、入力し直してください。',
      another: '別のバーコードを読み取る',
    },
    photos: {
      title: 'ラベルを撮影',
      notice: 'ラベルの写真は読み取りのため外部のAIサービスに送信されます。アプリは写真を保存しません。',
      what: '商品名、栄養成分表示、原材料名がはっきり写るように撮影してください。写真は3枚までです。',
      newCode: 'このバーコードはまだ登録されていません。ラベルを撮影すると、次回からはバーコードだけで表示できます。',
      take: '撮影する',
      choose: '写真を選ぶ',
      photo: (number) => `ラベルの写真${number}`,
      remove: (number) => `写真${number}を外す`,
      read: 'ラベルを読み取る',
      reading: 'AIがラベルを読み取っています。1分ほどかかることがあります。',
      stop: '読み取りを中止',
      again: '読み取った内容を見る',
      typeIn: '自分で入力する',
      cameraRefused: 'カメラの使用が許可されていません。端末の設定で許可するか、保存済みの写真を選んでください。',
    },
    check: {
      title: '表示と見比べる',
      compare: 'AIは読み間違えることがあります。数字を表示と見比べて、違うところを直してください。',
      name: '商品名',
      basis: '栄養成分表示は何あたりですか',
      basisKinds: { package: '1袋（1個）', serving: '1食分', '100g': '100 g', '100ml': '100 ml' },
      amounts: { servingAmount: '1食分の量', servingsPerPackage: '1袋の食分数', packageAmount: '内容量' },
      unit: '単位',
      empty: '空欄は「不明」という意味で、0ではありません。',
      mismatch: 'たんぱく質・脂質・炭水化物から計算した値と、エネルギーが大きく異なります。数字をご確認ください。',
      missing: (parts) => `読み取れなかった部分：${parts}`,
      nutritionTable: '栄養成分表示',
      ingredientBox: '原材料名',
      morePhotos: '写真を追加',
      enlarge: '写真を拡大する',
    },
    ingredients: '原材料名',
    allergens: '見つかったアレルゲン',
    confirmIngredients: '写真に原材料名の欄が最後まで写っていますか？',
    confirmStored: '上の原材料名は、表示の最後まで入っていますか？',
    needed: {
      name: '商品名を入力してください。', energy: 'エネルギーを入力してください。',
      answer: '原材料名の質問に「はい」か「いいえ」で答えてください。', amount: 'もう少し大きい量を入力してください。',
    },
    kind: {
      question: 'この食品は食事の中で何にあたりますか？',
      guessed: 'AIの推測です。違う場合は選び直してください。',
      empty: '選ぶと、今後の食事のおすすめに使われます。選ばなくてもかまいません。',
      missing: '未選択の項目があるため、まだおすすめには使われません。',
      roles: {
        starch: '主食（ごはん・パン・麺）',
        protein: '主菜（肉・魚・卵・豆腐）',
        vegetable: '野菜・サラダ',
        fruit_dairy: '果物・乳製品',
        soup: '汁物・スープ',
        full_meal: '一食になるもの（弁当・サンドイッチ・カップ麺）',
      },
      none: 'その他（おすすめに使わない）',
      style: '主食の種類',
      styles: { rice: 'ごはん', bread: 'パン', noodle: '麺', other: 'その他' },
      vegetables: '野菜は入っていますか？',
      withVegetables: '野菜あり',
      withoutVegetables: '野菜なし',
      saved: '回答を保存しました。',
      scanned: '読み取った食品',
      editWarning: 'ここで数値や単位を変えると表示と合わなくなり、おすすめに使われません。もう一度使うには、ラベルを読み取り直してください。',
    },
    yes: 'はい',
    no: 'いいえ',
    matchesLabel: '表示と一致',
    result: {
      title: '読み取り結果',
      perLabel: (basis) => `表示の値（${basis}あたり）`,
      scanned: (day) => `${day}に読み取り`,
      edit: '数字を直す',
      retake: 'ラベルを撮り直す',
      portion: '食べた量',
      kinds: { package: '全部', half: '半分', servings: '食分', amount: '量で入力' },
      packages: '袋（個）の数',
      amount: (unit) => `食べた量（${unit}）`,
      log: '記録に追加',
    },
    estimated: '表示の推定値',
    missingNumbers: '未入力の値があるため、1日の合計が実際より少なくなる場合があります。',
    sharedScan: (day) => `${day}に他の人が読み取った内容です。表示と見比べてください。`,
    storeCode: 'お店が付けたバーコードのため、別の店では違う商品の場合があります。表示と見比べてください。',
    status: { contains: '表示あり', may_contain: '混入の可能性あり', not_seen: '表示は見つかりません', unchecked: '確認できません' },
    declared: '登録したアレルギー',
    alsoOnLabel: 'その他に表示があるもの',
    noneFound: '読み取った部分からアレルゲンは見つかりませんでした。',
    notChecked: '原材料名がないため、アレルゲンは確認していません。',
    optionalOnLabels: '日本では表示が義務づけられていない品目を含みます。',
    cashewNote: '2028年3月までに製造された商品は、カシューナッツが表示されていない場合があります。',
    checkOriginal: 'アレルギーのある方は必ず元の表示をご確認ください。',
    allergenNames: {
      shrimp: 'えび', crab: 'かに', walnut: 'くるみ', wheat: '小麦', buckwheat: 'そば', egg: '卵', milk: '乳', peanut: '落花生',
      cashew: 'カシューナッツ', soy: '大豆', sesame: 'ごま', fish: '魚', mollusc: 'いか・貝類', barley_rye: '大麦・ライ麦',
      other_nut: 'その他の木の実',
    },
    errors: {
      unreadable: '写真からラベルを読み取れませんでした。明るい場所で、近づいて、光が反射しないように撮影してください。',
      dailyLimit: '本日の読み取り回数（30回）に達しました。数字は自分で入力できます。',
      slow: '読み取りに時間がかかりすぎたため中止しました。もう一度試すか、自分で入力してください。',
      ai: '読み取りサービスでエラーが発生しています。しばらくしてからもう一度試すか、自分で入力してください。',
      refused: '保存できませんでした。正しくない数字がないかご確認ください。',
      gone: 'この商品は見つかりませんでした。最初からやり直してください。',
    },
  },
  en: {
    scanLabel: 'Scan label',
    code: {
      title: 'Scan the barcode',
      hint: 'Hold the barcode inside the frame. A product somebody scanned before opens at once.',
      camera: 'Barcode scanning frame',
      allow: 'Turn on the camera',
      openSettings: 'Open Settings',
      noCamera: 'The app cannot use the camera. You can still type the number under the barcode or choose photos of the label.',
      type: 'Number under the barcode',
      typeHint: '8 or 13 digits',
      find: 'Find product',
      finding: 'Looking for the product',
      without: 'No barcode, photograph the label',
      wrong: 'This barcode is not valid. Scan or type it again.',
      another: 'Scan another barcode',
    },
    photos: {
      title: 'Photograph the label',
      notice: 'Label photos are sent to an outside AI service to be read. The app does not keep them.',
      what: 'Show the name, the nutrition table (栄養成分表示) and the ingredients box (原材料名) clearly. Up to 3 photos.',
      newCode: 'Nobody has scanned this barcode yet. Photograph the label, and next time the barcode is enough.',
      take: 'Take photo',
      choose: 'Choose photo',
      photo: (number) => `Label photo ${number}`,
      remove: (number) => `Remove photo ${number}`,
      read: 'Read label',
      reading: 'The AI is reading the label. This can take almost a minute.',
      stop: 'Stop reading',
      again: 'See what was read',
      typeIn: 'Type the numbers myself',
      cameraRefused: 'The app may not use the camera. Allow it in the settings of your phone, or choose a photo you already have.',
    },
    check: {
      title: 'Compare with the label',
      compare: 'The AI can misread. Compare every number with the label and correct what differs.',
      name: 'Product name',
      basis: 'The numbers are given for',
      basisKinds: { package: '1 package', serving: '1 serving', '100g': '100 g', '100ml': '100 ml' },
      amounts: { servingAmount: 'Amount per serving', servingsPerPackage: 'Servings per package', packageAmount: 'Amount in the package' },
      unit: 'Unit',
      empty: 'An empty field means not known, not 0.',
      mismatch: 'Protein, fat and carbs do not add up to this energy. Please check these numbers.',
      missing: (parts) => `Could not read: ${parts}.`,
      nutritionTable: 'nutrition table',
      ingredientBox: 'ingredients box',
      morePhotos: 'Add photos',
      enlarge: 'Opens the photo larger',
    },
    ingredients: 'Ingredients',
    allergens: 'Allergens found',
    confirmIngredients: 'Does the photo show the whole ingredients box, from 原材料名 to the end?',
    confirmStored: 'Is the ingredient list above complete, from 原材料名 to the end of the label?',
    needed: {
      name: 'Enter the product name.', energy: 'Enter the energy.', answer: 'Answer Yes or No about the ingredients.',
      amount: 'Enter a larger amount.',
    },
    kind: {
      question: 'What is this food in a meal?',
      guessed: 'AI guessed this. Change it if it is wrong.',
      empty: 'Choose one so that the app can suggest this food for later meals. You can also skip this.',
      missing: 'One answer is still missing, so the app does not suggest this food yet.',
      roles: {
        starch: 'Rice, bread or noodles',
        protein: 'Meat, fish, egg or tofu',
        vegetable: 'Vegetables or salad',
        fruit_dairy: 'Fruit or dairy',
        soup: 'Soup',
        full_meal: 'A whole meal (boxed meal, sandwich, cup noodles)',
      },
      none: 'Something else, do not suggest it',
      style: 'Which kind?',
      styles: { rice: 'Rice', bread: 'Bread', noodle: 'Noodles', other: 'Other' },
      vegetables: 'Does it have vegetables?',
      withVegetables: 'With vegetables',
      withoutVegetables: 'No vegetables',
      saved: 'Answer saved.',
      scanned: 'you scanned this',
      editWarning: 'If you change the numbers or the unit here, they no longer match the label and the app stops suggesting this food. Scan the label again to bring it back.',
    },
    yes: 'Yes',
    no: 'No',
    matchesLabel: 'Matches the label',
    result: {
      title: 'Result',
      perLabel: (basis) => `Per the label, for ${basis}`,
      scanned: (day) => `Scanned on ${day}`,
      edit: 'Correct numbers',
      retake: 'Retake photos',
      portion: 'How much you eat',
      kinds: { package: 'Whole package', half: 'Half of it', servings: 'Servings', amount: 'By amount' },
      packages: 'Packages',
      amount: (unit) => `Amount (${unit})`,
      log: 'Add to diary',
    },
    estimated: 'Estimated values, per the label',
    missingNumbers: 'Some numbers are missing, so your daily total may be lower than it really is.',
    sharedScan: (day) => `Someone else scanned this on ${day}. Compare it with the label.`,
    storeCode: 'The shop printed this barcode itself, so another shop may use it for something else. Compare it with the label.',
    status: {
      contains: 'On the label', may_contain: 'May be present', not_seen: 'Not seen on the label', unchecked: 'Could not check',
    },
    declared: 'Allergies you declared',
    alsoOnLabel: 'Also on the label',
    noneFound: 'The app found no allergens in the part it could read.',
    notChecked: 'There are no ingredients, so allergens were not checked.',
    optionalOnLabels: 'This group includes items Japan does not require to be declared.',
    cashewNote: 'Labels made through March 2028 may not list cashew.',
    checkOriginal: 'Check the original label if you have an allergy.',
    allergenNames: {
      shrimp: 'shrimp', crab: 'crab', walnut: 'walnut', wheat: 'wheat', buckwheat: 'buckwheat (soba)', egg: 'egg', milk: 'milk',
      peanut: 'peanut', cashew: 'cashew', soy: 'soy', sesame: 'sesame', fish: 'fish', mollusc: 'squid, clams and other molluscs',
      barley_rye: 'barley, rye', other_nut: 'other nuts',
    },
    errors: {
      unreadable: 'There is no readable label in the photos. Move closer, with good light and no glare.',
      dailyLimit: 'You have used all 30 label readings for today. You can still type the numbers yourself.',
      slow: 'Reading took too long and was stopped. Try again, or type the numbers yourself.',
      ai: 'The label reading service has a problem. Try again later, or type the numbers yourself.',
      refused: 'This was not saved. One of the numbers does not look right, please check them.',
      gone: 'This product is no longer there. Please scan it again.',
    },
  },
};

const names: Record<NutrientField, keyof (typeof nutrientNames)['vi']> = {
  calories: 'calories', proteinG: 'proteinG', fatG: 'totalFatG', carbsG: 'totalCarbohydratesG', saltG: 'sodiumMg',
  sugarsG: 'sugarsG', fiberG: 'dietaryFibersG', saturatedFatG: 'saturatedFatG',
};

/** How the label itself calls it, for people who cannot read it. */
export const printedNames: Record<NutrientField, string> = {
  calories: '熱量・エネルギー', proteinG: 'たんぱく質', fatG: '脂質', carbsG: '炭水化物', saltG: '食塩相当量', sugarsG: '糖類',
  fiberG: '食物繊維', saturatedFatG: '飽和脂肪酸',
};

export const nutrientUnitOf = (key: NutrientField) => (key === 'calories' ? 'kcal' : 'g');

export function fieldName(language: LabelLanguage, key: NumberField) {
  return key in names ? nutrientNames[language][names[key as NutrientField]] : labelCopy[language].check.amounts[key as AmountField];
}

/** "Số gói" for a food whose numbers are for the package. */
export function portionName(language: LabelLanguage, kind: PortionKind, { servingUnit }: PortionInfo) {
  const { kinds, packages } = labelCopy[language].result;
  return kind === 'servings' && servingUnit === 'package' ? packages : kinds[kind];
}

export const listed = (language: LabelLanguage, items: string[]) => items.join(language === 'ja' ? '、' : ', ');

/** What to say about a failed lookup, reading or save. */
export function labelErrorText(language: LabelLanguage, error: unknown, action: 'find' | 'read' | 'save') {
  const t = labelCopy[language];
  if (error instanceof CameraAccessError) return t.photos.cameraRefused;
  if (!(error instanceof ApiError) || isReusedId(error)) {
    return error instanceof Error ? errorText(language, error) : todayCopy[language].saveFailed;
  }
  if (action === 'read') {
    if (error.status === 422 || error.status === 400) return t.errors.unreadable;
    // Too many requests in a short time is another 429.
    if (error.key === 'foodLabels.errors.dailyLimit') return t.errors.dailyLimit;
    if (error.status === 504) return t.errors.slow;
    if (error.status === 502) return t.errors.ai;
  }
  if (action === 'find' && error.status === 400) return t.code.wrong;
  if (action === 'save' && error.status === 400) return t.errors.refused;
  if (action === 'save' && error.status === 404) return t.errors.gone;
  return errorText(language, error);
}
