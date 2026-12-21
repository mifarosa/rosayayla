import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MSG } from '@rosayayla/game-core';
import type { App } from '../src/app';
import { createRoomCode, openRoom, startApp, TestPlayer, until } from './helpers';

let app: (App & { url: string }) | null = null;
const dirs: string[] = [];

afterEach(async () => {
  await app?.close();
  app = null;
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function lobby(names: string[], settings: object = {}) {
  const code = await createRoomCode(app!.url);
  const players: TestPlayer[] = [];
  for (const n of names) players.push(await new TestPlayer(app!.url, n).join(code));
  await until(() => players.every((p) => p.info?.seats.length === names.length), 5000, 'lobby');
  players[0].room.send(MSG.settings, settings);
  return { code, players };
}

describe('online rooms', () => {
  it('plays a full game with three clients and a bot, without leaking hidden info', async () => {
    app = await startApp({ turnSeconds: 20 });
    const { code, players } = await lobby(['Ali', 'Banu', 'Cem'], {
      players: 4,
      mode: 'full',
      botKind: 'normal',
      fillBots: true,
    });
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    players[0].room.send(MSG.start);
    await until(() => players.every((p) => p.view !== null), 5000, 'start');
    expect(players[0].info?.seats.map((s) => s.kind)).toEqual(['human', 'human', 'human', 'bot']);
    for (const p of players) p.play();

    await until(() => players.every((p) => p.view?.phase === 'gameOver'), 100_000, 'game over');
    const winner = players[0].view!.winner;
    expect(winner).not.toBeNull();
    expect(players.every((p) => p.view!.winner === winner)).toBe(true);
    expect(app.store.recentResults(1)[0].winner).toBe(winner);
    expect(app.store.has(code)).toBe(false);

    // Hidden information: hands, dev cards and private events of others never arrive.
    for (const p of players) {
      const me = p.updates[0].view.me!;
      for (const u of p.updates) {
        if (u.view.phase === 'gameOver') continue;
        expect(u.view.me).toBe(me);
        u.view.players.forEach((pl, seat) => {
          if (seat === me) return;
          expect(pl.resources).toBeNull();
          expect(pl.devCards).toBeNull();
          expect(pl.newDevCards).toBeNull();
          expect(pl.totalPoints).toBeNull();
        });
        const raw = JSON.stringify(u.view);
        expect(raw).not.toContain('"rng"');
        expect(raw).not.toContain('"devDeck"');
        expect(raw).not.toContain('"eventDeck"');
        expect(raw).not.toContain('"seed"');
      }
      for (const e of p.events) {
        if (e.type === 'stolen' && e.thief !== me && e.victim !== me) expect(e.resource).toBeNull();
        if (e.type === 'devCardBought' && e.seat !== me) expect(e.card).toBeNull();
      }
    }
  }, 120_000);

  it('rejects malformed and out-of-turn messages', async () => {
    app = await startApp();
    const { players } = await lobby(['Ali', 'Banu'], { players: 3, fillBots: true });
    const [a, b] = players;
    b.room.send(MSG.start);
    await until(() => b.errors.includes('notHost'), 3000, 'notHost');
    a.room.send(MSG.start);
    await until(() => a.view !== null && b.view !== null, 3000, 'start');

    b.send({ type: 'buildHouse', vertex: 'x' });
    await until(() => b.errors.includes('invalidMessage'), 3000, 'invalid');
    b.send({ type: 'teleport' });
    await until(
      () => b.errors.filter((e) => e === 'invalidMessage').length === 2,
      3000,
      'invalid2',
    );
    b.send({ type: 'endTurn' });
    await until(() => b.errors.length === 4, 3000, 'rule error');
    expect(b.errors[3]).not.toBe('invalidMessage');
    // A third player cannot join a started game.
    await expect(new TestPlayer(app.url, 'Late').join(a.info!.code)).rejects.toThrow();
  });

  it('lets a dropped player back in; a bot holds the seat meanwhile', async () => {
    app = await startApp({ reconnectSeconds: 0.3, turnSeconds: 60 });
    const { code, players } = await lobby(['Ali', 'Banu'], { players: 3, fillBots: true });
    const [a, b] = players;
    a.room.send(MSG.start);
    await until(() => a.view !== null && b.view !== null, 3000, 'start');

    // Banu drops without consent.
    await b.room.leave(false);
    await until(() => a.info?.seats[1].connected === false, 3000, 'disconnected');
    await until(() => a.info?.seats[1].takenOver === true, 3000, 'bot takeover');
    a.play();
    const stepBefore = a.view!.step;
    await until(() => a.view!.step > stepBefore + 3, 10_000, 'game continues');

    // She comes back with the same device token (e.g. after a page reload).
    const back = await new TestPlayer(app.url, 'Banu', b.tok).join(code);
    await until(() => back.view !== null && back.info !== null, 3000, 'rejoined');
    expect(back.info!.you).toBe(1);
    expect(back.updates[0].initial).toBe(true);
    await until(() => a.info?.seats[1].takenOver === false, 3000, 'seat reclaimed');
    expect(a.info!.seats[1].connected).toBe(true);
  });

  it('plays automatically for a player whose turn timer ran out', async () => {
    app = await startApp({ turnSeconds: 0.3 });
    const { players } = await lobby(['Ali'], { players: 3, fillBots: true });
    const [a] = players;
    a.room.send(MSG.start);
    await until(() => a.view !== null, 3000, 'start');
    // Ali never acts: setup placements, rolls and turn ends happen on their behalf.
    await until(() => (a.view?.round ?? 0) >= 2, 20_000, 'rounds pass');
    expect(a.info!.turnEndsAt === null || typeof a.info!.turnEndsAt === 'number').toBe(true);
  }, 30_000);

  it('restores an unfinished game after a server restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rosayayla-'));
    dirs.push(dir);
    const dbPath = join(dir, 'db.sqlite');
    app = await startApp({ dbPath, turnSeconds: 0.2 });
    const { code, players } = await lobby(['Ali'], { players: 3, fillBots: true });
    const [a] = players;
    a.room.send(MSG.start);
    await until(() => (a.view?.round ?? 0) >= 1, 20_000, 'some turns');
    await a.room.leave(true);
    await app.close();

    app = await startApp({ dbPath, turnSeconds: 60 });
    expect(app.store.unfinishedCodes()).toContain(code);
    expect((await openRoom(app.url, 'ZZZZZZ')).status).toBe(404);
    expect((await openRoom(app.url, code)).status).toBe(200);
    const again = await new TestPlayer(app.url, 'Ali', a.tok).join(code);
    await until(() => again.view !== null, 3000, 'restored view');
    expect(again.view!.round).toBeGreaterThanOrEqual(1);
    expect(again.info!.status).toBe('playing');
  }, 40_000);

  it('rate limits room creation and serves /health', async () => {
    app = await startApp({ createPerMinute: 2 });
    const codes = [];
    for (let i = 0; i < 3; i++) {
      codes.push((await fetch(`${app.url}/api/rooms`, { method: 'POST' })).status);
    }
    expect(codes).toEqual([200, 200, 429]);
    const health = (await (await fetch(`${app.url}/health`)).json()) as {
      ok: boolean;
      rooms: number;
    };
    expect(health.ok).toBe(true);
    expect(health.rooms).toBe(2);
  });
});
