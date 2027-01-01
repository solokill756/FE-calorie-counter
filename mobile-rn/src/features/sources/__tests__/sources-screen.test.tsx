import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, renderHook, screen, waitFor } from '@testing-library/react-native';
import Sources from '../../../app/sources';
import { type LabelLanguage, resetLanguageForTests, useLabelLanguage } from '../../labels/language';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));

test.each<[LabelLanguage, string, string, string]>([
  ['vi', 'Số liệu đã được xử lý cho app này. Tên món tiếng Việt do chúng tôi tự dịch.', 'Phông chữ',
    'Món mua sẵn được gợi ý: số được tính từ bảng trên cho một khẩu phần, nên có thể khác sản phẩm bạn mua.'],
  ['ja', '数値はこのアプリ用に加工しています。ベトナム語の食品名は当アプリ独自の翻訳です。', 'フォント',
    'おすすめに出る市販の食品の数値は、上の成分表をもとに1食分を計算したものです。実際の商品とは異なることがあります。'],
  ['en', 'The figures were processed for this app. The Vietnamese names are our own translation.', 'Font',
    'Shop foods in the meal ideas: figures are calculated from the tables above for one portion, so the product you buy may differ.'],
])('names the food tables and the font in %s, as text only', async (language, processed, font, shopFoods) => {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const { result } = renderHook(() => useLabelLanguage());
  await waitFor(() => expect(result.current.ready).toBe(true));
  render(<Sources />);
  for (const text of ['日本食品標準成分表（八訂）増補2023年（文部科学省）', '日本食品標準成分表（八訂）増補2023年から引用', processed, shopFoods, font,
    'Be Vietnam Pro', 'SIL Open Font License, Version 1.1',
    'Copyright 2021 The Be Vietnam Pro Project Authors (https://github.com/bettergui/BeVietnamPro)',
  ]) expect(screen.getByText(text)).toBeOnTheScreen();
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});
