import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'node:fs';
import path from 'node:path';

// Home-only build (SSK_PRIVATE=1): adds the family's own buddy pictures from private/,
// which is git-ignored and never part of the public site.
const PRIVATE = process.env.SSK_PRIVATE === '1';
const privDir = path.resolve('private');
const buddies = PRIVATE && fs.existsSync(path.join(privDir, 'characters.json'))
  ? JSON.parse(fs.readFileSync(path.join(privDir, 'characters.json'), 'utf8'))
    .filter((b) => fs.existsSync(path.join(privDir, 'characters', b.file)))
  : [];
if (PRIVATE) console.log(`home build: ${buddies.length} buddies`);

const copyBuddies = {
  name: 'ssk-private-buddies',
  apply: 'build',
  writeBundle(opts) {
    if (!buddies.length) return;
    const out = path.join(opts.dir, 'assets', 'buddies');
    fs.mkdirSync(out, { recursive: true });
    for (const b of buddies) fs.copyFileSync(path.join(privDir, 'characters', b.file), path.join(out, b.file));
  },
};

export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  define: {
    __SSK_BUDDIES__: JSON.stringify(buddies.map((b) => ({ id: b.id, name: b.name, img: `assets/buddies/${b.file}` }))),
  },
  plugins: [
    copyBuddies,
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['icons/*.png', 'fonts/*.woff2'],
      manifest: {
        name: '쑥쑥 놀이터',
        short_name: '쑥쑥 놀이터',
        description: '3~5살 아이를 위한 영어·한글·숫자 따라쓰기와 색칠 놀이',
        lang: 'ko',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f6f1ff',
        theme_color: '#b794f6',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,webp,woff2,png,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
});
