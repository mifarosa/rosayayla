// Builds the Colyseus server with the game room and a small HTTP API:
//   GET  /health                 liveness + basic stats
//   POST /api/rooms              create a lobby, returns { code }
//   POST /api/rooms/:code/open   make sure the room is live (restores saved games)
// Clients then join with `joinById(code, { name, token })`.

import { randomBytes } from 'node:crypto';
import {
  createEndpoint,
  createRouter,
  defineRoom,
  defineServer,
  matchMaker,
  type Server,
} from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { loadConfig, type ServerConfig } from './config';
import { GameRoom, setRoomContext } from './GameRoom';
import { configureLog, log } from './log';
import { GameStore } from './store';
import { CODE_RE, newRoomCode, normalizeCode, RateLimiter } from './util';

export interface App {
  server: Server;
  store: GameStore;
  config: ServerConfig;
  listen(): Promise<void>;
  close(): Promise<void>;
}

const startedAt = Date.now();

function json(body: unknown, status = 200): Response {
  const text = JSON.stringify(body);
  return new Response(text, {
    status,
    headers: {
      'content-type': 'application/json',
      'content-length': String(Buffer.byteLength(text)),
    },
  });
}

function clientIp(req: Request | undefined): string {
  const fwd = req?.headers.get('x-forwarded-for');
  return fwd ? fwd.split(',')[0].trim() : 'direct';
}

async function isLive(code: string): Promise<boolean> {
  return (await matchMaker.getRoomById(code)) !== undefined;
}

export function createApp(overrides: Partial<ServerConfig> = {}, quiet = false): App {
  const config = loadConfig(overrides);
  configureLog(config.logLevel, quiet);
  const store = new GameStore(config.dbPath);
  const internalKey = randomBytes(24).toString('hex');
  setRoomContext({ config, store, internalKey });

  const createLimiter = new RateLimiter(config.createPerMinute, 60_000);
  const openLimiter = new RateLimiter(config.createPerMinute * 6, 60_000);

  const health = createEndpoint('/health', { method: 'GET' }, async () => {
    const mem = process.memoryUsage();
    const rooms = await matchMaker.query({});
    return json({
      ok: true,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      rooms: rooms.length,
      clients: rooms.reduce((n, r) => n + r.clients, 0),
      rssMB: Math.round(mem.rss / 1048576),
      heapMB: Math.round(mem.heapUsed / 1048576),
    });
  });

  const createRoom = createEndpoint('/api/rooms', { method: 'POST' }, async (ctx) => {
    if (!createLimiter.allow(clientIp(ctx.request))) return json({ error: 'rateLimited' }, 429);
    let code = newRoomCode();
    for (let i = 0; i < 20 && (store.has(code) || (await isLive(code))); i++) code = newRoomCode();
    await matchMaker.createRoom('game', { key: internalKey, code });
    return json({ code });
  });

  const openRoom = createEndpoint('/api/rooms/:code/open', { method: 'POST' }, async (ctx) => {
    if (!openLimiter.allow(clientIp(ctx.request))) return json({ error: 'rateLimited' }, 429);
    const code = normalizeCode(String(ctx.params.code ?? ''));
    if (!CODE_RE.test(code)) return json({ error: 'roomNotFound' }, 404);
    if (await isLive(code)) return json({ code });
    if (!store.has(code)) return json({ error: 'roomNotFound' }, 404);
    try {
      await matchMaker.createRoom('game', { key: internalKey, code, restore: true });
    } catch (err) {
      // Two clients may race to restore the same room.
      if (!(await isLive(code))) {
        log.error('restore failed', { room: code, err: String(err) });
        return json({ error: 'roomNotFound' }, 404);
      }
    }
    return json({ code });
  });

  const server = defineServer({
    transport: new WebSocketTransport({ pingInterval: 10_000, pingMaxRetries: 3 }),
    greet: false,
    gracefullyShutdown: false,
    rooms: { game: defineRoom(GameRoom) },
    routes: createRouter({ health, createRoom, openRoom }),
  });

  return {
    server,
    store,
    config,
    async listen() {
      await server.listen(config.port, config.host);
      log.info('server listening', {
        port: config.port,
        host: config.host,
        unfinishedGames: store.unfinishedCodes().length,
      });
    },
    async close() {
      await server.gracefullyShutdown(false);
      store.close();
    },
  };
}
