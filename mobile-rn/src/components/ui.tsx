import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { HeaderHeightContext } from '@react-navigation/elements';
import {
  createContext, useContext, useEffect, useState, type ComponentProps, type PropsWithChildren, type ReactNode, type Ref,
} from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text as NativeText,
  TextInput as NativeTextInput, type TextInputProps, type TextProps, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLabelLanguage } from '../features/labels/language';
import { AppFont, inputFont, textFont } from './font';
import { errorText, uiCopy } from './ui-copy';

export const colors = {
  ink: '#E3E6E1',
  muted: '#A9B2AD',
  action: '#A3C7B3',
  onAction: '#18241E',
  background: '#1B211F',
  surface: '#262E2B',
  control: '#35403B',
  track: '#35403B',
  line: '#37413D',
  inputBorder: '#84918A',
  error: '#E0A29A',
  advice: '#46665A',
  adviceNote: '#D3E2D9',
  salt: '#D98E73',
  saltText: '#E3A38B',
  saltTile: '#5A4238',
  protein: '#86A9C6',
  fat: '#C9B47A',
  carbs: '#BFA188',
  water: '#86A9C6',
  waterButton: '#36495A',
  onWaterButton: '#D3DEE7',
  backdrop: '#0B0E0DB3',
};

const InsideText = createContext(false);

/** React Native's, in the colour and font of the app. Inside another text, what is not set comes from around it. */
export function Text({ style, ...props }: TextProps & { ref?: Ref<NativeText> }) {
  const appFont = useContext(AppFont);
  const inside = useContext(InsideText);
  return <InsideText value={true}>
    <NativeText {...props} style={[!inside && styles.text, textFont(appFont, inside, style)]} />
  </InsideText>;
}

export function TextInput({ style, ...props }: TextInputProps & { ref?: Ref<NativeTextInput> }) {
  const appFont = useContext(AppFont);
  return <NativeTextInput keyboardAppearance="dark" cursorColor={colors.action} placeholderTextColor={colors.muted}
    // An iPhone has no `cursorColor`.
    selectionColor={Platform.OS === 'ios' ? colors.action : undefined}
    {...props} style={[styles.text, inputFont(appFont, style)]} />;
}

/** The colours of a `Switch` that is on or off. */
export function switchColors(on: boolean) {
  return {
    trackColor: { true: colors.action, false: colors.control }, ios_backgroundColor: colors.control,
    thumbColor: on ? colors.onAction : colors.ink,
  };
}

/** Whether the parts lie on a card or a sheet, where a pill in the colour of that card would not be seen. */
const OnCard = createContext(false);

/**
 * Keeps a field above the keyboard, around a scroll view that fills the screen. Android no longer makes the window smaller for
 * the keyboard. On an iPhone the scroll view makes the room itself, with `automaticallyAdjustKeyboardInsets`.
 */
export function AboveKeyboard({ children }: PropsWithChildren) {
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  return <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === 'android'} keyboardVerticalOffset={headerHeight}
    style={styles.page}>{children}</KeyboardAvoidingView>;
}

export function Screen({ children, title, scrollRef }: PropsWithChildren<{ title?: string; scrollRef?: Ref<ScrollView> }>) {
  return (
    <AboveKeyboard>
      <ScrollView ref={scrollRef} style={styles.page} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets>
        {title && <Text accessibilityRole="header" style={styles.heading}>{title}</Text>}
        {children}
      </ScrollView>
    </AboveKeyboard>
  );
}

export function Card({ children, tone = 'plain' }: PropsWithChildren<{ tone?: 'plain' | 'salt' | 'advice' }>) {
  return <OnCard value={true}>
    <View style={[styles.card, tone === 'salt' && styles.salt, tone === 'advice' && styles.advice]}>{children}</View>
  </OnCard>;
}

/** A sheet from the bottom, there as long as it is rendered. While `closable` is false only the screen can take it away. */
export function Sheet({ children, onClose, closeLabel, closable = true }: PropsWithChildren<{
  onClose(): void; closeLabel: string; closable?: boolean;
}>) {
  return <Modal transparent animationType="slide" onRequestClose={() => { if (closable) onClose(); }}>
    <KeyboardAvoidingView accessibilityViewIsModal style={styles.backdrop} behavior="padding">
      <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} disabled={!closable} style={StyleSheet.absoluteFill}
        onPress={onClose} />
      <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>
          <View style={styles.grabber} />
          <OnCard value={true}>{children}</OnCard>
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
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

export function ChoiceTabs<T extends string>({ options, value, onChange, disabled }: {
  options: readonly T[]; value: T; onChange(value: NoInfer<T>): void; disabled?: boolean;
}) {
  const onCard = useContext(OnCard);
  return <View accessibilityRole="tablist" style={styles.tabs}>
    {options.map((option) => <Pressable key={option} accessibilityRole="tab" disabled={disabled}
      accessibilityState={{ selected: value === option }} onPress={() => onChange(option)}
      style={[styles.tab, onCard && styles.onCard, value === option && styles.chosen, disabled && styles.dimmed]}>
      <Text style={[styles.tabText, value === option && styles.chosenText]}>{option}</Text>
    </Pressable>)}
  </View>;
}

/** One of several answers, on a line of its own. */
export function PickRow({ label, detail, selected, onPress, role = 'radio', disabled }: {
  label: string; detail?: string; selected: boolean; onPress(): void; role?: 'radio' | 'checkbox'; disabled?: boolean;
}) {
  const onCard = useContext(OnCard);
  return <Pressable accessibilityRole={role} accessibilityState={{ checked: selected }}
    accessibilityLabel={detail ? `${label}, ${detail}` : label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.pick, onCard && styles.onCard, selected && styles.chosen,
      (pressed || disabled) && styles.dimmed]}>
    <View style={styles.pickTexts}>
      <Text style={[styles.pickLabel, selected && styles.chosenText]}>{label}</Text>
      {detail && <Text style={[styles.pickDetail, disabled && styles.text, selected && styles.chosenText]}>{detail}</Text>}
    </View>
    <View style={[styles.tick, selected && styles.ticked]}>
      {selected && <MaterialIcons name="check" size={18} color={colors.action} />}
    </View>
  </Pressable>;
}

const actionColors = {
  filled: { backgroundColor: colors.action, color: colors.onAction, iconColor: colors.onAction },
  soft: { backgroundColor: colors.control, color: colors.ink, iconColor: colors.action },
  text: { backgroundColor: 'transparent', color: colors.action, iconColor: colors.action },
  danger: { backgroundColor: 'transparent', color: colors.error, iconColor: colors.error },
};

export function Action({ title, icon, onPress, disabled, variant = 'filled', expanded }: {
  title: string;
  icon?: MaterialIconName;
  onPress(): void;
  disabled?: boolean;
  variant?: 'filled' | 'soft' | 'text' | 'danger';
  /** For a button that opens and closes a section. */
  expanded?: boolean;
}) {
  const { backgroundColor, color, iconColor } = actionColors[variant];
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      style={({ pressed }) => [styles.action, { backgroundColor }, (pressed || disabled) && styles.dimmed]}>
      {icon && <MaterialIcons name={icon} color={iconColor} size={22} />}
      <Text style={[styles.actionText, { color }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, trailing, onFocus, onBlur, style, ...props }: TextInputProps & {
  label: string; hint?: string; trailing?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View>
        <TextInput accessibilityHint={hint} {...props} accessibilityLabel={label}
          style={[styles.input, focused && styles.inputFocused, Boolean(trailing) && styles.inputWithTrailing, style]}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }} />
        {trailing && <View style={styles.trailing}>{trailing}</View>}
      </View>
      {hint && <Text style={styles.hint}>{hint}</Text>}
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
  text: { color: colors.ink },
  screen: { padding: 16, gap: 12, flexGrow: 1 },
  page: { flex: 1, backgroundColor: colors.background },
  heading: { fontSize: 24, lineHeight: 32, fontWeight: '600', marginBottom: 4 },
  body: { fontSize: 16, lineHeight: 23 },
  card: { gap: 10, padding: 18, backgroundColor: colors.surface, borderRadius: 24 },
  salt: { backgroundColor: colors.saltTile },
  advice: { backgroundColor: colors.advice },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.backdrop },
  sheet: { maxHeight: '90%', borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: colors.surface },
  sheetContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 18 },
  grabber: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.inputBorder, alignSelf: 'center' },
  field: { gap: 6 },
  fieldLabel: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  input: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 12, color: colors.ink, fontSize: 17,
    backgroundColor: colors.background, borderRadius: 16, borderColor: colors.inputBorder, borderWidth: 1 },
  // One less inside, so that the text stays where it is.
  inputFocused: { borderColor: colors.action, borderWidth: 2, paddingHorizontal: 15, paddingVertical: 11 },
  inputWithTrailing: { paddingRight: 52 },
  trailing: { position: 'absolute', right: 3, top: 0, bottom: 0, justifyContent: 'center' },
  action: { minHeight: 52, paddingHorizontal: 18, paddingVertical: 10, justifyContent: 'center', alignItems: 'center',
    flexDirection: 'row', gap: 8, borderRadius: 26 },
  dimmed: { opacity: 0.65 },
  actionText: { fontSize: 16, lineHeight: 22, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  iconAction: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { flexShrink: 1, fontSize: 17, lineHeight: 25, fontWeight: '600' },
  onCard: { backgroundColor: colors.control },
  chosen: { backgroundColor: colors.action },
  chosenText: { color: colors.onAction },
  // As wide as their words ask for, so a long one is not broken while a short one has room. Large text takes a second row.
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tab: { flexGrow: 1, flexShrink: 1, maxWidth: '100%', minHeight: 44, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 7, paddingVertical: 6, borderRadius: 22, backgroundColor: colors.surface },
  tabText: { fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' },
  pick: { minHeight: 58, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 22, backgroundColor: colors.surface,
    flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickTexts: { flex: 1, gap: 2 },
  pickLabel: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  pickDetail: { fontSize: 14, lineHeight: 20, color: colors.muted },
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.inputBorder,
    alignItems: 'center', justifyContent: 'center' },
  ticked: { borderColor: colors.onAction, backgroundColor: colors.onAction },
  error: { color: colors.error, fontSize: 15, lineHeight: 21 },
  loading: { padding: 24, alignItems: 'center' },
});
