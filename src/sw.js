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

// ---------- Avisos con la app cerrada (movil/push.js) ----------
// El servidor solo dice «es la hora»: qué hay que avisar se lee de IndexedDB, donde lo deja la app
function kv(mode, fn) {
    return new Promise((res, rej) => {
        const o = indexedDB.open('calendario-movil', 1);
        o.onupgradeneeded = () => o.result.createObjectStore('kv');
        o.onerror = () => rej(o.error);
        o.onsuccess = () => {
            const t = o.result.transaction('kv', mode), r = fn(t.objectStore('kv'));
            t.oncomplete = () => { res(r.result); o.result.close(); };
            t.onerror = t.onabort = () => { rej(t.error); o.result.close(); };
        };
    });
}
async function dueNow() {
    const now = Date.now(), list = (await kv('readonly', (s) => s.get('avisos'))) || [], seen = (await kv('readonly', (s) => s.get('avisos-vistos'))) || {};
    const due = list.filter((x) => x.at <= now + 60000 && x.at > now - 3600000 && !seen[x.id + '|' + x.at]);
    Object.keys(seen).forEach((k) => { if (now - seen[k] > 86400000) delete seen[k]; });
    due.forEach((x) => { seen[x.id + '|' + x.at] = now; });
    await kv('readwrite', (s) => s.put(seen, 'avisos-vistos'));
    return due.map((x) => ({ title: x.title || 'Calendario', body: (now - x.at > 180000 ? x.late : x.body) + (typeof x.id === 'number' ? '\nToca para posponer o marcar hecho' : ''), tag: 'ev-' + x.id, data: { eventId: x.id, date: x.date } }));
}
self.addEventListener('push', (e) => {
    e.waitUntil((async () => {
        const wait = new Promise((res) => setTimeout(res, 4000, []));
        let due = await Promise.race([dueNow().catch(() => []), wait]);
        // iOS retira el permiso si llega un aviso y no se enseña nada
        if (!due.length) due = [{ title: 'Calendario', body: 'Tienes un aviso. Toca para abrir tu calendario', tag: 'aviso' }];
        await Promise.all(due.map((n) => self.registration.showNotification(n.title, { body: n.body, tag: n.tag, data: n.data, icon: 'movil/icon-192.png' })));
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
            // La app tarda en arrancar: se deja apuntado qué abrir y movil/push.js lo recoge
            if (payload.eventId) await kv('readwrite', (s) => s.put(Object.assign({ t: Date.now() }, payload), 'aviso-tocado')).catch(() => { });
            await self.clients.openWindow('./index.html');
        }
    })());
});
