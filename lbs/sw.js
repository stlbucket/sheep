const CACHE = 'lbs-261223.2028';
const FILES = ["assets/index-CeFPU86a.css","assets/index-Cq5SIFuF.js","assets/viewer-BbqYve9S.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","index.html","manifest.webmanifest","spec/index.html"];
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lbs-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  // A page address maps to its own file: the app at the top, other pages (such as spec/) below it.
  let key = request;
  if (request.mode === 'navigate') {
    const path = new URL(request.url).pathname.slice(new URL(self.registration.scope).pathname.length);
    key = path === '' ? 'index.html' : path.endsWith('/') ? path + 'index.html' : path;
  }
  event.respondWith(
    caches.open(CACHE).then(async (cache) => (await cache.match(key, { ignoreSearch: true })) || fetch(request)),
  );
});
