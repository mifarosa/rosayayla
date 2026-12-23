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

const WOOD = '#6E4B2E';

/** Wooden table background with a few grain lines (same look as the Tabletop theme). */
function woodBg(rx = 0) {
  return `<rect width="100" height="100" rx="${rx}" fill="${WOOD}"/>
  <rect x="14" width="2" height="100" fill="#000" opacity="0.12"/>
  <rect x="47" width="2" height="100" fill="#fff" opacity="0.10"/>
  <rect x="78" width="2" height="100" fill="#000" opacity="0.12"/>`;
}

/** Android themed (monochrome) icon: a flat silhouette of the tile, sun and peaks. */
const MONO = `<g>
  <defs><mask id="m"><rect width="100" height="100" fill="#fff"/>
    <path d="M14 66 L33 42 L44 53 L60 33 L86 66Z" fill="#000"/>
    <path d="M14 71 Q50 60 86 71 L86 75 Q50 64 14 75Z" fill="#000"/>
    <circle cx="50" cy="29" r="12.5" fill="#000"/><circle cx="50" cy="29" r="9" fill="#fff"/>
  </mask></defs>
  <polygon points="50,10 84.6,30 84.6,70 50,90 15.4,70 15.4,30" fill="#fff" mask="url(#m)"/>
</g>`;

const jobs = [
  // [file, size, background, emblem scale (0..1), monochrome]
  ['assets/icon.png', 1024, woodBg(), 0.86],
  ['assets/android-icon-foreground.png', 1024, '', 0.6],
  ['assets/android-icon-background.png', 1024, woodBg(), 0],
  ['assets/android-icon-monochrome.png', 1024, '', 0.6, true],
  ['assets/splash-icon.png', 1024, '', 0.9],
  ['assets/favicon.png', 48, woodBg(18), 0.98],
  ['public/icons/icon-192.png', 192, woodBg(20), 0.86],
  ['public/icons/icon-512.png', 512, woodBg(20), 0.86],
  ['public/icons/maskable-512.png', 512, woodBg(), 0.66],
  ['public/icons/apple-touch-icon.png', 180, woodBg(), 0.84],
];

const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);
const page = await browser.newPage();
for (const [file, size, bg, scale, mono] of jobs) {
  const off = (100 - 100 * scale) / 2;
  let emblem =
    scale > 0 ? `<g transform="translate(${off} ${off}) scale(${scale})">${inner}</g>` : '';
  if (mono) emblem = `<g transform="translate(${off} ${off}) scale(${scale})">${MONO}</g>`;
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">
    ${bg}${emblem}</svg>`;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${doc}</body></html>`);
  const out = resolve(root, file);
  mkdirSync(dirname(out), { recursive: true });
  await page.locator('svg').screenshot({ path: out, omitBackground: true });
  console.log('wrote', file);
}
await browser.close();
