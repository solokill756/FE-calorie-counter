import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Action, colors, Message, SectionTitle, Text } from '../../components/ui';
import { languageNames, onboardingCopy } from '../account/onboarding-copy';
import { spoken, todayCopy } from '../diary/today-copy';
import { useLabelLanguage } from '../labels/language';
import { profileCopy } from './profile-copy';

/** The large title of a page of the start and of setup. */
export function Heading({ title, note }: { title: string; note?: string }) {
  return <View style={styles.heading}>
    <Text accessibilityRole="header" style={styles.headingTitle}>{title}</Text>
    {note && <Text style={styles.headingNote}>{note}</Text>}
  </View>;
}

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
      {selected && <MaterialIcons name="check" size={17} color={colors.onAction} />}
      <Text style={[styles.choiceText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
}

/** With a label it is a group of which one is chosen. */
export function Choices({ label, children }: PropsWithChildren<{ label?: string }>) {
  return <View accessibilityRole={label ? 'radiogroup' : undefined} accessibilityLabel={label} style={styles.choices}>
    {children}
  </View>;
}

/** A few short answers that share a row, one of them chosen. They look like `ChoiceTabs` and are heard as answers. */
export function Pills<T extends string>({ label, options, value, onChange }: {
  label: string; options: Record<T, string>; value: string; onChange(value: T): void;
}) {
  return <Choices label={label}>
    {(Object.keys(options) as T[]).map((option) => <Pressable key={option} accessibilityRole="radio"
      accessibilityState={{ checked: value === option }} onPress={() => onChange(option)}
      style={({ pressed }) => [styles.pill, value === option && styles.selected, pressed && styles.dimmed]}>
      <Text style={[styles.pillText, value === option && styles.selectedText]}>{options[option]}</Text>
    </Pressable>)}
  </Choices>;
}

export function LanguagePills() {
  const { language, setLanguage } = useLabelLanguage();
  return <Pills label={onboardingCopy[language].language} options={languageNames} value={language} onChange={setLanguage} />;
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

/** "Sửa", heard with what it changes. */
export function EditButton({ label, onPress }: { label: string; onPress(): void }) {
  const { language } = useLabelLanguage();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.edit, pressed && styles.dimmed]}>
    <Text style={styles.editText}>{profileCopy[language].rows.edit}</Text>
  </Pressable>;
}

/**
 * One part of the profile. Closed, it says what is stored. Open, its form stands there instead. What the person has to know
 * about the stored values belongs into both.
 */
export function Section({ title, lines, editLabel, open, onOpen, last = false, children }: PropsWithChildren<{
  title: string; lines: string[]; editLabel: string; open: boolean; onOpen(): void; last?: boolean;
}>) {
  const { language } = useLabelLanguage();
  return <View style={[styles.section, !last && styles.sectionLine, !open && styles.indented]}>
    <View style={[styles.sectionHead, open && styles.indented]}>
      <View style={styles.sectionTexts}>
        <SectionTitle>{title}</SectionTitle>
        {!open && lines.map((line, index) => (
          <Text key={index} accessibilityLabel={spoken(language, line)} style={styles.sectionText}>{line}</Text>
        ))}
      </View>
      {!open && <EditButton label={editLabel} onPress={onOpen} />}
    </View>
    {children}
  </View>;
}

/** Closes a form. With changes in it, it says that they are given up. */
export function CloseForm({ changed, disabled, onPress }: { changed: boolean; disabled: boolean; onPress(): void }) {
  const { language } = useLabelLanguage();
  return <Action title={changed ? onboardingCopy[language].cancel : todayCopy[language].close} variant="text"
    disabled={disabled} onPress={onPress} />;
}

type SaveResult = {
  problem?: string | false;
  error?: string | false | null;
  /** A text when there is more to say than that it was saved. */
  saved: boolean | string;
};

/** What stands in the way of saving, or came of it. */
export function SaveNotes({ problem, error, saved }: SaveResult) {
  const { language } = useLabelLanguage();
  return <>
    <Message error={problem || error} />
    {saved && <Text accessibilityLiveRegion="polite" style={styles.note}>
      {typeof saved === 'string' ? saved : profileCopy[language].saved}
    </Text>}
  </>;
}

/** The save button of one part, below its notes. */
export function SaveRow({ title, saving, disabled, onPress, ...notes }: SaveResult & {
  title: string;
  saving: boolean;
  disabled: boolean;
  onPress(): void;
}) {
  const { language } = useLabelLanguage();
  return <>
    <SaveNotes {...notes} />
    <Action title={saving ? onboardingCopy[language].saving : title} disabled={disabled} onPress={onPress} />
  </>;
}

const styles = StyleSheet.create({
  heading: { gap: 4, padding: 4 },
  headingTitle: { fontSize: 27, lineHeight: 36, fontWeight: '600' },
  headingNote: { fontSize: 15, lineHeight: 22, color: colors.muted },
  choices: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 44, maxWidth: '100%', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 8,
    backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 6 },
  selected: { backgroundColor: colors.action },
  choiceText: { fontSize: 15, lineHeight: 21, flexShrink: 1 },
  selectedText: { color: colors.onAction, fontWeight: '600' },
  pill: { flexGrow: 1, flexShrink: 1, maxWidth: '100%', minHeight: 44, borderRadius: 22, paddingHorizontal: 7,
    paddingVertical: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  pillText: { fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' },
  dimmed: { opacity: 0.62 },
  note: { fontSize: 15, lineHeight: 21 },
  hint: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 2 },
  label: { flex: 2, color: colors.muted, fontSize: 14, lineHeight: 20 },
  value: { flex: 3, fontSize: 14, lineHeight: 20, fontWeight: '500', textAlign: 'right' },
  section: { gap: 10, paddingBottom: 14 },
  sectionLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // Closed, what is below stands in line with the texts. An open form needs the whole width.
  indented: { paddingHorizontal: 8 },
  sectionTexts: { flex: 1 },
  sectionText: { fontSize: 15, lineHeight: 22, color: colors.muted },
  edit: { minWidth: 56, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' },
  editText: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.action },
});
