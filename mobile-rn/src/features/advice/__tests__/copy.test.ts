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
