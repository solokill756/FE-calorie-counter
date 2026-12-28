import { StyleSheet, Switch, View } from 'react-native';
import { Action, Body, colors, switchColors, Text } from '../../components/ui';
import { ApiError } from '../../lib/api-client';
import { useLabelLanguage } from '../labels/language';
import { adviceCopy } from './copy';
import { useAdvice, useAdviceConsent } from './use-advice';

/** Lets a person allow AI advice or take that back, also while AI is not available to them. */
export function AdviceSwitch() {
  const { language } = useLabelLanguage();
  const { query } = useAdvice();
  const consent = useAdviceConsent(query.data);
  const copy = adviceCopy[language];

  if (!query.data) {
    // Loading, or a server without advice.
    if (!query.isError || (query.error instanceof ApiError && query.error.status === 404)) return null;
    return <View style={styles.block}>
      <Text accessibilityRole="alert" style={styles.error}>{copy.loadError}</Text>
      <Action title={copy.retry} variant="soft" onPress={() => void query.refetch()} />
    </View>;
  }

  return <View style={styles.block}>
    <View style={styles.row}>
      <View style={styles.label}><Body>{copy.aiSwitch}</Body></View>
      <Switch accessibilityRole="switch" accessibilityLabel={copy.aiSwitch} value={consent.allowed === true}
        disabled={consent.isSaving} {...switchColors(consent.allowed === true)} onValueChange={consent.choose} />
    </View>
    {!query.data.aiAvailable && <Text style={styles.note}>{copy.aiUnavailable}</Text>}
    <Text style={styles.note}>{copy.consentBody}</Text>
    {consent.failed && <Text accessibilityRole="alert" style={styles.error}>{copy.aiSwitchError}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  block: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  label: { flex: 1 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  error: { color: colors.error, fontSize: 15 },
});
