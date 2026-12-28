import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Body, Card, colors, Field, Loading, Message, Screen, SectionTitle, Text } from '../components/ui';
import { useSession } from '../features/account/session';
import { refreshDiaryViews } from '../features/diary/api';
import { confirmSave, refreshAfterSave } from '../features/diary/confirm-save';
import { failureText, keyDay, showNumber, todayCopy } from '../features/diary/today-copy';
import { useLabelLanguage } from '../features/labels/language';
import { hasCondition } from '../features/nutrition/own-levels';
import { createWaterApi, waterArrived, type WaterLog } from '../features/water/api';
import { isCounted, useAddWater, type Glass, type WaterOutcome } from '../features/water/use-add-water';
import { waterCopy } from '../features/water/water-copy';
import { nextDate, parseLocalDate } from '../lib/local-date';
import { useTodayKey } from '../lib/use-today';

type Change = Glass & { action: 'add' | 'set' };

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
  const [custom, setCustom] = useState(false);
  const value = Number(amount);
  const valid = amount.trim().length > 0 && Number.isInteger(value) && value >= 0;
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const addWater = useAddWater();
  const save = useMutation({
    mutationFn: async ({ action, ...glass }: Change): Promise<WaterOutcome> => {
      if (action === 'add') return addWater.add(glass);
      await confirmSave({
        api, day: entryDay,
        save: () => service.set(glass.amountMl, entryDay),
        arrived: (diary) => waterArrived(diary, glass.before, glass.amountMl),
      });
      return 'added';
    },
    onSuccess: (outcome) => {
      // Nothing was added, which the open form says.
      if (outcome === 'there') return;
      setAmount('');
      setShowEntry(false);
    },
    onSettled: async (_data, error) => {
      saving.current = false;
      await refreshAfterSave(error, Promise.all([
        client.invalidateQueries({ queryKey: ['water'] }), refreshDiaryViews(client, entryDay),
      ]));
    },
  });
  const counted = save.variables?.action === 'add'
    && isCounted(save.error, save.variables, entryDay === date ? mealWater.data?.amountMl : undefined);
  const dayName = (key: string) => (parseLocalDate(key) && key !== today ? keyDay(language, key) : undefined);
  const formDay = dayName(entryDay);
  const entries = [...(history.data ?? [])].sort((left, right) => right.date.localeCompare(left.date));

  function submit(action: 'add' | 'set', volume: number) {
    if (saving.current) return;
    saving.current = true;
    if (counted) addWater.forget();
    save.mutate({ action, day: entryDay, amountMl: volume, before: client.getQueryData<WaterLog>(['water', entryDay])?.amountMl });
  }

  function openEntry() {
    if (counted) addWater.forget();
    save.reset();
    setAmount('');
    setCustom(false);
    setEntryDay(date);
    setShowEntry(true);
  }

  return (
    <View style={styles.page}>
      <Stack.Screen options={{ title: t.title }} />
      <Screen>
        <Message error={mealWater.error && words.loadFailed} retry={() => void mealWater.refetch()} />
        <Card>
          <SectionTitle icon="water-drop">{dayName(date) ?? words.tabs.today}</SectionTitle>
          {mealWater.data && <Text style={styles.total}>{ml(mealWater.data.amountMl)} <Text style={styles.totalLabel}>
            {hasCondition(profile) ? 'ml' : `/ ${ml(mealWater.data.targetMl)} ml`}</Text></Text>}
        </Card>
        <SectionTitle>{t.history}</SectionTitle>
        {history.isPending && <Loading />}
        <Message error={history.error && words.loadFailed} retry={() => void history.refetch()} />
        {history.isSuccess && !entries.length && <Card><Body>{t.noHistory}</Body></Card>}
        {entries.map((item) => <Card key={item.date}>
          <View style={styles.row}>
            <MaterialIcons name="water-drop" size={26} color={colors.water} />
            <Text style={styles.day}>{keyDay(language, item.date)}</Text>
            <Text style={styles.amount}>{ml(item.amountMl)} ml</Text>
          </View>
        </Card>)}
      </Screen>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.footer}>
        <Pressable accessibilityRole="button" onPress={openEntry} disabled={save.isPending}
          style={({ pressed }) => [styles.log, (pressed || save.isPending) && styles.pressed]}>
          <MaterialIcons name="water-drop" color={colors.onWaterButton} size={21} />
          <Text style={styles.logText}>{t.log}</Text>
        </Pressable>
      </SafeAreaView>
      <Modal visible={showEntry} transparent animationType="slide"
        onRequestClose={() => { if (!save.isPending) setShowEntry(false); }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modal}>
          <Pressable accessibilityRole="button" accessibilityLabel={words.close} style={StyleSheet.absoluteFill}
            disabled={save.isPending} onPress={() => setShowEntry(false)} />
          <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
            <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
              <View style={styles.grabber} />
              <SectionTitle>{t.add + (formDay ? ' · ' + formDay : '')}</SectionTitle>
              {[250, 500, 1000].map((volume) => <Action key={volume} title={`+${ml(volume)} ml`} variant="soft"
                disabled={save.isPending} onPress={() => submit('add', volume)} />)}
              {!custom && <Action title={t.custom} variant="text" onPress={() => setCustom(true)} />}
              {custom && <>
                <Field label={t.field} value={amount} onChangeText={setAmount} keyboardType="number-pad" />
                <Body>{words.waterRange}</Body>
                <Action title={t.addAmount} disabled={!valid || value < 50 || value > 3000 || save.isPending}
                  onPress={() => submit('add', value)} />
                <Action title={t.setTotal} variant="soft" disabled={!valid || save.isPending}
                  onPress={() => submit('set', value)} />
              </>}
              {counted || save.data === 'there'
                ? <View accessibilityLiveRegion="polite"><Body>{words.waterCounted}</Body></View>
                : <Message error={save.error && failureText(language, save.error)} />}
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  total: { color: colors.water, fontSize: 29, fontWeight: '700' },
  totalLabel: { color: colors.muted, fontSize: 15, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  day: { flex: 1, color: colors.ink, fontSize: 16, fontWeight: '600' },
  amount: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  footer: { alignItems: 'flex-end', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  log: { minHeight: 52, paddingHorizontal: 18, borderRadius: 26, backgroundColor: colors.waterButton,
    flexDirection: 'row', alignItems: 'center', gap: 8 },
  logText: { color: colors.onWaterButton, fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.75 },
  modal: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.backdrop },
  sheet: { maxHeight: '90%', borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: colors.surface },
  sheetContent: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, gap: 10 },
  grabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.inputBorder, alignSelf: 'center', marginBottom: 8 },
});
