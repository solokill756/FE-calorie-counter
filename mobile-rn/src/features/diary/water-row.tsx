import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Body, colors, Message, Text } from '../../components/ui';
import { useSession } from '../account/session';
import type { LabelLanguage } from '../labels/language';
import { hasCondition } from '../nutrition/own-levels';
import { known, type Diary } from './api';
import { showNumber, spoken, todayCopy } from './today-copy';

export const GLASS_ML = 200;

/** Lies on a card. The saving is kept by the screen, because this row is not there while another day loads. */
export function WaterRow({ date, water, language, saving, failure, counted, onAdd }: {
  date: string; water: Diary['waterLog']; language: LabelLanguage; saving: boolean; failure?: string;
  /** An earlier try without an answer had arrived, so it was not added twice. */
  counted: boolean; onAdd(): void;
}) {
  const t = todayCopy[language];
  const { profile } = useSession();
  const target = hasCondition(profile) ? undefined : known(water?.targetMl);
  const amount = showNumber(language, known(water?.amountMl)) + (target ? ' / ' + showNumber(language, target) : '') + ' ml';

  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={spoken(language, `${t.water}, ${amount}`)}
          accessibilityHint={t.waterHistory} onPress={() => router.push({ pathname: '/water', params: { date } })}
          style={({ pressed }) => [styles.amount, pressed && styles.dimmed]}>
          <Text style={styles.title}>{t.water}</Text>
          <Text style={styles.value}>{amount}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t.addWater(GLASS_ML)} disabled={saving} onPress={onAdd}
          style={({ pressed }) => [styles.add, (pressed || saving) && styles.dimmed]}>
          <Text style={styles.addText}>{`+${GLASS_ML} ml`}</Text>
        </Pressable>
      </View>
      <Message error={failure} />
      {counted && <View accessibilityLiveRegion="polite"><Body>{t.waterCounted}</Body></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  amount: { flex: 1, minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center',
    columnGap: 8 },
  title: { fontSize: 17, lineHeight: 25, fontWeight: '600' },
  value: { color: colors.muted, fontSize: 14, lineHeight: 25 },
  add: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'flex-end' },
  addText: { color: colors.onWaterButton, fontSize: 15, lineHeight: 22, fontWeight: '600' },
  dimmed: { opacity: 0.65 },
});
