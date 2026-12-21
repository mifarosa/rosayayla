// Simulation CLI (Node only; not part of the game-core library entry).
// Usage: pnpm sim --games 5000 --players 4 --mode full --bots greedy,greedy,dairyFocused,greedy
//        [--seed base] [--workers N] [--board random|starter] [--config '{"winPoints":12}']
//        [--rotate] (rotate bot seating every game to separate seat and strategy effects)

import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import {
  isBotKind,
  simulateGame,
  summarize,
  type BotKind,
  type GameMode,
  type SimGameResult,
} from '../src/index';

interface Job {
  start: number;
  count: number;
  seed: string;
  bots: BotKind[];
  mode: GameMode;
  board: 'random' | 'starter';
  config: Record<string, unknown> | undefined;
  rotate: boolean;
}

function botsForGame(job: Job, i: number): BotKind[] {
  if (!job.rotate) return job.bots;
  const k = i % job.bots.length;
  return [...job.bots.slice(k), ...job.bots.slice(0, k)];
}

function runJob(job: Job): SimGameResult[] {
  const out: SimGameResult[] = [];
  for (let i = job.start; i < job.start + job.count; i++) {
    out.push(
      simulateGame({
        seed: `${job.seed}-${i}`,
        bots: botsForGame(job, i),
        mode: job.mode,
        board: job.board,
        config: job.config,
      }),
    );
  }
  return out;
}

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = 'true';
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const games = Number(args.games ?? 1000);
  const players = Number(args.players ?? 4);
  const mode = (args.mode ?? 'full') as GameMode;
  if (mode !== 'full' && mode !== 'basic') throw new Error('--mode must be full or basic');
  const botList = (args.bots ?? Array.from({ length: players }, () => 'greedy').join(',')).split(
    ',',
  );
  if (botList.length !== players) throw new Error('--bots must list one bot per player');
  for (const b of botList) if (!isBotKind(b)) throw new Error(`unknown bot: ${b}`);
  const bots = botList as BotKind[];
  const workers = Math.max(1, Math.min(Number(args.workers ?? availableParallelism()), games));
  const seed = args.seed ?? 'sim';
  const config = args.config ? (JSON.parse(args.config) as Record<string, unknown>) : undefined;
  const board = (args.board ?? 'random') as 'random' | 'starter';
  const rotate = args.rotate === 'true';

  const t0 = Date.now();
  const per = Math.ceil(games / workers);
  const jobs: Job[] = [];
  for (let w = 0; w < workers; w++) {
    const start = w * per;
    const count = Math.min(per, games - start);
    if (count > 0) jobs.push({ start, count, seed, bots, mode, board, config, rotate });
  }
  const self = fileURLToPath(import.meta.url);
  const results = (
    await Promise.all(
      jobs.map(
        (job) =>
          new Promise<SimGameResult[]>((res, rej) => {
            const w = new Worker(self, { workerData: job, execArgv: process.execArgv });
            w.once('message', res);
            w.once('error', rej);
          }),
      ),
    )
  ).flat();
  const seconds = (Date.now() - t0) / 1000;
  const summary = { ...summarize(results, mode), rotate, board, config: config ?? null, seconds };

  printSummary(summary);
  const outDir = resolve(dirname(self), '../../../sim-results');
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = resolve(outDir, `sim-${mode}-${players}p-${games}-${stamp}.json`);
  writeFileSync(file, JSON.stringify(summary, null, 2));
  console.log(`\nJSON: ${file}`);
}

function pct(x: number): string {
  return `${(x * 100).toFixed(1)}%`;
}

function printSummary(s: ReturnType<typeof summarize> & { seconds: number; rotate: boolean }) {
  console.log(
    `\nRosaYayla simulation — ${s.games} games, mode=${s.mode}, ${s.seconds.toFixed(1)}s`,
  );
  console.log(`Bots: ${s.bots.join(', ')}${s.rotate ? ' (rotated seating)' : ''}`);
  console.log(`Finished with a winner: ${s.finished}/${s.games}`);
  console.log(
    `Rounds: avg ${s.avgRounds} (p10 ${s.roundsP10}, p90 ${s.roundsP90}); turns avg ${s.avgTurns}`,
  );
  console.log('\nWin rate by seat:');
  s.winRateBySeat.forEach((w, i) =>
    console.log(`  seat ${i + 1}: ${pct(w)}  (avg points ${s.avgPointsBySeat[i]})`),
  );
  console.log('\nWin rate by strategy:');
  for (const [k, v] of Object.entries(s.winRateByStrategy)) {
    console.log(`  ${k.padEnd(13)} ${pct(v.rate)}  (${v.wins}/${v.seats} seats)`);
  }
  console.log('\nUpgrades (mansion vs dairy):');
  console.log(
    `  overall: mansion ${pct(s.upgradeChoice.mansionShare)}, dairy ${pct(s.upgradeChoice.dairyShare)}`,
  );
  for (const [k, v] of Object.entries(s.upgradesByStrategy)) {
    console.log(
      `  ${k.padEnd(13)} mansions/game ${v.mansionsPerGame}, dairies/game ${v.dairiesPerGame}`,
    );
  }
  console.log('\nAverage production per game:');
  for (const [k, v] of Object.entries(s.avgProductionPerGame)) console.log(`  ${k.padEnd(7)} ${v}`);
  console.log(
    `  cheese picks ${s.avgCheesePicksPerGame}, bank trades ${s.avgBankTradesPerGame}, player trades ${s.avgPlayerTradesPerGame}`,
  );
  console.log(
    `\nAwards given: longest path ${s.awards.longestPathAwarded}, strongest fold ${s.awards.strongestFoldAwarded}`,
  );
  if (Object.keys(s.events).length) {
    console.log(
      `\nVillage events (production/round; average over all seasons: ${s.avgProducedPerRound}):`,
    );
    for (const [k, v] of Object.entries(s.events).sort((a, b) => b[1].drawn - a[1].drawn)) {
      const ben =
        v.beneficiaryWinRate === null ? '' : `, beneficiary win ${pct(v.beneficiaryWinRate)}`;
      console.log(
        `  ${k.padEnd(19)} drawn ${String(v.drawn).padStart(5)}, prod/round ${v.avgProducedPerRound}${ben}`,
      );
    }
  }
  if (s.illegalBotActions || s.forcedEndTurns) {
    console.log(
      `\nWarnings: illegal bot actions ${s.illegalBotActions}, forced end turns ${s.forcedEndTurns}`,
    );
  }
}

if (isMainThread) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else {
  parentPort!.postMessage(runJob(workerData as Job));
}
