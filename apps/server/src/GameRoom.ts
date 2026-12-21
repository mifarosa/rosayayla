// One online table: lobby (seats + host settings), then an authoritative game.
// Clients only send intents; every action goes through zod and applyAction, and
// each client receives its own getPlayerView so hidden information never leaks.

import { Room, type Client } from '@colyseus/core';
import {
  applyAction,
  autoDecide,
  botDecide,
  createGame,
  filterEventsForSeat,
  getPlayerView,
  getWaitingPlayers,
  MSG,
  scoreBreakdown,
  seatOf,
  tr,
  type Action,
  type GameEvent,
  type GameState,
  type GameUpdate,
  type RoomInfo,
} from '@rosayayla/game-core';
import type { ServerConfig } from './config';
import { log } from './log';
import { actionSchema, joinSchema, settingsSchema, type RoomSettings } from './schemas';
import type { GameStore, StoredSeat } from './store';
import { hashToken, RateLimiter } from './util';

/** Wiring provided once by the app (rooms are created by the matchmaker). */
export interface RoomContext {
  config: ServerConfig;
  store: GameStore;
  /** Secret per process: only the server's own HTTP API may create rooms. */
  internalKey: string;
}

let context: RoomContext | null = null;
export function setRoomContext(c: RoomContext): void {
  context = c;
}

export interface CreateOptions {
  key: string;
  code: string;
  restore?: boolean;
}

interface Seat extends StoredSeat {
  /** Connected Colyseus client, if any. */
  client: Client | null;
}

const HISTORY_LIMIT = 80;
/** Close codes sent to clients (custom range). */
export const CLOSE_REPLACED = 4100;
export const CLOSE_FLOODING = 4101;
const DEFAULT_SETTINGS: RoomSettings = {
  players: 4,
  mode: 'full',
  botKind: 'normal',
  fillBots: true,
};

export class GameRoom extends Room {
  private ctx!: RoomContext;
  private code = '';
  private status: RoomInfo['status'] = 'lobby';
  private settings: RoomSettings = { ...DEFAULT_SETTINGS };
  private seats: Seat[] = [];
  private host = 0;
  private game: GameState | null = null;
  /** Recent events (unfiltered) for rebuilding logs on rejoin. */
  private history: GameEvent[] = [];
  private botTimer: { clear(): void } | null = null;
  private turnTimer: { clear(): void } | null = null;
  private turnKey = '';
  private turnEndsAt: number | null = null;
  private takeoverTimers = new Map<number, { clear(): void }>();
  private emptyTimer: { clear(): void } | null = null;
  private limiter!: RateLimiter;
  private timers = new Set<ReturnType<typeof setTimeout>>();

  override onCreate(options: CreateOptions) {
    if (!context || options?.key !== context.internalKey) throw new Error('forbidden');
    this.ctx = context;
    this.code = options.code;
    this.roomId = options.code;
    this.autoDispose = false;
    this.maxClients = 4;
    // Colyseus' own limiter relies on the room clock, which is idle here.
    this.maxMessagesPerSecond = Infinity;
    this.limiter = new RateLimiter(this.ctx.config.messagesPerSecond, 1000);
    void this.setPrivate(true);

    if (options.restore) {
      const saved = this.ctx.store.load(options.code);
      if (!saved) throw new Error('roomNotFound');
      this.settings = saved.settings;
      this.seats = saved.seats.map((s) => ({ ...s, client: null }));
      this.game = saved.game;
      this.status = 'playing';
      log.info('room restored', { room: this.code, step: saved.game.step });
    } else {
      log.info('room created', { room: this.code });
    }

    this.onMessage(
      MSG.action,
      (client, raw) => this.guard(client) && this.handleAction(client, raw),
    );
    this.onMessage(
      MSG.settings,
      (client, raw) => this.guard(client) && this.handleSettings(client, raw),
    );
    this.onMessage(MSG.start, (client) => this.guard(client) && this.handleStart(client));
    this.onMessage('*', (client) => this.guard(client) && this.sendError(client, 'invalidMessage'));
    this.armEmptyTimer();
  }

  override onJoin(client: Client, rawOptions: unknown) {
    const parsed = joinSchema.safeParse(rawOptions);
    if (!parsed.success) throw new Error('invalidJoin');
    const { name, token } = parsed.data;
    const tokenHash = hashToken(token);

    let seat = this.seats.findIndex((s) => s.tokenHash === tokenHash);
    if (seat >= 0) {
      // Rejoin: the newest connection wins.
      const old = this.seats[seat].client;
      if (old && old !== client) old.leave(CLOSE_REPLACED);
      this.reclaimSeat(seat);
    } else {
      if (this.status !== 'lobby') throw new Error('gameStarted');
      if (this.seats.length >= this.settings.players) throw new Error('roomFull');
      seat = this.seats.length;
      this.seats.push({ name, tokenHash, bot: null, takenOver: false, client: null });
    }
    if (this.status === 'lobby') this.seats[seat].name = name;
    this.seats[seat].client = client;
    client.userData = { seat };
    this.clearEmptyTimer();
    log.info('player joined', { room: this.code, seat, status: this.status });

    this.broadcastRoom();
    if (this.game) {
      this.sendGame(client, seat, this.history, true);
      this.scheduleBots();
      this.updateTurnTimer();
    }
  }

  override onLeave(client: Client, code?: number) {
    const seat = this.seatOfClient(client);
    if (seat < 0) return;
    this.seats[seat].client = null;
    const consented = code === 4000; // CloseCode.CONSENTED
    log.info('player left', { room: this.code, seat, code });

    if (this.status === 'lobby') {
      this.seats.splice(seat, 1);
      this.seats.forEach((s, i) => {
        if (s.client) s.client.userData = { seat: i };
      });
      if (this.host >= this.seats.length || this.host === seat) this.host = 0;
      else if (this.host > seat) this.host--;
    } else if (this.status === 'playing' && !this.seats[seat].bot) {
      // Keep the seat for a while; afterwards a `normal` bot plays until they return.
      const wait = consented ? 0 : this.ctx.config.reconnectSeconds * 1000;
      this.takeoverTimers.get(seat)?.clear();
      this.takeoverTimers.set(
        seat,
        this.later(() => this.takeOver(seat), wait),
      );
    }
    this.broadcastRoom();
    this.armEmptyTimer();
  }

  override onDispose() {
    if (!this.ctx) return;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.persist();
    log.info('room disposed', { room: this.code });
  }

  // ---------------------------------------------------------------------------
  // Messages
  // ---------------------------------------------------------------------------

  /** Per-client flood protection: clients above the budget are disconnected. */
  private guard(client: Client): boolean {
    if (this.limiter.allow(client.sessionId)) return true;
    log.warn('client flooding, disconnecting', { room: this.code, session: client.sessionId });
    client.leave(CLOSE_FLOODING);
    return false;
  }

  private handleAction(client: Client, raw: unknown) {
    const seat = this.seatOfClient(client);
    if (!this.game || seat < 0) return this.sendError(client, 'gameNotStarted');
    const parsed = actionSchema.safeParse(raw);
    if (!parsed.success) return this.sendError(client, 'invalidMessage');
    const action = { ...parsed.data, player: this.game.players[seat].id } as Action;
    // apply() reports rule errors to the sender itself.
    const error = this.apply(action);
    log.debug('action', { room: this.code, seat, type: action.type, step: this.game.step, error });
  }

  private handleSettings(client: Client, raw: unknown) {
    const seat = this.seatOfClient(client);
    if (seat !== this.host) return this.sendError(client, 'notHost');
    if (this.status !== 'lobby') return this.sendError(client, 'gameStarted');
    const parsed = settingsSchema.safeParse(raw);
    if (!parsed.success) return this.sendError(client, 'invalidMessage');
    const next = { ...this.settings, ...parsed.data };
    if (next.players < this.seats.length) return this.sendError(client, 'roomFull');
    this.settings = next;
    this.broadcastRoom();
  }

  private handleStart(client: Client) {
    const seat = this.seatOfClient(client);
    if (seat !== this.host) return this.sendError(client, 'notHost');
    if (this.status !== 'lobby') return this.sendError(client, 'gameStarted');
    const missing = this.settings.players - this.seats.length;
    if (missing > 0 && !this.settings.fillBots) return this.sendError(client, 'notEnoughPlayers');

    const botNames = tr.botNames.filter((n) => !this.seats.some((s) => s.name === n));
    for (let i = 0; i < missing; i++) {
      this.seats.push({
        name: botNames[i % botNames.length],
        tokenHash: null,
        bot: this.settings.botKind,
        takenOver: false,
        client: null,
      });
    }
    this.game = createGame({
      players: this.seats.map((s, i) => ({ id: `s${i}`, name: s.name })),
      mode: this.settings.mode,
      seed: `${this.code}-${Date.now()}`,
      board: 'random',
    });
    this.status = 'playing';
    this.history = [{ type: 'gameStarted' }];
    log.info('game started', { room: this.code, humans: this.humanCount() });
    this.persist();
    this.broadcastRoom();
    this.broadcastGame(this.history, true);
    this.afterChange();
  }

  // ---------------------------------------------------------------------------
  // Game flow
  // ---------------------------------------------------------------------------

  /** Applies an action, broadcasts views, persists at turn end. */
  private apply(action: Action, quiet = false): string | null {
    const before = this.game!;
    const res = applyAction(before, action);
    if (!res.ok) {
      if (!quiet) {
        const seat = seatOf(before, action.player);
        const client = this.seats[seat]?.client;
        if (client) this.sendError(client, res.error);
      }
      return res.error;
    }
    this.game = res.state;
    this.history = [...this.history, ...res.events].slice(-HISTORY_LIMIT);
    this.broadcastGame(res.events, false);
    if (res.state.turn !== before.turn || res.state.phase === 'gameOver') this.persist();
    if (res.state.phase === 'gameOver') this.finish();
    else this.afterChange();
    return null;
  }

  private afterChange() {
    this.updateTurnTimer();
    this.scheduleBots();
  }

  private scheduleBots() {
    this.botTimer?.clear();
    this.botTimer = null;
    const game = this.game;
    if (!game || this.status !== 'playing' || this.connectedCount() === 0) return;
    // Bots act for their seats; a disconnected human only auto-declines trade offers
    // (anything else waits for the turn timer or the bot takeover).
    const waiting = getWaitingPlayers(game);
    const botId =
      waiting.find((id) => this.seats[seatOf(game, id)].bot) ??
      (game.tradeOffer
        ? waiting.find((id) => {
            const seat = this.seats[seatOf(game, id)];
            return !seat.client && seatOf(game, id) !== game.tradeOffer!.from;
          })
        : undefined);
    if (!botId) return;
    const quick = game.pending.length > 0 || game.tradeOffer !== null;
    const delay = quick ? Math.min(this.ctx.config.botDelayMs, 450) : this.ctx.config.botDelayMs;
    this.botTimer = this.later(() => {
      if (this.game !== game) return;
      const seat = seatOf(game, botId);
      const kind = this.seats[seat].bot;
      const view = getPlayerView(game, botId);
      const candidates: (() => Action)[] = [
        () => (kind ? botDecide(kind, view, `${game.seed}:${seat}`) : autoDecide(view, game.seed)),
        () => autoDecide(view, `${game.seed}:${seat}:fallback`),
        () => ({ player: botId, type: 'endTurn' }),
      ];
      for (const make of candidates) {
        let action: Action;
        try {
          action = make();
        } catch {
          continue;
        }
        const error = this.apply(action, true);
        if (error === null) return;
        log.warn('bot action rejected', {
          room: this.code,
          seat,
          step: game.step,
          action: action.type,
          error,
        });
      }
      log.error('bot stalled', { room: this.code, seat, step: game.step });
    }, delay);
  }

  /** The timer restarts whenever the situation (turn, phase, pending, offer) changes. */
  private updateTurnTimer() {
    const game = this.game;
    if (!game || this.status !== 'playing') return;
    const humansWaiting = getWaitingPlayers(game).filter((id) => !this.seats[seatOf(game, id)].bot);
    const key = humansWaiting.length
      ? `${game.turn}:${game.current}:${game.phase}:${game.pending.length}:${game.tradeOffer ? 1 : 0}:${humansWaiting.join(',')}`
      : '';
    if (key === this.turnKey) return;
    this.turnKey = key;
    this.turnTimer?.clear();
    this.turnTimer = null;
    const previous = this.turnEndsAt;
    if (!key) {
      this.turnEndsAt = null;
    } else {
      const ms = this.ctx.config.turnSeconds * 1000;
      this.turnEndsAt = Date.now() + ms;
      this.turnTimer = this.later(() => this.onTurnTimeout(), ms);
    }
    if (previous !== this.turnEndsAt) this.broadcastRoom();
  }

  private onTurnTimeout() {
    const game = this.game;
    if (!game) return;
    this.turnKey = '';
    const waiting = getWaitingPlayers(game).filter((id) => !this.seats[seatOf(game, id)].bot);
    log.info('turn timeout', { room: this.code, seats: waiting });
    for (const id of waiting) {
      if (!this.game || this.game.phase === 'gameOver') break;
      // Several automatic steps may be needed (e.g. roll, then end turn).
      for (let i = 0; i < 4; i++) {
        const cur = this.game;
        if (!cur || !getWaitingPlayers(cur).includes(id)) break;
        let action: Action;
        try {
          action = autoDecide(getPlayerView(cur, id), `${cur.seed}:timeout`);
        } catch (err) {
          log.warn('no automatic action', { room: this.code, player: id, err: String(err) });
          break;
        }
        const error = this.apply(action, true);
        if (error !== null) {
          log.warn('automatic action rejected', { room: this.code, player: id, action, error });
          break;
        }
        if (action.type === 'endTurn' || action.type === 'respondTrade') break;
      }
    }
    this.updateTurnTimer();
  }

  private takeOver(seat: number) {
    this.takeoverTimers.delete(seat);
    const s = this.seats[seat];
    if (!s || s.client || s.bot || this.status !== 'playing') return;
    s.bot = 'normal';
    s.takenOver = true;
    log.info('bot took over', { room: this.code, seat });
    this.broadcastRoom();
    this.turnKey = '';
    this.afterChange();
  }

  private reclaimSeat(seat: number) {
    this.takeoverTimers.get(seat)?.clear();
    this.takeoverTimers.delete(seat);
    const s = this.seats[seat];
    if (s.takenOver) {
      s.bot = null;
      s.takenOver = false;
      this.turnKey = '';
      log.info('player reclaimed seat', { room: this.code, seat });
    }
  }

  private finish() {
    const game = this.game!;
    this.status = 'finished';
    this.botTimer?.clear();
    this.turnTimer?.clear();
    this.turnEndsAt = null;
    const scores = scoreBreakdown(game);
    this.ctx.store.finish({
      code: this.code,
      finishedAt: Date.now(),
      winner: game.winner,
      rounds: game.round,
      players: this.seats.map((s, i) => ({
        name: s.name,
        bot: s.tokenHash === null,
        points: scores[i].total,
      })),
    });
    log.info('game finished', { room: this.code, winner: game.winner, rounds: game.round });
    this.broadcastRoom();
    this.armEmptyTimer();
  }

  private persist() {
    if (!this.game || this.status !== 'playing') return;
    try {
      this.ctx.store.save({
        code: this.code,
        settings: this.settings,
        seats: this.seats.map(({ client: _c, ...s }) => s),
        game: this.game,
      });
    } catch (err) {
      log.error('save failed', { room: this.code, err: String(err) });
    }
  }

  // ---------------------------------------------------------------------------
  // Sending
  // ---------------------------------------------------------------------------

  private roomInfo(you: number): RoomInfo {
    return {
      code: this.code,
      status: this.status,
      settings: this.settings,
      seats: this.seats.map((s) => ({
        name: s.name,
        kind: s.tokenHash === null ? 'bot' : 'human',
        connected: s.client !== null,
        takenOver: s.takenOver,
      })),
      hostSeat: this.host,
      you,
      turnEndsAt: this.turnEndsAt,
    };
  }

  private broadcastRoom() {
    for (const c of this.clients) {
      const seat = this.seatOfClient(c);
      if (seat >= 0) c.send(MSG.room, this.roomInfo(seat));
    }
  }

  private sendGame(client: Client, seat: number, events: GameEvent[], initial: boolean) {
    const game = this.game!;
    const msg: GameUpdate = {
      view: getPlayerView(game, game.players[seat].id),
      events: filterEventsForSeat(events, seat),
      initial,
    };
    client.send(MSG.game, msg);
  }

  private broadcastGame(events: GameEvent[], initial: boolean) {
    for (const c of this.clients) {
      const seat = this.seatOfClient(c);
      if (seat >= 0) this.sendGame(c, seat, events, initial);
    }
  }

  private sendError(client: Client, code: string) {
    client.send(MSG.error, { code });
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private seatOfClient(client: Client): number {
    const seat = (client.userData as { seat?: number } | undefined)?.seat;
    return typeof seat === 'number' && this.seats[seat]?.client === client ? seat : -1;
  }

  private connectedCount() {
    return this.seats.filter((s) => s.client).length;
  }

  private humanCount() {
    return this.seats.filter((s) => s.tokenHash !== null).length;
  }

  /** Empty rooms are dropped after a grace period; running games stay saved. */
  private armEmptyTimer() {
    if (this.connectedCount() > 0) return;
    this.clearEmptyTimer();
    const seconds = this.status === 'lobby' ? 60 : this.ctx.config.emptyRoomSeconds;
    this.emptyTimer = this.later(() => {
      if (this.connectedCount() === 0) void this.disconnect();
    }, seconds * 1000);
  }

  /** Plain timers: the room has no synchronized state, so its clock does not tick. */
  private later(fn: () => void, ms: number): { clear(): void } {
    const handle = setTimeout(() => {
      this.timers.delete(handle);
      try {
        fn();
      } catch (err) {
        log.error('timer failed', { room: this.code, err: String(err) });
      }
    }, ms);
    this.timers.add(handle);
    return {
      clear: () => {
        clearTimeout(handle);
        this.timers.delete(handle);
      },
    };
  }

  private clearEmptyTimer() {
    this.emptyTimer?.clear();
    this.emptyTimer = null;
  }
}
