import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { HeaderHeightContext } from '@react-navigation/elements';
import { useQuery } from '@tanstack/react-query';
import { Children, useContext, type PropsWithChildren, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, IconAction, Sheet, Text, TextInput, type MaterialIconName } from '../../components/ui';
import { useSession } from '../account/session';
import { createDiaryApi, hundredths, knownSaltG, meals, type FoodKind, type Meal } from '../diary/api';
import { showNumber, spoken, todayCopy, typedNumber } from '../diary/today-copy';
import { useLabelLanguage, type LabelLanguage } from '../labels/language';
import { foodTitle, type FoodDetails } from './api';
import { foodCopy, foodNumber, sizeText } from './food-copy';

export function FoodSearchField({ value, change, placeholder, submit }: {
  value: string; change(value: string): void; placeholder?: string; submit?(): void;
}) {
  const { language } = useLabelLanguage();
  const t = foodCopy[language].search;
  const label = placeholder ?? t.placeholder;
  return <View style={styles.search}>
    <MaterialIcons name="search" size={24} color={colors.muted} />
    <TextInput accessibilityLabel={label} placeholder={label}
      value={value} onChangeText={change} onSubmitEditing={submit} returnKeyType="search"
      // A longer sentence has to fit on a narrow phone.
      autoCorrect={false} style={[styles.searchInput, placeholder && styles.smaller]} />
    {Boolean(value) && <IconAction label={t.clear} icon="close" color={colors.muted} onPress={() => change('')} />}
  </View>;
}

/** Side by side where each has at least `least`, else below each other: on a narrow phone or in large text. */
export function Columns({ children, least = 135 }: PropsWithChildren<{ least?: number }>) {
  const { fontScale } = useWindowDimensions();
  return <View style={styles.columns}>
    {Children.map(children, (child) => <View style={[styles.column, { flexBasis: least * fontScale }]}>{child}</View>)}
  </View>;
}

export function FoodTile({ title, icon, color = colors.action, onPress }: {
  title: string; icon: MaterialIconName; color?: string; onPress(): void;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
    <MaterialIcons name={icon} size={22} color={color} />
    <Text style={styles.tileText}>{title}</Text>
  </Pressable>;
}

/** The meal that is added to. Short words to look at, the whole name to hear. */
export function MealPills({ meal, change, disabled, onSheet }: {
  meal: Meal; change(meal: Meal): void; disabled?: boolean; onSheet?: boolean;
}) {
  const { language } = useLabelLanguage();
  const t = foodCopy[language].search;
  return <Pills label={t.chooseMeal} options={meals} chosen={meal} change={change} disabled={disabled} onSheet={onSheet}
    text={t.shortMeals} spokenText={todayCopy[language].meals} />;
}

const kinds = ['all', 'ready', 'ingredient'] as const;

/** Which foods a search is for; undefined for all. */
export function KindPills({ kind, change }: { kind?: FoodKind; change(kind?: FoodKind): void }) {
  const { language } = useLabelLanguage();
  const t = foodCopy[language].search;
  return <Pills label={t.chooseKind} options={kinds} chosen={kind ?? 'all'} text={t.kinds}
    change={(option) => change(option === 'all' ? undefined : option)} />;
}

function Pills<Option extends string>({ label, options, chosen, change, text, spokenText = text, disabled, onSheet }: {
  label: string; options: readonly Option[]; chosen: Option; change(option: Option): void; text: Record<Option, string>;
  spokenText?: Record<Option, string>; disabled?: boolean; onSheet?: boolean;
}) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.pills}>
    {options.map((option) => {
      const checked = option === chosen;
      return <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked }} disabled={disabled}
        accessibilityLabel={spokenText[option]} onPress={() => change(option)}
        style={[styles.pill, onSheet && styles.pillOnSheet, checked && styles.chosen, disabled && styles.pressed]}>
        <Text style={[styles.pillText, checked && styles.chosenText]}>{text[option]}</Text>
      </Pressable>;
    })}
  </View>;
}

/** A typed amount, with a comma or a point; 0 when it is none. */
export function positiveAmount(value: string) {
  const number = Number(value.trim().replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : 0;
}

const STEP = 0.5;

/** The number of servings, to type or in steps of a half. */
export function Servings({ value, change, disabled }: { value: string; change(value: string): void; disabled?: boolean }) {
  const { language } = useLabelLanguage();
  const label = todayCopy[language].servings;
  const t = foodCopy[language].portion;
  const { fontScale } = useWindowDimensions();
  const amount = positiveAmount(value);
  const step = (by: number) => change(typedNumber(language, hundredths(Math.max(STEP, amount + by))));
  return <View style={styles.servings}>
    <Text style={styles.servingsLabel}>{label}</Text>
    <View style={styles.stepper}>
      <StepButton label={t.less} icon="remove" disabled={disabled || amount <= STEP} onPress={() => step(-STEP)} />
      <TextInput accessibilityLabel={label} editable={!disabled} keyboardType="decimal-pad" selectTextOnFocus
        value={value} onChangeText={change} style={[styles.amount, { width: 84 * fontScale }]} />
      <StepButton label={t.more} icon="add" disabled={disabled} onPress={() => step(STEP)} />
    </View>
  </View>;
}

function StepButton({ label, icon, disabled, onPress }: {
  label: string; icon: MaterialIconName; disabled?: boolean; onPress(): void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.step, (pressed || disabled) && styles.pressed]}>
    <MaterialIcons name={icon} size={24} color={colors.action} />
  </Pressable>;
}

export function LogFoodSheet({ title, open, close, closeLabel, children }: PropsWithChildren<{
  title: string; open: boolean; close(): void; closeLabel?: string;
}>) {
  const { language } = useLabelLanguage();
  if (!open) return null;
  return <Sheet onClose={close} closeLabel={closeLabel ?? todayCopy[language].close}>
    <Text accessibilityRole="header" style={styles.sheetTitle}>{title}</Text>
    {children}
  </Sheet>;
}

/** A form with what belongs to its main button at the bottom, above the keyboard. */
export function FormPage({ children, footer }: PropsWithChildren<{ footer?: ReactNode }>) {
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  // On Android too: the window no longer gets smaller for the keyboard there.
  return <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.page}>
    <ScrollView style={styles.page} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag">{children}</ScrollView>
    {footer && <SafeAreaView edges={['bottom', 'left', 'right']}><View style={styles.footer}>{footer}</View></SafeAreaView>}
  </KeyboardAvoidingView>;
}

/** The most salt for the day in g, from where Today reads it. */
export function useSaltLimit(date: string) {
  const { api } = useSession();
  const { data } = useQuery({ queryKey: ['dashboard', date], queryFn: () => createDiaryApi(api).getDashboard(date) });
  return knownSaltG(data?.healthNutrients?.sodium.max);
}

type RowFigures = { calories?: string; size?: string; saltGrams?: number };

/** The second line of a row. `high`: half of the salt for a day or more, when that limit is known. */
export function rowText(language: LabelLanguage, { calories = '—', size, saltGrams }: RowFigures, limitG?: number) {
  const high = limitG !== undefined && saltGrams !== undefined && saltGrams >= limitG / 2;
  const salt = `${todayCopy[language].salt.toLowerCase()} ${showNumber(language, saltGrams, 1)}${saltGrams === undefined ? '' : ' g'}`;
  const start = [calories + ' kcal', size].filter(Boolean).join(' · ');
  return {
    start, salt, high,
    spoken: spoken(language, `${start} · ${salt}`) + (high ? `, ${foodCopy[language].search.highSalt}` : ''),
  };
}

/** The name on two lines at most, and one line of figures under it. */
export function RowTexts({ name, kind, brand, text }: {
  name: string; kind?: string; brand?: string | null; text: ReturnType<typeof rowText>;
}) {
  return <View style={styles.texts}>
    <Text numberOfLines={2} style={styles.name}>{name}</Text>
    {brand ? <Text numberOfLines={1} style={styles.details}>{brand}</Text> : null}
    <Text style={styles.details}>
      {kind && <><Text style={styles.kind}>{kind}</Text>{' · '}</>}
      {text.start}{' · '}<Text style={text.high && styles.highSalt}>{text.salt}</Text>
    </Text>
  </View>;
}

/** A "+", and a filled tick once it was stored. */
export function AddMark({ added = false }: { added?: boolean }) {
  return <View style={[styles.add, added && styles.chosen]}>
    <MaterialIcons name={added ? 'check' : 'add'} size={24} color={added ? colors.onAction : colors.action} />
  </View>;
}

/** `labelled` says that it is a food, where meals are listed too; `children` go on a line under the text. */
export function FoodRow({ food, first, saltLimitG, labelled = false, added, busy, onOpen, onAdd, children }: PropsWithChildren<{
  food: FoodDetails; first: boolean; saltLimitG?: number; labelled?: boolean; added?: boolean; busy: boolean;
  onOpen(): void; onAdd(): void;
}>) {
  const { language } = useLabelLanguage();
  const copy = foodCopy[language];
  const kind = labelled ? copy.mine.kinds.food : undefined;
  const calories = food.calories == null ? undefined : foodNumber(language, food.calories);
  const text = rowText(language, {
    calories, size: sizeText(language, food.servingSize, food.servingUnit), saltGrams: knownSaltG(food.sodiumMg, food.source),
  }, saltLimitG);
  return <View style={!first && styles.line}>
    <View style={styles.row}>
      <Pressable accessibilityRole="button" style={({ pressed }) => [styles.open, pressed && styles.pressed]} onPress={onOpen}
        disabled={busy} accessibilityValue={{ text: text.spoken }}
        accessibilityLabel={kind ? [foodTitle(food), kind.label, calories ? calories + ' kcal' : copy.mine.unknownEnergy].join(', ')
          : food.description}>
        <RowTexts name={food.description} brand={food.brandName} kind={kind?.label} text={text} />
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onAdd} disabled={busy}
        accessibilityLabel={kind ? kind.add(foodTitle(food)) : copy.search.add(food.description)}
        style={({ pressed }) => (pressed || busy) && styles.pressed}>
        <AddMark added={added} />
      </Pressable>
    </View>
    {children}
  </View>;
}

const styles = StyleSheet.create({
  search: { minHeight: 54, paddingLeft: 16, paddingRight: 6, gap: 8, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 27, backgroundColor: colors.background },
  searchInput: { flex: 1, minWidth: 0, minHeight: 52, color: colors.ink, fontSize: 17 },
  smaller: { fontSize: 15 },
  columns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 },
  column: { flexGrow: 1, flexShrink: 1, maxWidth: '100%' },
  tile: { minHeight: 56, borderRadius: 24, paddingHorizontal: 8, paddingVertical: 10, gap: 8, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  tileText: { flexShrink: 1, fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  pressed: { opacity: 0.65 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexGrow: 1, minHeight: 44, paddingHorizontal: 6, paddingVertical: 6, borderRadius: 22, alignItems: 'center',
    justifyContent: 'center', backgroundColor: colors.surface },
  pillOnSheet: { backgroundColor: colors.control },
  chosen: { backgroundColor: colors.action },
  pillText: { fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' },
  chosenText: { color: colors.onAction },
  servings: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  servingsLabel: { flexShrink: 1, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  stepper: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.control },
  // In a browser a field is as wide as twenty letters unless it is told how wide to be.
  amount: { flexShrink: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 8, borderRadius: 16, borderWidth: 1,
    borderColor: colors.inputBorder, backgroundColor: colors.background, color: colors.ink, fontSize: 20, fontWeight: '600', textAlign: 'center' },
  sheetTitle: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  page: { flex: 1, backgroundColor: colors.background },
  form: { padding: 16, paddingBottom: 24, gap: 14 },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16, gap: 8 },
  line: { borderTopWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 68 },
  open: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  texts: { flex: 1, gap: 1 },
  name: { fontSize: 16, lineHeight: 23 },
  details: { fontSize: 13, lineHeight: 19, color: colors.muted },
  kind: { color: colors.action, fontWeight: '600' },
  highSalt: { color: colors.saltText, fontWeight: '600' },
  add: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
