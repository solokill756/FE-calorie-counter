import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, colors, Field, Message, Screen } from '../../components/ui';
import { accountCopy } from '../../features/account/account-copy';
import { authCopy, registerErrorText } from '../../features/account/auth-copy';
import { useSession } from '../../features/account/session';
import { useLabelLanguage } from '../../features/labels/language';

export default function Register() {
  const { register: createAccount } = useSession();
  const { language } = useLabelLanguage();
  const t = authCopy[language];
  const shared = accountCopy[language].recover;
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const register = useMutation({
    mutationFn: (address: string) => createAccount(address, password, displayName),
  });

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.safe}>
      <Screen white padded>
        <Text accessibilityRole="header" style={styles.heading}>
          {t.register.heading}
        </Text>
        <View style={styles.fields}>
          <Field label={t.register.name} value={displayName} onChangeText={setDisplayName} autoComplete="name" />
          <Field label={shared.email} value={email} onChangeText={setEmail} autoCapitalize="none"
            keyboardType="email-address" autoComplete="email" autoCorrect={false} />
          <View style={styles.password}>
            <Field label={t.password} value={password} onChangeText={setPassword} secureTextEntry={!passwordVisible}
              autoComplete="new-password" accessibilityHint={t.register.passwordHint}
              trailing={<Pressable accessibilityRole="button" accessibilityLabel={passwordVisible ? shared.hidePassword : shared.showPassword}
                style={styles.visibility} onPress={() => setPasswordVisible((visible) => !visible)}>
                <MaterialIcons name={passwordVisible ? 'visibility' : 'visibility-off'} size={22} color={colors.muted} />
              </Pressable>} />
            <Text style={styles.supporting}>{t.register.passwordHint}</Text>
          </View>
        </View>
        <Message error={register.error}
          text={register.error ? registerErrorText(language, register.error, register.variables) : undefined} />
        <Action title={register.isPending ? t.register.busy : t.register.submit}
          disabled={!email.trim() || password.length < 8 || register.isPending} onPress={() => register.mutate(email)} />
        <View style={styles.login}>
          <Text style={styles.supporting}>{t.register.haveAccount}</Text>
          <Action title={t.signIn.submit} variant="text" disabled={register.isPending}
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
  password: { gap: 6 },
  visibility: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  login: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  supporting: { color: colors.muted, fontSize: 14 },
});
