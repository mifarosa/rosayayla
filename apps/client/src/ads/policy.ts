// When a full-screen ad may appear. Pure functions so the rules are easy to test.
//
// Ads never interrupt a game: a full-screen ad is only offered when the player leaves the
// result screen of a finished game. The first finished game is always ad-free so new players
// see the game before any ad, and two full-screen ads are never closer than MIN_GAP_MS.

export const FREE_GAMES = 1;
export const MIN_GAP_MS = 5 * 60_000;

export interface AdHistory {
  /** Games played to the end (local or online). Abandoned games do not count. */
  gamesFinished: number;
  /** Epoch ms of the last full-screen ad, 0 if none yet. */
  lastInterstitialAt: number;
}

export const EMPTY_HISTORY: AdHistory = { gamesFinished: 0, lastInterstitialAt: 0 };

export function interstitialDue(h: AdHistory, now: number): boolean {
  return h.gamesFinished > FREE_GAMES && now - h.lastInterstitialAt >= MIN_GAP_MS;
}

/** Reads a stored history, falling back to an empty one for anything malformed. */
export function parseHistory(raw: string | null): AdHistory {
  if (!raw) return EMPTY_HISTORY;
  try {
    const d = JSON.parse(raw) as Partial<AdHistory>;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
    return { gamesFinished: n(d.gamesFinished), lastInterstitialAt: n(d.lastInterstitialAt) };
  } catch {
    return EMPTY_HISTORY;
  }
}
