import { useMutation, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, Message } from '../../components/ui';
import { nextDate, parseLocalDate } from '../../lib/local-date';
import { useSession } from '../account/session';
import type { LabelLanguage } from '../labels/language';
import { createDiaryApi, entriesForMeal, meals, refreshDiaryViews, type Diary, type Meal } from './api';
import { confirmSave, refreshAfterSave } from './confirm-save';
import { requestKey, sentRequests } from './request-ids';
import { todayCopy } from './today-copy';

/** The most entries the server copies at once. */
const COPY_LIMIT = 50;
/** Not its entries: when one was deleted before a retry, that is still the same copy. */
const WHOLE_MEAL = 'whole meal';

type Copy = { day: string; meal: Meal; ids: number[] };

/**
 * Copies entries into an empty meal of `date`, whose entries are in `diary`.
 * Kept by the screen, because the row is not there while another day loads.
 */
export function useCopyMeal(date: string, diary?: Diary) {
  const { api, profile } = useSession();
  const client = useQueryClient();
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const copying = useRef(false);
  // With food in the meal, an earlier copy arrived or is not wanted any more: the next one is a new request.
  useEffect(() => {
    if (!diary) return;
    for (const meal of meals) {
      if (entriesForMeal(diary, meal).length) sentRequests.delete(requestKey(profile?.id, date, meal, WHOLE_MEAL));
    }
  }, [date, diary, profile?.id]);
  const copy = useMutation({
    mutationFn: async ({ day, meal, ids }: Copy) => {
      const key = requestKey(profile?.id, day, meal, WHOLE_MEAL);
      const request = sentRequests.get(key) ?? { id: randomUUID() };
      sentRequests.set(key, request);
      await confirmSave({
        api, day,
        save: () => createDiaryApi(api).copyEntries({ ids, date: day, meal, requestId: request.id }),
        arrived: (after) => {
          const found = entriesForMeal(after, meal).length;
          return found >= ids.length || (found === 0 ? false : undefined);
        },
      });
      sentRequests.delete(key);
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
  if (from.diary && !ids.length && failure) return <Message error={t.copyNothing} />;
  if (!ids.length || ids.length > COPY_LIMIT) return failure ? <Message error={failure} /> : null;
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
