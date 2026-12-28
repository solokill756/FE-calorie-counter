import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, Message } from '../../components/ui';
import { nextDate, parseLocalDate } from '../../lib/local-date';
import { useSession } from '../account/session';
import type { LabelLanguage } from '../labels/language';
import { createDiaryApi, entriesForMeal, refreshDiaryViews, type Diary, type Meal } from './api';
import { confirmSave, refreshAfterSave } from './confirm-save';
import { useRequestIds } from './request-ids';
import { todayCopy } from './today-copy';

/** The most entries the server copies at once. */
const COPY_LIMIT = 50;

type Copy = { day: string; meal: Meal; ids: number[] };

/** Copies entries into an empty meal. Kept by the screen, because the row is not there while another day loads. */
export function useCopyMeal() {
  const { api } = useSession();
  const client = useQueryClient();
  const requests = useRequestIds();
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const copying = useRef(false);
  const copy = useMutation({
    mutationFn: async ({ day, meal, ids }: Copy) => {
      const change = JSON.stringify([day, meal, ids]);
      await confirmSave({
        api, day,
        save: () => createDiaryApi(api).copyEntries({ ids, date: day, meal, requestId: requests.idFor(change) }),
        arrived: (diary) => {
          const found = entriesForMeal(diary, meal).length;
          return found >= ids.length || (found === 0 ? false : undefined);
        },
      });
      requests.saved(change);
    },
    onSettled: async (_data, error, { day }) => {
      copying.current = false;
      await refreshAfterSave(error, Promise.all([
        refreshDiaryViews(client, day),
        // An entry deleted elsewhere would be refused every time.
        client.invalidateQueries({ queryKey: ['diary', nextDate(day, -1)] }),
      ]));
    },
  });
  return {
    ...copy,
    start(change: Copy) {
      if (copying.current) return;
      copying.current = true;
      copy.mutate(change);
    },
  };
}

export function CopyMealRow({ meal, from, isToday, language, copying, failure, onCopy }: {
  meal: Meal; from: { date: string; diary?: Diary }; isToday: boolean; language: LabelLanguage;
  copying: boolean; failure?: string; onCopy(ids: number[]): void;
}) {
  const t = todayCopy[language];
  const ids = from.diary ? entriesForMeal(from.diary, meal).map((entry) => entry.id) : [];
  if (!ids.length || ids.length > COPY_LIMIT) return null;
  const title = isToday ? t.copyYesterday : t.copyFrom(t.day(parseLocalDate(from.date)!));
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.meals[meal]}: ${title}`} disabled={copying}
      onPress={() => onCopy(ids)} style={({ pressed }) => [styles.row, (pressed || copying) && styles.dimmed]}>
      <Text style={styles.text}>{title}</Text>
    </Pressable>
    <Message error={failure} />
  </View>;
}

const styles = StyleSheet.create({
  row: { minHeight: 44, justifyContent: 'center' },
  text: { color: colors.action, fontSize: 15, fontWeight: '600' },
  dimmed: { opacity: 0.65 },
});
