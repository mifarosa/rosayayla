// Renders all app icons / splash images from assets/logo.svg with headless Chromium.
// Usage: node scripts/make-icons.mjs   (needs the `playwright` package and a Chromium build)
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const svg = readFileSync(resolve(root, 'assets/logo.svg'), 'utf8');
const inner = svg.replace(/^[\s\S]*?<g id="emblem">/, '<g>').replace(/<\/svg>\s*$/, '');

const MADDER = '#8E2C1F';
const CREAM = '#F4E9D8';

/** Kilim diamond border pattern as a background. */
function kilimBg(size, color) {
  return `<rect width="100" height="100" fill="${color}"/>
  <g opacity="0.18" fill="#D9A43B">${Array.from(
    { length: 10 },
    (_, i) =>
      `<polygon points="${i * 10 + 5},0 ${i * 10 + 10},4 ${i * 10 + 5},8 ${i * 10},4"/><polygon points="${i * 10 + 5},92 ${i * 10 + 10},96 ${i * 10 + 5},100 ${i * 10},96"/>`,
  ).join('')}</g>`;
}

const jobs = [
  // [file, size, background, emblem scale (0..1), rounded]
  ['assets/icon.png', 1024, kilimBg(1024, MADDER), 0.86],
  ['assets/android-icon-foreground.png', 1024, '', 0.6],
  ['assets/android-icon-background.png', 1024, kilimBg(1024, MADDER), 0],
  ['assets/android-icon-monochrome.png', 1024, '', 0.6, true],
  ['assets/splash-icon.png', 1024, '', 0.9],
  ['assets/favicon.png', 48, `<rect width="100" height="100" rx="18" fill="${MADDER}"/>`, 0.92],
  [
    'public/icons/icon-192.png',
    192,
    `<rect width="100" height="100" rx="20" fill="${MADDER}"/>`,
    0.86,
  ],
  [
    'public/icons/icon-512.png',
    512,
    `<rect width="100" height="100" rx="20" fill="${MADDER}"/>`,
    0.86,
  ],
  ['public/icons/maskable-512.png', 512, kilimBg(512, MADDER), 0.66],
  ['public/icons/apple-touch-icon.png', 180, kilimBg(180, MADDER), 0.84],
];

const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);
const page = await browser.newPage();
for (const [file, size, bg, scale, mono] of jobs) {
  const off = (100 - 100 * scale) / 2;
  let emblem =
    scale > 0 ? `<g transform="translate(${off} ${off}) scale(${scale})">${inner}</g>` : '';
  if (mono) emblem = `<g filter="url(#mono)">${emblem}</g>`;
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">
    <defs><filter id="mono"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter></defs>
    ${bg}${emblem}</svg>`;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${doc}</body></html>`);
  const out = resolve(root, file);
  mkdirSync(dirname(out), { recursive: true });
  await page.locator('svg').screenshot({ path: out, omitBackground: true });
  console.log('wrote', file);
}
await browser.close();
void CREAM;
