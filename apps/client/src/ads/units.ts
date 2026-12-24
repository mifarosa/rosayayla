// Ad unit IDs for the web build: there are none.

export type AdSlot = 'banner' | 'interstitial';

export function adUnitId(_slot: AdSlot): string | null {
  return null;
}
