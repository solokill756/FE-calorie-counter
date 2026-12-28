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
    consentBody: 'Để viết lời khuyên, app gửi tới dịch vụ AI bên ngoài: chủ đề hôm nay (ví dụ muối), tên tối đa 5 món trong nhật ký của bạn, và các lời khuyên gần đây, kể cả câu bạn đã chấm “Không hợp”. App chọn chủ đề và món dựa trên số liệu, mục tiêu, dị ứng và bệnh bạn đã khai, nhưng không gửi các thông tin đó. App cũng không gửi tên, email hay ảnh. Bạn có thể tắt trong Hồ sơ.',
    consentYes: 'Cho phép', consentNo: 'Không, cảm ơn',
  });
  expect(adviceCopy.ja).toMatchObject({
    consentTitle: 'AIによるアドバイスの作成を許可しますか？',
    consentBody: 'アドバイスを作るため、次の情報を外部のAIサービスに送信します：今日のテーマ（食塩など）、記録した食品のうち最大5品の名前、最近のアドバイス（「合わない」を選んだものを含む）。テーマと食品は、記録した数値、目標、登録したアレルギーや病気をもとにアプリが選びますが、これらの情報は送信しません。氏名、メールアドレス、写真も送信しません。プロフィールでいつでもオフにできます。',
    consentYes: '許可する', consentNo: '許可しない',
  });
  expect(adviceCopy.en).toMatchObject({
    consentTitle: 'Let AI write your advice?',
    consentBody: 'To write advice, the app sends an outside AI service: today\'s topic (such as salt), the names of up to 5 foods from your diary, and recent advice, including any you marked “Not for me”. The app picks the topic and foods from your figures, targets, allergies and conditions, but does not send those. It does not send your name, email or photos either. You can turn this off in Profile.',
    consentYes: 'Allow', consentNo: 'No thanks',
  });
});

it('uses the agreed words', () => {
  expect(adviceCopy.vi).toMatchObject({
    aiNote: 'AI viết lời khuyên này. Không thay cho bác sĩ.',
    askDoctor: 'Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng về mức phù hợp với bạn.',
    allergyNote: 'Luôn kiểm tra nhãn nếu bạn bị dị ứng.',
    why: 'Vì sao?', helpful: 'Hữu ích', notForMe: 'Không hợp',
  });
  expect(adviceCopy.vi.daysNeeded(2)).toBe('Ghi thêm 2 ngày để có lời khuyên đầu tiên.');
  expect(adviceCopy.ja).toMatchObject({
    aiNote: 'このアドバイスはAIが作成しました。医師の診断に代わるものではありません。',
    askDoctor: 'ご自身に合った目安は、医師または管理栄養士にご相談ください。',
    allergyNote: 'アレルギーのある方は必ず表示をご確認ください。',
    why: '理由', helpful: '役に立った', notForMe: '合わない',
  });
  expect(adviceCopy.ja.daysNeeded(2)).toBe('あと2日記録すると、最初のアドバイスが届きます。');
  expect(adviceCopy.en).toMatchObject({
    aiNote: 'AI wrote this advice. It does not replace a doctor.',
    askDoctor: 'Ask a doctor or dietitian what level suits you.',
    allergyNote: 'Always check the label if you have an allergy.',
    why: 'Why?', helpful: 'Helpful', notForMe: 'Not for me',
  });
  expect(adviceCopy.en.daysNeeded(2)).toBe('Log 2 more days for your first advice.');
});
