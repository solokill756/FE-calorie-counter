import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, colors, Field, Message, Screen } from '../../components/ui';
import { useSession } from '../../features/account/session';

export default function Register() {
  const { register: createAccount } = useSession();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const register = useMutation({
    mutationFn: () => createAccount(email, password, displayName),
  });

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.safe}>
      <Stack.Screen options={{ title: 'Create Account' }} />
      <Screen white padded>
        <Text accessibilityRole="header" style={styles.heading}>
          Welcome! Let&apos;s customize Calorie Counter for your goals.
        </Text>
        <View style={styles.fields}>
          <Field label="Display name" value={displayName} onChangeText={setDisplayName} autoComplete="name" />
          <Field label="Email Address" value={email} onChangeText={setEmail} autoCapitalize="none"
            keyboardType="email-address" autoComplete="email" autoCorrect={false} />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!passwordVisible}
            autoComplete="new-password"
            trailing={<Pressable accessibilityRole="button" accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
              style={styles.visibility} onPress={() => setPasswordVisible((visible) => !visible)}>
              <MaterialIcons name={passwordVisible ? 'visibility' : 'visibility-off'} size={22} color={colors.muted} />
            </Pressable>} />
        </View>
        <Message error={register.error} />
        <Action title={register.isPending ? 'Signing up…' : 'Sign Up'}
          disabled={!email.trim() || password.length < 8 || register.isPending} onPress={() => register.mutate()} />
        <View style={styles.login}>
          <Text style={styles.supporting}>Already have an account?</Text>
          <Action title="Log In" variant="text" disabled={register.isPending}
            onPress={() => router.navigate('/sign-in')} />
        </View>
      </Screen>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  heading: { color: colors.ink, fontSize: 24, fontWeight: '700', lineHeight: 31, textAlign: 'center',
    marginTop: 32, marginBottom: 20 },
  fields: { gap: 20, marginBottom: 8 },
  visibility: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  login: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  supporting: { color: colors.muted, fontSize: 14 },
});
