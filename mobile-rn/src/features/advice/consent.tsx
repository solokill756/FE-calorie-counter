import { StyleSheet, View } from 'react-native';
import { Action, colors, Text } from '../../components/ui';
import type { AdviceCopy } from './copy';

/** Asks once, inside the card, whether AI may write the advice. */
export function ConsentQuestion({ copy, failed, disabled, onAnswer }: {
  copy: AdviceCopy; failed: boolean; disabled: boolean; onAnswer(allowed: boolean): void;
}) {
  return <View style={styles.question}>
    <Text accessibilityRole="header" style={styles.title}>{copy.consentTitle}</Text>
    <Text style={styles.body}>{copy.consentBody}</Text>
    {failed && <Text accessibilityLiveRegion="polite" style={styles.body}>{copy.aiSwitchError}</Text>}
    <View style={styles.answers}>
      <Action title={copy.consentYes} disabled={disabled} onPress={() => onAnswer(true)} />
      <Action title={copy.consentNo} variant="soft" disabled={disabled} onPress={() => onAnswer(false)} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  question: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.inputBorder },
  title: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  body: { color: colors.adviceNote, fontSize: 14, lineHeight: 20 },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
