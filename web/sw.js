// Lets the installed app open without a connection. Pages and files of the app come from the network when it is
// there, so updates arrive at once, and from the copy kept here when it is not. Other sites (PubChem) are not touched.
const CACHE = 'sciencevg';
const FILES = ['./', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => event.waitUntil( // copies kept by earlier versions go
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request, { cache: 'no-cache' }); // ask the server, not the browser's saved copy
      if (response.ok) cache.put(request.mode === 'navigate' ? './' : request, response.clone());
      return response;
    } catch {
      return (await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
