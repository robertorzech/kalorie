// Offline: najpierw sieć (żeby aktualizacje wchodziły od razu), a gdy jej brak lub jest wolna, kopia z telefonu.
const CACHE = 'grosz-v1';
const FILES = ['./', 'styles.css', 'app.js', 'store.js', 'claude.js', 'manifest.webmanifest', 'vendor/anthropic.js', 'fonts/fonts.css',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/favicon-64.png',
  ...['bricolage-grotesque-600-800', 'ibm-plex-mono-400', 'ibm-plex-mono-500', 'ibm-plex-mono-600', 'instrument-sans-400-700']
    .flatMap(f => [`fonts/${f}-latin.woff2`, `fonts/${f}-latin-ext.woff2`])];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Pamięć podręczną dzielimy z innymi aplikacjami pod tym adresem: usuwamy tylko własne stare wersje.
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('grosz-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = request.mode === 'navigate' ? './' : request;
    const saved = await cache.match(key, { ignoreSearch: true });
    const net = fetch(request, { cache: 'no-cache' }).then(async res => { if (res.ok) await cache.put(key, res.clone()); return res; });
    if (!saved) return net;
    e.waitUntil(net.catch(() => {}));
    return Promise.race([net.then(r => (r.ok ? r : saved)), new Promise(r => setTimeout(() => r(saved), 2500))]).catch(() => saved);
  })());
});
