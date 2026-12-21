// UI-facing contract shared by the local (vs bots) and online game screens.

import type { Action, GameEvent, PlayerId, PlayerView } from '@rosayayla/game-core';

export interface LogEntry {
  id: number;
  text: string;
}

export interface GameController {
  view: PlayerView | null;
  me: PlayerId;
  log: LogEntry[];
  /** Events of the latest applied action(s), already filtered for this player. */
  lastEvents: GameEvent[];
  /** Increments whenever new events arrive (drives animations). */
  eventSeq: number;
  error: string | null;
  /** Seats controlled by a bot (for labels). */
  botSeats: boolean[];
  /** Online only: epoch ms when the current turn timer ends. */
  turnEndsAt?: number | null;
  connection?: 'connected' | 'reconnecting' | 'offline';
  dispatch: (action: Action) => void;
  clearError: () => void;
}
