import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Action, Body, Card, colors, Field, Message, SectionTitle } from '../../components/ui';
import { useLabelLanguage } from '../labels/language';
import { useReminder } from '../notifications/reminder-settings';
import { Note, SaveRow } from './parts';
import { profileCopy } from './profile-copy';
import { type ReportUnsaved, useReportUnsaved } from './unsaved';

const mutationKey = ['reminder-save'];
const part = (text: string, max: number) => (/^\d{1,2}$/.test(text.trim()) && Number(text) <= max ? Number(text) : NaN);

export function ReminderSection({ report }: { report: ReportUnsaved }) {
  const { language } = useLabelLanguage();
  const copy = profileCopy[language].reminder;
  const client = useQueryClient();
  const { settings, ready, blocked, save, openSettings } = useReminder();
  const [edits, setEdits] = useState<{ hour?: string; minute?: string }>({});
  const change = useMutation({ mutationKey, mutationFn: save, onSuccess: () => setEdits({}) });
  const settingsPage = useMutation({ mutationFn: openSettings });
  const busy = useIsMutating({ mutationKey }) > 0;

  const hourText = edits.hour ?? String(settings.hour);
  const minuteText = edits.minute ?? String(settings.minute).padStart(2, '0');
  const hour = part(hourText, 23);
  const minute = part(minuteText, 59);
  const invalid = Number.isNaN(hour) || Number.isNaN(minute);
  const changed = hour !== settings.hour || minute !== settings.minute;
  useReportUnsaved('reminder', changed, report);

  function store(next: typeof settings) {
    if (!client.isMutating({ mutationKey })) change.mutate(next);
  }
  function edit(next: typeof edits) {
    change.reset();
    setEdits((previous) => ({ ...previous, ...next }));
  }

  return (
    <Card>
      <SectionTitle icon="notifications-none">{copy.title}</SectionTitle>
      <View style={styles.row}>
        <View style={styles.grow}><Body>{copy.toggle}</Body></View>
        <Switch accessibilityRole="switch" accessibilityLabel={copy.toggle} value={settings.enabled} disabled={!ready || busy}
          trackColor={{ true: colors.action }}
          onValueChange={(enabled) => store(invalid ? { ...settings, enabled } : { enabled, hour, minute })} />
      </View>
      {blocked && <>
        <Note>{copy.blocked}</Note>
        <Action title={copy.openSettings} variant="outline" onPress={() => settingsPage.mutate()} />
        <Message error={settingsPage.isError && copy.settingsError} />
      </>}
      <View style={styles.row}>
        <View style={styles.grow}><Field label={copy.hour} value={hourText} keyboardType="number-pad" maxLength={2}
          editable={ready && !busy} onChangeText={(value) => edit({ hour: value })} /></View>
        <View style={styles.grow}><Field label={copy.minute} value={minuteText} keyboardType="number-pad" maxLength={2}
          editable={ready && !busy} onChangeText={(value) => edit({ minute: value })} /></View>
      </View>
      <SaveRow title={copy.save} problem={invalid && copy.timeError} error={change.isError && copy.saveError}
        saving={change.isPending} saved={change.data === 'saved'} disabled={!ready || !changed || invalid || busy}
        onPress={() => store({ ...settings, hour, minute })} />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
});
