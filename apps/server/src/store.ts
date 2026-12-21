// SQLite persistence: unfinished games are saved at every turn end and restored
// on demand after a restart; finished games keep a short summary.

import Database from 'better-sqlite3';
import type { BotKind, GameState } from '@rosayayla/game-core';
import type { RoomSettings } from './schemas';

export interface StoredSeat {
  name: string;
  /** sha256 of the player's device token; null for bot-fill seats. */
  tokenHash: string | null;
  /** Bot controlling the seat (fill bot or takeover), null for a human. */
  bot: BotKind | null;
  /** True when a bot only stands in for a disconnected human. */
  takenOver: boolean;
}

export interface StoredGame {
  code: string;
  settings: RoomSettings;
  seats: StoredSeat[];
  game: GameState;
}

export interface FinishedSummary {
  code: string;
  finishedAt: number;
  winner: number | null;
  rounds: number;
  players: { name: string; bot: boolean; points: number }[];
}

export class GameStore {
  private db: Database.Database;
  private stmts;

  constructor(path: string) {
    this.db = new Database(path);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS games (
        code TEXT PRIMARY KEY,
        updated_at INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS results (
        code TEXT NOT NULL,
        finished_at INTEGER NOT NULL,
        summary TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS results_finished ON results(finished_at);
    `);
    this.stmts = {
      save: this.db.prepare(
        'INSERT INTO games (code, updated_at, data) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET updated_at = excluded.updated_at, data = excluded.data',
      ),
      load: this.db.prepare<[string], { data: string }>('SELECT data FROM games WHERE code = ?'),
      has: this.db.prepare<[string], { n: number }>('SELECT 1 AS n FROM games WHERE code = ?'),
      remove: this.db.prepare('DELETE FROM games WHERE code = ?'),
      list: this.db.prepare<[], { code: string }>(
        'SELECT code FROM games ORDER BY updated_at DESC',
      ),
      finish: this.db.prepare('INSERT INTO results (code, finished_at, summary) VALUES (?, ?, ?)'),
      results: this.db.prepare<[number], { summary: string }>(
        'SELECT summary FROM results ORDER BY finished_at DESC LIMIT ?',
      ),
      prune: this.db.prepare('DELETE FROM games WHERE updated_at < ?'),
    };
  }

  save(g: StoredGame): void {
    this.stmts.save.run(g.code, Date.now(), JSON.stringify(g));
  }

  load(code: string): StoredGame | null {
    const row = this.stmts.load.get(code);
    return row ? (JSON.parse(row.data) as StoredGame) : null;
  }

  has(code: string): boolean {
    return this.stmts.has.get(code) !== undefined;
  }

  unfinishedCodes(): string[] {
    return this.stmts.list.all().map((r) => r.code);
  }

  /** Moves a game from the active table to the results table, atomically. */
  finish(summary: FinishedSummary): void {
    this.db.transaction(() => {
      this.stmts.remove.run(summary.code);
      this.stmts.finish.run(summary.code, summary.finishedAt, JSON.stringify(summary));
    })();
  }

  recentResults(limit = 20): FinishedSummary[] {
    return this.stmts.results.all(limit).map((r) => JSON.parse(r.summary) as FinishedSummary);
  }

  /** Drops unfinished games nobody touched for `days` days. */
  pruneStale(days: number): number {
    return this.stmts.prune.run(Date.now() - days * 86_400_000).changes;
  }

  close(): void {
    this.db.close();
  }
}
