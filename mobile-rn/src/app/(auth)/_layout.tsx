import { Stack } from 'expo-router';
import { colors } from '../../components/ui';

export const unstable_settings = { initialRouteName: 'welcome' };

export default function AuthLayout() {
  return (
    <Stack screenOptions={{
      headerStyle: { backgroundColor: colors.surface },
      headerTintColor: colors.ink,
      headerShadowVisible: false,
      headerTitleAlign: 'center',
      headerTitleStyle: { fontWeight: '600', fontSize: 18 },
    }}>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ title: 'Log In' }} />
      <Stack.Screen name="register" options={{ title: 'Create account' }} />
      <Stack.Screen name="recover" options={{ title: 'Reset password' }} />
    </Stack>
  );
}
