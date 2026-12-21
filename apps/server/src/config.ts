// Server settings, all overridable through environment variables.

export interface ServerConfig {
  port: number;
  host: string;
  /** SQLite file; ':memory:' for tests. */
  dbPath: string;
  /** Seconds a player has to act before automatic moves are made. */
  turnSeconds: number;
  /** Seconds a disconnected player keeps their seat before a bot takes over. */
  reconnectSeconds: number;
  /** Delay before a bot acts, so humans can follow. */
  botDelayMs: number;
  /** Seconds an empty room stays in memory (game is saved and can be restored). */
  emptyRoomSeconds: number;
  /** Max room creations per IP per minute. */
  createPerMinute: number;
  /** Max game messages per client per second (Colyseus kicks above this). */
  messagesPerSecond: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  const n = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const level = process.env.LOG_LEVEL;
  return {
    port: num('PORT', 2567),
    host: process.env.HOST ?? '127.0.0.1',
    dbPath: process.env.DB_PATH ?? './rosayayla.sqlite',
    turnSeconds: num('TURN_SECONDS', 90),
    reconnectSeconds: num('RECONNECT_SECONDS', 120),
    botDelayMs: num('BOT_DELAY_MS', 900),
    emptyRoomSeconds: num('EMPTY_ROOM_SECONDS', 300),
    createPerMinute: num('CREATE_PER_MINUTE', 10),
    messagesPerSecond: num('MESSAGES_PER_SECOND', 20),
    logLevel: level === 'debug' || level === 'warn' || level === 'error' ? level : 'info',
    ...overrides,
  };
}
