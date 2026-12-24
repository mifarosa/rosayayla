import { describe, expect, it } from 'vitest';
import { EMPTY_HISTORY, MIN_GAP_MS, interstitialDue, parseHistory } from '../src/ads/policy';

describe('ad policy', () => {
  const now = 10 * MIN_GAP_MS;

  it('keeps the first finished game ad-free', () => {
    expect(interstitialDue(EMPTY_HISTORY, now)).toBe(false);
    expect(interstitialDue({ gamesFinished: 1, lastInterstitialAt: 0 }, now)).toBe(false);
    expect(interstitialDue({ gamesFinished: 2, lastInterstitialAt: 0 }, now)).toBe(true);
  });

  it('spaces full-screen ads apart', () => {
    const h = { gamesFinished: 5, lastInterstitialAt: now - MIN_GAP_MS + 1 };
    expect(interstitialDue(h, now)).toBe(false);
    expect(interstitialDue({ ...h, lastInterstitialAt: now - MIN_GAP_MS }, now)).toBe(true);
  });

  it('reads stored history defensively', () => {
    expect(parseHistory(null)).toEqual(EMPTY_HISTORY);
    expect(parseHistory('not json')).toEqual(EMPTY_HISTORY);
    expect(parseHistory('{"gamesFinished":-3,"lastInterstitialAt":"x"}')).toEqual(EMPTY_HISTORY);
    expect(parseHistory('{"gamesFinished":4,"lastInterstitialAt":99}')).toEqual({
      gamesFinished: 4,
      lastInterstitialAt: 99,
    });
  });
});
