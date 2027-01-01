import { StyleSheet, View } from 'react-native';
import { SectionTitle, Text } from '../../components/ui';
import { Choice, Choices, Hint } from '../profile/parts';
import { labelCopy } from './copy';
import { asksStyle, asksVegetables, noKind, savedKind, type DraftKind } from './kind';
import { useLabelLanguage } from './language';

const roles = ['starch', 'protein', 'vegetable', 'fruit_dairy', 'soup', 'full_meal'] as const;
const styleNames = ['rice', 'bread', 'noodle', 'other'] as const;

/** What a food is in a meal. It can be left without an answer. */
export function KindQuestion({ kind, change, disabled }: {
  kind: DraftKind; change(kind: DraftKind): void; disabled?: boolean;
}) {
  const { language } = useLabelLanguage();
  const t = labelCopy[language].kind;
  const { role, style, hasVegetables, by } = kind;
  const line = role === null ? t.empty : savedKind(kind) === null ? t.missing : by === 'ai' ? t.guessed : undefined;
  const answer = (part: Partial<DraftKind>) => change({ ...kind, ...part, by: 'person' });

  return <View style={styles.question}>
    <SectionTitle>{t.question}</SectionTitle>
    {/* It changes with the answers below it, where a screen reader is by then. */}
    {line && <View accessibilityLiveRegion="polite"><Hint>{line}</Hint></View>}
    <Choices label={t.question}>
      {roles.map((one) => <Choice key={one} label={t.roles[one]} selected={role === one} disabled={disabled}
        // The answers below were about the other role.
        onPress={() => answer(role === one ? {} : { ...noKind, role: one })} />)}
      <Choice label={t.none} selected={role === null && by === 'person'} disabled={disabled} onPress={() => answer(noKind)} />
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
  part: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
});
