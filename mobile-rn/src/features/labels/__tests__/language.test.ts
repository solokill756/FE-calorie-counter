import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { deviceLanguage, resetLanguageForTests, useLabelLanguage } from '../language';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));

beforeEach(async () => {
  await AsyncStorage.clear();
  resetLanguageForTests();
});

it.each([['vi-VN', 'vi'], ['ja-JP', 'ja'], ['ja', 'ja'], ['fr-FR', 'en'], ['en_US', 'en']])(
  'uses %s of the phone as %s', (locale, language) => {
    expect(deviceLanguage(locale)).toBe(language);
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
