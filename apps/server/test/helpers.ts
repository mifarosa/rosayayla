import { randomBytes } from 'node:crypto';
import { Client, type Room } from '@colyseus/sdk';
import {
  autoDecide,
  botDecide,
  getWaitingPlayers,
  MSG,
  type GameEvent,
  type GameUpdate,
  type PlayerView,
  type RoomInfo,
} from '@rosayayla/game-core';
import { createApp, type App } from '../src/app';
import type { ServerConfig } from '../src/config';

let nextPort = 32000 + Math.floor(Math.random() * 2000);

export async function startApp(
  overrides: Partial<ServerConfig> = {},
): Promise<App & { url: string }> {
  const port = nextPort++;
  const app = createApp(
    {
      port,
      host: '127.0.0.1',
      dbPath: ':memory:',
      botDelayMs: 0,
      messagesPerSecond: 500,
      logLevel: process.env.DEBUG_SERVER ? 'debug' : 'warn',
      ...overrides,
    },
    !process.env.DEBUG_SERVER,
  );
  await app.listen();
  return Object.assign(app, { url: `http://127.0.0.1:${port}` });
}

export async function createRoomCode(url: string): Promise<string> {
  const res = await fetch(`${url}/api/rooms`, { method: 'POST' });
  const body = (await res.json()) as { code: string };
  return body.code;
}

export async function openRoom(url: string, code: string): Promise<Response> {
  return fetch(`${url}/api/rooms/${code}/open`, { method: 'POST' });
}

export const token = () => randomBytes(16).toString('hex');

/** A scripted online player: records everything it receives and can autoplay. */
export class TestPlayer {
  room!: Room;
  info: RoomInfo | null = null;
  view: PlayerView | null = null;
  updates: GameUpdate[] = [];
  events: GameEvent[] = [];
  errors: string[] = [];
  autoplay = false;
  /** Optional think time before each move (load tests). */
  delayMs = 0;
  private lastActedStep = -1;
  private lastFallbackStep = -1;

  constructor(
    public url: string,
    public name: string,
    public tok: string = token(),
  ) {}

  async join(code: string): Promise<this> {
    const client = new Client(this.url);
    this.room = await client.joinById(code, { name: this.name, token: this.tok });
    this.room.reconnection.enabled = false;
    this.room.onMessage(MSG.room, (info: RoomInfo) => {
      this.info = info;
    });
    this.room.onMessage(MSG.game, (u: GameUpdate) => {
      this.updates.push(u);
      this.events.push(...u.events);
      this.view = u.view;
      this.maybeAct();
    });
    this.room.onMessage(MSG.error, (e: { code: string }) => {
      this.errors.push(e.code);
      // A rejected bot move must not stall the test: fall back to the timeout policy.
      const v = this.view;
      if (
        this.autoplay &&
        v &&
        v.me !== null &&
        v.step !== this.lastFallbackStep &&
        getWaitingPlayers(v).includes(v.players[v.me].id)
      ) {
        this.lastFallbackStep = v.step;
        this.send(autoDecide(v, `fallback:${this.errors.length}`));
      }
    });
    return this;
  }

  send(action: object) {
    this.room.send(MSG.action, action);
  }

  play() {
    this.autoplay = true;
    this.maybeAct();
  }

  private maybeAct() {
    const v = this.view;
    if (!this.autoplay || !v || v.me === null || v.phase === 'gameOver') return;
    if (!getWaitingPlayers(v).includes(v.players[v.me].id)) return;
    if (v.step === this.lastActedStep) return;
    this.lastActedStep = v.step;
    const action = botDecide('normal', v, `test:${v.me}`);
    if (this.delayMs > 0) setTimeout(() => this.send(action), this.delayMs);
    else this.send(action);
  }
}

export async function until(cond: () => boolean, timeoutMs = 10_000, label = 'condition') {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error(`timeout waiting for ${label}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}
