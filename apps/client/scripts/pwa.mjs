// Post-processes `expo export --platform web` output into an installable, offline PWA:
// injects manifest/meta tags into dist/index.html and generates a Workbox service worker.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateSW } from 'workbox-build';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const indexPath = resolve(dist, 'index.html');

let html = readFileSync(indexPath, 'utf8');
html = html.replace(/<html lang="[^"]*"/, '<html lang="tr"').replace(/<html>/, '<html lang="tr">');
html = html.replace(/<title>[^<]*<\/title>/, '<title>RosaYayla</title>');
const head = [
  '<link rel="manifest" href="/manifest.webmanifest" />',
  '<meta name="description" content="RosaYayla: kaynak topla, takas et, köyünü büyüt." />',
  '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<style>html,body{background:#6E4B2E;overscroll-behavior:none;touch-action:manipulation}</style>',
].join('\n    ');
if (!html.includes('rel="manifest"')) html = html.replace('</head>', `    ${head}\n  </head>`);
writeFileSync(indexPath, html);

const { count, size, warnings } = await generateSW({
  globDirectory: dist,
  globPatterns: ['**/*.{html,js,css,png,svg,ico,ttf,otf,woff,woff2,json,webmanifest}'],
  globIgnores: ['sw.js', 'workbox-*.js'],
  swDest: resolve(dist, 'sw.js'),
  navigateFallback: '/index.html',
  navigateFallbackDenylist: [/^\/ws/, /^\/health/, /^\/api/],
  maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
  skipWaiting: true,
  clientsClaim: true,
  cleanupOutdatedCaches: true,
  sourcemap: false,
});
for (const w of warnings) console.warn(w);
console.log(`PWA: precached ${count} files (${(size / 1024).toFixed(0)} KB), wrote dist/sw.js`);
