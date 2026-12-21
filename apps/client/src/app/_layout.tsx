import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { useSettings } from '../game/settings';
import { registerServiceWorker } from '../pwa';

export default function RootLayout() {
  const load = useSettings((s) => s.load);
  useEffect(() => {
    void load();
    registerServiceWorker();
  }, [load]);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'fade',
        }}
      />
    </SafeAreaProvider>
  );
}
