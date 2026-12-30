/* Calendario (versión móvil) — invitar a un evento y saber quién va.
   El enlace es corto (…/Calendario/i/#clave): el evento se guarda en el servidor (servidor/avisos.js) cifrado con esa clave, que va detrás
   de # y por eso nunca le llega. Si no se puede guardar, se usa el enlace largo de siempre, con el evento dentro (…#d=…).
   La página que abre el invitado es InvitacionCalendario/invitacion.html; en la web de la app va copiada como i/index.html.
   La del repositorio InvitacionCalendario sirve para los enlaces largos. Todos los enlaces de antes siguen valiendo. */
(function () {
    'use strict';
    const LOGO = 'movil/icon-192.png', calm = matchMedia('(prefers-reduced-motion: reduce)');
    const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
    const cap = (t) => t[0].toUpperCase() + t.slice(1);
    const $ = (id) => document.getElementById(id);
    const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const write = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } };
    const json = (k) => { try { return JSON.parse(read(k)) || {}; } catch (e) { return {}; } };
    const dateText = (iso, o) => parseD(iso).toLocaleDateString('es-ES', o);

    function details(ev) {
        const full = { weekday: 'long', day: 'numeric', month: 'long' };
        const hours = ev.startTime ? ev.startTime + (ev.endTime ? ' - ' + ev.endTime : '') : '';
        return {
            repeat: repeatText(ev), remind: remindText(ev),
            month: dateText(ev.start, { month: 'short' }).replace('.', ''), day: String(parseD(ev.start).getDate()),
            when: ev.end ? 'Del ' + dateText(ev.start, { day: 'numeric', month: 'long' }) + ' al ' + dateText(ev.end, { day: 'numeric', month: 'long' }) : cap(dateText(ev.start, full)),
            hours, place: ev.location ? placeAddress(ev.location) : ''
        };
    }
    // Con las mismas palabras que invitacion.html
    function repeatText(ev) {
        if (!ev.repeat) return '';
        const wd = dateText(ev.start, { weekday: 'long' }), days = /s$/.test(wd) ? wd : wd + 's', n = (ev.repeatExcept || []).length;
        const base = { daily: 'Todos los días', weekly: 'Todos los ' + days, monthly: 'Cada mes, el día ' + parseD(ev.start).getDate(), yearly: 'Cada año', monthWeekly: 'Todos los ' + days + ' de ' + dateText(ev.start, { month: 'long' }) }[ev.repeat];
        return base + (ev.repeatUntil ? ' hasta el ' + dateText(ev.repeatUntil, { day: 'numeric', month: 'long', year: 'numeric' }) : '') + (n ? ', menos ' + n + (n === 1 ? ' día' : ' días') : '');
    }
    function remindText(ev) {
        if (ev.reminder === null || ev.reminder === undefined || ev.reminder === '') return '';
        const r = Number(ev.reminder);
        if (!ev.startTime) return 'Aviso ' + (r ? 'el día antes' : 'ese día') + ' a las ' + (ev.reminderTime || '09:00');
        return r ? 'Aviso ' + fmtMinutes(r) + ' antes' : 'Aviso al empezar';
    }

    // ===== El evento dentro del enlace =====
    const REP = { daily: 'd', weekly: 'w', monthly: 'm', yearly: 'y', monthWeekly: 'mw' };
    const MAX_EXCEPT = 60;
    // «Menos festivos» depende de los festivos de cada uno: los del próximo año viajan como días sueltos
    function plain(ev) {
        const out = { ...ev };
        if (!ev.repeat) return out;
        const skip = new Set((ev.repeatExcept || []).filter((d) => d > ev.start));
        if (ev.repeatSkipHolidays) {
            const from = ev.start > formatDate(new Date()) ? ev.start : formatDate(new Date()), base = { ...ev, repeatSkipHolidays: false };
            eventOccurrences(base, from, addDaysStr(from, 370)).forEach((o) => { if (o.start !== ev.start && isSkippableHoliday(o.start)) skip.add(o.start); });
        }
        const today = formatDate(new Date()), list = [...skip].sort(), next = list.filter((d) => d >= today);
        out.repeatExcept = next.slice(0, MAX_EXCEPT);
        delete out.repeatSkipHolidays;
        return out;
    }
    window.invitePayload = function (ev) {
        const o = { v: 2, t: ev.title.slice(0, 120), s: ev.start };
        if (ev.end) o.e = ev.end;
        if (ev.startTime) o.st = ev.startTime.slice(0, 5);
        if (ev.endTime) o.et = ev.endTime.slice(0, 5);
        if (ev.description) o.d = ev.description.slice(0, 400);
        if (ev.location) o.l = placeAddress(ev.location).slice(0, 200);
        if (REP[ev.repeat]) {
            o.r = REP[ev.repeat];
            if (ev.repeatUntil) o.ru = ev.repeatUntil;
            if (ev.repeatExcept && ev.repeatExcept.length) o.x = ev.repeatExcept.map((d) => dayDiff(ev.start, d));   // días desde el primero: ocupa menos
        }
        if (ev.reminder !== null && ev.reminder !== undefined && ev.reminder !== '') { o.a = Number(ev.reminder); if (!ev.startTime) o.ah = ev.reminderTime || '09:00'; }
        if (myName()) o.n = myName();
        if (ev.__k) o.k = ev.__k;
        o.c = bgColorName;
        return b64uEnc(JSON.stringify(o));
    };
    // ===== Enlace corto =====
    const LONG = inviteWebBase, PAGE = new URL('i/', location.href.split(/[?#]/)[0]).href, HERE = 'mInvPage';
    const SHORT = /(?:\/i\/(?:index\.html)?#|[#?&]i=)([A-Za-z0-9_-]{16})(?![A-Za-z0-9_-])/;
    const b64 = (buf) => { let s = ''; new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    const sha = (t) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    const planId = async (c) => b64(await sha('plan|' + c)).slice(0, 22);   // igual que en invitacion.html
    const planKey = async (c, use) => crypto.subtle.importKey('raw', await sha('clave|' + c), 'AES-GCM', false, [use]);
    // La clave sale de la semilla y del número del evento: el mismo evento tiene siempre el mismo enlace, y al volver a enviarlo se actualiza
    async function shortLink(id, ev) {
        if (LONG() !== DEFAULT_INVITE_PAGE) return '';   // página propia: puede que no entienda los enlaces cortos
        if (read(HERE) !== '1') {   // que la página esté ya subida
            const r = await fetch(PAGE, { method: 'HEAD', cache: 'no-store' });
            if (!r.ok) return '';
            write(HERE, '1');
        }
        const c = (await derive('c', id)).slice(0, 16), iv = crypto.getRandomValues(new Uint8Array(12));
        const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await planKey(c, 'encrypt'), new TextEncoder().encode(b64uDec(invitePayload(ev)))));
        const all = new Uint8Array(12 + box.length);
        all.set(iv); all.set(box, 12);
        const r = await post('/plan', { i: await planId(c), s: await derive('p', id), d: b64(all), hasta: until(byId(id) || ev) });
        return r.ok ? PAGE + '#' + c : '';
    }
    // Deja cualquier enlace como uno largo, que es lo que lee parse(). null: ya no existe
    async function expand(text) {
        const m = SHORT.exec(text);
        if (!m) return text;
        const r = await post('/plan/ver', { i: await planId(m[1]) });
        if (r.nada) return null;
        if (!r.d) throw new Error(r.error || 'sin datos');
        const all = Uint8Array.from(atob(r.d.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0));
        const plan = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await planKey(m[1], 'decrypt'), all.slice(12));
        const said = /[?#&]q=[A-Za-z0-9_-]{16,64}&r=[01]/.exec(text);
        return '#d=' + b64(plan) + (said ? '&' + said[0].slice(1) : '');
    }
    // De un enlace, de un mensaje entero que lo lleve o de los de antes. null si no hay invitación
    function parse(text) {
        const m = /[?#&]d=([A-Za-z0-9_-]+)/.exec(String(text));
        if (!m) return null;
        try {
            const o = JSON.parse(b64uDec(m[1])), day = (v) => typeof v === 'string' && validDateStr(v), hour = (v) => typeof v === 'string' && validTimeStr(v), str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
            if (!str(o.t, 120) || !day(o.s)) return null;
            const ev = {
                title: str(o.t, 120), start: o.s, end: day(o.e) && o.e > o.s ? o.e : null, startTime: hour(o.st) ? o.st : null, endTime: hour(o.st) && hour(o.et) ? o.et : null,
                description: typeof o.d === 'string' ? o.d.slice(0, 400) : '', location: str(o.l, 200) || null, repeat: null, repeatUntil: null, reminder: null
            };
            if (ev.endTime && !ev.end && ev.endTime <= ev.startTime) ev.endTime = null;
            const rep = Object.keys(REP).find((k) => REP[k] === o.r);
            if (rep && !ev.end) {
                ev.repeat = rep;
                if (rep !== 'monthWeekly' && day(o.ru) && o.ru >= ev.start) ev.repeatUntil = o.ru;
                const ex = (Array.isArray(o.x) ? o.x : []).filter((n) => Number.isInteger(n) && n > 0 && n < 40000).slice(0, MAX_EXCEPT).map((n) => addDaysStr(ev.start, n));
                if (ex.length) ev.repeatExcept = ex;
            }
            if (REMINDER_OPTIONS.includes(o.a)) { ev.reminder = o.a; if (!ev.startTime && hour(o.ah)) ev.reminderTime = o.ah; }
            const a = /[?#&]q=([A-Za-z0-9_-]{16,64})/.exec(text), b = /[?#&]r=([01])/.exec(text);   // ya contestó en la página
            return { ev, from: str(o.n, 40), k: typeof o.k === 'string' && CODE.test(o.k) ? o.k : '', q: a ? a[1] : '', said: b ? Number(b[1]) : null };
        } catch (e) { return null; }
    }

    // ===== Respuestas =====
    // Las claves de cada invitación salen de una sola semilla y del número del evento, así que todos tus dispositivos llegan a las mismas.
    const CODE = /^[A-Za-z0-9_-]{16,64}$/, SEED = 'mInvSeed', IDS = 'mInvIds', MINE = 'mInv', NAME = 'mInvName', GOT = 'mInvGot', SAID = 'mInvR';
    const SERVER = (window.PUSH_SERVER || '').trim().replace(/\/+$/, '');
    window.mSettings.keys.push(SEED, IDS, NAME);   // van también en la copia y en Google Drive
    const random = (n) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    // { id del evento: { k, s, on: el servidor ya la tiene, l: respuestas } }
    let mine = json(MINE);
    const keep = () => write(MINE, JSON.stringify(mine));
    const byId = (id) => events.find((e) => e.id === Number(id));
    async function derive(kind, id) {
        let seed = read(SEED);
        if (!CODE.test(seed || '')) { seed = random(18); write(SEED, seed); }
        return b64(await sha(seed + '|' + kind + '|' + id));
    }
    async function keys(id) {
        if (mine[id]) return mine[id];
        const k = (await derive('k', id)).slice(0, 20), s = await derive('s', id);
        return { k, s, on: false, l: [] };
    }
    const post = (path, o) => fetch(SERVER + path, { method: 'POST', body: JSON.stringify(o), keepalive: true }).then((r) => r.json());
    const endpoint = () => (window.mPushEndpoint && window.mPushEndpoint()) || undefined;
    // Se guardan hasta 30 días después de la última vez; si se repite sin fin, un año desde la última vez que se abrió la app
    function until(ev) {
        const last = ev.repeat === 'monthWeekly' ? formatDate(new Date(Number(ev.start.slice(0, 4)), Number(ev.start.slice(5, 7)), 0)) : ev.repeat ? ev.repeatUntil : ev.end || ev.start;
        return last ? parseD(addDaysStr(last, 31)).getTime() : Math.max(Date.now(), parseD(ev.start).getTime()) + 400 * 864e5;
    }
    const saveIds = () => write(IDS, Object.keys(mine).sort((a, b) => b - a).slice(0, 90).map((id) => Number(id).toString(36)).join(','));
    // Al enviarla por primera vez queda apuntada; si no hay conexión, se vuelve a intentar al abrir la app
    async function register(id, key) {
        if (!SERVER) return;
        if (!mine[id]) { mine[id] = key; keep(); saveIds(); note(); }
        const ev = byId(id), x = mine[id];
        if (!ev) return;
        try {
            const h = until(ev), r = await post('/invitar', { k: x.k, s: x.s, hasta: h, aviso: endpoint() });
            if (r.error) throw new Error(r.error);
            x.on = true; x.h = h; keep();
        } catch (e) { console.warn('Invitar:', e); }
    }
    // Para que sw.js pueda decir quién ha respondido con la app cerrada
    async function note() {
        if (!window.caches) return;
        try {
            const l = Object.keys(mine).filter(byId).map((id) => { const ev = byId(id); return { k: mine[id].k, s: mine[id].s, id: Number(id), date: ev.start, title: ev.title, seen: mine[id].l.map((r) => r.q + '|' + r.t) }; });
            await (await caches.open('calendario-avisos')).put('invitaciones', new Response(JSON.stringify({ server: SERVER, l })));
        } catch (e) { console.error(e); }
    }
    let asking = null;
    function refresh() {
        if (!SERVER) return Promise.resolve(false);
        return asking || (asking = ask().catch((e) => { console.warn('Respuestas:', e); return false; }).finally(() => { asking = null; }));
    }
    async function ask() {
        const now = Date.now();
        Object.keys(mine).forEach((id) => { const ev = byId(id); if (!ev && now - (mine[id].gone || (mine[id].gone = now)) > 30 * 864e5) delete mine[id]; else if (ev) delete mine[id].gone; });   // por si se deshace el borrado
        const ids = Object.keys(mine).filter(byId).sort((a, b) => b - a);
        for (const id of ids) if (!mine[id].on || (until(byId(id)) - (mine[id].h || 0)) > 7 * 864e5) await register(id);   // sin enviar aún, o el evento ha cambiado de fecha
        for (let i = 0; i < ids.length; i += 40) {
            const some = ids.slice(i, i + 40), r = await post('/invitados', { l: some.map((id) => ({ k: mine[id].k, s: mine[id].s })), aviso: endpoint() });
            if (r.error) throw new Error(r.error);
            some.forEach((id) => {
                const l = r.l[mine[id].k], ev = byId(id);
                if (!l || !ev) return;
                const fresh = l.filter((a) => !mine[id].l.some((b) => b.q === a.q && b.t === a.t));
                mine[id].l = l;
                if (fresh.length && window.mAddRecent) window.mAddRecent(fresh.map((a) => ({ k: 'inv-' + id + '|' + a.q + '|' + a.t, id: 'inv-' + id, date: ev.start, t: a.t, title: a.n + (a.v ? ' va' : ' no va'), body: ev.title + ' · ' + dateText(ev.start, { weekday: 'long', day: 'numeric', month: 'long' }) })));
            });
        }
        keep(); await note();
        paintAll();
        return true;
    }
    const tally = (l) => { const y = l.filter((r) => r.v).length, n = l.length - y; return l.length ? [y ? y + (y === 1 ? ' va' : ' van') : '', n ? n + ' no ' + (n === 1 ? 'va' : 'van') : ''].filter(Boolean).join(' · ') : 'Nadie ha respondido todavía'; };
    window.mInvTally = (id) => (mine[id] ? tally(mine[id].l) : '');
    const painters = new Set();
    const paintAll = () => painters.forEach((f) => f());
    window.mInvApply = (s) => {
        if (typeof s[NAME] === 'string') write(NAME, s[NAME]);
        if (CODE.test(s[SEED] || '')) write(SEED, s[SEED]);
        if (typeof s[IDS] !== 'string') return;
        const ids = s[IDS].split(',').map((x) => parseInt(x, 36)).filter((id) => Number.isSafeInteger(id) && id > 0 && !mine[id]);
        Promise.all(ids.map(async (id) => { mine[id] = await keys(id); })).then(() => { keep(); saveIds(); if (ids.length) setTimeout(refresh, 1500); });
    };
    setTimeout(refresh, 6000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Object.keys(mine).length) setTimeout(refresh, 900); });

    // Quién invita: lo que se escriba aquí o, si no, el nombre de la cuenta (solo el primero)
    const myName = () => (read(NAME) || '').trim().slice(0, 40) || ((window.mGoogle && window.mGoogle.state().on && window.mGoogle.state().name) || '').trim().split(/\s+/)[0].slice(0, 40);

    // Los datos primero y el enlace al final
    function message(ev, link) {
        const d = details(ev);
        const lines = ['Te invito a *' + ev.title + '*', '📅 ' + d.when + (d.hours ? ', ' + d.hours : '')];
        if (d.repeat) lines.push('🔁 ' + d.repeat);
        if (d.place) lines.push('📍 ' + d.place);
        return lines.join('\n') + (ev.__k ? '\n\nDime si vienes y añádelo a tu calendario:\n' : '\n\nAñádelo a tu calendario:\n') + link;
    }
    // Para el QR se deja fuera la descripción: con menos texto se lee mejor
    const qrOf = (ev, link) => window.mQr(SHORT.test(link) ? link : inviteLinkFor(Object.assign({}, ev, { description: '' })));
    function drawQr(ctx, grid, x, y, size) {
        const n = grid.length, s = Math.floor(size / n), o = Math.floor((size - s * n) / 2);
        ctx.fillStyle = '#111114';
        grid.forEach((r, j) => r.forEach((on, i) => { if (on) ctx.fillRect(x + o + i * s, y + o + j * s, s, s); }));
    }

    const fromText = (name) => (name ? name + ' te invita' : 'Tienes una invitación');
    const image = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
    function wrap(ctx, text, width, max) {
        const out = [];
        let line = '';
        text.split(/\s+/).forEach((w) => {
            while (ctx.measureText(w).width > width) {   // palabra más larga que la línea
                let k = w.length; while (k > 1 && ctx.measureText(w.slice(0, k)).width > width) k--;
                if (line) { out.push(line); line = ''; }
                out.push(w.slice(0, k)); w = w.slice(k);
            }
            const t = line ? line + ' ' + w : w;
            if (ctx.measureText(t).width > width) { out.push(line); line = w; } else line = t;
        });
        if (line) out.push(line);
        if (out.length > max) { out.length = max; let l = out[max - 1]; while (l && ctx.measureText(l + '…').width > width) l = l.slice(0, -1); out[max - 1] = l.trim() + '…'; }
        return out;
    }
    // La invitación como imagen, para mandarla con el logo y el código QR
    async function picture(ev, link) {
        const W = 1080, d = details(ev), logo = await image(LOGO), grid = qrOf(ev, link), color = (bgColors[bgColorName] || bgColors.azul).color2;
        try { await Promise.all([500, 700].map((w) => document.fonts.load(w + ' 40px Nunito'))); } catch (e) { }
        const cv = document.createElement('canvas'), ctx = cv.getContext('2d'), font = (w, s) => { ctx.font = w + ' ' + s + 'px Nunito, -apple-system, sans-serif'; };
        cv.width = W;
        font(700, 76);
        const title = wrap(ctx, ev.title, W - 256, 3);
        font(500, 42);
        const place = (d.repeat ? wrap(ctx, d.repeat, W - 256, 2) : []).concat(d.place ? wrap(ctx, d.place, W - 256, 2) : []);
        font(700, 44);
        const from = wrap(ctx, fromText(myName()), W - 128 - 260, 1)[0];
        const qr = grid ? 400 : 0;
        const H = cv.height = 64 + 64 + 104 + 76 + title.length * 88 + 28 + 60 + (d.hours ? 60 : 0) + place.length * 56 + (qr ? 64 + qr + 90 : 0) + 64 + 64;
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
        const g = ctx.createRadialGradient(W * .62, 0, 0, W * .62, 0, H * .95);
        g.addColorStop(0, 'rgba(' + color + ',.75)'); g.addColorStop(.55, 'rgba(' + color + ',.22)'); g.addColorStop(1, 'rgba(' + color + ',.08)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const box = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
        ctx.fillStyle = 'rgba(255,255,255,.72)'; box(64, 64, W - 128, H - 128, 64); ctx.fill();
        ctx.textBaseline = 'middle';
        let y = 128;
        if (logo) { ctx.save(); box(128, y, 104, 104, 30); ctx.clip(); ctx.drawImage(logo, 128, y, 104, 104); ctx.restore(); }
        ctx.fillStyle = '#3f3f46'; font(700, 44); ctx.fillText(from, logo ? 260 : 128, y + 54);
        y += 104 + 76;
        ctx.fillStyle = '#1c1c20'; font(700, 76); title.forEach((t) => { ctx.fillText(t, 128, y + 36); y += 88; });
        y += 28;
        font(700, 46); ctx.fillText(d.when, 128, y + 26); y += 60;
        if (d.hours) { ctx.fillText(d.hours, 128, y + 26); y += 60; }
        ctx.fillStyle = '#3f3f46'; font(500, 42); place.forEach((t) => { ctx.fillText(t, 128, y + 26); y += 56; });
        if (qr) {
            y += 64;
            ctx.fillStyle = '#fff'; box(W / 2 - qr / 2, y, qr, qr, 44); ctx.fill();
            drawQr(ctx, grid, W / 2 - qr / 2 + 24, y + 24, qr - 48);
            ctx.fillStyle = '#3f3f46'; font(500, 36); ctx.textAlign = 'center'; ctx.fillText(ev.__k ? 'Escanéalo para responder' : 'Escanéalo para añadirlo a tu calendario', W / 2, y + qr + 56);
        }
        return new Promise((ok) => cv.toBlob(ok, 'image/png'));
    }

    // Una hoja como las demás: se cierra con la X, tocando fuera o con Escape
    function shell(label, html, gone) {
        const ov = el('div', 'modal m-sheet'), box = el('div', 'modal-content m-inv', html), was = document.activeElement;
        const old = $('inviteShareModal');
        if (old) old.remove();
        ov.id = 'inviteShareModal';
        box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', label); box.tabIndex = -1;
        const close = () => {
            document.removeEventListener('keydown', onKey, true);
            if (gone) gone();
            if (was && was.isConnected) was.focus({ preventScroll: true });
            if (calm.matches) { ov.remove(); return; }
            ov.classList.add('m-out'); setTimeout(() => ov.remove(), 240);
        };
        const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
        document.addEventListener('keydown', onKey, true);
        box.querySelector('.m-inv-x').addEventListener('click', close);
        ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
        ov.append(box); document.body.append(ov); ov.style.display = 'flex';
        box.focus({ preventScroll: true });
        return { box, close };
    }
    const HEAD = (t) => '<div class="m-inv-head"><h2>' + t + '</h2><button type="button" class="m-inv-x" aria-label="Cerrar"><i class="fas fa-times"></i></button></div>';
    const BODY = '<div class="m-inv-main"><div class="m-inv-date"><small></small><b></b></div><div class="m-inv-tx"><b></b><span class="m-inv-when"></span><span class="m-inv-rep"></span><span class="m-inv-place"></span><span class="m-inv-rem"></span></div></div>';
    function fill(q, ev) {
        const d = details(ev), put = (s, t) => { q(s).textContent = t; q(s).hidden = !t; };
        q('.m-inv-date small').textContent = d.month; q('.m-inv-date b').textContent = d.day;
        q('.m-inv-tx b').textContent = ev.title;
        put('.m-inv-when', d.when + (d.hours ? ' · ' + d.hours : '')); put('.m-inv-rep', d.repeat); put('.m-inv-place', d.place); put('.m-inv-rem', d.remind);
    }

    window.openInviteShare = async function (saved) {
        const known = !!byId(saved.id), key = known && SERVER ? await keys(saved.id) : null;
        const ev = Object.assign(plain(saved), key ? { __k: key.k } : {});
        const { box } = shell('Invitar', HEAD('Invitar') +
            '<div class="m-inv-stage"><div class="m-inv-card"><div class="m-inv-from"><img src="' + LOGO + '" alt="" draggable="false">' +
            '<button type="button" class="m-inv-name"><span></span><i class="fas fa-pen"></i></button><input type="text" class="m-inv-namein" maxlength="40" autocomplete="given-name" enterkeyhint="done" placeholder="Tu nombre" aria-label="Tu nombre" hidden></div>' +
            BODY + '</div>' +
            '<div class="m-inv-qr" aria-hidden="true"><canvas role="img" aria-label="Código QR de la invitación"></canvas><p>Que lo escanee con la cámara de su móvil</p></div></div>' +
            '<button type="button" class="m-inv-send"><i class="fas fa-paper-plane"></i><span>Enviar invitación</span></button>' +
            '<section class="m-inv-guests" hidden><h3>Invitados</h3><p></p><ul></ul></section>' +
            '<div class="m-inv-apps"></div>' +
            '<button type="button" class="m-inv-link"><img src="' + LOGO + '" alt="" draggable="false"><span><b>Enlace de la invitación</b><small>Toca para copiarlo</small></span><i class="fi fi-sr-duplicate"></i></button>' +
            '<button type="button" class="m-inv-more" aria-expanded="false" aria-controls="mInvWeb"><span>Opciones del enlace</span><i class="fas fa-chevron-down"></i></button>' +
            '<div class="m-inv-web" id="mInvWeb"><div><label for="mInvPage">Página que abre la invitación</label><input type="text" id="mInvPage" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://tu-pagina/invitacion.html">' +
            '<p>Déjala como está si no tienes una propia. Sin página, el enlace solo se abre en un PC con Calendario.</p></div></div>', () => painters.delete(paintGuests));
        const q = (s) => box.querySelector(s);
        fill(q, ev);
        const sent = () => { if (key) { register(saved.id, key); paintGuests(); } };

        // ---- Quién invita: se toca para cambiarlo ----
        const nameBtn = q('.m-inv-name'), nameIn = q('.m-inv-namein');
        const paintName = () => { nameBtn.firstChild.textContent = myName() ? fromText(myName()) : 'Pon tu nombre'; nameBtn.setAttribute('aria-label', (myName() ? fromText(myName()) + '. ' : '') + 'Cambiar tu nombre'); };
        nameBtn.addEventListener('click', () => { nameIn.value = myName(); nameBtn.hidden = true; nameIn.hidden = false; nameIn.focus(); nameIn.select(); });
        const named = () => {
            if (nameIn.hidden) return;
            write(NAME, nameIn.value.trim() || null);
            nameIn.hidden = true; nameBtn.hidden = false;
            paintName(); relink();
        };
        nameIn.addEventListener('blur', named);
        nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); named(); } });
        paintName();

        // ---- Invitados ----
        const guests = q('.m-inv-guests');
        function paintGuests() {
            const x = mine[saved.id];
            guests.hidden = !x;
            if (!x) return;
            guests.querySelector('p').textContent = tally(x.l);
            guests.querySelector('ul').replaceChildren(...x.l.slice().sort((a, b) => b.v - a.v || a.t - b.t).map((r) => {
                const li = el('li'), face = el('span', 'm-inv-face'), name = el('b'), say = el('small', r.v ? 'm-yes' : ''), out = el('button', '', '<i class="fas fa-times"></i>');
                face.textContent = Array.from(r.n)[0].toLocaleUpperCase('es'); name.textContent = r.n; say.textContent = r.v ? 'Va' : 'No va';
                out.type = 'button'; out.setAttribute('aria-label', 'Quitar a ' + r.n);
                out.addEventListener('click', () => showConfirmModal({
                    title: 'Quitar a «' + r.n + '»', message: 'Se borra su respuesta de la lista. A esa persona no le llega nada.', cancelText: 'Cancelar', deleteText: 'Quitar',
                    onConfirm: () => post('/quitar', { k: x.k, s: x.s, q: r.q }).then((j) => { if (j.error) throw new Error(j.error); x.l = x.l.filter((y) => y.q !== r.q); keep(); paintAll(); }).catch(() => showToast('No se ha podido quitar. Comprueba la conexión.'))
                }));
                li.append(face, name, say, out);
                return li;
            }));
        }
        painters.add(paintGuests);
        paintGuests();
        if (mine[saved.id]) refresh();

        // La imagen se prepara al abrir: el iPhone solo deja compartir justo después del toque
        let link = inviteLinkFor(ev), pic = null, turn = 0, asked = 0;
        const prepare = () => {
            const me = ++turn;
            pic = null;
            picture(ev, link).then((b) => { if (b && me === turn) pic = new File([b], 'Invitacion.png', { type: 'image/png' }); }).catch((e) => console.error(e));
        };
        // Mientras se guarda para tener el enlace corto (medio segundo), los botones esperan; si no se puede, sale el largo
        async function relink() {
            const me = ++asked, wait = (on) => { box.classList.toggle('m-inv-wait', on); box.setAttribute('aria-busy', String(on)); };
            link = inviteLinkFor(ev);
            if (key) {
                wait(true);
                const got = await Promise.race([shortLink(saved.id, ev).catch((e) => { console.warn('Enlace corto:', e); return ''; }), new Promise((ok) => setTimeout(ok, 4000, ''))]);
                if (me !== asked) return;
                if (got) link = got;
                wait(false);
            }
            prepare();
            if (box.classList.contains('m-qr-on')) paintQr();
        }
        const text = () => message(ev, link), flat = () => text().replace('*' + ev.title + '*', '«' + ev.title + '»');

        const share = (data, instead) => navigator.share(data).catch((e) => { if (!e || e.name !== 'AbortError') instead(); });
        q('.m-inv-send').addEventListener('click', () => {
            sent();
            const copy = () => copyText(flat(), 'Invitación copiada: pégala donde quieras');
            if (!navigator.share) { copy(); return; }
            const data = { title: 'Invitación: ' + ev.title, text: flat() }, files = pic && [pic];
            if (files && navigator.canShare && navigator.canShare({ files })) data.files = files;
            share(data, copy);
        });

        const apps = q('.m-inv-apps');
        const app = (icon, name, fn) => { const b = el('button', '', '<span><i class="' + icon + '"></i></span><small>' + name + '</small>'); b.type = 'button'; b.addEventListener('click', () => fn(b)); apps.append(b); return b; };
        app('fi fi-brands-whatsapp', 'WhatsApp', () => { sent(); openExternalUrl('https://wa.me/?text=' + encodeURIComponent(text())); });
        app('fas fa-paper-plane', 'Telegram', () => { sent(); openExternalUrl('https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(flat().split('\n\n')[0])); });
        app('fi fi-sr-envelope', 'Correo', () => { sent(); openExternalUrl('mailto:?subject=' + encodeURIComponent('Invitación: ' + ev.title) + '&body=' + encodeURIComponent(flat())); });
        app('fi fi-sr-calendar-star', 'Archivo', () => {
            const body = buildICSText([ev], { catName: 'Planes', calName: 'Plan: ' + ev.title, resolvePlaces: true });
            const name = 'Plan - ' + (ev.title.replace(/[^a-z0-9áéíóúñü\-_ ]/gi, '').trim().slice(0, 50) || 'Plan') + '.ics';
            const save = () => { downloadText(body, name, 'text/calendar;charset=utf-8'); showToast('Archivo de calendario guardado', 'ok'); };
            const files = [new File([body], name, { type: 'text/calendar' })];
            if (navigator.share && navigator.canShare && navigator.canShare({ files })) share({ files }, save); else save();
        });
        const paintQr = () => {
            const grid = qrOf(ev, link), cv = q('canvas');
            if (!grid) return false;
            const s = Math.max(4, Math.ceil(600 / grid.length));
            cv.width = cv.height = grid.length * s;
            drawQr(cv.getContext('2d'), grid, 0, 0, cv.width);
            return true;
        };
        app('fas fa-qrcode', 'Código QR', (b) => {
            const on = !box.classList.contains('m-qr-on');
            if (on) sent();
            if (on && !paintQr()) { showToast('El evento tiene demasiado texto para un código QR'); return; }
            box.classList.toggle('m-qr-on', on); b.setAttribute('aria-pressed', String(on));
            q('.m-inv-card').setAttribute('aria-hidden', String(on)); q('.m-inv-qr').setAttribute('aria-hidden', String(!on));
        }).setAttribute('aria-pressed', 'false');

        q('.m-inv-link').addEventListener('click', () => { sent(); copyText(link, 'Enlace copiado'); });
        const more = q('.m-inv-more'), web = q('.m-inv-web'), page = q('#mInvPage');
        web.inert = true; page.value = inviteWebBase();
        more.addEventListener('click', () => {
            const open = more.getAttribute('aria-expanded') !== 'true';
            more.setAttribute('aria-expanded', String(open)); web.inert = !open;
            if (open) setTimeout(() => box.scrollTo({ top: box.scrollHeight, behavior: calm.matches ? 'auto' : 'smooth' }), 260);
        });
        page.addEventListener('input', () => { setInviteWebBase(page.value); asked++; link = inviteLinkFor(ev); });
        page.addEventListener('change', relink);
        relink();
    };

    // Los invitados de un evento: desde el evento, la campanita o una notificación
    window.mInvOpen = (id) => {
        const ev = byId(id);
        if (ev) window.openInviteShare(ev); else showToast('Ese evento ya no está en el calendario');
    };

    // ===== Al tocar «Invitar» el evento se guarda antes: así no se invita a algo que luego no está en tu calendario =====
    const form = $('eventForm'), modal = $('eventModal');
    let waiting = false;
    $('inviteEventBtn').addEventListener('click', (e) => {
        e.preventDefault(); e.stopImmediatePropagation();
        waiting = true;
        form.requestSubmit();   // sigue el camino de siempre: errores del formulario y aviso si coincide con otro evento
    }, true);
    form.querySelector('button[type="submit"]').addEventListener('click', () => { waiting = false; });
    form.addEventListener('submit', () => {
        if (!waiting) return;
        const id = editingEventId, was = id && JSON.stringify(byId(id));
        setTimeout(() => {
            if (modal.style.display !== 'none') { waiting = false; return; }   // falta algún dato
            waiting = false;
            const ev = id ? byId(id) : events[events.length - 1];
            if (!ev) return;
            if (!id || was !== before) showToast('Evento guardado', 'ok');
            window.openInviteShare(ev);
        });
    });
    // Para saber si al invitar ha cambiado algo
    let before = '';
    const baseForm = window.showEventModal;
    window.showEventModal = function (day, ev) {
        waiting = false;
        before = ev ? JSON.stringify(ev) : '';
        return baseForm.apply(this, arguments);
    };

    // ===== Invitaciones que te llegan =====
    const got = () => json(GOT);   // { código de la invitación: id del evento que se creó }
    const FIELDS = ['title', 'start', 'end', 'startTime', 'endTime', 'location', 'description', 'repeat', 'repeatUntil'];
    const same = (a, b) => FIELDS.every((f) => (a[f] || '') === (b[f] || '')) && JSON.stringify(a.repeatExcept || []) === JSON.stringify(b.repeatExcept || []);
    function addToCalendar(inv, old) {
        let ev = old;
        if (old) {   // ha cambiado: se ponen los datos nuevos y se respeta lo tuyo (categoría, aviso, documentos…)
            FIELDS.forEach((f) => { old[f] = inv.ev[f]; });
            if (inv.ev.repeatExcept) old.repeatExcept = inv.ev.repeatExcept; else delete old.repeatExcept;
        } else {
            const c = categories.find((x) => x.key === 'plans') || categories.find((x) => String(x.name).toLowerCase() === 'planes');
            ev = { id: Math.max(Date.now(), ...events.map((e) => (Number(e.id) || 0) + 1)), important: false, categoryId: c ? c.id : null, ...inv.ev };
            events.push(ev);
        }
        if (inv.k) write(GOT, JSON.stringify({ ...got(), [inv.k]: ev.id }));
        safeSave('calendarEvents', events);
        const d = parseD(ev.start);
        currentDate = new Date(d.getFullYear(), d.getMonth(), 1);
        renderCalendar(); loadUpcomingEvents();
        if (agendaPopupOpen) renderAgenda();
        return ev;
    }
    const undoable = (msg) => showToast(msg, 'ok', { label: 'Deshacer', fn: undo });

    // text: el enlace ya abierto; sin él, se pide pegarlo
    function openReceived(text) {
        const { box, close } = shell('Añadir invitación', HEAD(text ? 'Te han invitado' : 'Añadir invitación') +
            '<div class="m-inv-paste"><textarea id="mInvText" rows="3" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Pega aquí el enlace o el mensaje entero" aria-label="Enlace de la invitación"></textarea>' +
            '<button type="button" class="m-inv-soft m-inv-get"><i class="fas fa-paste"></i><span>Pegar</span></button></div><p class="m-inv-note" role="status"></p><div class="m-inv-got"></div>');
        const q = (s) => box.querySelector(s), area = q('textarea'), say = q('.m-inv-note'), out = q('.m-inv-got');
        q('.m-inv-paste').hidden = !!text;
        let turn = 0;
        const show = async (t) => {
            const me = ++turn;
            out.replaceChildren();
            if (SHORT.test(t)) {
                say.textContent = 'Abriendo la invitación…';
                try { t = await expand(t); } catch (e) {
                    console.warn('Invitación:', e);
                    if (me !== turn) return;
                    say.textContent = 'No se ha podido abrir. Comprueba la conexión.';
                    const again = el('button', 'm-inv-send', 'Reintentar'), was = t;
                    again.type = 'button'; again.addEventListener('click', () => show(was)); out.append(again);
                    return;
                }
                if (me !== turn) return;
                if (t === null) { say.textContent = 'Esta invitación ya no está disponible. Pide que te la envíen otra vez.'; return; }
            }
            const inv = parse(t);
            say.textContent = inv || !t.trim() ? '' : 'Aquí no hay ninguna invitación. Copia el enlace entero, sin cortarlo.';
            if (inv) { q('.m-inv-paste').hidden = true; q('h2').textContent = 'Te han invitado'; area.blur(); preview(inv, out, say, close); }
        };
        area.addEventListener('input', () => show(area.value));
        q('.m-inv-get').addEventListener('click', async () => {
            try { area.value = await navigator.clipboard.readText(); show(area.value); } catch (e) { area.focus(); say.textContent = 'Mantén pulsado el recuadro y elige «Pegar».'; }
        });
        if (text) show(text);
    }
    function preview(inv, out, say, close) {
        const own = inv.k && Object.keys(mine).find((id) => mine[id].k === inv.k), old = byId(own || got()[inv.k]) || events.find((e) => !inv.k && e.title === inv.ev.title && e.start === inv.ev.start && (e.startTime || null) === inv.ev.startTime);
        const card = el('div', 'm-inv-card', '<div class="m-inv-from"><img src="' + LOGO + '" alt="" draggable="false"><span></span></div>' + BODY + '<p class="m-inv-desc"></p>');
        const q = (s) => card.querySelector(s);
        q('.m-inv-from span').textContent = fromText(inv.from);
        fill(q, inv.ev);
        q('.m-inv-desc').textContent = inv.ev.description; q('.m-inv-desc').hidden = !inv.ev.description;
        out.append(card);
        const button = (cls, text, fn) => { const b = el('button', cls); b.type = 'button'; b.textContent = text; b.addEventListener('click', fn); return b; };
        const see = () => { close(); goToEventAndGlow(old.id, old.start); };
        if (own && old) { say.textContent = 'Esta invitación es tuya.'; out.append(button('m-inv-send', 'Ver el evento', see)); return; }

        const changed = old && !same(old, inv.ev), said = json(SAID)[inv.k] || (inv.q && inv.said !== null ? { q: inv.q, v: inv.said, n: '' } : null);
        const add = () => { const ev = addToCalendar(inv, old); return ev; };
        const addText = changed ? 'Actualizar el evento' : inv.k && SERVER && !said ? 'Añadir sin responder' : 'Añadir a mi calendario';
        if (old) say.textContent = changed ? 'Ya lo tenías y ha cambiado. Estos son los datos nuevos.' : 'Ya está en tu calendario.';
        const addBtn = (cls) => (old && !changed ? button(cls, 'Ver el evento', see) : button(cls, addText, () => { add(); close(); undoable(changed ? 'Evento actualizado' : 'Evento añadido'); }));
        if (!inv.k || !SERVER) { out.append(addBtn('m-inv-send')); return; }

        // Con respuesta: «Voy» también lo añade
        const who = inv.from || 'quien te invita', name = el('input'), row = el('div', 'm-inv-rsvp');
        name.type = 'text'; name.maxLength = 40; name.placeholder = 'Tu nombre'; name.autocomplete = 'given-name'; name.setAttribute('aria-label', 'Tu nombre'); name.value = (said && said.n) || myName();
        const q1 = (said && said.q) || random(15);
        let busy = false;
        const answer = async (v) => {
            const n = name.value.trim();
            if (!n) { say.textContent = 'Escribe tu nombre para que ' + who + ' sepa quién eres.'; name.focus(); return; }
            if (busy) return;
            busy = true; row.classList.add('m-busy'); say.textContent = '';
            try {
                const r = await post('/respuesta', { k: inv.k, q: q1, n, v });
                if (r.error) { say.textContent = r.error + '.'; return; }
                write(SAID, JSON.stringify({ ...json(SAID), [inv.k]: { q: q1, v, n } }));
                if (!read(NAME) && !myName()) write(NAME, n);
                const fresh = v && (!old || changed);
                if (fresh) add();
                close();
                const told = 'Le hemos dicho a ' + who + ' que ' + (v ? 'vas' : 'no vas');
                if (fresh) undoable(told + (changed ? '. Evento actualizado' : '. Evento añadido')); else showToast(told, 'ok');
            } catch (e) { say.textContent = 'No se ha podido enviar la respuesta. Comprueba la conexión y vuelve a intentarlo.'; } finally { busy = false; row.classList.remove('m-busy'); }
        };
        const yes = button('', 'Voy', () => answer(1)), no = button('', 'No voy', () => answer(0));
        if (said) { [no, yes][said.v].setAttribute('aria-pressed', 'true'); if (!old) say.textContent = 'Ya respondiste que ' + (said.v ? 'vas' : 'no vas') + '. Puedes cambiarlo.'; }
        row.append(yes, no);
        out.append(name, row, addBtn(said && said.v ? 'm-inv-send' : 'm-inv-soft'));
    }

    // Ajustes: una fila propia
    const set = el('section', 'm-set-card', '<button type="button" class="m-set-row" id="mSetInvite"><span class="m-set-tx"><b>Añadir invitación</b><small>Pega el enlace que te han enviado</small></span><i class="fas fa-chevron-right m-set-go"></i></button>');
    $('mSetNoti').parentElement.before(set);
    $('mSetInvite').addEventListener('click', () => openReceived());

    // Abrir la app con un enlace (…/index.html#d=…): se enseña y se pregunta, no se añade solo
    window.importInviteLink = (url) => openReceived(String(url));
    function fromAddress() {
        const all = location.hash + location.search;
        if (!/[#?&]d=[A-Za-z0-9_-]+/.test(all) && !SHORT.test(all)) return;
        try { history.replaceState(null, '', location.pathname); } catch (e) { }
        openReceived(all);
    }
    fromAddress();
    window.addEventListener('hashchange', fromAddress);
})();
