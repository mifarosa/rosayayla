// Google AdMob on iOS and Android. Consent (UMP: GDPR/KVKK form and, on iOS, the tracking
// prompt) is gathered before the SDK starts, as Google requires. Every failure is swallowed:
// ads are optional and must never break the game.

import mobileAds, {
  AdEventType,
  AdsConsent,
  AdsConsentPrivacyOptionsRequirementStatus,
  InterstitialAd,
  MaxAdContentRating,
} from 'react-native-google-mobile-ads';
import { interstitialDue } from './policy';
import { useAds } from './store';
import { adUnitId } from './units';

export { useAds };

let started = false;
let interstitial: InterstitialAd | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

export async function startAds(): Promise<void> {
  if (started) return;
  started = true;
  await useAds.getState().loadHistory();
  if (!adUnitId('banner') && !adUnitId('interstitial')) return;
  try {
    try {
      await AdsConsent.gatherConsent();
    } catch {
      // Offline or form error: a consent decision from an earlier session may still apply.
    }
    const info = await AdsConsent.getConsentInfo();
    useAds.setState({
      privacyOptions:
        info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED,
    });
    if (!info.canRequestAds) return;
    // Players are teenagers and up: keep ad content family-friendly.
    await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.PG });
    await mobileAds().initialize();
    useAds.setState({ ready: true });
    loadInterstitial();
  } catch {
    // Ads stay off for this session.
  }
}

function loadInterstitial() {
  const id = adUnitId('interstitial');
  if (!id || interstitial) return;
  const ad = InterstitialAd.createForAdRequest(id);
  ad.addAdEventListener(AdEventType.CLOSED, () => {
    interstitial = null;
    loadInterstitial();
  });
  ad.addAdEventListener(AdEventType.ERROR, () => {
    // No fill or network error: try again later, once.
    interstitial = null;
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      loadInterstitial();
    }, 90_000);
  });
  interstitial = ad;
  ad.load();
}

export function showInterstitialAfterGame(): void {
  const state = useAds.getState();
  const now = Date.now();
  if (!state.ready || !interstitial?.loaded || !interstitialDue(state.history, now)) return;
  interstitial
    .show()
    .then(() => state.interstitialShown(now))
    .catch(() => undefined);
}

export async function showPrivacyOptions(): Promise<void> {
  try {
    await AdsConsent.showPrivacyOptionsForm();
  } catch {
    // Nothing to show.
  }
}
