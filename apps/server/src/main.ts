// Production entry point.

import { createApp } from './app';
import { log } from './log';

const app = createApp();
const pruned = app.store.pruneStale(14);
if (pruned) log.info('pruned stale games', { pruned });

await app.listen();

let stopping = false;
const stop = async (signal: string) => {
  if (stopping) return;
  stopping = true;
  log.info('shutting down', { signal });
  await app.close();
  process.exit(0);
};
process.on('SIGTERM', () => void stop('SIGTERM'));
process.on('SIGINT', () => void stop('SIGINT'));
process.on('unhandledRejection', (err) => log.error('unhandled rejection', { err: String(err) }));
