import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useContext, useState } from 'react';
import { ActivityIndicator, Appearance, Image, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { initialDestination } from '../features/account/api';
import { onboardingCopy } from '../features/account/onboarding-copy';
import { SessionProvider, useSession } from '../features/account/session';
import { adviceCopy } from '../features/advice/copy';
import { todayCopy } from '../features/diary/today-copy';
import { foodCopy } from '../features/food/food-copy';
import { labelCopy } from '../features/labels/copy';
import { useLabelLanguage } from '../features/labels/language';
import { NotificationRuntime } from '../features/notifications/runtime';
import { nutritionCopy } from '../features/nutrition/nutrition-copy';
import { profileCopy } from '../features/profile/profile-copy';
import { weightCopy } from '../features/progress/weight-copy';
import { RecipeJobProvider } from '../features/recipes/jobs';
import { sourcesCopy } from '../features/sources/sources-copy';
import { waterCopy } from '../features/water/water-copy';
import { AppFont, fontFiles, useFont } from '../components/font';
import { colors, Message, Screen, Text } from '../components/ui';
import { uiCopy } from '../components/ui-copy';
import { features } from '../lib/features';

type Route = { params?: object };
const paramsOf = (route: Route) => (route.params ?? {}) as { edit?: string; id?: string };
/** Read as the food and meal screens read it. */
function isEdit(route: Route) {
  const { edit } = paramsOf(route);
  return Boolean(edit) && edit !== 'new';
}

// What the phone draws itself, such as a question or the keyboard. The browser has no such setting.
if (Platform.OS !== 'web') Appearance.setColorScheme('dark');

/** While the font is still loading, the space of the texts is kept for them. */
function Splash({ textsReady = true }: { textsReady?: boolean }) {
  const { language } = useLabelLanguage();
  const t = uiCopy[language];
  return (
    <SafeAreaView style={styles.splash}>
      <View style={styles.brand}>
        <Image source={require('../../assets/icon.png')} style={styles.logo} resizeMode="contain" />
        <Text accessibilityRole="header" style={[styles.brandTitle, !textsReady && styles.unseen]}>CALORIE COUNTER</Text>
        <Text style={[styles.brandCaption, !textsReady && styles.unseen]}>{t.tagline}</Text>
      </View>
      <ActivityIndicator accessibilityLabel={t.loading} color={colors.action} style={styles.activity} />
    </SafeAreaView>
  );
}

function Navigation() {
  const { profile, error, restore } = useSession();
  const { language } = useLabelLanguage();
  const font = useFont();
  const destination = initialDestination(profile);

  if (destination === 'loading') {
    if (error) return <Screen title="Calorie Counter"><Message error={error} retry={() => void restore()} /></Screen>;
    return <Splash />;
  }

  return (
    <Stack screenOptions={{
      contentStyle: { backgroundColor: colors.background },
      headerStyle: { backgroundColor: colors.background },
      headerTintColor: colors.ink,
      headerTitleStyle: font({ fontSize: 19, fontWeight: '600' }),
      headerShadowVisible: false,
      headerTitleAlign: 'center',
      headerBackTitle: uiCopy[language].back,
      // Without this an iPhone may write its own "Back", in the language it takes the app to be in.
      headerBackButtonDisplayMode: 'minimal',
    }}>
      <Stack.Protected guard={destination === 'sign-in'}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={destination === 'onboarding'}>
        <Stack.Screen name="onboarding" options={{ title: onboardingCopy[language].setup }} />
      </Stack.Protected>
      <Stack.Protected guard={destination === 'tabs'}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Only here: signed out or in setup, an unknown link must fall back to that first screen. */}
        <Stack.Screen name="+not-found" options={{ headerShown: false }} />
        <Stack.Screen name="profile/index" options={{ title: profileCopy[language].title }} />
        <Stack.Screen name="add" options={{
          title: todayCopy[language].tabs.add, presentation: 'formSheet', headerShown: false,
          sheetAllowedDetents: [0.62, 1], sheetGrabberVisible: true, sheetCornerRadius: 32,
        }} />
        <Stack.Protected guard={features.exercise}>
          <Stack.Screen name="exercise/index" options={{ title: 'Exercise' }} />
          <Stack.Screen name="exercise/history" options={{ title: 'History' }} />
        </Stack.Protected>
        <Stack.Screen name="weight/form" options={({ route }) => ({
          title: weightCopy[language][paramsOf(route).id ? 'editTitle' : 'addTitle'],
        })} />
        <Stack.Protected guard={features.cooking}>
          <Stack.Screen name="recipes/index" options={{ title: 'Recipes' }} />
          <Stack.Screen name="recipes/[id]" options={{ title: 'Recipe Detail' }} />
          <Stack.Screen name="recipes/photo" options={{ title: 'AI recipe from photo' }} />
          <Stack.Screen name="pantry" options={{ title: 'Pantry' }} />
        </Stack.Protected>
        <Stack.Screen name="nutrition" options={{ title: nutritionCopy[language].title }} />
        <Stack.Protected guard={features.advice}>
          <Stack.Screen name="advice" options={{ title: adviceCopy[language].why }} />
        </Stack.Protected>
        <Stack.Screen name="water" options={{ title: waterCopy[language].title }} />
        <Stack.Screen name="sources" options={{ title: sourcesCopy[language].title }} />
        <Stack.Protected guard={features.labelScan}>
          <Stack.Screen name="labels/index" options={{ title: labelCopy[language].scanLabel }} />
        </Stack.Protected>
        <Stack.Screen name="food/quick" options={{ title: foodCopy[language].quick.title }} />
        <Stack.Screen name="food/my" options={({ route }) => ({ title: foodCopy[language].food[isEdit(route) ? 'edit' : 'create'] })} />
        <Stack.Screen name="meals/index" options={({ route }) => ({ title: foodCopy[language].meal[isEdit(route) ? 'edit' : 'create'] })} />
        <Stack.Screen name="food/search" options={{ title: foodCopy[language].search.title }} />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.background },
  brand: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  logo: { width: 130, height: 133, marginBottom: 16 },
  brandTitle: { fontSize: 22, fontWeight: '700', letterSpacing: 3, textAlign: 'center' },
  brandCaption: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 2, textAlign: 'center' },
  unseen: { opacity: 0 },
  activity: { paddingBottom: 32 },
});

/** For what the navigation draws itself, where a screen says nothing else. */
function useNavigationTheme() {
  const appFont = useContext(AppFont);
  const face = (fontFamily: keyof typeof fontFiles) => ({ fontFamily, fontWeight: 'normal' as const });
  return {
    ...DarkTheme,
    colors: {
      primary: colors.action, background: colors.background, card: colors.background, text: colors.ink,
      border: colors.line, notification: colors.salt,
    },
    fonts: appFont ? {
      regular: face('BeVietnamPro_400Regular'), medium: face('BeVietnamPro_500Medium'),
      bold: face('BeVietnamPro_600SemiBold'), heavy: face('BeVietnamPro_700Bold'),
    } : DarkTheme.fonts,
  };
}

export default function Layout() {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 15_000 } },
  }));
  const [loaded, fontError] = useFonts(fontFiles);
  const { language } = useLabelLanguage();
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <StatusBar style="light" />
        <AppFont value={loaded && language !== 'ja'}>
          {/* Without the font the app starts all the same, in the one of the phone. */}
          <AuthorizedNavigation fontSettled={loaded || Boolean(fontError)} />
        </AppFont>
      </SessionProvider>
    </QueryClientProvider>
  );
}

function AuthorizedNavigation({ fontSettled }: { fontSettled: boolean }) {
  const { profile } = useSession();
  const theme = useNavigationTheme();
  return (
    <RecipeJobProvider key={profile?.id ?? 'signed-out'}>
      {fontSettled ? <ThemeProvider value={theme}>
        <Navigation />
        <NotificationRuntime />
      </ThemeProvider> : <Splash textsReady={false} />}
    </RecipeJobProvider>
  );
}
