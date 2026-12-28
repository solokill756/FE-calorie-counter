import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Action, Body, Card, colors, Field, Loading, Message, Screen, SectionTitle, Sheet, Text } from '../components/ui';
import { useSession } from '../features/account/session';
import { known, refreshDiaryViews } from '../features/diary/api';
import { confirmSave, refreshAfterSave } from '../features/diary/confirm-save';
import { failureText, keyDay, showNumber, todayCopy } from '../features/diary/today-copy';
import { useLabelLanguage } from '../features/labels/language';
import { BigRing } from '../features/nutrition/big-ring';
import { hasCondition } from '../features/nutrition/own-levels';
import { createWaterApi, waterArrived, type WaterLog } from '../features/water/api';
import { useAddWater, type Glass, type WaterOutcome } from '../features/water/use-add-water';
import { waterCopy } from '../features/water/water-copy';
import { nextDate, parseLocalDate } from '../lib/local-date';
import { useTodayKey } from '../lib/use-today';

type Change = Glass & { action: 'add' | 'set' };

const QUICK_ML = [250, 500, 1000];

export default function Water() {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const service = createWaterApi(api);
  const t = waterCopy[language];
  const words = todayCopy[language];
  const ml = (value: number) => showNumber(language, value);
  const { date: asked } = useLocalSearchParams<{ date?: string }>();
  const today = useTodayKey();
  const date = asked && parseLocalDate(asked) ? asked : today;
  const mealWater = useQuery({ queryKey: ['water', date], queryFn: () => service.day(date) });
  const history = useQuery({ queryKey: ['water', 'history', today], queryFn: () => service.history(nextDate(today, -13), today) });
  // The day on screen when the form was opened, also when midnight passes before it is saved.
  const [entryDay, setEntryDay] = useState(date);
  const [amount, setAmount] = useState('');
  const [showEntry, setShowEntry] = useState(false);
  const value = Number(amount);
  const valid = amount.trim().length > 0 && Number.isInteger(value) && value >= 0;
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const addWater = useAddWater();
  const { fontScale } = useWindowDimensions();
  const save = useMutation({
    mutationFn: async ({ action, ...glass }: Change): Promise<WaterOutcome> => {
      if (action === 'add') return addWater.add(glass);
      await confirmSave({
        api, day: glass.day,
        save: () => service.set(glass.amountMl, glass.day),
        arrived: (diary) => waterArrived(diary, glass.before, glass.amountMl),
      });
      return 'added';
    },
    onSuccess: (outcome) => {
      // Nothing was added, which is said where the button was.
      if (outcome === 'there') return;
      setAmount('');
      setShowEntry(false);
    },
    onSettled: async (_data, error, { day }) => {
      saving.current = false;
      await refreshAfterSave(error, Promise.all([
        client.invalidateQueries({ queryKey: ['water'] }), refreshDiaryViews(client, day),
      ]));
    },
  });
  const counted = save.variables?.action === 'add'
    && addWater.counted(save.error, save.variables, save.variables.day === date ? mealWater.data?.amountMl : undefined);
  const dayName = (key: string) => (parseLocalDate(key) && key !== today ? keyDay(language, key) : undefined);
  const formDay = dayName(entryDay);
  const savedDay = save.variables && save.variables.day !== date ? keyDay(language, save.variables.day) + ': ' : '';
  const outcome = counted || save.data === 'there'
    ? <View accessibilityLiveRegion="polite"><Body>{words.waterCounted}</Body></View>
    : <Message error={save.error && (showEntry ? '' : savedDay) + failureText(language, save.error)} />;
  const entries = [...(history.data ?? [])].sort((left, right) => right.date.localeCompare(left.date));

  function submit(action: 'add' | 'set', volume: number, day: string) {
    if (saving.current) return;
    saving.current = true;
    if (counted) addWater.forget();
    save.mutate({ action, day, amountMl: volume, before: client.getQueryData<WaterLog>(['water', day])?.amountMl });
  }

  function openEntry() {
    if (counted) addWater.forget();
    save.reset();
    setAmount('');
    setEntryDay(date);
    setShowEntry(true);
  }

  const total = mealWater.data && ml(mealWater.data.amountMl);
  // For these people a doctor sets how much to drink.
  const target = hasCondition(profile) ? undefined : known(mealWater.data?.targetMl) || undefined;
  const ofTarget = target ? t.of(ml(target)) : 'ml';

  return (
    <Screen>
      <Stack.Screen options={{ title: t.title }} />
      <Text accessibilityRole="header" style={styles.today}>{dayName(date) ?? words.tabs.today}</Text>
      {mealWater.isPending && <Loading />}
      <Message error={mealWater.error && words.loadFailed} retry={() => void mealWater.refetch()} />
      {total !== undefined && <BigRing size={250} color={colors.water} value={mealWater.data?.amountMl} max={target}
        figure={total} words={[ofTarget]} spoken={`${total} ${ofTarget}`} />}
      <View style={styles.quick}>
        {QUICK_ML.map((volume) => <Pressable key={volume} accessibilityRole="button" disabled={save.isPending}
          onPress={() => submit('add', volume, date)}
          style={({ pressed }) => [styles.add, { flexBasis: 88 * fontScale }, (pressed || save.isPending) && styles.dimmed]}>
          <Text style={styles.addText}>{`+${ml(volume)} ml`}</Text>
        </Pressable>)}
      </View>
      {!showEntry && outcome}
      <Action title={t.custom} variant="text" disabled={save.isPending} onPress={openEntry} />
      <Card>
        <SectionTitle>{t.history}</SectionTitle>
        {history.isPending && <Loading />}
        <Message error={history.error && words.loadFailed} retry={() => void history.refetch()} />
        {history.isSuccess && !entries.length && <Body>{t.noHistory}</Body>}
        {entries.length > 0 && <View>
          {entries.map((item) => <View key={item.date} accessible style={styles.row}>
            <Text style={styles.day}>{keyDay(language, item.date)}</Text>
            <Text style={styles.amount}>{ml(item.amountMl)} ml</Text>
          </View>)}
        </View>}
      </Card>
      {showEntry && <Sheet onClose={() => setShowEntry(false)} closeLabel={words.close} closable={!save.isPending}>
        <SectionTitle>{t.add + (formDay ? ' · ' + formDay : '')}</SectionTitle>
        <Field label={t.field} value={amount} onChangeText={setAmount} keyboardType="number-pad" hint={words.waterRange} />
        <Action title={t.addAmount} disabled={!valid || value < 50 || value > 3000 || save.isPending}
          onPress={() => submit('add', value, entryDay)} />
        <Action title={t.setTotal} variant="soft" disabled={!valid || save.isPending}
          onPress={() => submit('set', value, entryDay)} />
        {outcome}
      </Sheet>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  today: { fontSize: 16, lineHeight: 23, fontWeight: '600', textAlign: 'center' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 8 },
  add: { flexGrow: 1, flexShrink: 1, maxWidth: '100%', minHeight: 52, paddingHorizontal: 6, paddingVertical: 8, borderRadius: 26,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.waterButton },
  addText: { color: colors.onWaterButton, fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  dimmed: { opacity: 0.65 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12,
    minHeight: 44, paddingVertical: 4 },
  day: { fontSize: 15, lineHeight: 22 },
  amount: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
});
