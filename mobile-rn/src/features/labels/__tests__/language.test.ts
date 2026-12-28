import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { deviceLanguage, resetLanguageForTests, useLabelLanguage } from '../language';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockSettings = jest.fn();
jest.mock('react-native/Libraries/Settings/Settings', () => ({ default: { get: (key: string) => mockSettings(key) } }));

beforeEach(async () => {
  await AsyncStorage.clear();
  resetLanguageForTests();
});

it.each([
  [['vi-VN'], 'vi'], [['ja-JP'], 'ja'], [['ja'], 'ja'], [['fr-FR'], 'en'], [['en_US'], 'en'],
  [['fr-FR', 'vi-VN', 'en-US'], 'vi'], [['en-JP', 'ja-JP'], 'en'], [[], 'en'],
])('uses %j of the phone as %s', (locales, language) => {
  expect(deviceLanguage(locales)).toBe(language);
});

describe('on a fresh install', () => {
  const phone = (os: string, intl: string, iphone?: unknown) => {
    jest.replaceProperty(Platform, 'OS', os as 'ios');
    jest.spyOn(Intl, 'DateTimeFormat').mockReturnValue({ resolvedOptions: () => ({ locale: intl }) } as Intl.DateTimeFormat);
    mockSettings.mockImplementation((key) => (key === 'AppleLanguages' ? iphone : undefined));
  };
  afterEach(() => { jest.restoreAllMocks(); });

  it.each([
    // The app's bundle names English only, so Intl says English on every iPhone.
    ['an iPhone in Vietnamese', 'ios', 'en-VN', ['vi-VN', 'en-VN'], 'vi'],
    ['an iPhone in Japanese', 'ios', 'en-JP', ['ja-JP'], 'ja'],
    ['an iPhone that names no languages', 'ios', 'ja-JP', undefined, 'ja'],
    ['an Android phone in Japanese', 'android', 'ja-JP', undefined, 'ja'],
  ])('starts in the language of %s', async (_, os, intl, iphone, language) => {
    phone(os, intl, iphone);
    const { result } = renderHook(() => useLabelLanguage());
    expect(result.current.language).toBe(language);
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.language).toBe(language);
  });
});

it('prefers the saved language and keeps the finished intro after a restart', async () => {
  const first = renderHook(() => useLabelLanguage());
  await waitFor(() => expect(first.result.current.ready).toBe(true));
  act(() => { first.result.current.setLanguage('ja'); first.result.current.finishIntro(); });
  first.unmount();

  resetLanguageForTests();
  const second = renderHook(() => useLabelLanguage());
  await waitFor(() => expect(second.result.current.ready).toBe(true));
  expect(second.result.current).toMatchObject({ language: 'ja', introDone: true });
});

it('changes every open screen together', async () => {
  const one = renderHook(() => useLabelLanguage());
  const two = renderHook(() => useLabelLanguage());
  await waitFor(() => expect(one.result.current.ready).toBe(true));
  act(() => one.result.current.setLanguage('vi'));
  expect(two.result.current.language).toBe('vi');
});

it('keeps a choice made before the saved one is loaded, and the finished intro', async () => {
  await AsyncStorage.multiSet([['label-language', 'ja'], ['label-intro-done', 'true']]);
  const { result } = renderHook(() => useLabelLanguage());
  act(() => result.current.setLanguage('vi'));
  await waitFor(() => expect(result.current.introDone).toBe(true));
  expect(result.current.language).toBe('vi');
});

it('works when the saved choice cannot be read', async () => {
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
  const { result } = renderHook(() => useLabelLanguage());
  await waitFor(() => expect(result.current.ready).toBe(true));
});
