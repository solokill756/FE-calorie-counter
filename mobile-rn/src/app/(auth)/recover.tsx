import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, colors, Field, Message, Screen } from '../../components/ui';
import { useSession } from '../../features/account/session';

export default function Recover() {
  const { account } = useSession();
  const params = useLocalSearchParams<{ token?: string }>();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(params.token ?? '');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [enterCode, setEnterCode] = useState(Boolean(params.token));
  const send = useMutation({
    mutationFn: () => account.forgot(email),
    onSuccess: ({ resetToken }) => {
      if (resetToken) {
        setToken(resetToken);
        setEnterCode(true);
      }
    },
  });
  const reset = useMutation({
    mutationFn: async () => {
      const result = await account.reset(token, password);
      if (!result.success) throw new Error('Password reset failed.');
    },
    onSuccess: () => router.replace('/sign-in'),
  });

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.safe}>
      <Stack.Screen options={{ title: enterCode ? 'Reset Password' : 'Forgot Password' }} />
      <Screen white padded>
        <View style={styles.intro}>
          {!enterCode && <View style={styles.icon}>
            <MaterialIcons name="lock-reset" size={30} color={colors.action} />
          </View>}
          <Text accessibilityRole="header" style={styles.heading}>
            {enterCode ? 'Create a new password' : 'Reset your password'}
          </Text>
          <Text style={styles.description}>
            {enterCode
              ? 'Enter your reset code and choose a new password.'
              : 'Enter the email linked to your account to request a reset code.'}
          </Text>
        </View>
        {enterCode ? <>
          <Field label="Reset token" value={token} onChangeText={setToken} autoCapitalize="none" autoCorrect={false}
            autoComplete="one-time-code" />
          <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry={!passwordVisible}
            autoComplete="new-password"
            trailing={<Pressable accessibilityRole="button" accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
              style={styles.visibility} onPress={() => setPasswordVisible((visible) => !visible)}>
              <MaterialIcons name={passwordVisible ? 'visibility' : 'visibility-off'} size={22} color={colors.muted} />
            </Pressable>} />
          <Message error={reset.error} />
          <Action title={reset.isPending ? 'Setting password…' : 'Set new password'}
            disabled={!token.trim() || password.length < 8 || reset.isPending} onPress={() => reset.mutate()} />
          <Action title="Request a reset code" variant="text" disabled={reset.isPending} onPress={() => setEnterCode(false)} />
        </> : <>
          <Field label="Email Address" value={email} onChangeText={setEmail} autoCapitalize="none"
            keyboardType="email-address" autoComplete="email" autoCorrect={false}
            onSubmitEditing={() => { if (email.trim() && !send.isPending) send.mutate(); }} />
          <Message error={send.error} />
          {send.isSuccess && !send.data.resetToken &&
            <Text style={styles.description} accessibilityLiveRegion="polite">Enter the reset code if you received one.</Text>}
          <Action title={send.isPending ? 'Requesting…' : 'Request Reset Code'}
            disabled={!email.trim() || send.isPending} onPress={() => send.mutate()} />
          <Action title="I already have a reset code" variant="text" disabled={send.isPending} onPress={() => setEnterCode(true)} />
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
