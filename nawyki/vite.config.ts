import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Osobna aplikacja obok Jadłospisu: buduje się do dist/nawyki i ma własny manifest oraz service worker.
const base = (process.env.BASE_PATH || '/') + 'nawyki/';

const SEARCH =
  'Osobisty dziennik nawyków na telefon, po polsku. Odhacza się w nim nawyki dzienne i tygodniowe, dodaje nowe, włącza minutnik i ogląda serie oraz kolorową siatkę postępów. Ciemny lub jasny motyw z żywymi kolorami. Habit tracker podobny do HabitKit, Streaks i Loop.';

/** Artefakt na claude.ai to jeden plik HTML ze skryptem, stylami i fontami w środku. */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    transformIndexHtml: (html) =>
      html.replace(/ *<link rel="(?:icon|apple-touch-icon)"[^>]*>\n/g, '').replace('</title>', `</title>\n  <meta name="claude:search" content="${SEARCH}" />`),
    generateBundle(_, bundle) {
      let css = '';
      let js = '';
      for (const [name, file] of Object.entries(bundle)) {
        if (name === 'index.html') continue;
        if (file.type === 'chunk') js += file.code;
        else if (name.endsWith('.css')) css += file.source;
        delete bundle[name];
      }
      const page = bundle['index.html'];
      if (page?.type !== 'asset') throw new Error('Brak index.html');
      page.source = String(page.source)
        .replace(/ *<script type="module"[^>]*><\/script>\n?/, '')
        .replace(/ *<link rel="stylesheet"[^>]*>\n?/, '')
        .replace('</head>', () => `<style>${css}</style>\n</head>`)
        .replace('</body>', () => `<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>\n</body>`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const artifact = mode === 'artefakt';
  return {
    root: fileURLToPath(new URL('.', import.meta.url)),
    base: artifact ? './' : base,
    publicDir: artifact ? false : 'public',
    build: artifact
      ? { outDir: '../dist-artefakt', emptyOutDir: true, assetsInlineLimit: Infinity, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } }
      : { outDir: '../dist/nawyki', emptyOutDir: true },
    plugins: [
      react(),
      artifact && singleFile(),
      VitePWA({
        disable: artifact,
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
  };
});
