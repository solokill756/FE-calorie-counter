import { StyleSheet, View } from 'react-native';
import { colors, Text } from '../../components/ui';
import { labelCopy, listed } from '../labels/copy';
import type { LabelLanguage } from '../labels/language';
import { itemName } from './copy';
import type { SuggestedItem } from './types';

/** One food of the meal, with the Japanese name to look for on the shelf. */
export function SuggestionItemRow({ item, language }: { item: SuggestedItem; language: LabelLanguage }) {
  const isJapanese = language === 'ja' || item.name === item.nameJa;
  const name = itemName(language, item);
  const mark = labelCopy[language].kind.scanned;
  return <View>
    <View style={styles.row}>
      <Text accessibilityLanguage={isJapanese ? 'ja' : undefined}
        accessibilityLabel={item.scanned ? listed(language, [name, mark]) : undefined} style={styles.name}>{name}</Text>
      <Text style={styles.small}>{item.portion}</Text>
    </View>
    {!isJapanese && <Text accessibilityLanguage="ja" style={styles.small}>{item.nameJa}</Text>}
    {/* Heard with the name. */}
    {item.scanned && <Text accessibilityElementsHidden importantForAccessibility="no" style={styles.mark}>{mark}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  name: { flexShrink: 1, fontSize: 17, lineHeight: 25, fontWeight: '600' },
  small: { flexShrink: 1, color: colors.adviceNote, fontSize: 13, lineHeight: 19 },
  mark: { color: colors.adviceNote, fontSize: 14, lineHeight: 20 },
});
