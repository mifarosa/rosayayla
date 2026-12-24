import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useSettings } from '../game/settings';
import { registerServiceWorker } from '../pwa';
import { FONT_FILES } from '../theme/fonts';
import { useTheme } from '../theme';
import { startAds } from '../ads';

export default function RootLayout() {
  const load = useSettings((s) => s.load);
  const settingsLoaded = useSettings((s) => s.loaded);
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const t = useTheme();
  useEffect(() => {
    void load();
    registerServiceWorker();
  }, [load]);
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(t.c.bg).catch(() => undefined);
  }, [t.c.bg]);

  // Consent and ads start once the first screen is up, so the consent form never covers a blank app.
  const ready = settingsLoaded && (fontsLoaded || !!fontError);
  useEffect(() => {
    if (ready) void startAds();
  }, [ready]);

  // Wait for the saved theme and its fonts so the first frame is already right.
  // A font error must not block the game: system fonts are used then.
  return (
    <SafeAreaProvider>
      <StatusBar style={t.dark || t.id === 'tabletop' ? 'light' : 'dark'} />
      {ready ? (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: t.c.bg },
            animation: 'fade',
          }}
        />
      ) : (
        <View style={{ flex: 1, backgroundColor: t.c.bg }} />
      )}
    </SafeAreaProvider>
  );
}
