// Anchored adaptive banner for menu screens. Renders nothing until ads are ready, and
// collapses again if no ad fills, so screens never show an empty grey box.

import React, { useState } from 'react';
import { View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { useAds } from './store';
import { adUnitId } from './units';

export function AdBanner() {
  const ready = useAds((s) => s.ready);
  const [failed, setFailed] = useState(false);
  const id = adUnitId('banner');
  if (!ready || !id || failed) return null;
  return (
    <View style={{ alignItems: 'center', paddingTop: 4 }} testID="ad-banner">
      <BannerAd
        unitId={id}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}
