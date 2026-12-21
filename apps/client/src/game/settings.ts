// User settings, persisted to AsyncStorage.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const KEY = 'rosayayla.settings.v1';

export type BotSpeed = 'slow' | 'normal' | 'fast';
const DELAYS: Record<BotSpeed, number> = { slow: 1400, normal: 800, fast: 300 };

interface Settings {
  playerName: string;
  botSpeed: BotSpeed;
  botDelayMs: number;
  animations: boolean;
  tutorialDone: boolean;
  loaded: boolean;
  set: (
    patch: Partial<Pick<Settings, 'playerName' | 'botSpeed' | 'animations' | 'tutorialDone'>>,
  ) => void;
  load: () => Promise<void>;
}

export const useSettings = create<Settings>((set, get) => ({
  playerName: '',
  botSpeed: 'normal',
  botDelayMs: DELAYS.normal,
  animations: true,
  tutorialDone: false,
  loaded: false,
  set: (patch) => {
    const next = { ...patch, ...(patch.botSpeed ? { botDelayMs: DELAYS[patch.botSpeed] } : {}) };
    set(next);
    const { playerName, botSpeed, animations, tutorialDone } = { ...get(), ...next };
    void AsyncStorage.setItem(
      KEY,
      JSON.stringify({ playerName, botSpeed, animations, tutorialDone }),
    );
  },
  load: async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const data = JSON.parse(raw) as Partial<Settings>;
        const botSpeed = data.botSpeed && data.botSpeed in DELAYS ? data.botSpeed : 'normal';
        set({
          playerName: data.playerName ?? '',
          botSpeed,
          botDelayMs: DELAYS[botSpeed],
          animations: data.animations ?? true,
          tutorialDone: data.tutorialDone ?? false,
        });
      }
    } finally {
      set({ loaded: true });
    }
  },
}));
