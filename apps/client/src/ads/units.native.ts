// Ad unit IDs. Development builds use Google's public test units; release builds read the
// real units from EXPO_PUBLIC_ADMOB_* (set them in eas.json or EAS environment variables).
// A release build without IDs simply shows no ads.

import { Platform } from 'react-native';
import { TestIds } from 'react-native-google-mobile-ads';

export type AdSlot = 'banner' | 'interstitial';

// Expo inlines EXPO_PUBLIC_* only when read with a literal property name.
const RELEASE: Record<'ios' | 'android', Record<AdSlot, string | undefined>> = {
  ios: {
    banner: process.env.EXPO_PUBLIC_ADMOB_IOS_BANNER,
    interstitial: process.env.EXPO_PUBLIC_ADMOB_IOS_INTERSTITIAL,
  },
  android: {
    banner: process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER,
    interstitial: process.env.EXPO_PUBLIC_ADMOB_ANDROID_INTERSTITIAL,
  },
};

const useTestUnits = __DEV__ || process.env.EXPO_PUBLIC_ADMOB_TEST === '1';

export function adUnitId(slot: AdSlot): string | null {
  if (useTestUnits) return slot === 'banner' ? TestIds.ADAPTIVE_BANNER : TestIds.INTERSTITIAL;
  const os = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : null;
  return (os && RELEASE[os][slot]) || null;
}
