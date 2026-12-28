import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, colors, Loading, Message } from '../../components/ui';
import { useSession } from '../account/session';
import { useLabelLanguage } from '../labels/language';
import { createDiaryApi, type RecentEntry } from './api';
import { amountText, figuresText, spoken, todayCopy } from './today-copy';

/** The foods of the 30 days up to `until`. A tap logs one again with the amount of the last time. */
export function EatAgain({ until, busy, addedKey, onAdd }: {
  until: string; busy: boolean; addedKey?: string; onAdd(entry: RecentEntry): void;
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
      <Action title={t.retry} variant="outline" onPress={() => void recent.refetch()} />
    </View>}
    {recent.data?.length === 0 && <Text style={styles.empty}>{t.againEmpty}</Text>}
    {recent.data?.map((entry) => {
      const name = entry.name || t.unnamed;
      const details = `${figuresText(language, entry.calories, entry.saltG)} · ${amountText(language, entry.amount)}`;
      return <Pressable key={entry.id} accessibilityRole="button" disabled={busy} onPress={() => onAdd(entry)}
        accessibilityLabel={`${t.againEntry(name)}, ${spoken(language, details)}`}
        style={({ pressed }) => [styles.row, (pressed || busy) && styles.dimmed]}>
        <View style={styles.texts}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.details}>{details}</Text>
        </View>
        <MaterialIcons name={addedKey === entry.key ? 'check' : 'add'} size={24} color={colors.action} />
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: '600', color: colors.ink, marginBottom: 6 },
  failed: { gap: 8 },
  empty: { paddingVertical: 24, textAlign: 'center', color: colors.muted, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  texts: { flex: 1, gap: 3 },
  name: { fontSize: 16, fontWeight: '500', color: colors.ink },
  details: { fontSize: 14, color: colors.muted },
  dimmed: { opacity: 0.65 },
});
