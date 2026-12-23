// Expo app configuration. Values that differ per build (server URL, EAS project)
// come from environment variables set in eas.json profiles or the shell.

import type { ExpoConfig } from 'expo/config';

// Store build numbers are managed remotely by EAS (appVersionSource: remote).
const VERSION = '0.1.0';
const BUNDLE_ID = 'com.mifarosa.rosayayla';
// Wood of the default (Tabletop) theme: icon, splash and browser chrome share it.
const BRAND = '#6E4B2E';

const projectId = process.env.EAS_PROJECT_ID;
const owner = process.env.EXPO_OWNER;

const config: ExpoConfig = {
  name: 'RosaYayla',
  slug: 'rosayayla',
  ...(owner ? { owner } : {}),
  scheme: 'rosayayla',
  version: VERSION,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: BRAND,
  ios: {
    supportsTablet: true,
    bundleIdentifier: BUNDLE_ID,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      CFBundleDevelopmentRegion: 'tr',
    },
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      backgroundColor: BRAND,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Online play only needs the network; no other permissions.
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  web: {
    output: 'single',
    bundler: 'metro',
    favicon: './assets/favicon.png',
    name: 'RosaYayla',
    shortName: 'RosaYayla',
    themeColor: BRAND,
    backgroundColor: BRAND,
  },
  plugins: [
    'expo-router',
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        backgroundColor: BRAND,
      },
    ],
  ],
  experiments: {
    typedRoutes: false,
  },
  extra: {
    ...(projectId ? { eas: { projectId } } : {}),
  },
  ...(projectId
    ? {
        runtimeVersion: { policy: 'appVersion' as const },
      }
    : {}),
};

export default config;
