/* Calendario (versión móvil) — avisos con la app cerrada.
   Al servidor (servidor/avisos.js) solo se le mandan las horas. A cada hora despierta a sw.js, que busca aquí,
   en el propio dispositivo, qué hay que avisar (caché «calendario-avisos» y, de reserva, clave «avisos» de IndexedDB). */
window.PUSH_SERVER = 'https://avisos.estebanmiranda-daniel.workers.dev';   // dirección del Worker de Cloudflare
(function () {
    'use strict';
    const SERVER = window.PUSH_SERVER.trim().replace(/\/+$/, '');
    const LIST = 'avisos', NOTES = 'calendario-avisos';
    const ON = 'mPush', KEY = 'mPushKey', SENT = 'mPushSent', EXTRA = 'mPushExtra';
    const DAY = 864e5, MAX = 400;
    const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const write = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } };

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

    // ---- Se tocó un aviso con la app cerrada: sw.js deja apuntado cuál y aquí se abre ese día ----
    async function openTapped() {
        if (!window.caches) return;
        const c = await caches.open(NOTES), r = await c.match('tocado');
        if (!r) return;
        await c.delete('tocado');
        const p = await r.json();
        if (Date.now() - p.t < 120000) window.mOpenNotice(p);   // movil/posponer.js
    }
    openTapped().catch((e) => console.error(e));

    if (!SERVER || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;

    // ---- Qué avisos quedan ----
    const extras = () => { let l = []; try { l = JSON.parse(read(EXTRA)) || []; } catch (e) { } return l.filter((x) => x.at > Date.now() - 36e5); };
    function addExtra(x) { write(EXTRA, JSON.stringify(extras().concat(x))); }
    const longDay = (ms) => new Date(ms).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    // body: texto si llega a su hora; late: si llega con retraso (móvil sin conexión)
    function entry(occ) {
        const [y, m, d] = occ.start.split('-').map(Number), [hh, mm] = (occ.startTime || occ.reminderTime || '09:00').split(':').map(Number);
        const start = new Date(y, m - 1, d, hh, mm).getTime(), rem = Number(occ.reminder), at = start - rem * 60000;
        const place = occ.location ? ' · ' + occ.location : '';
        let body, late;
        if (occ.startTime) {
            const hour = occ.startTime.substring(0, 5);
            body = (rem > 1 ? 'Empieza en ' + fmtMinutes(rem) : 'Empieza ahora') + ' · ' + hour + place;
            late = 'A las ' + hour + ', ' + longDay(start) + place;
        } else {
            const days = dayDiff(formatDate(new Date(at)), occ.start);
            late = longDay(start) + ' · todo el día' + place;
            body = days > 1 ? late : (days ? 'Mañana' : 'Hoy') + ' · todo el día' + place;
        }
        return { id: occ.id, date: occ.start, at, title: occ.title, body, late };
    }
    function entries() {
        const now = Date.now(), from = formatDate(new Date()), far = addDaysStr(from, 370), out = extras().concat(window.mExtraNotices());   // pospuestos y resúmenes
        events.forEach((ev) => {
            if (ev.reminder === null || ev.reminder === undefined || ev.reminder === '') return;
            eventOccurrences(ev, from, far).forEach((occ) => {
                if (occ.start < from || isEventDone(occ)) return;
                const x = entry(occ);
                if (x.at > now - 36e5) out.push(x);   // los de la última hora siguen en la lista por si el aviso llega tarde
            });
        });
        return out.sort((a, b) => a.at - b.at).slice(0, MAX);
    }

    // ---- Envío de las horas ----
    let list = [], sub = null, timer = null, failed = false, busy = false;
    const isOn = () => read(ON) === '1';
    const post = (o) => fetch(SERVER + '/horas', { method: 'POST', body: JSON.stringify(o), keepalive: true }).then((r) => r.json()).then((j) => { if (j.error) throw new Error(j.error); return j; });
    function saveList() {
        list = entries();
        // En los dos sitios: con la app cerrada, iOS a veces no deja leer IndexedDB
        return Promise.all([
            caches.open(NOTES).then((c) => c.put('lista', new Response(JSON.stringify(list)))).catch((e) => console.error(e)),
            kv('readwrite', (s) => s.put(list, LIST)).catch((e) => console.error(e))
        ]);
    }
    async function sync(force, ready) {   // ready: la lista ya está recién hecha
        clearTimeout(timer); timer = null;
        if (!isOn()) return;
        const saved = ready || saveList();
        if (!sub) return saved;
        const now = Date.now(), horas = [...new Set(list.map((x) => x.at))].filter((t) => t > now), stamp = sub.endpoint + JSON.stringify(horas);
        if (!force && !failed && read(SENT) === stamp) return saved;
        try {
            const r = await post({ url: sub.endpoint, horas });
            failed = false;
            write(SENT, stamp);
            if (r.caducado) await renew();
        } catch (e) { console.warn('Avisos:', e); failed = true; }
        paint();
        return saved;
    }
    const later = () => { if (isOn()) { clearTimeout(timer); timer = setTimeout(sync, 1000); } };
    window.mPushEndpoint = () => (isOn() && sub ? sub.endpoint : '');   // movil/invitar.js: a qué dispositivo avisar de las respuestas
    window.mPushSync = () => sync();   // enseguida: tras posponer se suele cerrar la app
    const baseSave = window.store.save;
    window.store.save = function (data) { later(); return baseSave.call(this, data); };
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { clearTimeout(waking); if (timer) sync(); } else { wake(700); openTapped().catch((e) => console.error(e)); }
    });
    window.addEventListener('online', () => { if (failed) start(); });

    // ---- Suscripción del dispositivo ----
    const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    async function key() {
        if (read(KEY)) return read(KEY);
        const j = await fetch(SERVER + '/clave').then((r) => r.json());
        if (!j.clave) throw new Error(j.error || 'sin clave');
        write(KEY, j.clave);
        return j.clave;
    }
    async function subscribe() {
        const k = await key(), reg = await navigator.serviceWorker.ready;
        return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(k) });
    }
    async function renew() {   // el servidor dice que la dirección de antes ya no vale
        write(KEY, null);
        if (sub) await sub.unsubscribe().catch(() => { });
        sub = null;
        sub = await subscribe();
        await post({ url: sub.endpoint, horas: list.map((x) => x.at).filter((t) => t > Date.now()) });
        write(SENT, null);
    }
    // Hacer la lista cuesta: se deja para cuando la app ya se ha abierto y responde
    let waking = null;
    const wake = (ms) => { clearTimeout(waking); waking = setTimeout(start, ms); };
    let checked = 0;
    async function start() {   // al abrir la app: se comprueba la suscripción y, una vez al día, se reenvían las horas
        if (!isOn() || busy) return;
        busy = true;
        const saved = saveList();   // lo primero: aunque ahora no haya conexión, los avisos ya enviados encontrarán su nombre
        try {
            if (Notification.permission === 'granted') {
                const reg = await navigator.serviceWorker.ready;
                sub = await reg.pushManager.getSubscription() || await subscribe();
            } else sub = null;
            const force = Date.now() - checked > DAY;
            await sync(force, saved);
            if (force && !failed) checked = Date.now();
        } catch (e) { console.warn('Avisos:', e); failed = true; } finally { busy = false; paint(); }
    }

    // ---- Ajustes ----
    const ics = document.getElementById('mSetAlarms');
    if (ics) ics.remove();   // el paso por el Calendario del iPhone queda solo para cuando no hay servidor
    const sound = document.getElementById('mSetSound');
    sound.querySelector('small').textContent = 'Suena con la app abierta';
    const row = document.createElement('button');
    row.type = 'button'; row.className = 'm-set-row'; row.id = 'mSetPush'; row.style.borderTop = '1px solid var(--m-set-line)';
    row.setAttribute('role', 'switch');
    row.innerHTML = '<span class="m-set-tx"><b>Avisos con la app cerrada</b><small></small></span><span class="m-set-switch"></span>';
    sound.after(row);
    let working = false;
    const pc = document.documentElement.classList.contains('m-pc');   // en ordenador los permisos están en el navegador
    function paint() {
        const blocked = Notification.permission === 'denied', on = isOn() && !blocked;
        row.setAttribute('aria-checked', String(on));
        row.querySelector('small').textContent = working ? 'Un momento…' : blocked ? 'Bloqueados en los ajustes del ' + (pc ? 'navegador' : 'móvil')
            : !on ? 'Desactivados en este dispositivo' : failed || !sub ? 'Pendientes de enviar: hace falta conexión' : 'Activados en este dispositivo';
    }
    async function turnOn() {
        if (await Notification.requestPermission() !== 'granted') {
            showToast(pc ? 'El navegador tiene bloqueados los avisos. Permítelos en el icono que hay junto a la dirección, en Notificaciones.' : 'El móvil tiene bloqueados los avisos. Permítelos en los ajustes del móvil, en Notificaciones.');
            return;
        }
        sub = await subscribe();
        addExtra({ id: 'prueba', date: '', at: Date.now() + 60000, title: 'Los avisos funcionan', body: 'Te avisaré aunque la app esté cerrada', late: 'Te avisaré aunque la app esté cerrada' });
        write(ON, '1');
        await sync(true);
        if (failed) { write(ON, null); throw new Error('sin respuesta'); }
        showConfirmModal({
            title: 'Avisos activados', message: 'Cierra la app' + (pc ? ' y deja el navegador abierto' : '') + ': en uno o dos minutos te llegará un aviso de prueba. El servidor solo recibe las horas, no tus eventos.',
            cancelText: 'Cerrar', deleteText: 'Entendido', variant: 'save'
        });
    }
    async function turnOff() {
        write(ON, null); write(SENT, null); write(EXTRA, null);
        const s = sub; sub = null; failed = false;
        kv('readwrite', (st) => st.delete(LIST)).catch(() => { });
        caches.delete(NOTES).catch(() => { });
        if (!s) return;
        await post({ url: s.endpoint, fuera: true }).catch(() => { });
        await s.unsubscribe().catch(() => { });   // aunque el servidor no conteste, esa dirección deja de valer
    }
    row.addEventListener('click', async () => {
        if (working) return;
        const off = isOn() && Notification.permission !== 'denied';
        working = true; paint();
        try { await (off ? turnOff() : turnOn()); } catch (e) {
            console.error(e);
            showToast('No se pudieron activar los avisos. Comprueba la conexión y vuelve a intentarlo.');
        } finally { working = false; paint(); }
    });
    new MutationObserver(() => {
        if (!window.mSettings.isOpen()) return;
        paint();
        if (!isOn()) key().catch(() => { });   // la clave se pide antes: iOS quiere la suscripción justo después del toque
    }).observe(document.getElementById('mSettings'), { attributes: true, attributeFilter: ['class'] });

    // ---- Encaje con los avisos de siempre ----
    // Con la app en segundo plano avisarían los dos: si el servidor ya lo tiene, se calla el de la página
    const baseNotify = window.store.notify;
    window.store.notify = function (p) {
        const covered = isOn() && sub && !failed && p.eventId && list.some((x) => x.id === p.eventId && Math.abs(x.at - Date.now()) < 180000);
        return covered ? Promise.resolve() : baseNotify.call(this, p);
    };
    paint();
    wake(3500);   // después de la animación de entrada
})();
