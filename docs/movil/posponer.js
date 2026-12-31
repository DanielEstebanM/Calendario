/* Calendario (versión móvil) — posponer avisos, resúmenes de cada día y avisos especiales (importantes, cumpleaños…).
   Los avisos pospuestos son de cada dispositivo. movil/push.js los pasa al servidor para que suenen con la app cerrada. */
(function () {
    'use strict';
    const SNOOZED = 'mSnoozed', SEEN = 'mDailySeen';
    const HOUR = 36e5, MIN = 6e4;
    const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)');
    const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
    const json = (k, d) => { try { return JSON.parse(read(k)) || d; } catch (e) { return d; } };
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const svg = (d) => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
    const ICON = {
        dia: svg('M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19'),
        noche: svg('M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z'), ok: svg('M5 12.5l4.5 4.5L19 7.5'), inv: '<i class="fas fa-paper-plane"></i>'
    };
    const COLOR = { dia: '#f59e0b', noche: '#5b4bd6', fin: '#4b5563', imp: '#d92d3a', cum: '#e0469b', inv: '#2f6fed', fiesta: '#1f8a3b' };

    const today = () => formatDate(new Date());
    const ms = (day, time) => { const [y, m, d] = day.split('-').map(Number), [h, n] = time.split(':').map(Number); return new Date(y, m - 1, d, h, n).getTime(); };
    const hm = (t) => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const longDay = (day) => parseD(day).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    const near = (day) => { const n = dayDiff(today(), day); return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n > 1 && n < 7 ? 'el ' + parseD(day).toLocaleDateString('es-ES', { weekday: 'long' }) : 'el ' + parseD(day).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }); };
    const spoken = (t) => near(formatDate(new Date(t))) + ' a las ' + hm(t);
    const things = (n) => n + (n === 1 ? ' evento' : ' eventos');
    const time = (ev) => (ev.startTime ? ev.startTime.substring(0, 5) : '');
    const catColor = (ev) => { const c = ev.categoryId ? categories.find((x) => x.id === ev.categoryId) : null; return (c && c.color) || '#8a8a91'; };
    // Cabecera del menú «···»: el icono de la categoría. Si la categoría no tiene, se queda el del calendario
    function catHead(node, ev) {
        const c = ev.categoryId && categories.find((x) => x.id === ev.categoryId), ic = node.querySelector('.m-pl-ic');
        if (!c || !ic) return node;
        ic.classList.add('m-cat-ic');
        if (c.type === 'image' && c.backgroundImage) { ic.style.background = 'center / cover url("' + c.backgroundImage + '")'; ic.classList.add('m-photo'); }
        else ic.style.color = getContrastColor(catColor(ev), false);
        if (c.icon) { ic.innerHTML = ''; applyIconColor(ic, c.icon, ic.style.color || '#fff'); }
        return node;
    }
    const occurrence = (id, day) => { const ev = events.find((e) => e.id === id); return ev ? eventOccurrences(ev, day, day).find((o) => o.start === day) || null : null; };
    const pushNow = () => { if (window.mPushSync) window.mPushSync(); };

    // ===== Avisos pospuestos: { id, date (día del evento), at (cuándo avisar), fired } =====
    // Los que ya han sonado siguen una hora en la lista, por si la notificación llega con retraso
    let snoozed = json(SNOOZED, []);
    const keep = () => { snoozed = snoozed.filter((x) => !x.fired || x.at > Date.now() - HOUR); write(SNOOZED, JSON.stringify(snoozed)); };
    const waiting = (id, day) => snoozed.find((x) => x.id === id && x.date === day && !x.fired);
    function unsnooze(id, day) { snoozed = snoozed.filter((x) => x.fired || x.id !== id || x.date !== day); keep(); }
    function snooze(ev, at) {
        unsnooze(ev.id, ev.start);
        snoozed.push({ id: ev.id, date: ev.start, at }); keep();
        askPermission();
        pushNow();
        showToast('Te avisaré ' + spoken(at), 'ok', { label: 'Deshacer', fn: () => { unsnooze(ev.id, ev.start); pushNow(); showToast('Aviso quitado', 'ok'); } });
    }
    function askPermission() { try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { } }
    function markDone(ev) {
        const now = occurrence(ev.id, ev.start);
        if (!now) return;
        const was = isEventDone(now);
        if (!was) unsnooze(ev.id, ev.start);
        toggleEventDone(ev.id, ev.start);
        showToast(was ? 'Marcado como pendiente' : 'Evento completado', 'ok', { label: 'Deshacer', fn: () => { toggleEventDone(ev.id, ev.start); again(); } });
        again();
    }

    // ===== La hoja =====
    let open = null;   // { ov, draw }
    function sheet(label, draw) {
        if (open) open.close(true);
        const ov = el('div', 'modal m-sheet m-plus'), box = el('div', 'modal-content'), was = document.activeElement;
        box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', label); box.tabIndex = -1;
        ov.append(box); document.body.append(ov); ov.style.display = 'flex';
        const me = { ov, draw: () => { const top = box.scrollTop; box.replaceChildren(...draw(me).filter(Boolean)); box.scrollTop = top; } };
        me.close = (fast) => {
            if (open === me) open = null;
            document.removeEventListener('keydown', onKey, true);
            if (dtState && box.contains(dtState.input)) dtClose();
            if (fast || calm.matches) ov.remove(); else { ov.classList.add('m-out'); setTimeout(() => ov.remove(), 240); }
            if (!fast && was && was.isConnected) was.focus({ preventScroll: true });
        };
        const onKey = (e) => { if (e.key === 'Escape' && !dtState && open === me) { e.preventDefault(); e.stopPropagation(); me.close(); } };
        document.addEventListener('keydown', onKey, true);
        ov.addEventListener('click', (e) => { if (e.target === ov) me.close(); });
        open = me;
        me.draw();
        box.focus({ preventScroll: true });
        return me;
    }
    const again = () => { if (open) open.draw(); };
    function head(me, icon, color, title, sub, big) {
        const h = el('div', 'm-pl-head' + (big ? ' m-pl-big' : '')), i = el('span', 'm-pl-ic'), tx = el('div', 'm-pl-tx'), x = button('m-pl-x', '', () => me.close());
        i.style.background = color; i.innerHTML = icon;
        tx.append(el('h2', '', title), el('p', '', sub));
        x.setAttribute('aria-label', 'Cerrar'); x.innerHTML = '<i class="fas fa-xmark"></i>';
        h.append(i, tx, x);
        return h;
    }
    const foot = (...b) => { const f = el('div', 'm-pl-foot'); f.append(...b); return f; };

    // ===== Posponer =====
    function choices(ev) {
        const now = Date.now(), day = today(), next = addDaysStr(day, 1), out = [];
        const add = (label, at, sub) => { if (at > now + MIN && !out.some((o) => Math.abs(o.at - at) < 5 * MIN)) out.push({ label, at, sub: sub || cap(formatDate(new Date(at)) === day ? hm(at) : parseD(formatDate(new Date(at))).toLocaleDateString('es-ES', dayDiff(day, formatDate(new Date(at))) < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' }) + ', ' + hm(at)) }); };
        const start = ms(ev.start, ev.startTime || '09:00'), far = start > now + 2 * HOUR;
        const first = () => { add('En 10 minutos', now + 10 * MIN); add('En 1 hora', now + HOUR); };
        if (!far) first();
        if (ev.startTime) {
            if (far) { add('1 hora antes', start - HOUR); add('30 minutos antes', start - 30 * MIN); }
            add('Al empezar', start);
        } else if (far) { add('Ese mismo día', start); add('El día antes', start - 864e5); }
        if (far) add('En 1 hora', now + HOUR);
        if (now < ms(day, '16:30')) add('Esta tarde', ms(day, '17:00'));
        if (now < ms(day, '20:30')) add('Esta noche', ms(day, '21:00'));
        add('Mañana', ms(next, '09:00'));
        add('En 3 horas', now + 3 * HOUR);
        add('Pasado mañana', ms(addDaysStr(day, 2), '09:00'));
        // Mañana es de lo más pedido: siempre está entre las cinco
        const five = out.slice(0, 5), tomorrow = out.find((o) => o.label === 'Mañana');
        if (tomorrow && !five.includes(tomorrow)) five[4] = tomorrow;
        return five;
    }
    function field(kind, value) {
        const w = el('div', kind + '-input-wrapper'), i = el('input');
        i.type = kind; i.value = value; i.setAttribute('aria-label', kind === 'date' ? 'Día' : 'Hora');
        // El valor se escribe aparte: el campo del navegador lo pone a veces en formato inglés (08:00 AM)
        const say = el('span', 'm-pl-val'), show = () => { say.textContent = !i.value ? 'Elegir' : kind === 'time' ? i.value : cap(parseD(i.value).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })); };
        w.append(i, say); show();
        ['input', 'change'].forEach((t) => i.addEventListener(t, show));
        const pick = (e) => { e.preventDefault(); openDateTimePicker(i); };
        w.addEventListener('click', pick);
        i.addEventListener('keydown', (e) => { if (['Enter', ' ', 'ArrowDown'].includes(e.key)) pick(e); });
        return { w, i, show };
    }
    function openSnooze(id, day, manual) {
        const first = occurrence(id, day);
        if (!first) { showToast('Ese evento ya no está en el calendario'); return false; }
        quiet(id, day);
        const soon = new Date(Date.now() + 2 * HOUR), dateIn = field('date', formatDate(soon)), timeIn = field('time', pad2n(soon.getHours()) + ':00');
        dateIn.i.min = today();   // los días pasados salen apagados
        sheet('Posponer el aviso', (me) => {
            const ev = occurrence(id, day);
            if (!ev) { setTimeout(() => me.close(true)); return []; }
            const done = isEventDone(ev), later = waiting(id, day), when = remWhenText(ms(day, time(ev) || '09:00'), ev);
            const go = (at) => { me.close(); snooze(ev, at); };
            const body = [];
            if (later) {
                const s = el('div', 'm-pl-set');
                s.append(el('span', '', 'Te avisaré ' + spoken(later.at)), button('', 'Quitar', () => { unsnooze(id, day); pushNow(); again(); }));
                body.push(s);
            }
            if (window.mInvTally(id)) {
                const s = el('div', 'm-pl-set');
                s.append(el('span', '', window.mInvTally(id)), button('', 'Invitados', () => { me.close(true); window.mInvOpen(id); }));
                body.push(s);
            }
            if (!done) {
                body.push(el('h3', '', later ? '¿Lo cambio?' : ev.reminder === null || manual ? '¿Cuándo te aviso?' : '¿Cuándo te aviso otra vez?'));
                if (manual) {
                    const row = el('div', 'm-pl-when');
                    row.append(dateIn.w, timeIn.w);
                    body.push(row, foot(button('', 'Volver', () => { manual = false; again(); }), button('m-pl-main', 'Avisarme', () => {
                        const at = dateIn.i.value && timeIn.i.value ? ms(dateIn.i.value, timeIn.i.value) : 0;
                        if (at <= Date.now()) { showToast('Elige un día y una hora que no hayan pasado'); return; }
                        go(at);
                    })));
                    return [head(me, '<i class="fi fi-sr-bell"></i>', catColor(ev), ev.title, when), ...body];
                }
                const grid = el('div', 'm-pl-grid');
                choices(ev).forEach((o) => { const b = button('', '', () => go(o.at)); b.append(el('b', '', o.label), el('small', '', o.sub)); grid.append(b); });
                const other = button('', '', () => { manual = true; again(); });
                other.append(el('b', '', 'Otra hora'), el('small', '', 'Elegir día y hora')); grid.append(other);
                body.push(grid);
            }
            return [head(me, '<i class="fi fi-sr-bell"></i>', catColor(ev), ev.title, when), ...body,
                foot(button('', 'Editar evento', () => { me.close(true); editEvent(id); }), button('m-pl-main', done ? 'Marcar pendiente' : 'Marcar hecho', () => { me.close(); markDone(ev); }))];
        });
        return true;
    }

    // ===== «···» de la tarjeta: lo que antes eran botones pequeños, y además invitar y posponer =====
    window.mEventMenu = (id, day, remove) => {
        if (!occurrence(id, day)) return;
        sheet('Opciones del evento', (me) => {
            const ev = occurrence(id, day);
            if (!ev) { setTimeout(() => me.close(true)); return []; }
            const list = el('div', 'm-ev-menu'), saved = events.find((e) => e.id === id), who = window.mInvTally(id);
            const row = (icon, text, sub, fn, cls) => {
                const b = button(cls || '', '', () => { me.close(true); fn(); }), i = el('i', icon), tx = el('span');
                tx.append(el('b', '', text)); if (sub) tx.append(el('small', '', sub));
                b.append(i, tx); list.append(b);
            };
            row('fa-solid fa-marker', 'Editar', '', () => editEvent(id));
            row('fas fa-paper-plane', 'Invitar', who, () => window.openInviteShare(saved));
            if (!isEventDone(ev)) row('fi fi-sr-bell', 'Posponer el aviso', waiting(id, day) ? 'Te avisaré ' + spoken(waiting(id, day).at) : '', () => openSnooze(id, day));
            row('fi fi-sr-trash', 'Eliminar', '', remove, 'm-ev-del');
            return [catHead(head(me, '<i class="fi fi-sr-calendar-star"></i>', catColor(ev), ev.title, remWhenText(ms(day, time(ev) || '09:00'), ev)), ev), list];
        });
    };

    // Tocar un evento en la lista del día. Los botones, el lugar y los documentos de la tarjeta siguen haciendo lo suyo
    document.addEventListener('click', (e) => {
        const card = e.target.closest && e.target.closest('.event-item');
        if (!card || !card.__mEv || e.defaultPrevented || e.target.closest('button, a, input, .event-actions, .event-doc-chip, [class*="doc-chip"], .event-location-link')) return;
        openSnooze(card.__mEv.id, card.__mEv.start);
    });

    // ===== Notificaciones recientes: la campanita de la cabecera =====
    // Se apuntan al salir su tarjeta. Las que llegan con la app cerrada las apunta sw.js en su caché y aquí se recogen al volver.
    // k (qué aviso y su hora) es igual en los dos sitios: si llega por los dos, sale una vez. La lista es solo la de hoy.
    const RECENT = 'mRecent';
    const recent = () => { const r = json(RECENT, {}); return r.d === today() && Array.isArray(r.l) ? r.l : []; };
    const inbox = button('nav-button', '', () => openRecent());
    inbox.id = 'mBell'; inbox.innerHTML = '<i class="fi fi-sr-bell"></i><b hidden></b>';
    $('calendarNav').append(inbox);
    let panel = null, badge = null;
    function paintBell() {
        const n = recent().filter((x) => !x.r).length;
        if (n === badge) return;
        badge = n;
        const b = inbox.querySelector('b');
        b.hidden = !n; b.textContent = n > 9 ? '9+' : n;
        inbox.setAttribute('aria-label', 'Notificaciones recientes' + (n ? ', ' + n + ' sin leer' : ''));
    }
    const keepRecent = (l) => { write(RECENT, JSON.stringify({ d: today(), l })); paintBell(); };
    function addRecent(items) {
        const l = recent(), fresh = items.filter((x) => !l.some((y) => y.k === x.k));
        if (!fresh.length) return;
        keepRecent(l.concat(fresh));
        if (panel && open === panel) panel.draw();
    }
    window.mAddRecent = (l) => addRecent(l.map((x) => ({ ...x, t: formatDate(new Date(x.t)) === today() ? x.t : Date.now() })));   // movil/invitar.js
    // Texto que sigue valiendo horas después: «Empieza en 10 min» ya no sería verdad al leerlo por la tarde
    const steady = (ev) => cap(near(ev.start)) + (time(ev) ? ' a las ' + time(ev) : ' · todo el día') + (ev.location ? ' · ' + ev.location : '');
    // Apunta el aviso de una tarjeta. Tocarla o cerrarla a mano cuenta como leído; si se va sola, queda sin leer
    function logCard(card, id, date, at, title, body) {
        const now = Date.now(), k = id + '|' + at;
        addRecent([{ k, id, date, t: formatDate(new Date(at)) === today() ? at : now, title, body }]);
        if (card) card.addEventListener('click', () => readRecent((x) => x.k === k));
    }
    function readRecent(which) {
        const l = recent();
        if (!l.some((x) => !x.r && which(x))) return;
        keepRecent(l.map((x) => (which(x) ? { ...x, r: 1 } : x)));
    }
    async function collect() {   // lo que apuntó sw.js con la app cerrada
        try {
            const r = window.caches && await (await caches.open('calendario-avisos')).match('recientes'), got = r ? await r.json() : null;
            if (!got || got.d !== today()) return;
            addRecent(got.l.map((x) => { const ev = typeof x.id === 'number' && occurrence(x.id, x.date); return ev ? { ...x, body: steady(ev) } : x; }));
        } catch (e) { console.error(e); }
    }
    function openRecent() {
        const fresh = new Set();
        paintBell();
        panel = sheet('Notificaciones recientes', (me) => {
            const list = recent().sort((a, b) => b.t - a.t), box = el('div', 'm-pl-list m-rc-list');
            list.forEach((x) => {
                if (!x.r) fresh.add(x.k);
                const kind = String(x.id).split('-')[0], ev = events.find((e) => e.id === x.id), can = !!x.date;
                const r = can ? button('m-rc', '', () => {
                    if ((ev || /^(imp|cum)$/.test(kind)) ? !occurrence(ev ? x.id : Number(x.id.slice(4)), x.date) : typeof x.id === 'number') { showToast('Ese evento ya no está en el calendario'); return; }
                    me.close(true); window.mOpenNotice({ eventId: x.id, date: x.date });
                }) : el('div', 'm-rc');
                const ic = el('span', 'm-pl-ic'), tx = el('span', 'm-rc-tx'), at = el('span', 'm-rc-at', hm(x.t));
                ic.style.background = ev ? catColor(ev) : COLOR[kind] || '#4b5563';
                ic.innerHTML = kind === 'fin' ? ICON.ok : ICON[kind] || '<i class="fi fi-sr-' + (kind === 'semana' ? 'calendar-clock' : 'bell') + '"></i>';
                tx.append(el('b', '', x.title), el('small', '', x.body));
                if (fresh.has(x.k)) { r.classList.add('m-new'); at.append(el('span', 'm-rc-sr', ', sin leer')); }
                r.append(ic, tx, at);
                box.append(r);
            });
            setTimeout(() => readRecent(() => true));
            return [head(me, '<i class="fi fi-sr-bell"></i>', COLOR.fin, 'Notificaciones recientes', 'Hoy, ' + longDay(today())),
                list.length ? box : el('p', 'm-pl-lead', 'Hoy todavía no ha llegado ningún aviso.')];
        });
        collect();
    }
    const basePlan = window.showWeeklyPlannerCard;
    window.showWeeklyPlannerCard = function (monday) {
        basePlan.apply(this, arguments);
        const card = $('remHost').lastElementChild, day = today();
        logCard(card, 'semana', monday, day < monday ? ms(day, '20:00') : Date.now(), card.querySelector('.rem-title').textContent, card.querySelector('.rem-when').textContent);
    };
    paintBell();
    setTimeout(collect, 1200);
    setInterval(paintBell, 15000);   // a medianoche se queda a cero
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { paintBell(); collect(); } });

    // ===== Tarjeta del recordatorio =====
    // Al abrir la app desde la notificación ya sale la hoja: la tarjeta del mismo aviso sobra
    const hush = {};
    function quiet(id, day) {
        hush[id + '|' + day] = Date.now() + 10000;
        snoozed.forEach((x) => { if (x.id === id && x.date === day && x.at <= Date.now()) x.fired = true; });
        keep();
        document.querySelectorAll('#remHost .rem-card').forEach((c) => { if (c.dataset.of === id + '|' + day) c.querySelector('.rem-close').click(); });
    }
    const baseCard = window.showReminderCard;
    window.showReminderCard = function (ev, startMs, at) {   // at: la hora del aviso, si se había pospuesto
        const day = formatDate(new Date(startMs)), key = ev.id + '|' + day, occ = occurrence(ev.id, day);
        if (hush[key] > Date.now()) return;
        baseCard.apply(this, arguments);
        const card = $('remHost').lastElementChild, shut = () => card.querySelector('.rem-close').click();
        if (!occ || !card) return;
        card.dataset.of = key;
        logCard(card, ev.id, day, at || startMs - Number(ev.reminder) * MIN, ev.title, steady(occ));
        const act = card.querySelector('.rem-actions'), one = el('div', 'm-rm-row'), two = el('div', 'm-rm-row');
        const later = (at) => { shut(); snooze(occ, at); };
        one.append(button('', '10 min', () => later(Date.now() + 10 * MIN)), button('', '1 h', () => later(Date.now() + HOUR)),
            button('', 'Mañana', () => later(ms(addDaysStr(today(), 1), '09:00'))), button('', 'Otra hora', () => { shut(); openSnooze(ev.id, day, true); }));
        two.append(button('', 'Hecho', () => { shut(); markDone(occ); }), button('rem-view', 'Ver evento', () => { shut(); goToEventAndGlow(ev.id, day); }));
        act.classList.add('m-rm');
        act.replaceChildren(el('span', '', 'Posponer'), one, two);
        const tx = card.querySelector('.rem-text');
        tx.setAttribute('role', 'button'); tx.tabIndex = 0;
        const more = () => { shut(); openSnooze(ev.id, day); };
        card.querySelector('.rem-top').addEventListener('click', (e) => { if (!e.target.closest('.rem-close')) more(); });
        tx.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); more(); } });
    };

    // ===== Agenda de la mañana y resumen de la noche =====
    const KEYS = { mDay: '1', mDayAt: '08:00', mNight: '1', mNightAt: '21:00', mDayEmpty: '0', mEnd: '1', mEndAt: '00:00', mImp: '1', mBday: '1', mEveAt: '20:00', mWeek: '1', mHol: '1' };
    window.mSettings.keys.push(...Object.keys(KEYS));   // van también en la copia y en Google Drive
    const conf = (k) => { const v = read(k); return v !== null && (k.endsWith('At') ? /^([01]\d|2[0-3]):[0-5]\d$/ : /^[01]$/).test(v) ? v : KEYS[k]; };
    const PARTS = { dia: ['mDay', 'mDayAt'], noche: ['mNight', 'mNightAt'], fin: ['mEnd', 'mEndAt'] };
    // «Sin marcar» puesto de madrugada (las 00:00) habla del día que acaba de terminar
    const slot = (kind, day) => { const at = conf(PARTS[kind][1]); return ms(kind === 'fin' && at < '06:00' ? addDaysStr(day, 1) : day, at); };
    const dayList = (day) => getEventsForDay(day).map((e) => dayView(e, day)).sort((a, b) => (time(a) || '').localeCompare(time(b) || '') || String(a.title).localeCompare(String(b.title)));
    // Lo que se quedó sin hacer ese día: ni lo que aún no ha empezado a esa hora ni lo que sigue otros días, ni los cumpleaños
    const undone = (day, at) => dayList(day).filter((e) => !isEventDone(e) && !isBday(e) && (e.end || e.start) <= day && (!time(e) || time(e) <= at));
    // Un evento por línea, con su punto, y siempre todos: plegado, el iPhone enseña unas 4 líneas; al desplegarlo, el resto
    const names = (list) => [...list.filter(time), ...list.filter((e) => !time(e))].map((e) => '• ' + (time(e) ? time(e) + ' ' : '') + String(e.title).replace(/\s+/g, ' ').trim()).join('\n');
    function summary(kind, day) {
        if (kind === 'dia') {
            const list = dayList(day).filter((e) => !isEventDone(e));
            return { n: list.length, title: list.length ? 'Buenos días: hoy tienes ' + things(list.length) : 'Buenos días: hoy no tienes nada', body: list.length ? names(list) : 'Día libre' };
        }
        if (kind === 'fin') {
            const left = undone(day, '23:59');
            return { n: left.length, title: left.length === 1 ? 'Te queda 1 evento sin marcar' : 'Te quedan ' + things(left.length) + ' sin marcar', body: left.length ? names(left) : '' };
        }
        const next = dayList(addDaysStr(day, 1)).filter((e) => !isEventDone(e)), left = undone(day, conf('mNightAt'));
        return {
            n: next.length + left.length, title: next.length ? 'Mañana tienes ' + things(next.length) : 'Mañana no tienes nada',
            body: [next.length ? names(next) : '', left.length ? 'Hoy sin hacer:\n' + names(left) : ''].filter(Boolean).join('\n') || 'Día libre'
        };
    }
    const wanted = (kind, day) => { const s = summary(kind, day); return s.n || (kind !== 'fin' && conf('mDayEmpty') === '1') ? s : null; };

    // ===== Avisos especiales: importantes y cumpleaños (el día antes), semana y festivos =====
    // Vale la categoría fija «Cumple», otra que lo lleve en el nombre o el título del evento
    const isBday = (ev) => { const c = ev.categoryId ? categories.find((x) => x.id === ev.categoryId) : null; return /cumple/i.test((c && c.name) || '') || /^cumple\b|cumplea[ñn]os/i.test(ev.title); };
    function specials() {
        const from = today(), eve = (day) => ms(addDaysStr(day, -1), conf('mEveAt')), out = [], add = (id, date, at, title, body) => out.push({ id, date, at, title, body, late: body });
        const far = (n) => addDaysStr(from, n);
        events.forEach((ev) => {
            const bday = isBday(ev);
            if (bday ? conf('mBday') !== '1' : !ev.important || conf('mImp') !== '1' || ev.repeat === 'daily') return;
            eventOccurrences(ev, from, far(bday ? 370 : 120)).forEach((o) => {
                if (o.start < from || isEventDone(o)) return;
                if (bday) {
                    const who = /cumple/i.test(ev.title) ? ev.title : 'Cumple de ' + ev.title, id = 'cum-' + ev.id;
                    add(id, o.start, ms(addDaysStr(o.start, -7), conf('mEveAt')), who + ': en una semana', cap(longDay(o.start)) + '. Te da tiempo a pensar en un regalo');
                    if (Number(ev.reminder) !== 1440 || ev.reminder === null) add(id, o.start, eve(o.start), who + ': es mañana', cap(longDay(o.start)));
                    add(id, o.start, ms(o.start, '09:00'), who + ': es hoy', 'No te olvides de felicitar');
                } else if (ev.reminder !== 1440) {   // si ya tiene puesto «1 día antes», avisa ese
                    add('imp-' + ev.id, o.start, eve(o.start), 'Importante, mañana: ' + ev.title, [cap(longDay(o.start)), time(o) || 'todo el día', ev.location].filter(Boolean).join(' · '));
                }
            });
        });
        if (conf('mHol') === '1') for (let i = 1; i < 120; i++) {
            const day = far(i);
            if (!isSkippableHoliday(day)) continue;
            const n = dayList(day).length;
            add('fiesta', day, eve(day), 'Mañana es festivo: ' + getHoliday(day).name, n ? 'Tienes ' + things(n) + ' ese día' : 'No tienes nada apuntado');
        }
        // El domingo a las 20:00, como la tarjeta «Planifica tu semana» que ya sale con la app abierta
        if (conf('mWeek') === '1') for (let i = -1; i < 60; i++) {
            const sun = far(i);
            if (parseD(sun).getDay() !== 0) continue;
            const days = Array.from({ length: 7 }, (_, k) => addDaysStr(sun, k + 1)).map((d) => ({ d, n: dayList(d).filter((e) => !isEventDone(e)).length })), n = days.reduce((a, x) => a + x.n, 0);
            const top = days.reduce((a, x) => (x.n > a.n ? x : a)), short = (d) => parseD(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
            add('semana', days[0].d, ms(sun, '20:00'), n ? 'Tu semana: ' + things(n) : 'Tu semana está libre',
                'Del ' + short(days[0].d) + ' al ' + short(days[6].d) + (top.n > 1 ? '. El día más lleno es el ' + parseD(top.d).toLocaleDateString('es-ES', { weekday: 'long' }) + ', con ' + top.n : ''));
        }
        return out;
    }

    // Lo que movil/push.js añade a su lista: los pospuestos y los resúmenes de los próximos 30 días
    // Se miran unos 500 días sueltos: los eventos se reparten antes por días, de una pasada, en lugar de repasarlos todos cada vez
    window.mExtraNotices = function () {
        const first = addDaysStr(today(), -2), last = addDaysStr(today(), 125), days = new Map();
        for (let d = first; d <= last; d = addDaysStr(d, 1)) days.set(d, []);
        events.forEach((ev) => eventOccurrences(ev, first, last).forEach((o) => {
            const end = o.end || o.start;
            for (let d = o.start < first ? first : o.start; d <= end && d <= last; d = addDaysStr(d, 1)) days.get(d).push(o);
        }));
        const was = dayEventsCache;
        dayEventsCache = days;
        try { return extraNotices(); } finally { dayEventsCache = was; }
    };
    function extraNotices() {
        const now = Date.now(), out = [], from = today();
        snoozed.forEach((x) => {
            const ev = occurrence(x.id, x.date);
            if (!ev || isEventDone(ev) || x.at < now - HOUR) return;
            const late = cap(longDay(x.date)) + (time(ev) ? ', ' + time(ev) : ' · todo el día') + (ev.location ? ' · ' + ev.location : '');
            out.push({ id: x.id, date: x.date, at: x.at, title: ev.title, body: late, late });
        });
        Object.keys(PARTS).forEach((kind) => {
            if (conf(PARTS[kind][0]) !== '1') return;
            for (let i = kind === 'fin' ? -1 : 0; i < 30; i++) {
                const day = addDaysStr(from, i), t = slot(kind, day), s = t > now - HOUR && wanted(kind, day);
                if (s) out.push({ id: kind, date: day, at: t, title: s.title, body: s.body, late: s.body });
            }
        });
        return out.concat(specials().filter((x) => x.at > now - HOUR));
    }

    function row(ev, day, extra) {
        const r = el('div', 'm-pl-row' + (isEventDone(ev) ? ' m-pl-done' : '')), dot = el('i', 'm-pl-dot'), main = button('m-pl-ev', '', () => openSnooze(ev.id, ev.start));
        r.dataset.key = ev.id + '|' + ev.start;
        dot.style.background = catColor(ev);
        const until = time(ev) && ev.endTime ? 'Hasta las ' + ev.endTime.substring(0, 5) : time(ev) ? '' : 'Todo el día';
        const sub = [until, ev.location].filter(Boolean).join(' · ');
        main.append(el('b', '', ev.title)); if (sub) main.append(el('small', '', sub));
        r.append(el('span', 'm-pl-h', time(ev) || cap(near(day))), dot, main);
        if (extra) r.append(...extra);
        return r;
    }
    const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const clock = (m) => pad2n(Math.floor(m / 60)) + ':' + pad2n(m % 60);
    function openDay() {
        const day = today();
        sheet('Agenda de hoy', (me) => {
            const list = dayList(day), left = list.filter((e) => !isEventDone(e)), now = new Date(), min = now.getHours() * 60 + now.getMinutes();
            const next = left.find((e) => time(e) && minutes(time(e)) >= min), box = el('div', 'm-pl-list');
            let end = null;
            list.forEach((ev) => {
                if (time(ev)) {
                    const a = minutes(time(ev)), b = ev.endTime ? minutes(ev.endTime.substring(0, 5)) : a;
                    if (end !== null && a - end >= 60) { const f = el('div', 'm-pl-free'); f.append(el('span', '', 'Libre de ' + clock(end) + ' a ' + clock(a)), el('b', '', fmtMinutes(a - end))); box.append(f); }
                    end = Math.max(end === null ? 0 : end, b);
                }
                const ok = button('m-pl-ok', '', () => markDone(ev));
                ok.innerHTML = ICON.ok; ok.setAttribute('aria-pressed', String(isEventDone(ev))); ok.setAttribute('aria-label', (isEventDone(ev) ? 'Marcar pendiente: ' : 'Marcar hecho: ') + ev.title);
                box.append(row(ev, day, [ok]));
            });
            const lead = !list.length ? 'Hoy no tienes nada apuntado.' : !left.length ? 'Todo hecho por hoy.'
                : 'Hoy ' + (left.length === list.length ? 'tienes ' : 'te quedan ') + things(left.length) + '.' + (next ? ' Lo próximo es ' + next.title + ', a las ' + time(next) + '.' : '');
            const h = new Date().getHours();
            return [head(me, ICON.dia, COLOR.dia, h < 14 && h > 5 ? 'Buenos días' : 'Tu día', cap(longDay(day)), true), el('p', 'm-pl-lead', lead), list.length ? box : null,
                foot(button('', 'Nuevo evento', () => { me.close(true); showEventModal(day); }), button('m-pl-main', 'Ver agenda', () => {
                    me.close(true);
                    if (!agendaPopupOpen) openAgendaFunc();
                    agendaMode = 'day'; agendaDate = day; renderAgenda();
                }))];
        });
    }

    // Pasar a mañana lo que no se hizo. En los que se repiten solo se mueve el de hoy: sale de la serie y queda como evento suelto
    function toTomorrow(list, day) {
        const next = addDaysStr(day, 1);
        let id = Math.max(Date.now(), ...events.map((e) => (Number(e.id) || 0) + 1)), n = 0;
        list.forEach((view) => {
            const ev = events.find((e) => e.id === view.id);
            if (!ev) return;
            n++;
            unsnooze(ev.id, view.start);
            if (!ev.repeat) { ev.start = addDaysStr(ev.start, 1); if (ev.end) ev.end = addDaysStr(ev.end, 1); return; }
            const one = { ...ev, id: id++, start: next, end: null, repeat: null, repeatUntil: null };
            ['repeatExcept', 'repeatSkipHolidays', 'doneDates', '_occ'].forEach((k) => delete one[k]);
            if (view.start === ev.start) {
                const after = eventOccurrences(ev, next, addDaysStr(day, 366 * 5)).find((o) => o.start > day);
                if (after) ev.start = after.start; else events = events.filter((e) => e !== ev);
            } else ev.repeatExcept = [...new Set([...(ev.repeatExcept || []), view.start])].sort();
            events.push(one);
        });
        if (!n) return;
        safeSave('calendarEvents', events);
        renderCalendar(); loadUpcomingEvents();
        if (agendaPopupOpen) renderAgenda();
        if ($('dayEventsModal').style.display === 'flex' && selectedDay) showDayEvents(selectedDay);
        const to = next === today() ? 'hoy' : 'mañana';   // pasada la medianoche, el día siguiente ya es hoy
        showToast(n === 1 ? 'Pasado a ' + to : n + ' eventos pasados a ' + to, 'ok', { label: 'Deshacer', fn: () => { undo(); again(); } });
    }
    const daily = (ev, next) => ev.repeat && eventOccurrences(events.find((e) => e.id === ev.id) || ev, next, next).some((o) => o.start === next);   // mañana ya le toca
    // Los que no se hicieron, cada uno con «Hecho» y, si se puede, «A mañana»
    function leftovers(left, day, next) {
        const b = el('div', 'm-pl-list'), can = left.filter((ev) => !daily(ev, next));
        left.forEach((ev) => {
            const act = [button('m-pl-s', 'Hecho', () => markDone(ev))];
            if (can.includes(ev)) act.push(button('m-pl-s', next === today() ? 'A hoy' : 'A mañana', () => { toTomorrow([ev], day); again(); }));
            const r = row(ev, day, act);
            r.classList.add('m-pl-left');
            if (time(ev)) { const s = r.querySelector('small') || r.querySelector('.m-pl-ev').appendChild(el('small')); s.textContent = time(ev); }
            b.append(r);
        });
        return { b, can };
    }
    function openNight() {
        const day = today(), next = addDaysStr(day, 1);
        sheet('Resumen de la noche', (me) => {
            const at = pad2n(new Date().getHours()) + ':' + pad2n(new Date().getMinutes()), list = dayList(next), left = undone(day, at > conf('mNightAt') ? at : conf('mNightAt'));
            const a = el('div', 'm-pl-list'), { b, can } = leftovers(left, day, next);
            list.forEach((ev) => a.append(row(ev, next)));
            return [head(me, ICON.noche, COLOR.noche, 'Buenas noches', cap(longDay(day)), true),
                el('h3', '', 'Mañana, ' + parseD(next).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' })), list.length ? a : el('p', 'm-pl-lead', 'No tienes nada apuntado.'),
                el('hr'), el('h3', '', left.length ? 'Hoy se ha quedado sin hacer' : 'Hoy no queda nada por hacer'), left.length ? b : null,
                can.length ? foot(button('', 'Dejarlo así', () => me.close()), button('m-pl-main m-pl-wide', can.length > 1 ? 'Pasar todo a mañana' : 'Pasar a mañana', () => { me.close(); toTomorrow(can, day); }))
                    : foot(button('m-pl-main', 'Listo', () => me.close()))];
        });
    }
    function openEnd(day) {
        day = day || (new Date().getHours() < 6 ? addDaysStr(today(), -1) : today());
        const next = addDaysStr(day, 1);
        sheet('Eventos sin marcar', (me) => {
            const left = undone(day, '23:59'), { b, can } = leftovers(left, day, next), to = next === today() ? 'hoy' : 'mañana';
            const all = () => {
                me.close();
                left.forEach((v) => { const ev = events.find((e) => e.id === v.id); if (ev) { ev.doneDates = [...new Set([...(ev.doneDates || []), v.start])]; unsnooze(ev.id, v.start); } });
                safeSave('calendarEvents', events);
                renderCalendar(); loadUpcomingEvents();
                if (agendaPopupOpen) renderAgenda();
                if ($('dayEventsModal').style.display === 'flex' && selectedDay) showDayEvents(selectedDay);
                showToast(left.length === 1 ? 'Evento completado' : left.length + ' eventos completados', 'ok', { label: 'Deshacer', fn: undo });
            };
            return [head(me, ICON.ok, COLOR.fin, 'Fin del día', cap(longDay(day)), true), el('p', 'm-pl-lead', left.length ? summary('fin', day).title + '.' : 'No queda nada sin marcar.'), left.length ? b : null,
                left.length ? foot(...(can.length ? [button('', 'Pasar a ' + to, () => { me.close(); toTomorrow(can, day); })] : []), button('m-pl-main', left.length > 1 ? 'Todo hecho' : 'Hecho', all)) : foot(button('m-pl-main', 'Listo', () => me.close()))];
        });
    }
    const OPEN = { dia: openDay, noche: openNight, fin: openEnd };

    // Con la app abierta: una tarjeta como la de los recordatorios, una vez al día y hasta cuatro horas después de su hora
    let seen = json(SEEN, {});
    const see = (kind, day) => { seen[kind] = day || today(); write(SEEN, JSON.stringify(seen)); };
    function dailyCard(kind, s, label, view, id, date, at) {
        const host = getRemHost(), card = el('div', 'rem-card'), top = el('div', 'rem-top'), ic = el('div', 'rem-bell'), tx = el('div', 'rem-text'), x = el('button', 'rem-close'), act = el('div', 'rem-actions');
        card.style.setProperty('--rem-color', COLOR[kind]); card.dataset.of = kind;
        ic.innerHTML = kind === 'fin' ? ICON.ok : ICON[kind] || '<i class="fi fi-sr-bell"></i>';
        tx.append(el('div', 'rem-title', s.title), el('div', 'rem-when', s.body));
        tx.lastChild.style.whiteSpace = 'pre-line';   // un evento por línea
        x.type = 'button'; x.setAttribute('aria-label', 'Cerrar aviso'); x.innerHTML = '<i class="fas fa-xmark"></i>';
        const shut = () => { card.classList.remove('show'); setTimeout(() => card.remove(), 300); };
        x.addEventListener('click', shut);
        logCard(card, id, date, at, s.title, s.body);
        top.append(ic, tx, x);
        act.append(button('', 'Ahora no', shut), button('rem-view', label, () => { shut(); view(); }));
        card.append(top, act); host.append(card);
        requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('show')));
        setTimeout(shut, 30000);
        playChime();
    }
    const SHOWN = 'mNoticesShown', told = {}, shown = json(SHOWN, {});
    // En ordenador, con la app a la vista pero detrás de otra ventana, la tarjeta no se ve: se avisa también con el sistema
    const behind = () => document.documentElement.classList.contains('m-pc') && !document.hasFocus();
    function tick() {
        const now = Date.now(), day = today();
        snoozed.filter((x) => !x.fired && x.at <= now).forEach((x) => {
            const ev = occurrence(x.id, x.date);
            x.fired = true;
            // Si hace mucho que tocaba (la app llevaba horas cerrada), ya no se enseña
            if (ev && !isEventDone(ev) && now - x.at < 12 * HOUR) window.showReminderCard(ev, ms(x.date, time(ev) || ev.reminderTime || '09:00'), x.at);
        });
        if (snoozed.some((x) => x.fired)) keep();
        Object.keys(PARTS).forEach((kind) => (kind === 'fin' ? [addDaysStr(day, -1), day] : [day]).forEach((d) => {
            const t = slot(kind, d);
            if (conf(PARTS[kind][0]) !== '1' || seen[kind] === d || now < t || now > t + 4 * HOUR) return;
            const s = wanted(kind, d);
            if (!s) return;
            if (document.hidden) {   // en segundo plano: aviso del sistema, y la tarjeta cuando se vuelva
                if (told[kind] !== d) { told[kind] = d; window.store.notify({ title: s.title, body: s.body, eventId: kind, date: d }); }
                return;
            }
            see(kind, d);
            if (behind()) window.store.notify({ title: s.title, body: s.body, eventId: kind, date: d });
            dailyCard(kind, s, { dia: 'Ver mi día', noche: 'Ver resumen', fin: 'Revisar' }[kind], () => OPEN[kind](d), kind, d, t);
        }));
        // Los especiales: si el móvil ya los recibe con la app cerrada, la tarjeta solo sale cuando coincide con la app abierta
        const late = read('mPush') === '1' ? 10 * MIN : 4 * HOUR;
        specials().forEach((x) => {
            const key = x.id + '|' + x.date + '|' + x.at;
            if (x.id === 'semana' || x.at > now || x.at < now - late || shown[key]) return;
            if (document.hidden) {
                if (!told[key]) { told[key] = 1; window.store.notify({ title: x.title, body: x.body, eventId: x.id, date: x.date }); }
                return;
            }
            shown[key] = now;
            if (behind()) window.store.notify({ title: x.title, body: x.body, eventId: x.id, date: x.date });
            Object.keys(shown).forEach((k) => { if (now - shown[k] > 2 * 864e5) delete shown[k]; });
            write(SHOWN, JSON.stringify(shown));
            dailyCard(x.id.split('-')[0], x, x.id === 'fiesta' ? 'Ver el día' : 'Ver evento', () => window.mOpenNotice({ eventId: x.id, date: x.date }), x.id, x.date, x.at);
        });
    }
    setInterval(tick, 15000);
    setTimeout(tick, 2500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(tick, 800); });

    // ===== Al tocar una notificación =====
    window.mOpenNotice = function (p) {
        if (!p) return;
        collect().then(() => readRecent((x) => x.id === p.eventId && x.date === p.date));
        if (OPEN[p.eventId]) {
            see(p.eventId, p.date);
            document.querySelectorAll('#remHost .rem-card').forEach((c) => { if (c.dataset.of === p.eventId) c.remove(); });
            OPEN[p.eventId](p.date);
        } else if (/^inv-\d/.test(p.eventId)) window.mInvOpen(Number(p.eventId.slice(4)));
        else if (p.eventId === 'semana') openWeekPlanner(p.date);
        else if (p.eventId === 'fiesta') goToEventAndGlow('', p.date);
        else if (/^(imp|cum)-\d/.test(p.eventId)) {
            const id = Number(p.eventId.slice(4));
            if (!occurrence(id, p.date)) return;
            goToEventAndGlow(id, p.date);
            openSnooze(id, p.date);
        } else if (p.date && events.some((e) => e.id === p.eventId)) {
            goToEventAndGlow(p.eventId, p.date);
            openSnooze(p.eventId, p.date);
        }
    };
    window.store.onNotificationClick((p) => window.mOpenNotice(p));

    // ===== Ajustes: «Cada día» =====
    const card = el('div', 'm-day-set');
    card.append(el('h3', '', 'Cada día'));
    let into = card;
    const paints = [];
    function toggle(key, title, on, off) {
        const b = button('m-set-row', '', () => { write(key, conf(key) === '1' ? '0' : '1'); if (conf(key) === '1') askPermission(); paint(); pushNow(); });
        b.setAttribute('role', 'switch');
        const tx = el('span', 'm-set-tx'), small = el('small');
        tx.append(el('b', '', title), small); b.append(tx, el('span', 'm-set-switch'));
        paints.push(() => { const y = conf(key) === '1'; b.setAttribute('aria-checked', String(y)); small.textContent = y ? on : off; });
        into.append(b);
        window.mHaptic.onTap(b);
    }
    function hour(key, of, title, sub) {
        const r = el('div', 'm-set-row m-day-hour'), tx = el('span', 'm-set-tx'), f = field('time', conf(key));
        tx.append(el('b', '', title), el('small', '', sub || 'Todos los días'));
        f.i.setAttribute('aria-label', title);
        r.append(tx, f.w);
        r.addEventListener('click', (e) => { if (!f.w.contains(e.target)) f.w.click(); });
        f.i.addEventListener('change', () => { if (f.i.value) { write(key, f.i.value); Object.keys(PARTS).forEach((k) => { if (PARTS[k][1] === key) { delete seen[k]; [addDaysStr(today(), -1), today()].forEach((d) => { if (slot(k, d) < Date.now()) see(k, d); }); } }); pushNow(); } paint(); });
        paints.push(() => { f.i.value = conf(key); f.show(); r.hidden = !of.some((k) => conf(k) === '1'); });
        into.append(r);
    }
    toggle('mDay', 'Agenda de la mañana', 'Lo que tienes hoy y tus ratos libres', 'Desactivada');
    hour('mDayAt', ['mDay'], 'Hora de la agenda');
    toggle('mNight', 'Resumen de la noche', 'Mañana y lo que ha quedado sin hacer', 'Desactivado');
    hour('mNightAt', ['mNight'], 'Hora del resumen');
    toggle('mEnd', 'Eventos sin marcar', 'Al acabar el día, si queda alguno sin hecho', 'Desactivado');
    hour('mEndAt', ['mEnd'], 'Hora del aviso');
    toggle('mDayEmpty', 'Avisar aunque no haya nada', 'También en los días vacíos', 'Los días vacíos no avisa');
    const extra = el('div', 'm-day-set');
    extra.append(el('h3', '', 'Avisos especiales'));
    into = extra;
    toggle('mImp', 'Eventos importantes', 'Te lo recuerdo el día antes', 'Desactivado');
    toggle('mBday', 'Cumple', 'Una semana antes, el día antes y ese día', 'Desactivado');
    toggle('mHol', 'Festivos', 'El día antes', 'Desactivado');
    hour('mEveAt', ['mImp', 'mBday', 'mHol'], 'Hora del aviso', 'Para los que llegan antes');
    toggle('mWeek', 'Tu semana', 'El domingo a las 20:00', 'Desactivado');
    const note = el('p', 'm-day-note', 'Para recibirlos con la app cerrada, activa «Avisos con la app cerrada».');
    extra.append(note);
    $('mSetSound').parentElement.append(card, extra);
    function paint() { paints.forEach((f) => f()); note.hidden = read('mPush') === '1'; }
    paint();
    new MutationObserver(() => { if (window.mSettings.isOpen()) paint(); }).observe($('mSettings'), { attributes: true, attributeFilter: ['class'] });
    $('mSettings').addEventListener('click', () => setTimeout(paint, 50));
    // Ajustes que llegan de una copia o de otro dispositivo
    window.mDailyApply = (s) => { Object.keys(KEYS).forEach((k) => { if (typeof s[k] === 'string') write(k, s[k]); }); paint(); pushNow(); };
})();
