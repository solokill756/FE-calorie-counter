import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, type MaterialIconName } from '../../components/ui';
import { foodTitle, type FoodDetails } from './api';
import { formatDisplayNumber } from '../../lib/format-display-number';

export const foodBlue = '#1E88E5';

export function FoodSearchField({ value, change, placeholder = 'Search foods', submit }: {
  value: string; change(value: string): void; placeholder?: string; submit?(): void;
}) {
  return <View style={styles.search}>
    <MaterialIcons name="search" size={23} color="#757575" />
    <TextInput accessibilityLabel={placeholder} placeholder={placeholder} placeholderTextColor={colors.muted}
      value={value} onChangeText={change} onSubmitEditing={submit} returnKeyType="search"
      autoCorrect={false} style={styles.searchInput} />
    {Boolean(value) && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}
      style={styles.clear} onPress={() => change('')}>
      <MaterialIcons name="close" size={20} color={colors.muted} />
    </Pressable>}
  </View>;
}

export function FoodTile({ title, icon, onPress, disabled = false }: {
  title: string; icon: MaterialIconName; onPress(): void; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.tile, (pressed || disabled) && styles.pressed]}>
    <MaterialIcons name={icon} size={28} color={foodBlue} />
    <Text style={styles.tileText}>{title}</Text>
  </Pressable>;
}

export function LogFoodSheet({ title, open, close, closeLabel = 'Dismiss dialog', children }: PropsWithChildren<{
  title: string; open: boolean; close(): void; closeLabel?: string;
}>) {
  return <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
    <KeyboardAvoidingView accessibilityViewIsModal style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} style={StyleSheet.absoluteFill}
        onPress={close} />
      <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>
          <View style={styles.grabber} />
          <Text accessibilityRole="header" style={styles.sheetTitle}>{title}</Text>
          {children}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}

/** `kind` tells foods from meals where both are listed; `children` go on a line under the text. */
export function FoodRow({ food, kind, added = false, busy, onOpen, onAdd, children }: PropsWithChildren<{
  food: FoodDetails; kind?: string; added?: boolean; busy: boolean; onOpen(): void; onAdd(): void;
}>) {
  const serving = [food.servingSize ? formatDisplayNumber(food.servingSize) : '', food.servingUnit].filter(Boolean).join(' ');
  const calories = food.calories == null ? undefined : formatDisplayNumber(food.calories) + ' kcal';
  const nutrients = [
    ['C', food.totalCarbohydratesG], ['P', food.proteinG], ['F', food.totalFatG],
  ];
  const macros = nutrients.some(([, value]) => value != null)
    ? nutrients.map(([label, value]) => label + ': ' + (value == null ? '—' : (Number(value) || 0).toFixed(1) + 'g')).join(' • ')
    : '';
  return <View style={styles.block}>
    <View style={styles.row}>
      <Pressable accessibilityRole="button" style={styles.details} onPress={onOpen} disabled={busy}
        accessibilityLabel={kind ? [foodTitle(food), kind, calories ?? 'calories unknown'].join(', ') : food.description}>
        <Text style={styles.foodName}>{food.description}</Text>
        {kind && <Text style={styles.kind}>{kind}</Text>}
        {food.brandName ? <Text numberOfLines={1} style={styles.brand}>{food.brandName}</Text> : null}
        <Text style={styles.serving}>{[serving, calories ?? '—'].filter(Boolean).join('  ')}</Text>
        {Boolean(macros) && <Text style={styles.macros}>{macros}</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onAdd}
        accessibilityLabel={kind ? `Add ${kind.toLowerCase()}: ${foodTitle(food)}` : 'Add ' + food.description}
        disabled={busy} hitSlop={5} style={[styles.add, added && styles.added, busy && styles.pressed]}>
        <MaterialIcons name={added ? 'check' : 'add'} size={22} color={colors.surface} />
      </Pressable>
    </View>
    {children}
  </View>;
}

const styles = StyleSheet.create({
  search: { minHeight: 48, paddingLeft: 14, paddingRight: 8, gap: 10, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#BBDEFB', borderRadius: 12, backgroundColor: '#F5F5F5' },
  searchInput: { flex: 1, minHeight: 48, color: colors.ink, fontSize: 16 },
  clear: { minWidth: 42, height: 44, alignItems: 'center', justifyContent: 'center' },
  tile: { flex: 1, minHeight: 84, borderRadius: 12, padding: 8, gap: 5, alignItems: 'center',
    justifyContent: 'center', backgroundColor: '#E3F2FD' },
  tileText: { color: foodBlue, fontSize: 14, fontWeight: '500', textAlign: 'center' },
  pressed: { opacity: 0.68 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000066' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: 16, borderTopRightRadius: 16, backgroundColor: colors.surface },
  sheetContent: { padding: 20, gap: 12 },
  grabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#D4D4D4', alignSelf: 'center', marginBottom: 6 },
  sheetTitle: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  block: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#DDDDDD' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  details: { flex: 1, paddingVertical: 12, gap: 3 },
  foodName: { fontSize: 16, fontWeight: '500', color: colors.ink },
  kind: { fontSize: 12, fontWeight: '600', color: colors.tertiary },
  brand: { fontSize: 13, color: '#616161' },
  serving: { fontSize: 14, color: '#545454' },
  macros: { fontSize: 12, color: '#696969' },
  add: { width: 36, height: 36, borderRadius: 18, backgroundColor: foodBlue, alignItems: 'center', justifyContent: 'center' },
  added: { backgroundColor: '#2E7D32' },
});
