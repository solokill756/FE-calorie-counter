import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, colors, Field, IconAction, Message, Screen } from '../../components/ui';
import { accountCopy } from '../../features/account/account-copy';
import { authCopy, registerErrorText } from '../../features/account/auth-copy';
import { useSession } from '../../features/account/session';
import { useLabelLanguage } from '../../features/labels/language';
import { Heading } from '../../features/profile/parts';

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
      <Screen>
        <Heading title={t.register.title} note={t.register.intro} />
        <Field label={t.register.name} value={displayName} onChangeText={setDisplayName} autoComplete="name" />
        <Field label={shared.email} value={email} onChangeText={setEmail} autoCapitalize="none"
          keyboardType="email-address" autoComplete="email" autoCorrect={false} />
        <Field label={t.password} value={password} onChangeText={setPassword} secureTextEntry={!passwordVisible}
          autoComplete="new-password" hint={t.register.passwordHint}
          trailing={<IconAction label={passwordVisible ? shared.hidePassword : shared.showPassword} color={colors.muted}
            icon={passwordVisible ? 'visibility' : 'visibility-off'} onPress={() => setPasswordVisible((visible) => !visible)} />} />
        <Message error={register.error}
          text={register.error ? registerErrorText(language, register.error, register.variables) : undefined} />
        <Action title={register.isPending ? t.register.busy : t.register.submit}
          disabled={!email.trim() || password.length < 8 || register.isPending} onPress={() => register.mutate(email)} />
        <Action title={t.register.haveAccount} variant="text" disabled={register.isPending}
          onPress={() => router.navigate('/sign-in')} />
      </Screen>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
});
