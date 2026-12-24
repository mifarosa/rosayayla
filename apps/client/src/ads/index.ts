// Web build: no ads. The browser version stays ad-free (AdMob is mobile-only) and this
// stub keeps the native ad SDK out of the web bundle. Native code is in index.native.ts.

import { useAds } from './store';

export { useAds };

/** Asks for consent and starts the ad SDK. */
export async function startAds(): Promise<void> {
  await useAds.getState().loadHistory();
}

/** Shows a full-screen ad if one is due (see policy.ts). Never blocks navigation. */
export function showInterstitialAfterGame(): void {}

/** Reopens the consent form so the player can change their privacy choices. */
export async function showPrivacyOptions(): Promise<void> {}
