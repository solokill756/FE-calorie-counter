import { useMutation, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, Message, Text } from '../../components/ui';
import { nextDate, parseLocalDate } from '../../lib/local-date';
import { useSession } from '../account/session';
import { agreeOnce } from '../food/warning-dialog';
import { type LabelLanguage, useLabelLanguage } from '../labels/language';
import {
  createDiaryApi, entriesForMeal, meals, nutrientsOf, refreshDiaryViews, type Diary, type LoggedFood, type Meal,
} from './api';
import { confirmSave, mayTakeNewId, readDay, refreshAfterSave } from './confirm-save';
import { requestKey, sentRequests } from './request-ids';
import { todayCopy } from './today-copy';

/** The most entries the server copies at once. */
const COPY_LIMIT = 50;
/** Not its entries: when one was deleted before a retry, that is still the same copy. */
const WHOLE_MEAL = 'whole meal';

type Copy = { day: string; meal: Meal; entries: LoggedFood[] };

/**
 * Copies entries into an empty meal of `date`, whose entries are in `diary`.
 * Kept by the screen, because the row is not there while another day loads.
 */
export function useCopyMeal(date: string, diary?: Diary) {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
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
    mutationFn: async ({ day, meal, entries }: Copy) => {
      const ids = entries.map(({ id }) => id);
      const key = requestKey(profile?.id, day, meal, WHOLE_MEAL);
      const earlier = sentRequests.get(key);
      let request = earlier ?? { id: randomUUID() };
      const shown = client.getQueryData<Diary>(['diary', day]);
      if (!(await agreeOnce(request, language, shown, nutrientsOf(entries), profile))) return;
      async function send(repeat: boolean) {
        sentRequests.set(key, request);
        let answer: { ids: number[] } | undefined;
        await confirmSave({
          api, day,
          save: async () => { answer = await createDiaryApi(api).copyEntries({ ids, date: day, meal, requestId: request.id }); },
          arrived: (after) => {
            const found = entriesForMeal(after, meal).length;
            return found >= ids.length || (found === 0 ? false : undefined);
          },
        }).catch((error: unknown) => {
          if (mayTakeNewId(error, repeat)) sentRequests.delete(key);
          throw error;
        });
        return answer?.ids;
      }
      const copied = await send(Boolean(earlier));
      // The answer to a repeat is the one of the first time. With nothing of it left in the meal, this is another copy.
      if (earlier && copied && !entriesForMeal(await readDay(api, day), meal).some(({ id }) => copied.includes(id))) {
        request = { id: randomUUID(), agreed: request.agreed };
        await send(false);
      }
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
  copying: boolean; failure?: string; onCopy(entries: LoggedFood[]): void;
}) {
  const t = todayCopy[language];
  const entries = from.diary ? entriesForMeal(from.diary, meal) : [];
  if (from.diary && !entries.length && failure) return <Message error={t.copyNothing} />;
  if (!entries.length || entries.length > COPY_LIMIT) return failure ? <Message error={failure} /> : null;
  const title = isToday ? t.copyYesterday : t.copyFrom(t.day(parseLocalDate(from.date)!));
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.meals[meal]}: ${title}`} disabled={copying}
      onPress={() => onCopy(entries)} style={({ pressed }) => [styles.row, (pressed || copying) && styles.dimmed]}>
      <Text style={styles.text}>{title}</Text>
    </Pressable>
    <Message error={failure} />
  </View>;
}

const styles = StyleSheet.create({
  // Up to the name of the meal: the text stands close below it, and the finger has its 44 points.
  row: { minHeight: 44, justifyContent: 'center', marginTop: -8 },
  text: { color: colors.action, fontSize: 14, lineHeight: 20 },
  dimmed: { opacity: 0.65 },
});
