// Checks store texts against the store character limits: node store/check-lengths.mjs
import { readFileSync } from 'node:fs';

const limits = {
  'title.txt': 30,
  'subtitle.txt': 30,
  'short-description.txt': 80,
  'full-description.txt': 4000,
  'promotional-text.txt': 170,
  'keywords.txt': 100,
  'release-notes.txt': 500,
};
let failed = false;
for (const [file, max] of Object.entries(limits)) {
  const text = readFileSync(new URL(file, import.meta.url), 'utf8').trim();
  const len = [...text].length;
  const ok = len <= max;
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${file}: ${len}/${max}`);
}
process.exit(failed ? 1 : 0);
