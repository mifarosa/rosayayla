// Memory check: N rooms with 4 human clients each playing at a human-ish pace
// against a running server. Usage:
//   node dist/main.js &   (BOT_DELAY_MS etc. as in production)
//   pnpm tsx scripts/load-test.ts http://127.0.0.1:2567 10 60
import { MSG } from '@rosayayla/game-core';
import { createRoomCode, TestPlayer, until } from '../test/helpers';

const [url = 'http://127.0.0.1:2567', roomsArg = '10', secondsArg = '60'] = process.argv.slice(2);
const rooms = Number(roomsArg);
const seconds = Number(secondsArg);

const players: TestPlayer[] = [];
for (let r = 0; r < rooms; r++) {
  const code = await createRoomCode(url);
  const table: TestPlayer[] = [];
  for (let i = 0; i < 4; i++) table.push(await new TestPlayer(url, `P${r}-${i}`).join(code));
  await until(() => table.every((p) => p.info?.seats.length === 4));
  table[0].room.send(MSG.settings, { players: 4, mode: 'full' });
  table[0].room.send(MSG.start);
  await until(() => table.every((p) => p.view !== null));
  for (const p of table) {
    p.delayMs = 400;
    p.play();
  }
  players.push(...table);
}

let peak = 0;
const started = Date.now();
while (Date.now() - started < seconds * 1000) {
  await new Promise((r) => setTimeout(r, 5000));
  const h = (await (await fetch(`${url}/health`)).json()) as {
    rssMB: number;
    heapMB: number;
    rooms: number;
    clients: number;
  };
  peak = Math.max(peak, h.rssMB);
  const finished = players.filter((p) => p.view?.phase === 'gameOver').length / 4;
  console.log(JSON.stringify({ ...h, finishedRooms: finished }));
}
console.log(`peak RSS ${peak} MB with ${rooms} rooms / ${players.length} clients`);
process.exit(0);
