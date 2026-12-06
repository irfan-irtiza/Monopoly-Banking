const CACHE_NAME = 'monopoly-bank-pwa-v3.7';
const CORE_ASSETS = [
    '/',
    '/index.html',
    '/manifest.json',
    '/assets/logo.jpg',
    '/assets/icon-192.png',
    '/assets/icon-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        fetch(req)
            .then((response) => {
                if (response && response.ok) {
                    const responseClone = response.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(req, responseClone).catch(() => {});
                    });
                }
                return response;
            })
            .catch(() => caches.match(req).then((cached) => {
                if (cached) return cached;
                if (req.mode === 'navigate') {
                    return caches.match('/index.html');
                }
                return undefined;
            }))
    );
});
