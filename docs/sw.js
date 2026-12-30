/* Calendario (versión móvil) — funciona sin conexión.
   La versión y la lista de archivos las rellena generar.js */
const VERSION = '20261230213000';
const CACHE = 'calendario-movil-' + VERSION;
const FILES = [
 "./",
 "css/styles.css",
 "i/index.html",
 "index.html",
 "js/app.js",
 "manifest.webmanifest",
 "movil/account.js",
 "movil/festivos/ano-nuevo-casilla-claro.webp",
 "movil/festivos/ano-nuevo-casilla-oscuro.webp",
 "movil/festivos/ano-nuevo-panel-claro.webp",
 "movil/festivos/ano-nuevo-panel-oscuro.webp",
 "movil/festivos/cumple-1-casilla-claro.webp",
 "movil/festivos/cumple-1-casilla-oscuro.webp",
 "movil/festivos/cumple-1-mini-claro.webp",
 "movil/festivos/cumple-1-mini-oscuro.webp",
 "movil/festivos/cumple-1-panel-claro.webp",
 "movil/festivos/cumple-1-panel-oscuro.webp",
 "movil/festivos/cumple-2-casilla-claro.webp",
 "movil/festivos/cumple-2-casilla-oscuro.webp",
 "movil/festivos/cumple-2-mini-claro.webp",
 "movil/festivos/cumple-2-mini-oscuro.webp",
 "movil/festivos/cumple-2-panel-claro.webp",
 "movil/festivos/cumple-2-panel-oscuro.webp",
 "movil/festivos/cumple-3-casilla-claro.webp",
 "movil/festivos/cumple-3-casilla-oscuro.webp",
 "movil/festivos/cumple-3-mini-claro.webp",
 "movil/festivos/cumple-3-mini-oscuro.webp",
 "movil/festivos/cumple-3-panel-claro.webp",
 "movil/festivos/cumple-3-panel-oscuro.webp",
 "movil/festivos/halloween-casilla-claro.webp",
 "movil/festivos/halloween-casilla-oscuro.webp",
 "movil/festivos/halloween-panel-claro.webp",
 "movil/festivos/halloween-panel-oscuro.webp",
 "movil/festivos/letra-chewy.woff2",
 "movil/festivos/letra-courgette.woff2",
 "movil/festivos/letra-limelight.woff2",
 "movil/festivos/letra-lobster.woff2",
 "movil/festivos/letra-numeros-navidad.woff2",
 "movil/festivos/letra-pacifico.woff2",
 "movil/festivos/letra-uncial-antiqua.woff2",
 "movil/festivos/madre-casilla-claro.webp",
 "movil/festivos/madre-casilla-oscuro.webp",
 "movil/festivos/madre-panel-claro.webp",
 "movil/festivos/madre-panel-oscuro.webp",
 "movil/festivos/navidad-casilla-claro.webp",
 "movil/festivos/navidad-casilla-oscuro.webp",
 "movil/festivos/navidad-panel-claro.webp",
 "movil/festivos/navidad-panel-oscuro.webp",
 "movil/festivos/padre-casilla-claro.webp",
 "movil/festivos/padre-casilla-oscuro.webp",
 "movil/festivos/padre-panel-claro.webp",
 "movil/festivos/padre-panel-oscuro.webp",
 "movil/festivos/pascua-casilla-claro.webp",
 "movil/festivos/pascua-casilla-oscuro.webp",
 "movil/festivos/pascua-panel-claro.webp",
 "movil/festivos/pascua-panel-oscuro.webp",
 "movil/festivos/reyes-casilla-claro.webp",
 "movil/festivos/reyes-casilla-oscuro.webp",
 "movil/festivos/reyes-panel-claro.webp",
 "movil/festivos/reyes-panel-oscuro.webp",
 "movil/festivos/valentin-casilla-claro.webp",
 "movil/festivos/valentin-casilla-oscuro.webp",
 "movil/festivos/valentin-panel-claro.webp",
 "movil/festivos/valentin-panel-oscuro.webp",
 "movil/google.js",
 "movil/icon-192.png",
 "movil/icon-512.png",
 "movil/icon-maskable-512.png",
 "movil/icono-claro-180.png",
 "movil/icono-oscuro-180.png",
 "movil/iconos/iconos-mini.css",
 "movil/iconos/uicons-bold-rounded-ui.woff2",
 "movil/iconos/uicons-regular-chubby-mini.woff2",
 "movil/iconos/uicons-solid-chubby-mini.woff2",
 "movil/iconos/uicons-solid-rounded-ui.woff2",
 "movil/iconos/uicons-solid-straight-mini.woff2",
 "movil/invitar.js",
 "movil/mobile.css",
 "movil/pc.css",
 "movil/pc.js",
 "movil/mobile.js",
 "movil/pendientes.js",
 "movil/posponer.js",
 "movil/push.js",
 "movil/selectores.css",
 "movil/selectores.js",
 "movil/shim.js",
 "movil/ubicacion.js",
 "privacidad.html",
 "vendor/fontawesome/css/all.min.css",
 "vendor/fontawesome/webfonts/fa-brands-400.woff2",
 "vendor/fontawesome/webfonts/fa-regular-400.woff2",
 "vendor/fontawesome/webfonts/fa-solid-900.woff2",
 "vendor/fontawesome/webfonts/fa-v4compatibility.woff2",
 "vendor/fonts/berkshire-swash-latin-400-normal.woff2",
 "vendor/fonts/creepster-latin-400-normal.woff2",
 "vendor/fonts/fonts.css",
 "vendor/fonts/great-vibes-latin-400-normal.woff2",
 "vendor/fonts/nunito-latin-400-normal.woff2",
 "vendor/fonts/nunito-latin-500-normal.woff2",
 "vendor/fonts/nunito-latin-600-normal.woff2",
 "vendor/fonts/nunito-latin-700-normal.woff2",
 "vendor/js/docx-preview.min.js",
 "vendor/js/html2canvas.min.js",
 "vendor/js/jspdf.umd.min.js",
 "vendor/js/jszip.min.js",
 "vendor/js/pdf.min.js",
 "vendor/js/pdf.worker.min.js",
 "vendor/uicons/icon-list.js",
 "vendor/uicons/uicons-bold-rounded.css",
 "vendor/uicons/uicons-bold-rounded.woff2",
 "vendor/uicons/uicons-solid-rounded.css",
 "vendor/uicons/uicons-solid-rounded.woff2"
];

self.addEventListener('install', (e) => {
    e.waitUntil((async () => {
        const c = await caches.open(CACHE);
        await Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => { })));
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

// Repaso al abrir la app: si al instalarse esta versión algún archivo aún no estaba subido (o GitHub servía el anterior),
// se quedaba el viejo para siempre. Aquí se comprueba con el servidor y, si ha cambiado, se verá la próxima vez que se abra.
const CORE = FILES.filter(f => /^(index\.html|(js|css|movil)\/[^/]+\.(js|css))$/.test(f));
async function recheck() {
    await new Promise(r => setTimeout(r, 6000));   // sin competir con el arranque
    const c = await caches.open(CACHE);
    const mark = (r) => r.headers.get('etag') || r.headers.get('last-modified');
    for (const f of CORE) {
        try {
            const r = await fetch(f, { cache: 'no-cache' }), was = await c.match(f);
            if (r.ok && (!was || !mark(r) || mark(r) !== mark(was))) await c.put(f, r);
        } catch (err) { return; }   // sin conexión
    }
}

self.addEventListener('fetch', (e) => {
    if (e.request.mode === 'navigate') e.waitUntil(recheck());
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
// El servidor solo dice «es la hora»: qué hay que avisar lo deja apuntado la app en el propio móvil, por duplicado.
// Primero se mira en Cache Storage y, si no está, en IndexedDB: en iOS, IndexedDB a veces no contesta con la app cerrada
// y el aviso salía sin el nombre del evento. El nombre de esta caché no puede empezar como CACHE, o se borraría al actualizar.
const NOTES = 'calendario-avisos';
const within = (ms, p, d) => Promise.race([Promise.resolve(p).catch(() => d), new Promise((res) => setTimeout(res, ms, d))]);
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
const note = async (k) => { const r = await (await caches.open(NOTES)).match(k); return r ? r.json() : null; };
const putNote = async (k, v) => (await caches.open(NOTES)).put(k, new Response(JSON.stringify(v)));

async function dueNow() {
    const list = await within(2500, note('lista'), null) || await within(2500, (async () => kv('readonly', (s) => s.get('avisos')))(), null) || [];
    const seen = await within(1000, note('vistos'), null) || {}, now = Date.now(), key = (x) => x.id + '|' + x.at;
    const past = list.filter((x) => x.at <= now + 60000 && x.at > now - 3 * 3600000);
    let due = past.filter((x) => !seen[key(x)]);
    // El mismo aviso llega a veces dos veces: se repite con su nombre (sustituye al anterior) en vez de sacar uno sin él
    if (!due.length && past.length) { const last = Math.max(...past.map((x) => x.at)); due = past.filter((x) => x.at === last); }
    return due.map((x) => ({ key: key(x), fresh: !seen[key(x)], title: x.title || 'Astra', body: (now - x.at > 180000 ? x.late : x.body) + (typeof x.id === 'number' ? '\nToca para posponer o marcar hecho' : ''), tag: 'ev-' + x.id, data: { eventId: x.id, date: x.date }, item: { k: key(x), id: x.id, date: x.date, at: x.at, title: x.title || 'Astra', body: x.body } }));
}
async function markSeen(keys) {   // después de enseñarlos: si esto falla, el aviso ya ha salido
    const seen = await note('vistos').catch(() => null) || {}, now = Date.now();
    Object.keys(seen).forEach((k) => { if (now - seen[k] > 86400000) delete seen[k]; });
    keys.forEach((k) => { seen[k] = now; });
    await putNote('vistos', seen);
}
// Para «Notificaciones recientes»: lo que se ha enseñado hoy. La app lo recoge al abrirse (movil/posponer.js) y nunca escribe aquí
async function addRecent(items) {
    const day = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const now = Date.now(), d = day(now), was = await note('recientes').catch(() => null), l = was && was.d === d ? was.l : [];
    items.forEach((x) => { if (!l.some((y) => y.k === x.k)) l.push({ k: x.k, id: x.id, date: x.date, t: day(x.at) === d ? x.at : now, title: x.title, body: x.body }); });
    await putNote('recientes', { d, l });
}
// Respuestas a tus invitaciones (movil/invitar.js): el aviso llega vacío y aquí se pregunta al servidor quién va y quién no
async function answers() {
    const c = await note('invitaciones');
    if (!c || !c.server || !c.l.length) return [];
    const told = await note('respondidos').catch(() => null) || {}, now = Date.now(), out = [];
    for (let i = 0; i < c.l.length; i += 40) {
        const some = c.l.slice(i, i + 40);
        const r = await (await fetch(c.server + '/invitados', { method: 'POST', body: JSON.stringify({ l: some.map((x) => ({ k: x.k, s: x.s })) }) })).json();
        some.forEach((x) => ((r.l && r.l[x.k]) || []).forEach((a) => {
            const key = a.q + '|' + a.t, id = 'inv-' + x.id;
            if (told[key] || x.seen.includes(key)) return;
            told[key] = now;
            const title = a.n + (a.v ? ' va' : ' no va'), body = x.title + ' · ' + new Date(x.date + 'T12:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
            out.push({ title, body, tag: id + '-' + a.q, data: { eventId: id, date: x.date }, item: { k: id + '|' + key, id, date: x.date, at: a.t, title, body } });
        }));
    }
    if (out.length) { Object.keys(told).forEach((k) => { if (now - told[k] > 90 * 864e5) delete told[k]; }); await putNote('respondidos', told); }
    return out;
}
self.addEventListener('push', (e) => {
    e.waitUntil((async () => {
        let due = await dueNow().catch(() => []);
        if (!due.some((n) => n.fresh)) { const a = await within(8000, answers(), []); if (a.length) due = a; }
        // iOS retira el permiso si llega un aviso y no se enseña nada
        if (!due.length) due = [{ title: 'Astra', body: 'Tienes un aviso. Toca para abrir tu calendario', tag: 'aviso' }];
        await Promise.all(due.map((n) => self.registration.showNotification(n.title, { body: n.body, tag: n.tag, data: n.data, icon: 'movil/icon-192.png' })));
        await within(2000, Promise.all([markSeen(due.map((n) => n.key).filter(Boolean)), addRecent(due.map((n) => n.item).filter(Boolean))]));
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
            if (payload.eventId) await within(1000, putNote('tocado', Object.assign({ t: Date.now() }, payload)));
            await self.clients.openWindow('./index.html');
        }
    })());
});
