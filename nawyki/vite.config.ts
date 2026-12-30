import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Osobna aplikacja obok Jadłospisu: buduje się do dist/nawyki i ma własny manifest oraz service worker.
const base = (process.env.BASE_PATH || '/') + 'nawyki/';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base,
  build: { outDir: '../dist/nawyki', emptyOutDir: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'Nawyki',
        short_name: 'Nawyki',
        description: 'Dzienne i tygodniowe nawyki: odhaczanie, serie i siatka postępów.',
        theme_color: '#101012',
        background_color: '#101012',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'pl',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: base + 'index.html',
      },
    }),
  ],
  server: { host: true, port: 5174 },
});
