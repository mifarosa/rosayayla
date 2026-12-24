// Ad state shared by every platform: whether ads may be requested and the persisted history.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { EMPTY_HISTORY, parseHistory, type AdHistory } from './policy';

const KEY = 'rosayayla.ads.v1';

interface AdState {
  /** True once consent allows requests and the SDK is initialized (native only). */
  ready: boolean;
  /** The consent SDK says the player must be able to reopen the privacy choices. */
  privacyOptions: boolean;
  history: AdHistory;
  loadHistory: () => Promise<void>;
  gameFinished: () => void;
  interstitialShown: (at: number) => void;
}

function save(h: AdHistory) {
  void AsyncStorage.setItem(KEY, JSON.stringify(h));
}

export const useAds = create<AdState>((set, get) => ({
  ready: false,
  privacyOptions: false,
  history: EMPTY_HISTORY,
  loadHistory: async () => {
    try {
      set({ history: parseHistory(await AsyncStorage.getItem(KEY)) });
    } catch {
      // Storage errors only mean the history starts over.
    }
  },
  gameFinished: () => {
    const history = { ...get().history, gamesFinished: get().history.gamesFinished + 1 };
    set({ history });
    save(history);
  },
  interstitialShown: (at) => {
    const history = { ...get().history, lastInterstitialAt: at };
    set({ history });
    save(history);
  },
}));
