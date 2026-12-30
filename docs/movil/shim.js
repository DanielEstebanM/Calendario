/* Calendario (versión móvil) — sustituye lo que en el PC hace Electron (disco, notificaciones, documentos…)
   usando el almacenamiento del propio navegador (IndexedDB). Se carga antes que app.js. */
(function () {
    'use strict';

    // ---------- Vuelta de Google (movil/google.js): el permiso llega en la dirección y se quita de ella enseguida ----------
    // Detrás de # si es el permiso de una hora; detrás de ? si es el código para la sesión que se renueva sola
    const google = [location.hash, location.search].find((x) => /[#?&]state=g\./.test(x));
    if (google) {
        const back = Object.fromEntries(new URLSearchParams(google.slice(1)));
        if (window.top !== window) { window.parent.postMessage({ mGoogle: back }, location.origin); return; }   // renovación en segundo plano
        history.replaceState(null, '', location.pathname);
        window.__googleBack = back;
    }

    // ---------- Fechas escritas: se reutiliza el formateador ----------
    // Crear uno nuevo en cada llamada (es lo que hace toLocaleDateString) es de lo más lento que hay en Safari,
    // y el calendario y los avisos escriben cientos de fechas de golpe.
    {
        const plain = Date.prototype.toLocaleDateString;
        let made = {};
        Date.prototype.toLocaleDateString = function (lang, o) {
            if (typeof lang !== 'string' || !o || !(o.weekday || o.year || o.month || o.day) || isNaN(this)) return plain.call(this, lang, o);
            const k = lang + JSON.stringify(o);
            return (made[k] || (made[k] = new Intl.DateTimeFormat(lang, o))).format(this);
        };
        document.addEventListener('visibilitychange', () => { made = {}; });   // por si se ha cambiado de zona horaria
    }

    // ---------- Pantalla grande (PC): otra disposición, con los estilos de movil/pc.css ----------
    {
        const wide = matchMedia('(min-width: 1000px)'), set = () => document.documentElement.classList.toggle('m-pc', wide.matches);
        set(); wide.addEventListener('change', set);
    }

    // ---------- Icono de la pantalla de inicio: claro u oscuro según el modo del móvil al añadir la app ----------
    {
        const dark = matchMedia('(prefers-color-scheme: dark)'), link = document.querySelector('link[rel="apple-touch-icon"]');
        const pick = () => { if (link) link.href = 'movil/icono-' + (dark.matches ? 'oscuro' : 'claro') + '-180.png?v=2'; };   // v: subirlo si cambia el dibujo, para que Safari no use el guardado
        pick();
        if (dark.addEventListener) dark.addEventListener('change', pick);
    }

    // ---------- Animación al abrir: la estrella del icono, y al terminar se abre como una ventana al calendario ----------
    // Solo se mueven transform y opacity (los pinta la gráfica), así no se traba mientras se carga app.js.
    // mode: al cambiar entre claro y oscuro (mobile.js) se repite; entra con un fundido y en change() se cambia el modo por debajo.
    function intro(mode) {
        const STAR = 'M351.8 251.8C349.3 255.1 346.6 258.4 344.7 262.1C342.8 265.8 340.9 269.8 340.5 273.8C340.2 277.8 341.7 282.0 342.6 286.1C343.5 290.2 344.8 294.2 346.0 298.2C347.2 302.2 348.6 306.2 349.8 310.2C351.0 314.2 352.2 318.2 353.2 322.3C354.2 326.3 355.2 330.4 355.7 334.6C356.2 338.7 356.8 343.1 356.3 347.1C355.7 351.1 355.3 356.4 352.7 358.7C350.1 361.0 344.7 360.7 340.6 360.8C336.5 360.8 332.3 359.8 328.2 358.9C324.1 358.0 320.2 356.6 316.2 355.2C312.3 353.8 308.4 352.3 304.5 350.7C300.7 349.0 296.9 347.1 293.1 345.4C289.3 343.7 285.5 341.9 281.6 340.4C277.7 339.0 273.4 336.5 269.6 336.8C265.8 337.1 262.1 340.1 258.7 342.5C255.3 344.8 252.4 347.9 249.2 350.6C246.1 353.4 243.1 356.3 239.9 359.1C236.7 361.8 233.5 364.4 230.1 367.0C226.8 369.5 223.5 372.1 220.1 374.4C216.6 376.7 213.0 379.0 209.2 380.7C205.4 382.4 200.8 385.0 197.3 384.3C193.9 383.6 190.5 379.8 188.4 376.5C186.3 373.2 185.6 368.6 184.7 364.5C183.8 360.5 183.3 356.3 182.8 352.1C182.4 348.0 182.1 343.8 181.9 339.6C181.7 335.4 181.6 331.2 181.6 327.1C181.6 322.9 181.9 318.7 181.8 314.5C181.7 310.3 182.3 305.8 181.2 302.0C180.1 298.1 178.0 294.3 175.3 291.2C172.7 288.2 168.7 286.0 165.3 283.6C161.9 281.2 158.3 279.1 154.8 276.8C151.3 274.5 147.8 272.2 144.4 269.7C141.1 267.2 137.7 264.7 134.6 261.9C131.4 259.2 128.3 256.4 125.5 253.3C122.7 250.1 119.2 246.9 118.0 243.2C116.9 239.6 116.6 234.6 118.3 231.4C120.1 228.2 124.8 226.0 128.3 223.9C131.9 221.7 135.8 220.1 139.7 218.5C143.5 217.0 147.6 215.7 151.6 214.5C155.5 213.2 159.6 212.1 163.6 211.1C167.7 210.0 171.8 209.2 175.8 208.1C179.9 207.0 184.0 206.0 187.8 204.2C191.5 202.5 195.8 200.8 198.4 197.8C201.0 194.8 202.0 190.3 203.4 186.4C204.8 182.4 205.7 178.3 206.8 174.3C207.9 170.2 208.8 166.1 210.0 162.1C211.1 158.1 212.4 154.1 213.8 150.2C215.2 146.2 216.5 142.2 218.3 138.5C220.1 134.7 221.9 130.8 224.4 127.5C226.9 124.3 229.9 119.8 233.3 119.0C236.7 118.1 241.3 120.3 244.9 122.3C248.4 124.2 251.4 127.5 254.4 130.4C257.3 133.4 259.9 136.7 262.5 140.0C265.0 143.3 267.4 146.8 269.7 150.3C272.0 153.8 274.0 157.4 276.3 161.0C278.5 164.5 280.5 168.2 283.0 171.6C285.5 175.0 287.8 178.9 291.0 181.2C294.2 183.6 298.4 185.0 302.4 185.8C306.4 186.6 310.8 186.1 315.0 186.0C319.2 185.8 323.3 185.2 327.5 184.9C331.7 184.6 335.8 184.3 340.0 184.2C344.2 184.0 348.4 184.0 352.6 184.2C356.8 184.4 361.0 184.6 365.1 185.4C369.2 186.1 374.0 186.6 377.1 188.8C380.2 190.9 383.1 194.7 383.6 198.3C384.1 201.9 381.6 206.5 380.0 210.4C378.4 214.2 376.2 217.8 374.1 221.4C371.9 225.0 369.5 228.4 367.1 231.9C364.7 235.3 362.2 238.6 359.7 242.0C357.1 245.3 354.3 248.4 351.8 251.8Z';
        const MID = [250.4, 251.6], UNIT = 156 / 280;          // centro del dibujo y píxeles por unidad: la estrella mide unos 150 px
        const MIN = 1550, MAX = 9000, OPEN = 720;              // lo mínimo que se ve, lo máximo que espera y lo que tarda en abrirse
        const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        let dark = mode ? mode.dark : matchMedia('(prefers-color-scheme: dark)').matches;
        if (!mode) try { if (localStorage.getItem('mTheme') !== 'auto') dark = localStorage.getItem('darkMode') === 'true'; } catch (e) { }
        const svg = (cls, inner) => '<svg class="' + cls + '" viewBox="90.4 91.6 320 320">' + inner + '</svg>';
        const star = (extra) => '<path d="' + STAR + '" ' + extra + '/>';
        const box = document.createElement('div');
        box.id = 'mIntro';
        box.className = (dark ? 'is-dark' : '') + (calm ? ' is-calm' : '') + (mode ? ' is-again' : '');
        box.setAttribute('aria-hidden', 'true');
        let burst = '';
        for (let i = 0; i < 12; i++) burst += '<i style="--a:' + (i * 30 + 9) + 'deg;--d:' + [178, 132, 214][i % 3] + 'px;--s:' + [.2, .12, .15][i % 3] + '">' + svg(i % 2 ? 'm-in-dim' : 'm-in-fill', star('')) + '</i>';
        box.innerHTML = '<div class="m-in-stage"><div class="m-in-ring"></div><div class="m-in-burst">' + burst + '</div>' +
            svg('m-in-glass', '<defs><linearGradient id="mInG" x1="0" y1="0" x2="1" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient><clipPath id="mInC">' + star('') + '</clipPath>' +
                '<filter id="mInB" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="12"/></filter></defs>' +
                '<g class="m-in-shadow" filter="url(#mInB)" transform="translate(0 7)">' + star('') + '</g>' +
                '<g clip-path="url(#mInC)">' + star('class="m-in-base"') + '<g filter="url(#mInB)" transform="translate(-17 -17)">' + star('class="m-in-fill"') + '</g>' + star('fill="url(#mInG)"') + '</g>') +
            '<div class="m-in-ink">' + svg('m-in-fill', star('')) + '<div class="m-in-shine"><b></b></div></div></div>';
        const mask = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="90.4 91.6 320 320"><path d="' + STAR + '"/></svg>') + '") center / 100% 100% no-repeat';
        const shine = box.querySelector('.m-in-shine');
        shine.style.webkitMask = mask; shine.style.mask = mask;
        document.body.appendChild(box);
        root.classList.add('m-in');                            // quita la tapa lisa de mobile.css
        const born = performance.now(), stage = box.firstChild;
        let ready = false, leaving = false;

        function fade() {
            box.style.transition = 'opacity .3s'; box.style.opacity = '0';
            setTimeout(() => box.remove(), 320);
        }
        function leave() {
            if (leaving) return;
            leaving = true;
            box.style.pointerEvents = 'none';
            if (calm || !window.CSS || !CSS.supports('clip-path', 'path(evenodd, "M0 0H1V1Z")')) return fade();
            const w = box.offsetWidth, h = box.offsetHeight, cx = w / 2, cy = h / 2;
            const nums = STAR.match(/[A-Z]|-?[\d.]+/g), from = new DOMMatrix(getComputedStyle(stage).transform).a || 1;
            const end = Math.hypot(w, h) / 2 / (84 * UNIT);    // 84: distancia del centro al hueco entre dos puntas
            const hole = (k, deg) => {
                const c = Math.cos(deg * Math.PI / 180) * k * UNIT, n = Math.sin(deg * Math.PI / 180) * k * UNIT;
                let d = 'M0 0H' + w + 'V' + h + 'H0Z', x = null;
                for (const t of nums) {
                    if (/[A-Z]/.test(t)) { d += t; continue; }
                    if (x === null) { x = t - MID[0]; continue; }
                    const y = t - MID[1];
                    d += (cx + x * c - y * n).toFixed(1) + ' ' + (cy + x * n + y * c).toFixed(1) + ' ';
                    x = null;
                }
                return 'path(evenodd, "' + d + '")';
            };
            stage.style.animation = 'none';
            const t0 = performance.now();
            (function step(now) {
                const p = Math.min(1, Math.max(0, (now - t0) / OPEN)), dip = .3;
                if (p < dip) {                                  // coge impulso
                    const q = p / dip, k = from + (.82 - from) * (1 - (1 - q) * (1 - q));
                    stage.style.transform = 'scale(' + k + ')';
                } else {                                        // y se abre: dentro de la estrella ya está el calendario
                    const q = (p - dip) / (1 - dip), k = .82 * Math.pow(end / .82, q * q * (1.6 - .6 * q)), deg = 40 * q * q;
                    const clip = hole(k, deg);
                    box.style.webkitClipPath = clip; box.style.clipPath = clip;
                    stage.style.transform = 'rotate(' + deg + 'deg) scale(' + Math.min(k, 6) + ')';
                    stage.style.opacity = String(Math.max(0, 1 - q * 1.5));
                }
                if (p < 1) requestAnimationFrame(step); else box.remove();
            })(t0);
            setTimeout(() => box.remove(), OPEN + 900);         // por si el móvil deja de pintar a mitad
        }
        const check = () => { if (ready) setTimeout(leave, Math.max(0, (calm ? 300 : MIN) - (performance.now() - born))); };
        box.addEventListener('pointerdown', () => { if (ready) leave(); });   // un toque la salta
        setTimeout(leave, MAX);
        const done = () => { ready = true; check(); };
        if (mode) setTimeout(() => { try { mode.change(); } finally { requestAnimationFrame(() => requestAnimationFrame(done)); } }, 260);   // ya está tapado
        return done;
    }
    const introReady = intro();
    window.mIntroAgain = (dark, change) => intro({ dark, change });

    // ---------- IndexedDB mínima (clave -> valor) ----------
    const DB_NAME = 'calendario-movil', STORE = 'kv';
    let dbp = null;
    function db() {
        if (dbp) return dbp;
        // En iOS, a veces la base de datos no contesta al abrir la app: si tarda, se vuelve a pedir y vale la primera respuesta
        dbp = new Promise((resolve, reject) => {
            let done = false, tries = 0, timer = null;
            const ask = () => {
                clearTimeout(timer);
                const last = ++tries >= 6;
                const rq = indexedDB.open(DB_NAME, 1);
                rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
                rq.onsuccess = () => {
                    const d = rq.result;
                    if (done) { d.close(); return; }
                    done = true; clearTimeout(timer);
                    d.onclose = () => { dbp = null; };   // iOS la ha cerrado por su cuenta: la próxima vez se abre otra
                    resolve(d);
                };
                rq.onerror = () => { if (!done && last) { done = true; reject(rq.error); } };
                if (!last) timer = setTimeout(() => { if (!done) ask(); }, 1200);
            };
            ask();
        });
        dbp.catch(() => { dbp = null; });
        return dbp;
    }
    // Si la conexión se ha perdido (pasa al volver de segundo plano), se abre otra y se repite una vez
    const withDb = fn => db().then(fn).catch(() => { dbp = null; return db().then(fn); });
    const idbGet = k => withDb(d => new Promise((res, rej) => {
        const r = d.transaction(STORE).objectStore(STORE).get(k);
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const idbKeys = () => withDb(d => new Promise((res, rej) => {
        const r = d.transaction(STORE).objectStore(STORE).getAllKeys();
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    // Documentos (Word/PDF) cuyo archivo está realmente en este dispositivo
    window.__movilDocs = new Set();
    const idbSet = (k, v) => withDb(d => new Promise((res, rej) => {
        const t = d.transaction(STORE, 'readwrite');
        t.objectStore(STORE).put(v, k);
        t.oncomplete = () => res(true); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    }));

    // ---------- Datos en memoria (app.js los pide de forma síncrona al arrancar) ----------
    let cache = null;
    let saveTimer = null, pending = null;
    function flushSave() {
        clearTimeout(saveTimer); saveTimer = null;
        if (!pending) return Promise.resolve();
        const d = pending; pending = null;
        return idbSet('data', d).catch(err => { console.error('No se pudo guardar:', err); if (!pending) pending = d; });   // se reintenta en el próximo guardado
    }

    const toBytes = d => d instanceof ArrayBuffer ? new Uint8Array(d)
        : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d || 0);
    const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, '0')).join('');
    const MIME = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    const safeName = (name, ext) => {
        let base = String(name || 'documento').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 100);
        return (base || 'documento') + '.' + ext;
    };

    async function loadDoc(stored) {
        const rec = await idbGet('doc:' + stored);
        if (!rec) throw new Error('No se encuentra el documento en este dispositivo.');
        return rec;
    }
    function download(blob, name) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name; a.style.display = 'none';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }

    // ---------- Notificaciones ----------
    const clickCbs = [];
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', e => {
            if (e.data && e.data.type === 'notification-click') clickCbs.forEach(cb => cb(e.data.payload));
        });
    }

    window.store = {
        loadSync: () => cache,
        save: (data) => {
            if (!data.notes && cache && cache.notes) data.notes = cache.notes;   // guardado antes de que cargue pendientes.js: que no se pierda lo apuntado
            cache = data; pending = data; clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 250); return Promise.resolve(true); },
        flush: () => flushSave(),
        flash: () => { },
        notify: async (p) => {
            try {
                if (!('Notification' in window) || Notification.permission !== 'granted') return;
                const opts = { body: p.body || '', tag: 'ev-' + p.eventId, data: { eventId: p.eventId, date: p.date }, icon: 'movil/icon-192.png' };
                const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
                if (reg) reg.showNotification(p.title || 'Astra', opts);
                else new Notification(p.title || 'Astra', opts);
            } catch (e) { console.error(e); }
        },
        onNotificationClick: (cb) => { clickCbs.push(cb); },
        openExternal: async (url) => { try { window.open(String(url), '_blank', 'noopener'); return { ok: true }; } catch (e) { return { ok: false }; } },
        suggestPlaces: async (q) => {
            q = String(q || '').trim().slice(0, 100);
            if (q.length < 2) return { ok: true, features: [] };
            const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 5000);
            try {
                const r = await fetch('https://photon.komoot.io/api/?limit=6&q=' + encodeURIComponent(q), { signal: ctrl.signal });
                if (!r.ok) return { ok: false };
                const j = await r.json();
                const keys = ['name', 'street', 'housenumber', 'city', 'town', 'village', 'locality', 'district', 'county', 'state', 'country'];
                return {
                    ok: true, features: (Array.isArray(j.features) ? j.features : []).slice(0, 6).map(f => {
                        const p = (f && f.properties) || {}, out = {};
                        keys.forEach(k => { if (typeof p[k] === 'string') out[k] = p[k].slice(0, 120); });
                        return out;
                    })
                };
            } catch (e) { return { ok: false }; } finally { clearTimeout(t); }
        },
        // Las imágenes se guardan dentro de los propios datos (data URL)
        saveImage: (dataUrl) => dataUrl,
        readImage: async (url) => (typeof url === 'string' && url.startsWith('data:')) ? url : null,

        // Documentos importados (Word / PDF): se guardan en el dispositivo
        saveDocument: async (p) => {
            try {
                if (!p || typeof p.name !== 'string') return { ok: false, error: 'Datos no válidos.' };
                const ext = (p.name.split('.').pop() || '').toLowerCase();
                if (!MIME[ext]) return { ok: false, error: 'Solo se admiten documentos Word (.doc, .docx) y PDF.' };
                const bytes = toBytes(p.data);
                if (!bytes.length) return { ok: false, error: 'El archivo está vacío.' };
                if (bytes.length > 50 * 1024 * 1024) return { ok: false, error: 'El archivo supera el máximo de 50 MB.' };
                const name = safeName(p.name, ext);
                const stored = rid() + '/' + name;
                await idbSet('doc:' + stored, { name, ext, data: bytes.slice().buffer });
                window.__movilDocs.add(stored);
                return { ok: true, stored, ext, size: bytes.length };
            } catch (e) { console.error(e); return { ok: false, error: 'No se pudo guardar el archivo en el dispositivo.' }; }
        },
        readDocument: async (stored) => {
            try { const rec = await loadDoc(stored); return { ok: true, data: rec.data.slice(0) }; }
            catch (e) { return { ok: false, error: e.message }; }
        },
        // Copia de seguridad: vuelve a poner un Word/PDF con el mismo identificador que tenía
        restoreDocument: async (p) => {
            try {
                const ext = String((p && p.ext) || '').toLowerCase();
                if (!p || !MIME[ext] || !/^[a-f0-9]{32}\/[^\\\/:*?"<>|\u0000-\u001f]{1,130}$/i.test(p.stored)) return { ok: false };
                const bytes = toBytes(p.data);
                if (!bytes.length || bytes.length > 50 * 1024 * 1024) return { ok: false };
                await idbSet('doc:' + p.stored, { name: safeName(p.stored.slice(33), ext), ext, data: bytes.slice().buffer });
                window.__movilDocs.add(p.stored);
                return { ok: true };
            } catch (e) { console.error(e); return { ok: false }; }
        },
        // Al cambiar de cuenta: fuera los Word/PDF de la anterior
        clearDocuments: async () => {
            const d = await db(), t = d.transaction(STORE, 'readwrite');
            window.__movilDocs.forEach((k) => t.objectStore(STORE).delete('doc:' + k));
            window.__movilDocs.clear();
            return new Promise((res) => { t.oncomplete = () => res(true); t.onerror = t.onabort = () => res(false); });
        },
        // "Abrir": PDF en otra pestaña; Word se descarga para abrirlo con la app del móvil
        openDocument: async (stored) => {
            try {
                const rec = await loadDoc(stored);
                const blob = new Blob([rec.data], { type: MIME[rec.ext] });
                if (rec.ext === 'pdf') {
                    const url = URL.createObjectURL(blob);
                    const w = window.open(url, '_blank');
                    if (!w) download(blob, rec.name);
                    setTimeout(() => URL.revokeObjectURL(url), 120000);
                } else download(blob, rec.name);
                return { ok: true };
            } catch (e) { return { ok: false, error: e.message }; }
        },
        // "Abrir con otro programa": hoja de compartir del móvil (o descarga si no existe)
        openDocumentWith: async (stored) => {
            try {
                const rec = await loadDoc(stored);
                const blob = new Blob([rec.data], { type: MIME[rec.ext] });
                const file = new File([blob], rec.name, { type: MIME[rec.ext] });
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    try { await navigator.share({ files: [file], title: rec.name }); return { ok: true }; }
                    catch (e) { if (e && e.name === 'AbortError') return { ok: true }; }
                }
                download(blob, rec.name);
                return { ok: true };
            } catch (e) { return { ok: false, error: e.message }; }
        },
        onDocumentChanged: () => { },
        rescue: async (data) => { try { await idbSet('rescate-' + Date.now(), data); return true; } catch (e) { return false; } }
    };

    // En el móvil no hay barra de ventana: se ofrecen los métodos vacíos por si app.js los llama
    window.windowControls = {
        minimize() { }, toggleMaximize() { }, close() { }, onMaximizeChange() { }, setOverlayTheme() { }
    };

    // Al pasar a segundo plano el móvil puede cerrar la página sin avisar: se fuerza el guardado pendiente
    function flushAll() {
        try { window.dispatchEvent(new Event('beforeunload')); } catch (e) { }
        flushSave();
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
    window.addEventListener('pagehide', flushAll);

    // Permiso de avisos: se pide la primera vez que se guarda un evento (no al abrir la app)
    document.addEventListener('submit', (e) => {
        if (e.target && e.target.id === 'eventForm' && 'Notification' in window && Notification.permission === 'default') {
            try { Notification.requestPermission(); } catch (err) { }
        }
    }, true);

    // Pide guardado persistente (evita que el navegador borre los datos si falta espacio)
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }

    // ---------- Arranque: se leen los datos y entonces se carga app.js ----------
    function addScript(src, onload) {
        const s = document.createElement('script');
        s.src = src;
        s.async = false;               // se ejecutan en el orden en que se añaden
        if (onload) s.onload = onload;
        document.body.appendChild(s);
        return s;
    }
    // Librerías que solo hacen falta para exportar a PDF y ver documentos (≈1 MB).
    // Se cargan la primera vez que se usan (mobile.js), no en cada arranque: gastaban memoria y trababan la app recién abierta.
    // El service worker las tiene guardadas, así que también funcionan sin conexión.
    const LIBS = { salida: ['html2canvas', 'jspdf.umd'], pdf: ['pdf'], docx: ['jszip', 'docx-preview'] }, asked = {};
    window.mLibs = (kind) => {
        if (!LIBS[kind]) return Promise.resolve();
        return asked[kind] || (asked[kind] = Promise.all(LIBS[kind].map(n => new Promise((res, rej) => {
            const s = addScript('vendor/js/' + n + '.min.js', res);
            s.onerror = () => { asked[kind] = null; s.remove(); rej(new Error('No se pudo cargar ' + n)); };
        }))));
    };
    function startApp() {
        // Tema «Automático» (Ajustes): se decide antes de que app.js pinte, para que no parpadee
        try {
            if (localStorage.getItem('mTheme') === 'auto') localStorage.setItem('darkMode', String(matchMedia('(prefers-color-scheme: dark)').matches));
        } catch (e) { }
        const css = document.createElement('link');
        css.rel = 'stylesheet'; css.href = 'movil/selectores.css';
        document.head.appendChild(css);
        // La lista de iconos tiene que estar antes que app.js (si no, app.js la pediría a internet)
        addScript('vendor/uicons/icon-list.js');
        // Cuando app.js ya está cargado se añaden los gestos y ajustes propios del móvil
        addScript('js/app.js', () => {
            addScript('movil/mobile.js');
            addScript('movil/selectores.js'); // hoja de los selectores de fecha y hora
            addScript('movil/ubicacion.js');  // buscar lugares, tus ciudades y abrir el mapa
            addScript('movil/pendientes.js'); // «Sin fecha»: apuntar ahora y organizar después
            addScript('movil/account.js');  // pantalla de la cuenta
            addScript('movil/google.js');   // sesión y sincronización con Google Drive
            addScript('movil/posponer.js'); // posponer, agenda de la mañana y resumen de la noche
            addScript('movil/push.js');     // avisos con la app cerrada
            addScript('movil/pc.js');       // ratón y pantalla grande
            const last = addScript('movil/invitar.js', () => requestAnimationFrame(() => requestAnimationFrame(introReady)));     // invitar y respuestas; al acabar, se abre la animación
            last.onerror = introReady;
        });
    }
    Promise.all([
        idbGet('data').then(d => { cache = d || null; }),
        idbKeys().then(keys => keys.forEach(k => { if (typeof k === 'string' && k.startsWith('doc:')) window.__movilDocs.add(k.slice(4)); }))
    ]).catch(err => { console.error(err); }).then(startApp);

    // Service worker (funcionar sin conexión)
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        // Se registra un poco después de cargar para que su descarga no compita con el arranque
        window.addEventListener('load', () => setTimeout(() => navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW:', err)), 3000));
    }
})();
