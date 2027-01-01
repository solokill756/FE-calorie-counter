import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { SectionTitle, Text } from '../../components/ui';
import { Choice, Choices, Hint } from '../profile/parts';
import { labelCopy } from './copy';
import { asksStyle, asksVegetables, noKind, roles, savedKind, type DraftKind } from './kind';
import { useLabelLanguage } from './language';

const styleNames = ['rice', 'bread', 'noodle', 'other'] as const;

/** What a food is in a meal. It can be left without an answer. */
export function KindQuestion({ kind, change, disabled, isSaved }: {
  kind: DraftKind; change(kind: DraftKind): void; disabled?: boolean;
  /** Left out where the answer is not saved at once. */ isSaved?: boolean;
}) {
  const { language } = useLabelLanguage();
  const t = labelCopy[language].kind;
  const { role, style, hasVegetables, by } = kind;
  const line = role === null ? t.empty : savedKind(kind) === null ? t.missing : by === 'ai' ? t.guessed
    : isSaved ? t.saved : undefined;
  // Android and browsers read the live region below.
  useEffect(() => {
    if (isSaved && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t.saved);
  }, [isSaved, t]);
  const answer = (part: Partial<DraftKind>) => change({ ...kind, ...part, by: 'person' });
  // The answers below were about the other role.
  const choose = (next: DraftKind['role']) => answer(role === next ? {} : { ...noKind, role: next });

  return <View style={styles.question}>
    <SectionTitle>{t.question}</SectionTitle>
    <Choices label={t.question}>
      {roles.map((one) => <Choice key={one} label={t.roles[one]} selected={role === one} disabled={disabled}
        onPress={() => choose(one)} />)}
      <Choice label={t.none} selected={role === 'none'} disabled={disabled} onPress={() => choose('none')} />
    </Choices>
    {asksStyle(kind) && <>
      <Text style={styles.part}>{t.style}</Text>
      <Choices label={t.style}>
        {styleNames.map((one) => <Choice key={one} label={t.styles[one]} selected={style === one} disabled={disabled}
          onPress={() => answer({ style: one })} />)}
      </Choices>
    </>}
    {asksVegetables(kind) && <>
      <Text style={styles.part}>{t.vegetables}</Text>
      <Choices label={t.vegetables}>
        {[true, false].map((one) => <Choice key={String(one)} label={one ? t.withVegetables : t.withoutVegetables}
          selected={hasVegetables === one} disabled={disabled} onPress={() => answer({ hasVegetables: one })} />)}
      </Choices>
    </>}
    {/* Below the answers: it changes with each of them, and none may move under a finger. */}
    {line && <View testID="kind-line" accessibilityLiveRegion="polite"><Hint>{line}</Hint></View>}
  </View>;
}

const styles = StyleSheet.create({
  question: { gap: 14 },
  part: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
});
