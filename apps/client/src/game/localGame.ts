// Single-player game against bots: holds the full GameState locally, runs bot
// moves with a short visible delay and autosaves to AsyncStorage.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  applyAction,
  botDecide,
  createGame,
  errorText,
  filterEventsForSeat,
  getPlayerView,
  getWaitingPlayers,
  seatOf,
  tr,
  type Action,
  type BotKind,
  type GameEvent,
  type GameMode,
  type GameState,
} from '@rosayayla/game-core';
import type { LogEntry } from './controller';
import { eventText } from './logText';
import { useSettings } from './settings';

export const SAVE_KEY = 'rosayayla.save.v1';
const LOG_LIMIT = 150;

export interface NewGameOptions {
  playerName: string;
  players: number;
  mode: GameMode;
  difficulty: BotKind;
  board: 'random' | 'starter';
  seed?: string;
  /** Tutorial: fixed seed and starter board. */
  tutorial?: boolean;
}

interface SavedGame {
  game: GameState;
  bots: (BotKind | null)[];
  humanId: string;
  log: LogEntry[];
  tutorial?: boolean;
}

interface LocalGameStore {
  game: GameState | null;
  bots: (BotKind | null)[];
  humanId: string;
  log: LogEntry[];
  lastEvents: GameEvent[];
  eventSeq: number;
  error: string | null;
  tutorial: boolean;
  start: (opts: NewGameOptions) => void;
  resume: () => Promise<boolean>;
  dispatch: (action: Action) => void;
  abandon: () => Promise<void>;
  clearError: () => void;
}

let botTimer: ReturnType<typeof setTimeout> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let logId = 0;

function appendLog(
  log: LogEntry[],
  events: GameEvent[],
  state: GameState,
  humanId: string,
): LogEntry[] {
  const view = getPlayerView(state, humanId);
  const mine = filterEventsForSeat(events, view.me);
  const lines = mine
    .map((e) => eventText(e, view))
    .filter((t): t is string => !!t)
    .map((text) => ({ id: ++logId, text }));
  return [...log, ...lines].slice(-LOG_LIMIT);
}

export function hasSavedGame(): Promise<boolean> {
  return AsyncStorage.getItem(SAVE_KEY).then((x) => x !== null);
}

export const useLocalGame = create<LocalGameStore>((set, get) => {
  const persist = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const { game, bots, humanId, log, tutorial } = get();
      if (!game) return;
      if (game.phase === 'gameOver') {
        void AsyncStorage.removeItem(SAVE_KEY);
        return;
      }
      const data: SavedGame = { game, bots, humanId, log, tutorial };
      void AsyncStorage.setItem(SAVE_KEY, JSON.stringify(data));
    }, 250);
  };

  const applyAndRecord = (action: Action): boolean => {
    const { game, humanId, log } = get();
    if (!game) return false;
    const res = applyAction(game, action);
    if (!res.ok) {
      set({ error: errorText(res.error) });
      return false;
    }
    const seat = seatOf(res.state, humanId);
    set({
      game: res.state,
      log: appendLog(log, res.events, res.state, humanId),
      lastEvents: filterEventsForSeat(res.events, seat),
      eventSeq: get().eventSeq + 1,
      error: null,
    });
    persist();
    return true;
  };

  const schedule = () => {
    if (botTimer) clearTimeout(botTimer);
    const { game, bots } = get();
    if (!game || game.phase === 'gameOver') return;
    const waiting = getWaitingPlayers(game);
    const botId = waiting.find((id) => bots[seatOf(game, id)] !== null);
    if (!botId) return;
    const seat = seatOf(game, botId);
    const quick = game.pending.length > 0 || game.tradeOffer !== null;
    const base = useSettings.getState().botDelayMs;
    botTimer = setTimeout(
      () => {
        const current = get().game;
        if (!current || current !== game) return;
        const view = getPlayerView(current, botId);
        let action: Action;
        try {
          action = botDecide(bots[seat]!, view, `${current.seed}:${seat}`);
        } catch {
          action = { player: botId, type: 'endTurn' };
        }
        if (!applyAndRecord(action)) {
          // Never let a bot stall the game.
          applyAndRecord({ player: botId, type: 'endTurn' });
        }
        schedule();
      },
      quick ? Math.min(base, 450) : base,
    );
  };

  return {
    game: null,
    bots: [],
    humanId: 'you',
    log: [],
    lastEvents: [],
    eventSeq: 0,
    error: null,
    tutorial: false,
    start: (opts) => {
      if (botTimer) clearTimeout(botTimer);
      const humanId = 'you';
      const names = [...tr.botNames];
      const seed = opts.seed ?? `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
      const players = Array.from({ length: opts.players }, (_, i) =>
        i === 0
          ? { id: humanId, name: opts.playerName.trim() || tr.ui.defaultName }
          : { id: `bot${i}`, name: names[(i - 1 + seed.length) % names.length] },
      );
      const game = createGame({ players, mode: opts.mode, seed, board: opts.board });
      const bots: (BotKind | null)[] = players.map((_, i) => (i === 0 ? null : opts.difficulty));
      set({
        game,
        bots,
        humanId,
        log: [{ id: ++logId, text: tr.log.gameStarted }],
        lastEvents: [],
        eventSeq: 0,
        error: null,
        tutorial: !!opts.tutorial,
      });
      persist();
      schedule();
    },
    resume: async () => {
      const raw = await AsyncStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      try {
        const data = JSON.parse(raw) as SavedGame;
        if (!data.game || data.game.version !== 1) return false;
        logId = Math.max(logId, ...data.log.map((l) => l.id), 0);
        set({
          game: data.game,
          bots: data.bots,
          humanId: data.humanId,
          log: data.log,
          lastEvents: [],
          eventSeq: 0,
          error: null,
          tutorial: !!data.tutorial,
        });
        schedule();
        return true;
      } catch {
        return false;
      }
    },
    dispatch: (action) => {
      if (applyAndRecord(action)) schedule();
    },
    abandon: async () => {
      if (botTimer) clearTimeout(botTimer);
      set({ game: null, log: [], lastEvents: [] });
      await AsyncStorage.removeItem(SAVE_KEY);
    },
    clearError: () => set({ error: null }),
  };
});
