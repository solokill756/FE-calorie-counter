import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Action, colors, Field, Text } from '../../components/ui';
import { useLabelLanguage } from '../labels/language';
import { nutrientNames } from '../nutrition/nutrient-names';
import { foodCopy } from './food-copy';
import { LogFoodSheet } from './log-food-controls';
import {
  foodFilterNutrients, parseNutrientFilterDraft, toNutrientFilterDraft,
  type FoodFilterNutrient, type FoodNutrientFilters,
} from './nutrient-filters';

export function NutrientFilterSheet({ filters, onApply, onClose }: {
  filters?: FoodNutrientFilters;
  onApply(filters: FoodNutrientFilters): void;
  onClose(): void;
}) {
  const { language } = useLabelLanguage();
  const t = foodCopy[language].filters;
  const names = nutrientNames[language];
  const [selected, setSelected] = useState<FoodFilterNutrient>(foodFilterNutrients[0]);
  const [draft, setDraft] = useState(() => toNutrientFilterDraft(language, filters));
  const parsed = parseNutrientFilterDraft(language, draft);

  function updateBound(key: FoodFilterNutrient, bound: 'min' | 'max', value: string) {
    setDraft((previous) => ({ ...previous, [key]: { ...previous[key], [bound]: value } }));
  }

  return <LogFoodSheet title={t.title} open close={onClose}>
    <Text style={styles.hint}>{t.hint}</Text>
    <View style={styles.nutrients}>
      {foodFilterNutrients.map((nutrient) => {
        const active = nutrient === selected;
        const hasBounds = Boolean(draft[nutrient]?.min?.trim() || draft[nutrient]?.max?.trim());
        return <Pressable key={nutrient} accessibilityRole="button" accessibilityState={{ selected: active }}
          accessibilityLabel={names[nutrient]} style={[styles.option, active && styles.selected]}
          onPress={() => setSelected(nutrient)}>
          <Text style={active ? styles.selectedText : styles.optionText}>{names[nutrient]}{hasBounds ? ' ✓' : ''}</Text>
        </Pressable>;
      })}
    </View>
    <Field label={t.min(names[selected], 'g')} keyboardType="decimal-pad"
      value={draft[selected]?.min ?? ''} onChangeText={(value) => updateBound(selected, 'min', value)} />
    <Field label={t.max(names[selected], 'g')} keyboardType="decimal-pad"
      value={draft[selected]?.max ?? ''} onChangeText={(value) => updateBound(selected, 'max', value)} />
    {parsed.error && <Text accessibilityLiveRegion="polite" style={styles.error}>{parsed.error}</Text>}
    <Action title={t.apply} disabled={!parsed.filters} onPress={() => { if (parsed.filters) onApply(parsed.filters); }} />
    <Action title={t.clear} variant="text" onPress={() => onApply({})} />
  </LogFoodSheet>;
}

const styles = StyleSheet.create({
  hint: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  nutrients: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 22,
    backgroundColor: colors.control },
  selected: { backgroundColor: colors.action },
  optionText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  selectedText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.onAction },
  error: { color: colors.error, fontSize: 15, lineHeight: 21 },
});
