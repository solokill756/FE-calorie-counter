import { Stack } from 'expo-router';
import { colors } from '../../components/ui';
import { useFont } from '../../components/font';
import { uiCopy } from '../../components/ui-copy';
import { accountCopy } from '../../features/account/account-copy';
import { authCopy } from '../../features/account/auth-copy';
import { useLabelLanguage } from '../../features/labels/language';

export const unstable_settings = { initialRouteName: 'welcome' };

export default function AuthLayout() {
  const { language } = useLabelLanguage();
  const font = useFont();
  const t = authCopy[language];
  const { recover } = accountCopy[language];
  return (
    <Stack screenOptions={{
      headerStyle: { backgroundColor: colors.background },
      headerTintColor: colors.ink,
      headerShadowVisible: false,
      headerTitleAlign: 'center',
      // Written large on the page itself. The title still names the screen, for the way back and the browser.
      headerTitle: () => <></>,
      headerTitleStyle: font({ fontSize: 19, fontWeight: '600' }),
      headerBackTitle: uiCopy[language].back,
      // Without this an iPhone may write its own "Back", in the language it takes the app to be in.
      headerBackButtonDisplayMode: 'minimal',
    }}>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ title: t.signIn.title }} />
      <Stack.Screen name="register" options={{ title: t.register.title }} />
      <Stack.Screen name="recover" options={({ route }) => ({
        // The link in the mail opens the second step.
        title: (route.params as { token?: string } | undefined)?.token ? recover.resetTitle : recover.forgotTitle,
      })} />
    </Stack>
  );
}
