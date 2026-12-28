import type { ExpoConfig } from 'expo/config';

const androidFirebase = process.env.RN_ANDROID_GOOGLE_SERVICES;
const iosFirebase = process.env.RN_IOS_GOOGLE_SERVICES;
const iosScheme = process.env.RN_IOS_GOOGLE_URL_SCHEME;
const appleSignIn = process.env.EXPO_PUBLIC_APPLE_SIGN_IN === '1';

const config: ExpoConfig = {
  name: 'Calorie Counter RN',
  slug: 'calorie-counter-rn',
  owner: 'hosithao',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'calorie-counter-rn',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  // `colors.background` of the app: what is behind it, and what a phone shows before it has started.
  backgroundColor: '#1B211F',
  splash: { backgroundColor: '#1B211F' },
  // The questions an iPhone asks before the camera and the photos. Android writes its own, in the language of the phone.
  locales: { en: './languages/en.json', vi: './languages/vi.json', ja: './languages/ja.json' },
  extra: {
    eas: {
      projectId: 'c348f45b-2576-4381-9de7-c65630bfcd53',
    },
  },
  ios: {
    bundleIdentifier: 'com.trietngan.caloriecounter.rn',
    supportsTablet: true,
    usesAppleSignIn: appleSignIn,
    infoPlist: { CFBundleAllowMixedLocalizations: true, CFBundleDevelopmentRegion: 'en' },
    ...(iosFirebase ? { googleServicesFile: iosFirebase } : {}),
  },
  android: {
    package: 'com.trietngan.caloriecounter.rn',
    ...(androidFirebase ? { googleServicesFile: androidFirebase } : {}),
  },
  plugins: [
    'expo-router',
    'expo-asset',
    'expo-font',
    'expo-secure-store',
    ['expo-image-picker', { microphonePermission: false }],
    ['expo-camera', { microphonePermission: false, recordAudioAndroid: false }],
    'expo-notifications',
    'expo-sharing',
    ['expo-build-properties', { android: { minSdkVersion: 24 }, ios: { deploymentTarget: '15.1', useFrameworks: 'dynamic' } }],
    ...(appleSignIn ? ['expo-apple-authentication'] : []),
    ...(androidFirebase || iosFirebase ? ['@react-native-firebase/app', '@react-native-firebase/auth'] : []),
    ['@react-native-google-signin/google-signin', {
      iosDependencyManager: 'spm',
      ...(iosScheme ? { iosUrlScheme: iosScheme } : {}),
    }],
  ],
};

export default config;
