// PaisaFlow service worker (M7-LLD §9.1, D-08). vite.config.ts stamps the build time into this file
// (public/ is not bundled), so each deploy changes its bytes and installs. Precache the shell, runtime-cache other same-origin GETs.
const CACHE = 'paisaflow-__APP_VERSION__';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'/*ASSETS*/]; // build adds the dist/assets bundle (§9.1)

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('paisaflow-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (url.origin !== location.origin || req.method !== 'GET') return; // Google APIs, GIS, tokens: network only, never cached
  if (req.mode === 'navigate' && !/\/(privacy|terms)\.html$/.test(url.pathname)) {
    e.respondWith(caches.match('./index.html').then((hit) => hit || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
