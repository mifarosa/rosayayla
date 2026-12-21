// Wire types shared by the online client and the server (types only, JSON safe).

import type { BotKind } from './bots';
import type { GameEvent, GameMode, Seat } from './types';
import type { PlayerView } from './view-types';

export interface OnlineSettings {
  players: 3 | 4;
  mode: GameMode;
  botKind: BotKind;
  /** Fill empty seats with bots when the host starts. */
  fillBots: boolean;
}

export interface SeatInfo {
  name: string;
  kind: 'human' | 'bot';
  /** Humans only: currently connected. */
  connected: boolean;
  /** A bot is playing for a disconnected human. */
  takenOver: boolean;
}

export interface RoomInfo {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  settings: OnlineSettings;
  seats: SeatInfo[];
  hostSeat: number;
  /** The receiving client's seat. */
  you: Seat;
  /** Epoch ms at which automatic moves are made for the waiting humans. */
  turnEndsAt: number | null;
}

export interface GameUpdate {
  view: PlayerView;
  /** New events since the previous update, filtered for the receiver. */
  events: GameEvent[];
  /** On (re)join: recent history so the log can be rebuilt. */
  initial?: boolean;
}

/** Message names (client → server and server → client). */
export const MSG = {
  action: 'action',
  settings: 'settings',
  start: 'start',
  room: 'room',
  game: 'game',
  error: 'error',
} as const;
