import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, colors, Message } from '../../components/ui';
import { useSession } from '../account/session';
import { useLabelLanguage } from '../labels/language';
import { createWaterApi } from '../water/api';
import { known, refreshDiaryViews, type Diary } from './api';
import { showNumber, todayCopy } from './today-copy';

const GLASS_ML = 200;

export function WaterRow({ date, water }: { date: string; water: Diary['waterLog'] }) {
  const { api } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const add = useMutation({
    mutationFn: (day: string) => createWaterApi(api).add(GLASS_ML, day),
    onSuccess: (_, day) => Promise.all([client.invalidateQueries({ queryKey: ['water'] }), refreshDiaryViews(client, day)]),
    onSettled: () => { saving.current = false; },
  });
  const target = known(water?.targetMl);
  const amount = showNumber(language, known(water?.amountMl)) + (target ? ' / ' + showNumber(language, target) : '') + ' ml';

  return (
    <Card>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t.water}, ${amount}`} accessibilityHint={t.waterHistory}
          onPress={() => router.push({ pathname: '/water', params: { date } })}
          style={({ pressed }) => [styles.amount, pressed && styles.dimmed]}>
          <Text style={styles.title}>{t.water}</Text>
          <Text style={styles.value}>{amount}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t.addWater(GLASS_ML)} disabled={add.isPending}
          onPress={() => {
            if (saving.current) return;
            saving.current = true;
            add.mutate(date);
          }}
          style={({ pressed }) => [styles.add, (pressed || add.isPending) && styles.dimmed]}>
          <Text style={styles.addText}>{`+${GLASS_ML} ml`}</Text>
        </Pressable>
      </View>
      <Message error={add.isError && add.variables === date && t.saveFailed} />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  amount: { flex: 1, minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  value: { color: colors.ink, fontSize: 16, fontVariant: ['tabular-nums'] },
  add: { minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: colors.line },
  addText: { color: colors.action, fontSize: 15, fontWeight: '600' },
  dimmed: { opacity: 0.65 },
});
