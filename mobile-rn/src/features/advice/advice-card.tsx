import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Action, Body, Card, colors, SectionTitle, Text } from '../../components/ui';
import { ConsentQuestion } from './consent';
import { adviceCopy } from './copy';
import type { AdviceFeedback, AdviceView } from './types';
import { useAdviceConsent, useAdviceFeedback, useDailyAdvice } from './use-advice';

/** What the server says today, with the notes that belong to it. */
export function AdviceText({ view }: { view: AdviceView }) {
  const { origin, title, observation, action, figures, daysNeeded } = view;
  const copy = adviceCopy[view.language];
  const notes = [
    view.askDoctor && copy.askDoctor, view.hasAllergies && copy.allergyNote, origin === 'ai' && copy.aiNote,
  ].filter((note) => note !== false);

  return <>
    <SectionTitle icon={origin === 'ai' ? 'auto-awesome' : undefined}>
      {title ?? (origin === 'figures_only' ? copy.figuresTitle : copy.adviceTitle)}
    </SectionTitle>
    {origin === 'not_enough_data' && <Body>{copy.daysNeeded(daysNeeded)}</Body>}
    {origin === 'figures_only' && (figures.length > 0
      ? figures.map(({ kind, text }) => <Body key={kind}>{text}</Body>)
      : <Body>{copy.noFigures}</Body>)}
    {observation && <Body>{observation}</Body>}
    {action && <Text style={styles.action}>{action}</Text>}
    {notes.map((note) => <Text key={note} style={styles.note}>{note}</Text>)}
  </>;
}

/** Shows nothing while there is nothing to say, also when the server cannot be reached. */
export function AdviceCard() {
  const { view, queryKey } = useDailyAdvice();
  const feedback = useAdviceFeedback(queryKey, view);
  const consent = useAdviceConsent(view);
  if (!view) return null;

  const { id, origin } = view;
  const copy = adviceCopy[view.language];
  const choices: [AdviceFeedback, string][] = [['helpful', copy.helpful], ['not_for_me', copy.notForMe]];

  return (
    <Card>
      <AdviceText view={view} />
      {(origin === 'ai' || origin === 'fixed') && <View style={styles.buttons}>
        <Action title={copy.why} variant="text" onPress={() => router.push('/advice')} />
        {id !== null && choices.map(([value, label]) => {
          const selected = view.feedback === value;
          return <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected }}
            disabled={feedback.isPending} onPress={() => { if (!selected) feedback.send({ id, value }); }}
            style={({ pressed }) => [styles.choice, selected && styles.selected, pressed && styles.pressed]}>
            <Text style={[styles.choiceText, selected && styles.selectedText]}>{label}</Text>
          </Pressable>;
        })}
      </View>}
      {feedback.failed && <Text accessibilityLiveRegion="polite" style={styles.note}>{copy.feedbackError}</Text>}
      {consent.allowed === null && view.aiAvailable && <ConsentQuestion copy={copy} failed={consent.failed}
        disabled={consent.isSaving} onAnswer={consent.choose} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  action: { color: colors.ink, fontSize: 16, lineHeight: 23, fontWeight: '600' },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  choice: { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 24, backgroundColor: colors.control },
  selected: { backgroundColor: colors.action },
  pressed: { opacity: 0.65 },
  choiceText: { fontSize: 15, fontWeight: '600' },
  selectedText: { color: colors.onAction },
});
