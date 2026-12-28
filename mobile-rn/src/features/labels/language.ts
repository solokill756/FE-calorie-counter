import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

export type LabelLanguage = 'vi' | 'ja' | 'en';

type State = { language: LabelLanguage; introDone: boolean; ready: boolean };

const LANGUAGE_KEY = 'label-language';
const INTRO_KEY = 'label-intro-done';
const languages: readonly LabelLanguage[] = ['vi', 'ja', 'en'];

export function deviceLanguage(locale = Intl.DateTimeFormat().resolvedOptions().locale): LabelLanguage {
  const code = locale.toLowerCase().split(/[-_]/)[0];
  return languages.find((language) => language === code) ?? 'en';
}

// One state for the whole app, so every open screen changes language together.
let state: State | undefined;
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

function current(): State {
  state ??= { language: deviceLanguage(), introDone: false, ready: false };
  return state;
}

function update(change: Partial<State>) {
  state = { ...current(), ...change };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function load() {
  loading ??= Promise.all([AsyncStorage.getItem(LANGUAGE_KEY), AsyncStorage.getItem(INTRO_KEY)])
    .then(([saved, intro]) => {
      // A choice made while the saved one was still loading wins.
      const { language, introDone, ready } = current();
      update({
        language: ready ? language : languages.find((value) => value === saved) ?? language,
        introDone: introDone || intro === 'true',
        ready: true,
      });
    })
    .catch(() => update({ ready: true }));
  return loading;
}

function setLanguage(language: LabelLanguage) {
  update({ language, ready: true });
  void AsyncStorage.setItem(LANGUAGE_KEY, language).catch(() => undefined);
}

function finishIntro() {
  update({ introDone: true });
  void AsyncStorage.setItem(INTRO_KEY, 'true').catch(() => undefined);
}

/** For tests: forget everything held in memory, as when the app is opened again. */
export function resetLanguageForTests() {
  state = undefined;
  loading = undefined;
}

/** For code outside a screen. */
export const currentLanguage = () => current().language;

export function useLabelLanguage() {
  const { language, introDone, ready } = useSyncExternalStore(subscribe, current, current);
  useEffect(() => { void load(); }, []);
  return { language, introDone, ready, setLanguage, finishIntro };
}
