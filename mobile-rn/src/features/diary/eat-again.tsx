import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, View } from 'react-native';
import { Action, colors, Loading, Message, Text } from '../../components/ui';
import { useSession } from '../account/session';
import { AddMark, rowText, RowTexts } from '../food/log-food-controls';
import { useLabelLanguage } from '../labels/language';
import { createDiaryApi, type RecentEntry } from './api';
import { amountText, showNumber, todayCopy } from './today-copy';

/** The foods of the 30 days up to `until`. A tap logs one again with the amount of the last time. */
export function EatAgain({ until, busy, addedKey, saltLimitG, onAdd }: {
  until: string; busy: boolean; addedKey?: string; saltLimitG?: number; onAdd(entry: RecentEntry): void;
}) {
  const { api } = useSession();
  const { language } = useLabelLanguage();
  const t = todayCopy[language];
  const recent = useQuery({ queryKey: ['recent-foods', until], queryFn: () => createDiaryApi(api).recentEntries(until) });

  return <View>
    <Text accessibilityRole="header" style={styles.title}>{t.again}</Text>
    {recent.isPending && <Loading label={t.loading} />}
    {recent.isError && <View style={styles.failed}>
      <Message error={t.loadFailed} />
      <Action title={t.retry} variant="soft" onPress={() => void recent.refetch()} />
    </View>}
    {recent.data?.length === 0 && <Text style={styles.empty}>{t.againEmpty}</Text>}
    {recent.data?.map((entry, index) => {
      const name = entry.name || t.unnamed;
      const text = rowText(language, {
        calories: showNumber(language, entry.calories), size: amountText(language, entry.amount), saltGrams: entry.saltG,
      }, saltLimitG);
      return <Pressable key={entry.id} accessibilityRole="button" disabled={busy} onPress={() => onAdd(entry)}
        accessibilityLabel={`${t.againEntry(name)}, ${text.spoken}`}
        style={({ pressed }) => [styles.row, index > 0 && styles.line, (pressed || busy) && styles.dimmed]}>
        <RowTexts name={name} text={text} />
        <AddMark added={addedKey === entry.key} />
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  title: { fontSize: 17, lineHeight: 26, fontWeight: '600' },
  failed: { gap: 8 },
  empty: { paddingVertical: 24, textAlign: 'center', color: colors.muted, fontSize: 15, lineHeight: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 68, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderColor: colors.line },
  dimmed: { opacity: 0.65 },
});
