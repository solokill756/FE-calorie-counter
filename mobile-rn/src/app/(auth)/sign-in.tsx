import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { isRunningInExpoGo } from 'expo';
import { router } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { appleToken, googleToken } from '../../features/account/social';
import { Action, colors, Field, Message, Screen } from '../../components/ui';
import { useSession } from '../../features/account/session';

export default function SignIn() {
  const { signInWithProvider, signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const inExpoGo = isRunningInExpoGo();
  const showGoogle = !inExpoGo && Boolean(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);
  const showApple = !inExpoGo && Platform.OS === 'ios' && process.env.EXPO_PUBLIC_APPLE_SIGN_IN === '1';

  async function submit() {
    Keyboard.dismiss();
    setBusy(true);
    setError(undefined);
    try {
      await signIn(email, password);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function socialSignIn(provider: 'apple' | 'google') {
    setBusy(true);
    setError(undefined);
    try {
      const token = await (provider === 'google' ? googleToken() : appleToken());
      if (token) await signInWithProvider(provider, token);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen white padded>
      <Field label="Email Address" value={email} onChangeText={setEmail} autoCapitalize="none"
        keyboardType="email-address" autoComplete="email" autoCorrect={false} />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!passwordVisible}
        trailing={<Pressable accessibilityRole="button" accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
          style={styles.visibility} onPress={() => setPasswordVisible(!passwordVisible)}>
          <MaterialIcons name={passwordVisible ? 'visibility' : 'visibility-off'} size={22} color={colors.muted} />
        </Pressable>}
        autoComplete="current-password" onSubmitEditing={() => {
          if (!busy && email.trim() && password) void submit();
        }} />
      <Message error={error} />
      <Action title={busy ? 'Signing in…' : 'Log In'}
        disabled={busy || !email.trim() || !password} onPress={() => void submit()} />
      <Action title="Forgot password?" variant="text" disabled={busy} onPress={() => router.push('/recover')} />
      {(showGoogle || showApple) && <View style={styles.separator}>
        <View style={styles.line} /><Text style={styles.or}>OR</Text><View style={styles.line} />
      </View>}
      {showGoogle && <Action title="Continue with Google" variant="outline"
        disabled={busy} onPress={() => void socialSignIn('google')} />}
      {showApple && <Action title="Continue with Apple" variant="outline"
        disabled={busy} onPress={() => void socialSignIn('apple')} />}
      <Action title="Create account" variant="text" disabled={busy} onPress={() => router.push('/register')} />
    </Screen>
  );
}
const styles = StyleSheet.create({
  visibility: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  line: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, flex: 1 },
  or: { color: colors.muted, fontSize: 14 },
});
