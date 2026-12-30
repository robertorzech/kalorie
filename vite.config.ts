import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// For GitHub Pages: set BASE_PATH env to "/repo-name/" before build.
// Locally and on root domains it stays at "/".
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Jadłospis — rodzinny planer posiłków',
        short_name: 'Jadłospis',
        description: 'Wspólny tygodniowy plan posiłków dla rodziny, z przepisami i kaloriami.',
        theme_color: '#0a0a0a',
        background_color: '#0a0a0a',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'pl',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: base + 'index.html',
        // Pod /nawyki/ i /kasa/ działają osobne aplikacje (katalogi nawyki/ i kasa/) — nie podmieniaj ich na Jadłospis.
        navigateFallbackDenylist: [new RegExp(`^${base}(nawyki|kasa)(/|$)`)],
      },
    }),
  ],
  server: { host: true, port: 5173 },
});
