// Pri každej zmene appky zvýš VERSION, inak telefóny ostanú na starej verzii.
const VERSION = 1;
const PREFIX = 'zolik-body-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'style.css', 'app.js', 'logic.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  // Na github.io zdieľajú cache všetky stránky účtu, preto mažeme len vlastné.
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    caches.open(CACHE)
      .then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }))
      .then((hit) => hit || fetch(e.request)),
  );
});
