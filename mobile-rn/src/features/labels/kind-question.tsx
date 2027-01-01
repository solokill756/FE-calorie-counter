import { StyleSheet, View } from 'react-native';
import { SectionTitle, Text } from '../../components/ui';
import { Choice, Choices, Hint } from '../profile/parts';
import { profileCopy } from '../profile/profile-copy';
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
    : isSaved ? profileCopy[language].saved : undefined;
  const answer = (part: Partial<DraftKind>) => change({ ...kind, ...part, by: 'person' });
  // The answers below were about the other role.
  const choose = (next: DraftKind['role']) => answer(role === next ? {} : { ...noKind, role: next });

  return <View style={styles.question}>
    <SectionTitle>{t.question}</SectionTitle>
    {/* It changes with the answers below it, where a screen reader is by then. */}
    {(line || isSaved !== undefined) && <View testID="kind-line" accessibilityLiveRegion="polite"
      // Keeps its place while an answer is on its way, so that no button moves under a finger.
      style={isSaved !== undefined && styles.line}>{line && <Hint>{line}</Hint>}</View>}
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
  </View>;
}

const styles = StyleSheet.create({
  question: { gap: 14 },
  line: { minHeight: 21 },
  part: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
});
