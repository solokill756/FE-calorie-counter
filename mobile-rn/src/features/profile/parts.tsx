import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, colors, Message } from '../../components/ui';
import { onboardingCopy } from '../account/onboarding-copy';
import { useLabelLanguage } from '../labels/language';
import { profileCopy } from './profile-copy';

export function Choice({ label, accessibilityLabel = label, selected, multiple = false, disabled, onPress }: {
  label: string;
  accessibilityLabel?: string;
  selected: boolean;
  multiple?: boolean;
  disabled?: boolean;
  onPress(): void;
}) {
  return (
    <Pressable accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.choice, selected && styles.selected, (pressed || disabled) && styles.dimmed]}>
      {selected && <MaterialIcons name="check" size={17} color={colors.action} />}
      <Text style={[styles.choiceText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
}

export function Choices({ children }: PropsWithChildren) {
  return <View style={styles.choices}>{children}</View>;
}

export function Note({ children }: PropsWithChildren) {
  return <Text accessibilityRole="alert" style={styles.note}>{children}</Text>;
}

export function Hint({ children }: PropsWithChildren) {
  return <Text style={styles.hint}>{children}</Text>;
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  return <View accessible style={styles.row}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.value}>{value}</Text>
  </View>;
}

/** The save button of one part, with what stands in the way of saving or came of it. */
export function SaveRow({ title, problem, error, saving, saved, disabled, onPress }: {
  title: string;
  problem?: string | false;
  error?: string | false | null;
  saving: boolean;
  saved: boolean;
  disabled: boolean;
  onPress(): void;
}) {
  const { language } = useLabelLanguage();
  return <>
    <Message error={problem || error} />
    {saved && <Text accessibilityLiveRegion="polite" style={styles.note}>{profileCopy[language].saved}</Text>}
    <Action title={saving ? onboardingCopy[language].saving : title} disabled={disabled} onPress={onPress} />
  </>;
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: colors.line,
    backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 6 },
  selected: { borderColor: colors.action, backgroundColor: colors.actionContainer },
  choiceText: { color: colors.ink, fontSize: 14, flexShrink: 1 },
  selectedText: { color: colors.action, fontWeight: '600' },
  dimmed: { opacity: 0.62 },
  note: { color: colors.ink, fontSize: 15, lineHeight: 21 },
  hint: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 2 },
  label: { flex: 2, color: colors.muted, fontSize: 14 },
  value: { flex: 3, color: colors.ink, fontSize: 14, fontWeight: '500', textAlign: 'right' },
});
