import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useEffect, useState, type ComponentProps, type PropsWithChildren, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import { useLabelLanguage } from '../features/labels/language';
import { errorText, uiCopy } from './ui-copy';

export const colors = {
  ink: '#1C1B1F',
  muted: '#45474E',
  action: '#156FB8',
  actionContainer: '#D3E9FB',
  secondary: '#3949AB',
  secondaryContainer: '#E8EAF6',
  tertiary: '#00796B',
  tertiaryContainer: '#B2DFDB',
  surface: '#ffffff',
  background: '#F5F8FC',
  track: '#E6EDF5',
  line: '#DDE4EC',
  error: '#B3261E',
};

export function Screen({ children, title, white = false, padded = false, scrollRef }: PropsWithChildren<{
  title?: string; white?: boolean; padded?: boolean; scrollRef?: Ref<ScrollView>;
}>) {
  return (
    <ScrollView ref={scrollRef} style={white ? styles.white : styles.background}
      contentContainerStyle={[styles.screen, padded && styles.padded]} keyboardShouldPersistTaps="handled">
      {title && <Text accessibilityRole="header" style={styles.heading}>{title}</Text>}
      {children}
    </ScrollView>
  );
}

export function Card({ children }: PropsWithChildren) {
  return <View style={styles.card}>{children}</View>;
}

export function Body({ children }: PropsWithChildren) {
  return <Text style={styles.body}>{children}</Text>;
}

export type MaterialIconName = ComponentProps<typeof MaterialIcons>['name'];

export function SectionTitle({ children, icon }: PropsWithChildren<{ icon?: MaterialIconName }>) {
  return <View style={styles.sectionTitleRow}>
    {icon && <MaterialIcons name={icon} color={colors.action} size={22} />}
    <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>
  </View>;
}

export function IconAction({ label, icon, onPress, disabled, color = colors.action }: {
  label: string; icon: MaterialIconName; onPress(): void; disabled?: boolean; color?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.iconAction, (pressed || disabled) && styles.dimmed]}>
    <MaterialIcons name={icon} size={23} color={color} />
  </Pressable>;
}

export function ChoiceTabs<T extends string>({ options, value, onChange }: {
  options: readonly T[]; value: T; onChange(value: NoInfer<T>): void;
}) {
  return <View accessibilityRole="tablist" style={styles.tabs}>
    {options.map((option) => <Pressable key={option} accessibilityRole="tab"
      accessibilityState={{ selected: value === option }} onPress={() => onChange(option)}
      style={[styles.tab, value === option && styles.tabSelected]}>
      <Text style={[styles.tabText, value === option && styles.tabTextSelected]}>{option}</Text>
    </Pressable>)}
  </View>;
}

export function Action({ title, icon, onPress, disabled, variant = 'filled', expanded }: {
  title: string;
  icon?: MaterialIconName;
  onPress(): void;
  disabled?: boolean;
  variant?: 'filled' | 'outline' | 'text';
  /** For a button that opens and closes a section. */
  expanded?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      style={({ pressed }) => [styles.action, variant === 'outline' && styles.outline,
        variant === 'text' && styles.textAction, (pressed || disabled) && styles.dimmed]}>
      {icon && <MaterialIcons name={icon} color={variant === 'filled' ? colors.surface : colors.action} size={20} />}
      <Text style={[styles.actionText, variant !== 'filled' && styles.outlineText]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, trailing, onFocus, onBlur, style, ...props }: TextInputProps & {
  label: string; trailing?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.body}>{label}</Text>
      <View>
        <TextInput {...props} accessibilityLabel={label} placeholderTextColor={colors.muted}
          style={[styles.input, focused && styles.inputFocused, Boolean(trailing) && styles.inputWithTrailing, style]}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }} />
        {trailing && <View style={styles.trailing}>{trailing}</View>}
      </View>
    </View>
  );
}

type MessageProps = {
  error: unknown;
  /** What to say about an Error, when the screen knows more than the general sentence. */
  text?: string;
  retry?: () => void;
};

/** Shows a text as it is, and for an Error a sentence in the chosen language. */
export function Message(props: MessageProps) {
  return props.error ? <ShownMessage {...props} /> : null;
}

function ShownMessage({ error, text, retry }: MessageProps) {
  const { language } = useLabelLanguage();
  useEffect(() => {
    // Never in the app people use: it may hold personal data.
    if (__DEV__ && error instanceof Error) console.warn(error);
  }, [error]);
  return (
    <View style={styles.field}>
      <Text accessibilityRole="alert" style={styles.error}>
        {text ?? (error instanceof Error ? errorText(language, error) : String(error))}
      </Text>
      {retry && <Action title={uiCopy[language].retry} onPress={retry} />}
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const { language } = useLabelLanguage();
  return (
    <View style={styles.loading}>
      <ActivityIndicator accessibilityLabel={label ?? uiCopy[language].loading} color={colors.action} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 16, flexGrow: 1 },
  padded: { paddingHorizontal: 24, paddingTop: 24 },
  white: { backgroundColor: colors.surface },
  background: { backgroundColor: colors.background },
  heading: { color: colors.ink, fontSize: 24, fontWeight: '700', marginBottom: 4 },
  body: { color: colors.ink, fontSize: 16, lineHeight: 23 },
  card: { gap: 10, padding: 16, backgroundColor: colors.surface, borderRadius: 16, borderColor: colors.line, borderWidth: 1 },
  field: { gap: 6 },
  input: { minHeight: 50, paddingHorizontal: 16, color: colors.ink, backgroundColor: colors.surface, borderRadius: 8, borderColor: colors.line, borderWidth: 1 },
  inputFocused: { borderColor: colors.action },
  inputWithTrailing: { paddingRight: 52 },
  trailing: { position: 'absolute', right: 3, top: 0, bottom: 0, justifyContent: 'center' },
  action: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.action,
    justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 8, borderRadius: 8 },
  outline: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  textAction: { backgroundColor: 'transparent' },
  outlineText: { color: colors.action },
  dimmed: { opacity: 0.65 },
  actionText: { color: '#ffffff', fontSize: 15, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  iconAction: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { flexShrink: 1, color: colors.ink, fontSize: 17, fontWeight: '600' },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 12, overflow: 'hidden',
    borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
    paddingVertical: 6, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabSelected: { borderBottomColor: colors.action },
  tabText: { color: colors.muted, fontSize: 14, fontWeight: '500', textAlign: 'center' },
  tabTextSelected: { color: colors.ink, fontWeight: '600' },
  error: { color: colors.error, fontSize: 15 },
  loading: { padding: 24, alignItems: 'center' },
});
