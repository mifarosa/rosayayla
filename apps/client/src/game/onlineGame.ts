// Online game client: talks to the authoritative server, mirrors the received
// view/room info into a zustand store and rejoins automatically after drops.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { Client, type Room } from '@colyseus/sdk';
import {
  errorText,
  MSG,
  tr,
  type Action,
  type GameEvent,
  type GameUpdate,
  type OnlineSettings,
  type PlayerView,
  type RoomInfo,
} from '@rosayayla/game-core';
import type { LogEntry } from './controller';
import { eventText } from './logText';

const IDENTITY_KEY = 'rosayayla.online.v1';
const LAST_ROOM_KEY = 'rosayayla.online.lastRoom';
const LOG_LIMIT = 150;

/** HTTP base of the game server (Colyseus + /api), e.g. https://host/ws. */
export function serverUrl(): string {
  const env = process.env.EXPO_PUBLIC_SERVER_URL;
  if (env) return env.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof location !== 'undefined' && !__DEV__) {
    return `${location.origin}/ws`;
  }
  return 'http://localhost:2567';
}

/** Public web address used in shareable room links. */
export function shareLink(code: string): string {
  const env = process.env.EXPO_PUBLIC_WEB_URL;
  const base =
    env ??
    (Platform.OS === 'web' && typeof location !== 'undefined'
      ? location.origin
      : 'https://rosayayla.mifarosa.com');
  return `${base.replace(/\/$/, '')}/online?code=${code}`;
}

function randomToken(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 32; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

/** Device identity (designed so a real account id can replace it later). */
async function deviceToken(): Promise<string> {
  const raw = await AsyncStorage.getItem(IDENTITY_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { token?: string };
      if (parsed.token) return parsed.token;
    } catch {
      // fall through and create a new identity
    }
  }
  const token = randomToken();
  await AsyncStorage.setItem(IDENTITY_KEY, JSON.stringify({ token }));
  return token;
}

export async function lastRoomCode(): Promise<string | null> {
  return AsyncStorage.getItem(LAST_ROOM_KEY);
}

async function post(path: string): Promise<{ code?: string; error?: string }> {
  try {
    const res = await fetch(`${serverUrl()}${path}`, { method: 'POST' });
    return (await res.json()) as { code?: string; error?: string };
  } catch {
    return { error: 'serverUnavailable' };
  }
}

type Phase = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed';

interface OnlineStore {
  phase: Phase;
  code: string | null;
  info: RoomInfo | null;
  view: PlayerView | null;
  log: LogEntry[];
  lastEvents: GameEvent[];
  eventSeq: number;
  error: string | null;
  create: (name: string) => Promise<string | null>;
  join: (code: string, name: string) => Promise<boolean>;
  leave: () => void;
  dispatch: (action: Action) => void;
  updateSettings: (patch: Partial<OnlineSettings>) => void;
  start: () => void;
  clearError: () => void;
}

let room: Room | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let wanted: { code: string; name: string } | null = null;
let logId = 0;

function messageFor(code: string): string {
  if (code === 'serverUnavailable') return tr.ui.serverUnavailable;
  return errorText(code);
}

export const useOnlineGame = create<OnlineStore>((set, get) => {
  const appendLog = (events: GameEvent[], view: PlayerView, reset: boolean) => {
    const lines = events
      .map((e) => eventText(e, view))
      .filter((t): t is string => !!t)
      .map((text) => ({ id: ++logId, text }));
    return [...(reset ? [] : get().log), ...lines].slice(-LOG_LIMIT);
  };

  const scheduleRetry = (attempt: number) => {
    if (retryTimer) clearTimeout(retryTimer);
    const delay = Math.min(10_000, 1000 * 2 ** attempt);
    retryTimer = setTimeout(() => void connect(attempt + 1), delay);
  };

  const connect = async (attempt: number): Promise<boolean> => {
    if (!wanted) return false;
    const { code, name } = wanted;
    set({ phase: attempt === 0 ? 'connecting' : 'reconnecting' });
    const opened = await post(`/api/rooms/${code}/open`);
    if (opened.error) {
      if (opened.error === 'roomNotFound' || opened.error === 'rateLimited') {
        set({ phase: 'failed', error: messageFor(opened.error) });
        return false;
      }
      scheduleRetry(attempt);
      return false;
    }
    try {
      const client = new Client(serverUrl());
      const r = await client.joinById(code, { name, token: await deviceToken() });
      if (wanted?.code !== code) {
        void r.leave(true);
        return false;
      }
      r.reconnection.enabled = false;
      room = r;
      void AsyncStorage.setItem(LAST_ROOM_KEY, code);
      r.onMessage(MSG.room, (info: RoomInfo) => set({ info }));
      r.onMessage(MSG.game, (u: GameUpdate) => {
        set({
          view: u.view,
          log: appendLog(u.initial ? u.events.slice(-60) : u.events, u.view, !!u.initial),
          lastEvents: u.initial ? [] : u.events,
          eventSeq: get().eventSeq + 1,
          error: null,
        });
        if (u.view.phase === 'gameOver') void AsyncStorage.removeItem(LAST_ROOM_KEY);
      });
      r.onMessage(MSG.error, (e: { code: string }) => set({ error: messageFor(e.code) }));
      r.onLeave((closeCode: number) => {
        if (room !== r) return;
        room = null;
        // 4000: we left on purpose; 4100: another tab or device took over this seat.
        if (!wanted || closeCode === 4000 || closeCode === 4100) return;
        set({ phase: 'reconnecting' });
        scheduleRetry(0);
      });
      set({ phase: 'connected', code, error: null });
      return true;
    } catch (err) {
      const msg = String((err as Error)?.message ?? err);
      if (/gameStarted|roomFull|invalidJoin/.test(msg)) {
        const code2 = msg.includes('gameStarted')
          ? 'gameStarted'
          : msg.includes('roomFull')
            ? 'roomFull'
            : 'invalidMessage';
        set({ phase: 'failed', error: messageFor(code2) });
        wanted = null;
        return false;
      }
      scheduleRetry(attempt);
      return false;
    }
  };

  return {
    phase: 'idle',
    code: null,
    info: null,
    view: null,
    log: [],
    lastEvents: [],
    eventSeq: 0,
    error: null,
    create: async (name) => {
      const res = await post('/api/rooms');
      if (!res.code) {
        set({ error: messageFor(res.error ?? 'serverUnavailable') });
        return null;
      }
      return (await get().join(res.code, name)) ? res.code : null;
    },
    join: async (code, name) => {
      get().leave();
      wanted = { code: code.trim().toUpperCase(), name: name.trim() || tr.ui.defaultName };
      set({ code: wanted.code, info: null, view: null, log: [], lastEvents: [], error: null });
      return connect(0);
    },
    leave: () => {
      wanted = null;
      if (retryTimer) clearTimeout(retryTimer);
      const r = room;
      room = null;
      if (r) void r.leave(true);
      set({ phase: 'idle', info: null, view: null, code: null });
    },
    dispatch: (action) => {
      if (!room) {
        set({ error: tr.errors.connectionLost });
        return;
      }
      room.send(MSG.action, action);
    },
    updateSettings: (patch) => room?.send(MSG.settings, patch),
    start: () => room?.send(MSG.start),
    clearError: () => set({ error: null }),
  };
});
