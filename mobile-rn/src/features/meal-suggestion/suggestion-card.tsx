import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { Action, Body, colors, Text } from '../../components/ui';
import { localDateKey } from '../../lib/local-date';
import { failureText } from '../diary/today-copy';
import { type LabelLanguage, useLabelLanguage } from '../labels/language';
import { suggestionCopy, totalsText } from './copy';
import { SuggestionItemRow } from './suggestion-item-row';
import type { MealSuggestionResponse, MealView, SuggestedMeal } from './types';
import { useMealSuggestion } from './use-meal-suggestion';

type WithoutMeal = Exclude<MealSuggestionResponse, MealView | { state: 'off' }>;

/** A card without a meal. `saved` says which one was logged just now. */
function PlainCard({ title, saved, children }: PropsWithChildren<{ title: string; saved?: string }>) {
  return <View testID="meal-suggestion" style={[styles.card, styles.plain]}>
    <Text accessibilityRole="header" style={styles.plainTitle}>{title}</Text>
    {saved && <Body>{saved}</Body>}
    {children}
  </View>;
}

/** Why there is no meal, and what the person can do about it. */
function NoMeal({ view, saved, language }: { view: WithoutMeal; saved?: string; language: LabelLanguage }) {
  const copy = suggestionCopy[language];
  const reason = () => {
    if (view.state === 'none') return copy.none;
    if (view.state === 'done_today') return copy.doneToday;
    return { under_18: copy.adultsOnly, age_unknown: copy.adultsOnly, condition: copy.condition, allergy: copy.allergy }[view.reason];
  };
  return <PlainCard title={view.state === 'none' ? copy.mealTitle[view.meal] : copy.title} saved={saved}>
    <Body>{reason()}</Body>
    {view.state === 'none' && <View style={styles.buttons}>
      <Action title={copy.findFood} variant="soft" onPress={() => router.push({
        pathname: '/food/search', params: { date: localDateKey(new Date()), meal: view.meal },
      })} />
    </View>}
    {view.state === 'ineligible' && view.reason === 'age_unknown' && <View style={styles.buttons}>
      <Action title={copy.openProfile} variant="soft" onPress={() => router.push('/profile')} />
    </View>}
  </PlainCard>;
}

function Meal({ view, shown, saved, failure, isEating, language, onEat, onAnother }: {
  view: MealView; shown: SuggestedMeal; saved?: string; failure?: string; isEating: boolean; language: LabelLanguage;
  onEat(): void; onAnother(): void;
}) {
  const copy = suggestionCopy[language];
  const notes = [
    view.notes.checkLabels && copy.checkLabels,
    view.notes.saltUnknown && copy.saltUnknown,
    view.notes.saturatedFatUnknown && copy.saturatedFatUnknown,
    [copy.usual, shown.reasonBy === 'ai' && copy.aiReason, copy.doctor].filter(Boolean).join(' '),
  ].filter((note) => note !== false);
  return <View testID="meal-suggestion" style={styles.card}>
    <View style={styles.label}>
      <MaterialIcons name="auto-awesome" size={16} color={colors.adviceNote} />
      <Text accessibilityRole="header" style={styles.labelText}>{copy.mealTitle[view.meal]}</Text>
    </View>
    {saved && <Text style={styles.text}>{saved}</Text>}
    <View style={styles.items}>
      {shown.items.map((item) => <SuggestionItemRow key={item.code} item={item} language={language} />)}
    </View>
    <Text style={[styles.text, styles.totals]}>{totalsText(language, shown.totals)}</Text>
    <Text style={styles.text}>{shown.reason}</Text>
    {failure && <Text accessibilityRole="alert" style={[styles.text, styles.failure]}>{failure}</Text>}
    <View style={styles.buttons}>
      <Action title={copy.eat} disabled={isEating} onPress={onEat} />
      {view.options.length > 1 && <Action title={copy.another} variant="soft" disabled={isEating} onPress={onAnother} />}
    </View>
    <View style={styles.notes}>{notes.map((note) => <Text key={note} style={styles.note}>{note}</Text>)}</View>
  </View>;
}

/**
 * Shows nothing when suggestions are off, while the first one is loading, and when the server cannot be reached.
 * After a meal was logged it says so in the meantime.
 */
export function MealSuggestionCard() {
  const { language } = useLabelLanguage();
  const { view, shown, another, eat, isEating, eatError, justEaten } = useMealSuggestion();
  const copy = suggestionCopy[language];
  const saved = justEaten ? copy.saved(justEaten) : undefined;
  if (!view) return saved ? <PlainCard title={copy.title} saved={saved} /> : null;
  if (view.state === 'off') return null;
  if (view.state !== 'meal') return <NoMeal view={view} saved={saved} language={language} />;
  return shown ? <Meal view={view} shown={shown} saved={saved} failure={eatError ? failureText(language, eatError) : undefined}
    isEating={isEating} language={language} onEat={eat} onAnother={another} /> : null;
}

const styles = StyleSheet.create({
  // Larger than a `Card`: this is what Today is about.
  card: { gap: 16, padding: 20, borderRadius: 28, backgroundColor: colors.advice },
  plain: { gap: 10, padding: 18, borderRadius: 24, backgroundColor: colors.surface },
  plainTitle: { fontSize: 18, lineHeight: 25, fontWeight: '600' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  labelText: { flexShrink: 1, color: colors.adviceNote, fontSize: 14, lineHeight: 20 },
  items: { gap: 12 },
  text: { fontSize: 15, lineHeight: 23 },
  totals: { fontWeight: '600' },
  failure: { fontWeight: '700' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  notes: { gap: 6 },
  note: { color: colors.adviceNote, fontSize: 13, lineHeight: 19 },
});
