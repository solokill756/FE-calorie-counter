import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Body, colors, SectionTitle, Text } from '../../components/ui';
import { AdviceArt, artWidth } from './advice-art';
import { ConsentQuestion } from './consent';
import { adviceCopy } from './copy';
import type { AdviceView } from './types';
import { useAdviceConsent, useDailyAdvice } from './use-advice';

const PADDING = 20;
const GAP = 10;
/** In more lines than this beside the drawing, the action would be a narrow column. */
const MOST_LINES = 4;

/** Whether there is room for the drawing to the right of the action. */
function useRoomBeside(action: string, size: number) {
  const { width, fontScale } = useWindowDimensions();
  // About how wide it is, for a letter size of 1.
  const length = [...action].reduce((sum, letter) => sum + (letter > '\u2e7f' ? 1 : 0.55), 0);
  const column = width - 2 * (16 + PADDING) - GAP - artWidth;
  return fontScale <= 1.3 && length * size * fontScale / column <= MOST_LINES;
}

/**
 * What the server says today, with the notes that belong to it. `page`: the one of the reasons, which has a title of its
 * own; `figuresBelow`: that page shows the figures too, so the sentence about them is left out.
 */
export function AdvicePanel({ view, page = false, figuresBelow = false, onWhy, children }: PropsWithChildren<{
  view: AdviceView; page?: boolean; figuresBelow?: boolean; onWhy?(): void;
}>) {
  const { origin, topic, observation, action, figures, daysNeeded } = view;
  const copy = adviceCopy[view.language];
  const isAdvice = origin === 'ai' || origin === 'fixed';
  const heading = page ? styles.pageAction : styles.action;
  const beside = useRoomBeside(action ?? '', heading.fontSize);
  const notes = [
    view.askDoctor && copy.askDoctor, view.hasAllergies && copy.allergyNote, origin === 'ai' && copy.aiNote,
  ].filter((note) => note !== false);
  const shownNotes = notes.map((note) => <Text key={note} style={[styles.note, !isAdvice && styles.plainNote]}>{note}</Text>);

  if (!isAdvice) return <View testID="advice" style={[styles.card, styles.plain]}>
    <SectionTitle>{origin === 'figures_only' ? copy.figuresTitle : copy.adviceTitle}</SectionTitle>
    {origin === 'not_enough_data' && <Body>{copy.daysNeeded(daysNeeded)}</Body>}
    {origin === 'figures_only' && (figures.length > 0
      ? figures.map(({ kind, text }) => <Body key={kind}>{text}</Body>)
      : <Body>{copy.noFigures}</Body>)}
    {shownNotes}
    {children}
  </View>;

  const art = <AdviceArt topic={topic} />;
  return <View testID="advice" style={styles.card}>
    <View style={styles.top}>
      <View style={styles.words}>
        {!page && <View style={styles.label}>
          {origin === 'ai' && <MaterialIcons name="auto-awesome" size={16} color={colors.adviceNote} />}
          <Text style={styles.labelText}>{copy.adviceTitle}</Text>
        </View>}
        {action && <Text accessibilityRole="header" textBreakStrategy="balanced" style={heading}>{action}</Text>}
      </View>
      {beside && <View style={styles.corner}>{art}</View>}
    </View>
    {observation && !figuresBelow && <Text style={styles.observation}>{observation}</Text>}
    {shownNotes.length > 0 && <View style={styles.notes}>{shownNotes}</View>}
    {(onWhy || !beside) && <View style={styles.foot}>
      {onWhy && <Pressable accessibilityRole="button" onPress={onWhy} style={({ pressed }) => [styles.why, pressed && styles.pressed]}>
        <Text style={styles.whyText}>{copy.why}</Text>
        <MaterialIcons name="chevron-right" size={20} color={colors.onAction} />
      </Pressable>}
      {!beside && <View style={styles.right}>{art}</View>}
    </View>}
    {children}
  </View>;
}

/** Shows nothing while there is nothing to say, also when the server cannot be reached. */
export function AdviceCard() {
  const view = useDailyAdvice();
  const consent = useAdviceConsent(view);
  if (!view) return null;

  return (
    <AdvicePanel view={view} onWhy={() => router.push('/advice')}>
      {consent.allowed === null && view.aiAvailable && <ConsentQuestion copy={adviceCopy[view.language]} failed={consent.failed}
        disabled={consent.isSaving} onAnswer={consent.choose} />}
    </AdvicePanel>
  );
}

const styles = StyleSheet.create({
  // Larger than a `Card`: this is what Today is about.
  card: { gap: 16, padding: PADDING, borderRadius: 28, backgroundColor: colors.advice },
  plain: { gap: 10, padding: 18, borderRadius: 24, backgroundColor: colors.surface },
  top: { flexDirection: 'row', gap: GAP },
  words: { flex: 1, gap: 8 },
  corner: { marginTop: -4, marginRight: -4 },
  label: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  labelText: { flexShrink: 1, color: colors.adviceNote, fontSize: 14, lineHeight: 20 },
  action: { color: colors.ink, fontSize: 23, lineHeight: 31, fontWeight: '600' },
  pageAction: { color: colors.ink, fontSize: 21, lineHeight: 29, fontWeight: '600' },
  observation: { color: colors.ink, fontSize: 15, lineHeight: 23 },
  notes: { gap: 6 },
  note: { color: colors.adviceNote, fontSize: 13, lineHeight: 19 },
  plainNote: { color: colors.muted },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: GAP },
  why: { minHeight: 46, paddingLeft: 22, paddingRight: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 4,
    borderRadius: 23, backgroundColor: colors.ink },
  whyText: { flexShrink: 1, color: colors.onAction, fontSize: 15, lineHeight: 22, fontWeight: '600' },
  right: { marginLeft: 'auto' },
  pressed: { opacity: 0.65 },
});
