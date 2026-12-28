import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Action, Field, Message, SectionTitle, switchColors, Text } from '../../components/ui';
import { useLabelLanguage } from '../labels/language';
import { useReminder } from '../notifications/reminder-settings';
import { CloseForm, EditButton, Hint, Note, SaveNotes, SaveRow } from './parts';
import { profileCopy } from './profile-copy';
import { type ReportPending, useReportPending } from './unsaved';
import { useTyping } from './use-typing';

const mutationKey = ['reminder-save'];
const part = (text: string, max: number) => (/^\d{1,2}$/.test(text.trim()) && Number(text) <= max ? Number(text) : NaN);

/** Lies on the card of the switches. */
export function ReminderSection({ report }: { report: ReportPending }) {
  const { language } = useLabelLanguage();
  const copy = profileCopy[language].reminder;
  const { rows } = profileCopy[language];
  const client = useQueryClient();
  const { settings, ready, blocked, save, openSettings } = useReminder();
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState<{ hour?: string; minute?: string }>({});
  const change = useMutation({ mutationKey, mutationFn: save, onSuccess: () => setEdits({}) });
  const settingsPage = useMutation({ mutationFn: openSettings });
  const { typing, watch, stopTyping } = useTyping<'hour' | 'minute'>();
  const busy = useIsMutating({ mutationKey }) > 0;

  const hourText = edits.hour ?? String(settings.hour);
  const minuteText = edits.minute ?? String(settings.minute).padStart(2, '0');
  const hour = part(hourText, 23);
  const minute = part(minuteText, 59);
  const invalid = Number.isNaN(hour) || Number.isNaN(minute);
  const changed = hour !== settings.hour || minute !== settings.minute;
  const invalidShown = (Number.isNaN(hour) && typing !== 'hour') || (Number.isNaN(minute) && typing !== 'minute');
  useReportPending('reminder', changed, changed && change.isPending, report);

  function store(next: typeof settings) {
    if (!client.isMutating({ mutationKey })) change.mutate(next);
  }
  function edit(next: typeof edits) {
    change.reset();
    setEdits((previous) => ({ ...previous, ...next }));
  }

  function close() {
    change.reset();
    setEdits({});
    stopTyping();
    setOpen(false);
  }

  const result = {
    problem: invalidShown && copy.timeError,
    error: change.isError && copy.saveError,
    saved: change.isSuccess && ((blocked && copy.savedBlocked) || settings.enabled || copy.savedOff),
  };

  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <SectionTitle>{copy.title}</SectionTitle>
          <Hint>{copy.toggle}</Hint>
        </View>
        <Switch accessibilityRole="switch" accessibilityLabel={copy.toggle} value={settings.enabled} disabled={!ready || busy}
          {...switchColors(settings.enabled)}
          onValueChange={(enabled) => store(invalid ? { ...settings, enabled } : { enabled, hour, minute })} />
      </View>
      {blocked && <>
        <Note>{copy.blocked}</Note>
        <Action title={copy.openSettings} variant="soft" onPress={() => settingsPage.mutate()} />
        <Message error={settingsPage.isError && copy.settingsError} />
      </>}
      {open ? <>
        <View style={styles.row}>
          <View style={styles.grow}><Field label={copy.hour} value={hourText} keyboardType="number-pad" maxLength={2}
            editable={ready && !busy} onChangeText={(value) => edit({ hour: value })} {...watch('hour')} /></View>
          <View style={styles.grow}><Field label={copy.minute} value={minuteText} keyboardType="number-pad" maxLength={2}
            editable={ready && !busy} onChangeText={(value) => edit({ minute: value })} {...watch('minute')} /></View>
        </View>
        <SaveRow title={copy.save} {...result} saving={change.isPending} disabled={!ready || !changed || invalid || busy}
          onPress={() => store({ ...settings, hour, minute })} />
        <CloseForm changed={changed} disabled={change.isPending} onPress={close} />
      </> : <>
        <View style={styles.row}>
          <Text style={[styles.time, styles.grow]}>{rows.time(`${hourText}:${minuteText}`)}</Text>
          <EditButton label={rows.editTime} onPress={() => { change.reset(); setOpen(true); }} />
        </View>
        <SaveNotes {...result} />
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
  time: { fontSize: 15, lineHeight: 22 },
});
