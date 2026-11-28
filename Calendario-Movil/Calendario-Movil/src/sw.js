/* Calendario (versión móvil) — funciona sin conexión.
   La versión y la lista de archivos las rellena generar.js */
const VERSION = '__VERSION__';
const CACHE = 'calendario-movil-' + VERSION;
const FILES = __FILES__;

self.addEventListener('install', (e) => {
    e.waitUntil((async () => {
        const c = await caches.open(CACHE);
        await Promise.all(FILES.map(f => c.add(f).catch(() => { })));
        self.skipWaiting();
    })());
});

self.addEventListener('activate', (e) => {
    e.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k.startsWith('calendario-movil-') && k !== CACHE).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== location.origin) return;   // lugares (Photon), etc.: directo a la red
    e.respondWith((async () => {
        const c = await caches.open(CACHE);
        const hit = await c.match(req, { ignoreSearch: true });
        if (hit) return hit;
        try {
            const r = await fetch(req);
            if (r && r.ok) c.put(req, r.clone());
            return r;
        } catch (err) {
            if (req.mode === 'navigate') { const i = await c.match('index.html'); if (i) return i; }
            throw err;
        }
    })());
});

self.addEventListener('notificationclick', (e) => {
    e.notification.close();
    const payload = e.notification.data || {};
    e.waitUntil((async () => {
        const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (list.length) {
            const w = list[0];
            await w.focus();
            w.postMessage({ type: 'notification-click', payload });
        } else {
            const w = await self.clients.openWindow('./index.html');
            if (w) setTimeout(() => w.postMessage({ type: 'notification-click', payload }), 1500);
        }
    })());
});
