import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, colors, Field, Message, Screen } from '../../components/ui';
import { accountCopy } from '../../features/account/account-copy';
import { useSession } from '../../features/account/session';
import { useLabelLanguage } from '../../features/labels/language';
import { ApiError } from '../../lib/api-client';

export default function Recover() {
  const { account } = useSession();
  const { language } = useLabelLanguage();
  const t = accountCopy[language].recover;
  const params = useLocalSearchParams<{ token?: string }>();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(params.token ?? '');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [enterCode, setEnterCode] = useState(Boolean(params.token));
  const [linked, setLinked] = useState(params.token);
  // The mail link can be opened while this screen is already showing.
  if (params.token !== linked) {
    setLinked(params.token);
    if (params.token) {
      setToken(params.token);
      setEnterCode(true);
    }
  }
  const send = useMutation({
    mutationFn: () => account.forgot(email, language),
    // The same for every email, so the screen never tells whether an account exists.
    onSuccess: ({ resetToken }) => {
      if (resetToken) setToken(resetToken);
      setEnterCode(true);
    },
  });
  const reset = useMutation({
    mutationFn: async (code: string) => {
      const result = await account.reset(code, password);
      if (!result.success) throw new Error('Password reset failed.');
    },
    onSuccess: () => router.replace('/sign-in'),
  });
  // An error belongs to the code that was sent, not to one typed or filled in afterwards.
  const resetError = reset.variables === token ? reset.error : null;
  // The server answers 400 for a code that is wrong, used or expired.
  const badCode = resetError instanceof ApiError && resetError.status === 400;
  const sendError = send.error instanceof ApiError && send.error.status === 400 ? t.invalidEmail : readable(send.error);

  // fetch rejects with a TypeError when there is no connection.
  function readable(error: unknown) {
    return error instanceof TypeError ? t.offline : error;
  }

  function sendAgain() {
    setToken('');
    if (email.trim()) send.mutate();
    else setEnterCode(false);
  }

  function askForEmail() {
    reset.reset();
    send.reset();
    setEnterCode(false);
  }

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.safe}>
      <Stack.Screen options={{ title: enterCode ? t.resetTitle : t.forgotTitle }} />
      <Screen white padded>
        <View style={styles.intro}>
          {!enterCode && <View style={styles.icon}>
            <MaterialIcons name="lock-reset" size={30} color={colors.action} />
          </View>}
          <Text accessibilityRole="header" style={styles.heading}>
            {enterCode ? t.resetHeading : t.forgotHeading}
          </Text>
          <Text style={styles.description}>{enterCode ? t.resetIntro : t.forgotIntro}</Text>
        </View>
        {enterCode ? <>
          {send.isSuccess && <>
            <Text style={styles.description} accessibilityLiveRegion="polite">{t.sent}</Text>
            <Text style={styles.description}>{t.oncePerMinute}</Text>
          </>}
          <Message error={sendError} />
          <Field label={t.code} value={token} onChangeText={setToken} autoCapitalize="none" autoCorrect={false}
            autoComplete="one-time-code" />
          <Field label={t.password} value={password} onChangeText={setPassword} secureTextEntry={!passwordVisible}
            autoComplete="new-password"
            trailing={<Pressable accessibilityRole="button" accessibilityLabel={passwordVisible ? t.hidePassword : t.showPassword}
              style={styles.visibility} onPress={() => setPasswordVisible((visible) => !visible)}>
              <MaterialIcons name={passwordVisible ? 'visibility' : 'visibility-off'} size={22} color={colors.muted} />
            </Pressable>} />
          <Message error={badCode ? t.badCode : readable(resetError)} />
          {badCode && <Action title={t.sendAgain} variant="outline" disabled={send.isPending} onPress={sendAgain} />}
          <Action title={reset.isPending ? t.settingPassword : t.setPassword}
            disabled={!token.trim() || password.length < 8 || reset.isPending} onPress={() => reset.mutate(token)} />
          <Action title={t.otherEmail} variant="text" disabled={reset.isPending} onPress={askForEmail} />
        </> : <>
          <Field label={t.email} value={email} onChangeText={setEmail} autoCapitalize="none"
            keyboardType="email-address" autoComplete="email" autoCorrect={false}
            onSubmitEditing={() => { if (email.trim() && !send.isPending) send.mutate(); }} />
          <Message error={sendError} />
          <Action title={send.isPending ? t.sending : t.send}
            disabled={!email.trim() || send.isPending} onPress={() => send.mutate()} />
          <Action title={t.haveCode} variant="text" disabled={send.isPending} onPress={() => { send.reset(); setEnterCode(true); }} />
        </>}
      </Screen>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  intro: { gap: 8, marginTop: 16, marginBottom: 12 },
  icon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.actionContainer, marginBottom: 16 },
  heading: { fontSize: 26, lineHeight: 32, fontWeight: '700', color: colors.ink },
  description: { fontSize: 15, lineHeight: 21, color: colors.muted },
  visibility: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
