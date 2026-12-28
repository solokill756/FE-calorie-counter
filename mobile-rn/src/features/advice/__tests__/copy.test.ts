import { adviceCopy } from '../copy';

function sentences(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [String(value(3, 3))];
  return Object.values(value as object).flatMap(sentences);
}

it.each(['vi', 'ja', 'en'] as const)('has only filled and careful sentences in %s', (language) => {
  const all = sentences(adviceCopy[language]);
  expect(all.length).toBeGreaterThan(10);
  for (const sentence of all) {
    expect(sentence.trim()).not.toBe('');
    expect(sentence).not.toMatch(/undefined|NaN|\{/);
    expect(sentence).not.toMatch(/an toàn|yên tâm|安全|\bsafe\b/i);
    expect(sentence).not.toMatch(/sodium/i);
  }
});

it('asks for consent in the agreed words', () => {
  expect(adviceCopy.vi).toMatchObject({
    consentTitle: 'Cho phép AI viết lời khuyên cho bạn?',
    consentBody: 'Để viết lời khuyên, app gửi tới dịch vụ AI bên ngoài: chủ đề hôm nay (ví dụ muối), ngôn ngữ bạn chọn, tên tối đa 5 món trong nhật ký, và các lời khuyên gần đây (có thể có tên món khác). App chọn chủ đề và món dựa trên số liệu trong nhật ký và thông tin bạn đã khai (như tuổi, cân nặng, mục tiêu, dị ứng, bệnh), nhưng không gửi các số liệu và thông tin đó. App cũng không gửi tên, email hay ảnh. Bạn có thể tắt trong Hồ sơ.',
    consentYes: 'Cho phép', consentNo: 'Không, cảm ơn',
  });
  expect(adviceCopy.ja).toMatchObject({
    consentTitle: 'AIによるアドバイスの作成を許可しますか？',
    consentBody: 'アドバイスを作るため、次の情報を外部のAIサービスに送信します：今日のテーマ（食塩など）、選んだ言語、記録した食品のうち最大5品の名前、最近のアドバイス（ほかの食品名を含む場合があります）。テーマと食品は、記録した数値や登録した情報（年齢、体重、目標、アレルギー、病気など）をもとにアプリが選びますが、数値や登録した情報そのものは送信しません。氏名、メールアドレス、写真も送信しません。プロフィールでいつでもオフにできます。',
    consentYes: '許可する', consentNo: '許可しない',
  });
  expect(adviceCopy.en).toMatchObject({
    consentTitle: 'Let AI write your advice?',
    consentBody: 'To write advice, the app sends an outside AI service: today\'s topic (such as salt), your chosen language, the names of up to 5 foods from your diary, and recent advice (which may name other foods). The app picks the topic and foods from your diary figures and the details you gave (such as age, weight, goals, allergies and conditions), but does not send those figures or details. It does not send your name, email or photos either. You can turn this off in Profile.',
    consentYes: 'Allow', consentNo: 'No thanks',
  });
});

it('uses the agreed words', () => {
  expect(adviceCopy.vi).toMatchObject({
    aiNote: 'AI viết lời khuyên này. Không thay cho bác sĩ.',
    askDoctor: 'Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng về mức phù hợp với bạn.',
    allergyNote: 'Luôn kiểm tra nhãn nếu bạn bị dị ứng.',
    why: 'Vì sao?',
    aiWriting: 'AI đang viết lời khuyên hôm nay…',
    aiFailed: 'AI chưa viết được lời khuyên.',
    aiUsedUp: 'Ngày mai sẽ có lời khuyên mới.',
    aiOff: 'Bật lời khuyên từ AI trong Hồ sơ.',
    retry: 'Thử lại',
  });
  expect(adviceCopy.vi.daysNeeded(2)).toBe('Ghi thêm 2 ngày để có lời khuyên đầu tiên.');
  expect(adviceCopy.ja).toMatchObject({
    aiNote: 'このアドバイスはAIが作成しました。医師の診断に代わるものではありません。',
    askDoctor: 'ご自身に合った目安は、医師または管理栄養士にご相談ください。',
    allergyNote: 'アレルギーのある方は必ず表示をご確認ください。',
    why: '理由',
    aiWriting: 'AIが今日のアドバイスを作成しています…',
    aiFailed: 'AIがアドバイスを作成できませんでした。',
    aiUsedUp: '新しいアドバイスは明日届きます。',
    aiOff: 'AIによるアドバイスは、プロフィールでオンにできます。',
    retry: 'もう一度試す',
  });
  expect(adviceCopy.ja.daysNeeded(2)).toBe('あと2日記録すると、最初のアドバイスが届きます。');
  expect(adviceCopy.en).toMatchObject({
    aiNote: 'AI wrote this advice. It does not replace a doctor.',
    askDoctor: 'Ask a doctor or dietitian what level suits you.',
    allergyNote: 'Always check the label if you have an allergy.',
    why: 'Why?',
    aiWriting: "AI is writing today's advice…",
    aiFailed: 'AI could not write the advice.',
    aiUsedUp: 'There will be new advice tomorrow.',
    aiOff: 'You can turn on AI advice in Profile.',
    retry: 'Try again',
  });
  expect(adviceCopy.en.daysNeeded(2)).toBe('Log 2 more days for your first advice.');
  expect(adviceCopy.en.daysNeeded(1)).toBe('Log 1 more day for your first advice.');
  expect(adviceCopy.ja.foodsNote).toBe('記録1回あたりの平均量（わかっている分のみ）');
});
