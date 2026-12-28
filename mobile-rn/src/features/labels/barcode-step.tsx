import { CameraView, useCameraPermissions } from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import { Action, Body, Field, Loading, Message } from '../../components/ui';
import { FormPage } from '../food/log-food-controls';
import { labelCopy } from './copy';
import { useLabelLanguage } from './language';

export function BarcodeStep({ busy, error, onCode, onRetry, onSkip }: {
  /** The lookup is running. */ busy: boolean;
  /** Already in the chosen language. */ error?: string;
  onCode(code: string): void; onRetry(): void; onSkip(): void;
}) {
  const { language } = useLabelLanguage();
  const t = labelCopy[language].code;
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [failed, setFailed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [value, setValue] = useState('');
  // A ref, because the camera reports a code again before anything is drawn anew.
  const last = useRef<string>(undefined);
  const asked = useRef(false);
  const shownError = dismissed ? undefined : error;
  const typed = value.normalize('NFKC').trim();
  const showsCamera = Boolean(permission?.granted) && !failed;

  const ask = useCallback(() => {
    setFailed(false);
    requestPermission().catch(() => setFailed(true));
  }, [requestPermission]);

  useEffect(() => {
    if (asked.current || !permission || permission.granted || !permission.canAskAgain || permission.status !== 'undetermined') return;
    asked.current = true;
    ask();
  }, [permission, ask]);

  // The answer may have been changed in Settings.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setFailed(false);
      getPermission().catch(() => setFailed(true));
    });
    return () => subscription.remove();
  }, [getPermission]);

  function send(code: string) {
    last.current = code;
    setDismissed(false);
    onCode(code);
  }

  function scanAgain() {
    last.current = undefined;
    setDismissed(true);
  }

  return <FormPage footer={<Action variant="soft" title={t.without} onPress={onSkip} />}>
    {showsCamera && <>
      <View accessible accessibilityLabel={t.camera} style={styles.camera}>
        <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8'] }}
          onBarcodeScanned={busy || shownError ? undefined : ({ data }) => { if (data !== last.current) send(data); }}
          onMountError={() => setFailed(true)} />
      </View>
      <Body>{t.hint}</Body>
    </>}
    {!showsCamera && (failed || permission) && <>
      <Body>{t.noCamera}</Body>
      {permission && !permission.granted && (permission.canAskAgain
        ? <Action title={t.allow} onPress={ask} />
        : <Action title={t.openSettings} onPress={() => { Linking.openSettings().catch(() => undefined); }} />)}
    </>}
    {busy && <Loading label={t.finding} />}
    <Message error={shownError} retry={onRetry} />
    {shownError && <Action variant="soft" title={t.another} onPress={scanAgain} />}
    <Field label={t.type} hint={t.typeHint} keyboardType="number-pad" value={value} onChangeText={setValue} />
    <Action variant="soft" title={t.find} disabled={busy || !/^(\d{8}|\d{13})$/.test(typed)} onPress={() => send(typed)} />
  </FormPage>;
}

const styles = StyleSheet.create({
  camera: { height: 240, borderRadius: 24, overflow: 'hidden' },
});
