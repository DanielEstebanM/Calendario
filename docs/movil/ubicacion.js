/* Calendario (versión móvil) — la ubicación de los eventos: buscar un lugar, tus ciudades, lugares guardados y abrir el mapa.
   Sustituye a las sugerencias de app.js. Los lugares los busca Photon (datos de OpenStreetMap): gratis, sin clave y con un uso razonable. */
(function () {
    'use strict';
    const $ = (id) => document.getElementById(id);
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const icon = (name) => el('i', 'fas ' + name);
    const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
    const str = (v) => (typeof v === 'string' ? v.trim() : '');
    const CITIES = 'mCities', GEO = 'mGeo', MAPS = 'mMaps', MAX = 8;
    const input = $('eventLocation'), wrap = input.closest('.location-wrap'), chips = $('placesChips');

    // ===== Tus ciudades: hacia dónde se inclina la búsqueda =====
    // { list: [{ n, lat, lon }], on: nombre de la que se usa, o '' si ninguna }. Van en la copia y en Google Drive.
    const near = (v) => Math.round(v * 100) / 100;   // dos decimales: alrededor de un kilómetro
    const isPoint = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    function clean(raw) {
        const list = [];
        (raw && Array.isArray(raw.list) ? raw.list : []).forEach((c) => {
            const n = c && str(c.n).slice(0, 80);
            if (n && isPoint(c.lat, c.lon) && list.length < MAX && !list.some((x) => x.n === n)) list.push({ n, lat: near(c.lat), lon: near(c.lon) });
        });
        const on = raw && typeof raw.on === 'string' ? raw.on : '';
        return { list, on: list.some((c) => c.n === on) ? on : '' };
    }
    const cities = () => clean(read(CITIES));
    let here = null;      // «Mi ubicación»: solo en memoria, hasta que se cierra la app
    let repaint = () => { };
    function setCities(v) { write(CITIES, clean(v)); repaint(); if (window.__ghChanged) try { window.__ghChanged(); } catch (e) { } }
    const bias = () => { if (here) return here; const c = cities(); return c.list.find((x) => x.n === c.on) || null; };
    const useCity = (name) => { here = null; const c = cities(); setCities({ list: c.list, on: c.on === name ? '' : name }); };
    window.mCitiesApply = (s) => { if (typeof s[CITIES] === 'string') { let v = null; try { v = JSON.parse(s[CITIES]); } catch (e) { } if (v) { write(CITIES, clean(v)); repaint(); } } };

    let locating = false;
    function locate() {
        if (here) { here = null; repaint(); return Promise.resolve(false); }
        if (!navigator.geolocation) { showToast('Este dispositivo no puede decir dónde estás'); return Promise.resolve(false); }
        if (locating) return Promise.resolve(false);
        locating = true; repaint();
        return new Promise((done) => {
            const end = (ok) => { locating = false; repaint(); done(ok); };
            navigator.geolocation.getCurrentPosition((p) => { here = { lat: near(p.coords.latitude), lon: near(p.coords.longitude) }; end(true); }, (e) => {
                showToast(e.code === 1 ? 'Sin permiso para ver tu ubicación. Se cambia en los ajustes del dispositivo.' : 'No se ha podido saber dónde estás');
                end(false);
            }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
        });
    }

    // ===== Photon =====
    window.store.suggestPlaces = () => Promise.resolve({ ok: true, features: [] });   // el buscador de app.js ya no pregunta nada
    async function photon(params, signal) {
        const ask = (p) => fetch('https://photon.komoot.io/api/?' + new URLSearchParams(p), { signal, referrerPolicy: 'no-referrer' });
        let r = await ask(params);
        if (r.status === 400) r = await ask({ q: params.q, limit: params.limit });   // si algún día cambian las opciones, al menos busca
        if (!r.ok) throw new Error('Photon ' + r.status);
        const j = await r.json();
        return (Array.isArray(j.features) ? j.features : []).map((f) => {
            const p = (f && f.properties) || {}, c = (f && f.geometry && f.geometry.coordinates) || [], out = {};
            ['name', 'street', 'housenumber', 'postcode', 'city', 'town', 'village', 'locality', 'district', 'county', 'state', 'country', 'type'].forEach((k) => { out[k] = str(p[k]).slice(0, 120); });
            out.at = isPoint(c[1], c[0]) ? [Math.round(c[1] * 1e5) / 1e5, Math.round(c[0] * 1e5) / 1e5] : null;
            return out;
        });
    }
    // Muchas calles están en el mapa sin sus números: si se ha escrito uno, no se pierde al elegir la calle
    const typedNumber = (q) => { const m = /[a-zñç]\.?,?\s+(?:n[ºo.]*\s*)?(\d{1,4}(?:\s?[a-z])?)(?=$|[\s,])/i.exec(q); return m ? m[1] : ''; };
    function toPlace(p, q) {
        const town = p.city || p.town || p.village || p.locality || p.district || p.county;
        let name = p.name, street = [p.street, p.housenumber].filter(Boolean).join(' '), exact = !!p.housenumber;
        if (p.type === 'street' && name && !p.housenumber) {
            const n = typedNumber(q);
            if (n && !new RegExp('\\b' + n + '\\b').test(name)) { name += ' ' + n; exact = true; }
            p.postcode = '';   // una calle larga tiene varios
        }
        const title = name || street || town || p.state || p.country;
        if (!title) return null;
        const zone = town && town !== title ? [p.postcode, town].filter(Boolean).join(' ') : '', st = name && street && name !== street ? street : '';
        return {
            title, sub: [st, zone, p.state !== town && p.state !== title ? p.state : '', p.country].filter(Boolean).join(', '),
            value: [title, st, zone].filter(Boolean).join(', ').slice(0, 200), at: exact ? null : p.at   // con número de portal, el mapa ya sabe llegar
        };
    }
    const cache = new Map();
    async function search(q, signal) {
        const b = bias(), key = acNorm(q) + (b ? '|' + b.lat + ',' + b.lon : '');
        if (cache.has(key)) return cache.get(key);
        const params = { q: q.slice(0, 100), limit: 8 };
        if (b) { params.lat = b.lat; params.lon = b.lon; }
        const seen = new Set(), out = (await photon(params, signal)).map((p) => toPlace(p, q)).filter((p) => p && !seen.has(acNorm(p.value)) && seen.add(acNorm(p.value)));
        cache.set(key, out);
        if (cache.size > 60) cache.delete(cache.keys().next().value);
        return out;
    }

    // El punto exacto de los sitios sin número (un parque, una playa…), para «Cómo llegar». Se queda en este dispositivo.
    function keepPoint(value, at) {
        const all = read(GEO) || {}, k = acNorm(value);
        delete all[k];
        if (at) all[k] = at;
        const keys = Object.keys(all);
        keys.slice(0, Math.max(0, keys.length - 200)).forEach((x) => delete all[x]);
        write(GEO, all);
    }
    const pointOf = (text) => { const p = (read(GEO) || {})[acNorm(text)]; return Array.isArray(p) && isPoint(p[0], p[1]) ? p : null; };

    // ===== Sugerencias, dentro del formulario =====
    wrap.querySelectorAll('.loc-suggest').forEach((x) => x.remove());   // la lista de app.js
    const box = el('div', 'm-loc'), inner = el('div'), list = el('div', 'm-loc-list'), note = el('p', 'm-loc-note'), nearBy = el('div', 'm-loc-near'), foot = el('small', 'm-loc-foot', 'Datos © OpenStreetMap');
    list.id = 'mLocList'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Lugares');
    note.setAttribute('role', 'status');
    nearBy.setAttribute('role', 'group'); nearBy.setAttribute('aria-label', 'Buscar cerca de');
    inner.append(list, note, nearBy, foot); box.append(inner); wrap.after(box);
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', 'mLocList'); input.setAttribute('aria-expanded', 'false');
    box.addEventListener('mousedown', (e) => e.preventDefault());   // tocar la lista no cierra el teclado
    box.inert = true;

    let items = [], active = -1, timer = 0, ctrl = null, typed = false, hold = false;
    const show = (on) => { box.classList.toggle('open', on); box.inert = !on; input.setAttribute('aria-expanded', String(on && items.length > 0)); };
    function hide() { clearTimeout(timer); if (ctrl) ctrl.abort(); ctrl = null; items = []; active = -1; input.removeAttribute('aria-activedescendant'); show(false); }

    function used(q) {   // lo que ya tienes: primero los lugares guardados y luego los que más se repiten
        const n = acNorm(q), names = new Set(places.map((p) => acNorm(p.name))), counts = new Map();
        const saved = n ? places.filter((p) => acNorm(p.name).includes(n) || acNorm(p.address).includes(n)) : [];
        events.concat(templates).forEach((e) => { if (e.location && !names.has(acNorm(e.location))) counts.set(e.location, (counts.get(e.location) || 0) + 1); });
        const past = [...counts].filter(([v]) => !n || (acNorm(v).includes(n) && acNorm(v) !== n)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
        return saved.map((p) => ({ title: p.name, sub: p.address !== p.name ? p.address : '', value: p.name, icon: 'fa-bookmark' }))
            .concat(past.map(([v]) => ({ title: v, sub: '', value: v, icon: 'fa-clock-rotate-left' })));
    }
    function mark() {
        [...list.children].forEach((r, i) => { r.classList.toggle('on', i === active); r.setAttribute('aria-selected', String(i === active)); });
        if (active >= 0) input.setAttribute('aria-activedescendant', 'mLoc' + active); else input.removeAttribute('aria-activedescendant');
    }
    function choose(it) {
        input.value = it.value;
        if (it.net) keepPoint(it.value, it.at);
        typed = false;
        hide();
        input.dispatchEvent(new Event('change', { bubbles: true }));   // marca su botón si es un lugar guardado
    }
    function paint(text) {
        list.replaceChildren(...items.map((it, i) => {
            const row = el('div', 'm-loc-row'), tx = el('div', 'm-loc-tx');
            row.id = 'mLoc' + i; row.setAttribute('role', 'option');
            tx.append(el('b', '', it.title)); if (it.sub) tx.append(el('small', '', it.sub));
            row.append(icon(it.icon), tx);
            row.addEventListener('click', () => choose(it));
            return row;
        }));
        list.hidden = !items.length;
        note.textContent = text || ''; note.hidden = !text;
        const searching = input.value.trim().length >= 3 && typed;
        nearBy.hidden = !searching; if (searching) paintNear();
        foot.hidden = !items.some((i) => i.net);
        mark();
        show(!!(items.length || text));
    }
    function paintNear() {
        const c = cities(), again = () => { input.focus({ preventScroll: true }); look(); };
        const chip = (text, on, fn) => { const b = button('m-loc-chip', text, fn); b.setAttribute('aria-pressed', String(on)); return b; };
        nearBy.replaceChildren(el('span', '', 'Cerca de'), ...c.list.map((x) => chip(x.n.split(',')[0], !here && c.on === x.n, () => { useCity(x.n); again(); })),
            chip(locating ? 'Buscándote…' : 'Mi ubicación', !!here, () => { hold = true; locate().then(() => { hold = false; again(); }); paintNear(); }));
        if (!c.list.length) nearBy.append(el('small', '', 'Añade tus ciudades en Ajustes.'));
    }
    async function look() {
        clearTimeout(timer);
        if (ctrl) ctrl.abort();
        const q = input.value.trim(), mine = used(q);
        // Con menos de tres letras, o si lo escrito ya es un lugar tuyo, no se envía nada
        if (q.length < 3 || places.some((p) => acNorm(p.name) === acNorm(q))) { items = mine.slice(0, 5); paint(''); return; }
        const own = mine.slice(0, 2), me = ctrl = new AbortController(), late = setTimeout(() => me.abort('late'), 7000);
        items = own; paint('Buscando…');
        let found = [], text = '';
        try {
            if (!navigator.onLine) throw new Error('offline');
            const have = new Set(own.map((i) => acNorm(i.value)));
            found = (await search(q, me.signal)).filter((p) => !have.has(acNorm(p.value))).slice(0, 5 - own.length).map((p) => Object.assign({ net: true, icon: 'fa-location-dot' }, p));
            if (!found.length && !own.length) text = 'No aparece en el buscador. Puedes dejarlo tal como lo has escrito.';
        } catch (e) {
            if (me.signal.aborted && me.signal.reason !== 'late') return;   // se ha seguido escribiendo
            text = navigator.onLine ? 'El buscador no responde ahora. Puedes escribir la dirección a mano.' : 'Sin conexión. Puedes escribir la dirección a mano.';
        } finally { clearTimeout(late); }
        if (ctrl !== me) return;
        items = found.length ? own.concat(found) : mine.slice(0, 5);
        paint(text);
    }
    input.addEventListener('input', () => {
        typed = true;
        clearTimeout(timer); if (ctrl) { ctrl.abort(); ctrl = null; }
        const q = input.value.trim();
        items = used(q).slice(0, q.length < 3 ? 5 : 2); paint('');   // lo tuyo sale al instante
        if (q.length >= 3) timer = setTimeout(look, 450);
    });
    // Al tocar un campo ya relleno no se busca nada: solo cuando se escribe
    input.addEventListener('focus', () => { if (hold) return; typed = false; if (!input.value.trim()) { items = used('').slice(0, 5); paint(''); } });
    input.addEventListener('blur', () => { setTimeout(() => { if (!hold && document.activeElement !== input) hide(); }, 150); });
    // En el contenedor y antes que el campo: app.js también escucha estas teclas para su lista
    wrap.addEventListener('keydown', (e) => {
        if (e.target !== input) return;
        const open = box.classList.contains('open') && items.length;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.stopPropagation();
            if (!open) return;
            e.preventDefault(); active = e.key === 'ArrowDown' ? (active + 1) % items.length : (active <= 0 ? items.length : active) - 1; mark();
        } else if (e.key === 'Enter' && open && active >= 0) { e.preventDefault(); e.stopPropagation(); choose(items[active]); }
        else if (e.key === 'Escape' && box.classList.contains('open')) { e.preventDefault(); e.stopPropagation(); hide(); }
    }, true);
    new MutationObserver(() => { if ($('eventModal').style.display === 'none') { hold = false; hide(); } }).observe($('eventModal'), { attributes: true, attributeFilter: ['style'] });

    // ===== Quitar un lugar guardado: sus eventos se quedan con la dirección =====
    chips.addEventListener('click', (e) => {
        const del = e.target.closest('.place-del');
        if (!del) return;
        e.stopPropagation(); e.preventDefault();
        const at = [...chips.children].indexOf(del.closest('.place-chip')), pl = places[at];
        if (!pl) return;
        const same = (t) => String(t || '').trim().toLowerCase() === pl.name.toLowerCase(), moves = pl.address !== pl.name;
        let n = 0;
        if (moves) {
            events.forEach((x) => { if (same(x.location)) { x.location = pl.address; n++; } });
            templates.forEach((x) => { if (same(x.location)) x.location = pl.address; });
            if (same(input.value)) input.value = pl.address;
        }
        places.splice(at, 1); savePlaces();
        const fresh = () => { renderPlaces(); refreshLocationList(); renderCalendar(); loadUpcomingEvents(); if (agendaPopupOpen) renderAgenda(); if ($('dayEventsModal').style.display === 'flex' && selectedDay) showDayEvents(selectedDay); };
        fresh();
        showToast('«' + pl.name + '» quitado' + (n ? '. ' + (n === 1 ? 'Su evento conserva' : 'Sus ' + n + ' eventos conservan') + ' la dirección' : ''), 'ok', { label: 'Deshacer', fn: () => {
            undo();
            if (moves && input.value === pl.address) input.value = pl.name;
            fresh();
        } });
    }, true);
    $('placeSaveRow').classList.add('m-place-save');

    // ===== Abrir el mapa: antes se pregunta, para no salir de la app sin querer =====
    const apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
    const usesApple = () => apple && read(MAPS) === 'apple';
    function links(text) {
        const q = encodeURIComponent(text), at = pointOf(text), ll = at && at.join(',');
        if (usesApple()) return { see: 'https://maps.apple.com/?q=' + q + (ll ? '&ll=' + ll : ''), go: 'https://maps.apple.com/?daddr=' + q };
        return { see: 'https://www.google.com/maps/search/?api=1&query=' + q, go: 'https://www.google.com/maps/dir/?api=1&destination=' + (ll ? encodeURIComponent(ll) : q) };
    }
    const ask = el('dialog', 'm-map'), pin = el('div', 'm-map-ic'), title = el('h2', '', '¿Ver la ubicación?'), name = el('b', 'm-map-name'), where = el('p'), seg = el('div', 'm-map-seg');
    const link = (cls, text) => { const a = el('a', cls, text); a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };   // enlaces de verdad: el iPhone puede bloquear una ventana abierta por código
    const see = link('m-map-btn m-main', 'Abrir en Maps'), go = link('m-map-btn', 'Cómo llegar');
    let at = 0, text = '';
    const early = () => Date.now() - at < 350;   // un doble toque sobre la dirección no cuenta
    pin.innerHTML = iconPin(34); title.id = 'mMapTitle'; title.tabIndex = -1; title.autofocus = true;   // el foco va al título: si no, el iPhone rodea el primer botón
    ask.setAttribute('aria-labelledby', 'mMapTitle');
    seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Abrir con'); seg.hidden = !apple;
    [['google', 'Google Maps'], ['apple', 'Apple Maps']].forEach(([id, label]) => { const b = button('', label, () => { write(MAPS, id); paintMap(); }); b.dataset.id = id; seg.append(b); });
    function paintMap() {
        const l = links(text), on = usesApple() ? 'apple' : 'google';
        see.href = l.see; go.href = l.go;
        [...seg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === on)));
    }
    let leaving = 0;
    function shut() {   // se va por abajo, como la hoja de «···»
        if (!ask.open || leaving) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { ask.close(); return; }
        ask.classList.add('m-out');
        leaving = setTimeout(() => { leaving = 0; ask.close(); ask.classList.remove('m-out'); }, 230);
    }
    [see, go].forEach((a) => a.addEventListener('click', (e) => { if (early()) e.preventDefault(); else shut(); }));
    ask.append(pin, title, name, where, seg, see, go, button('m-map-btn', 'Copiar dirección', () => {
        if (early()) return;
        shut();
        const bad = () => showToast('No se ha podido copiar');
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => showToast('Dirección copiada', 'ok'), bad); else bad();
    }), button('m-map-btn m-plain', 'Cancelar', () => { if (!early()) shut(); }));
    ask.addEventListener('click', (e) => {
        if (e.target !== ask || early()) return;
        const b = ask.getBoundingClientRect();
        if (e.clientY < b.top || e.clientY > b.bottom || e.clientX < b.left || e.clientX > b.right) shut();
    });
    ask.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } });   // que no cierre también lo de debajo
    ask.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
    document.body.append(ask);
    window.openInGoogleMaps = function (place) {
        text = placeAddress(place);
        name.textContent = text !== String(place) ? place : ''; name.hidden = !name.textContent;
        where.textContent = text;
        paintMap();
        at = Date.now();
        clearTimeout(leaving); leaving = 0; ask.classList.remove('m-out');
        if (!ask.open) ask.showModal();
        title.focus({ preventScroll: true });
    };

    // ===== Agenda (Día y 3 días): el lugar, si en el bloque queda sitio de verdad =====
    window.mAgendaPlaces = function () {
        document.querySelectorAll('#agendaBody .agenda-event-stacked').forEach((card) => {
            const old = card.querySelector('.m-ag-loc'), tx = card.querySelector('.event-text-sm'), time = card.querySelector('.event-time-sm');
            if (old) old.remove();
            if ($('agendaPopup').classList.contains('m-v-7') || !tx || !card.clientHeight || card.matches('.m-fit-tight, .wk-ev-narrow, .wk-ev-2')) return;
            const hit = window.mAgendaHit(card), ev = hit && events.find((x) => x.id === hit.id);
            if (!ev || !ev.location) return;
            const free = card.getBoundingClientRect().bottom - tx.getBoundingClientRect().bottom;
            if (free < 19) return;
            const s = el('span', 'm-ag-loc');
            s.innerHTML = iconPin(12); s.append(el('span', '', ev.location));
            if (time) s.style.color = time.style.color;
            tx.append(s);
        });
    };

    // ===== Ajustes > Tus ciudades =====
    (function () {
        const rows = $('mCityList'), field = $('mCityName'), found = $('mCityFound'), say = $('mCitySay'), me = $('mCityHere'), sub = $('mCityTxt');
        let wait = 0, ask = null;
        const stop = () => { clearTimeout(wait); if (ask) ask.abort(); ask = null; };
        const clear = () => { stop(); field.value = ''; found.replaceChildren(); say.textContent = ''; };
        repaint = () => {
            const c = cities();
            sub.textContent = here ? 'Ahora, cerca de donde estás' : c.on ? 'Primero, lo que esté cerca de ' + c.on.split(',')[0] : c.list.length ? 'Ninguna elegida' : 'Para que los lugares cercanos salgan antes';
            rows.replaceChildren(...c.list.map((x) => {
                const r = el('div', 'm-city'), pick = button('m-city-pick', '', () => useCity(x.n)), on = !here && c.on === x.n;
                pick.setAttribute('aria-pressed', String(on)); pick.append(el('span', 'm-city-dot'), el('span', '', x.n));
                const del = button('m-city-del', '', () => { const v = cities(), left = v.list.filter((y) => y.n !== x.n); setCities({ list: left, on: v.on === x.n ? (left[0] || {}).n || '' : v.on }); showToast('Ciudad quitada'); });
                del.setAttribute('aria-label', 'Quitar ' + x.n); del.append(icon('fa-xmark'));
                r.append(pick, del);
                return r;
            }));
            field.hidden = c.list.length >= MAX;
            me.textContent = locating ? 'Buscándote…' : here ? 'Dejar de usar mi ubicación' : 'Usar mi ubicación';
            me.setAttribute('aria-pressed', String(!!here));
            if (box.classList.contains('open') && !nearBy.hidden) paintNear();
        };
        async function look() {
            const q = field.value.trim(), mine = ask = new AbortController(), late = setTimeout(() => mine.abort('late'), 7000);
            say.textContent = 'Buscando…';
            try {
                const seen = new Set(cities().list.map((c) => c.n));
                const list = (await photon({ q: q.slice(0, 80), limit: 8, layer: 'city' }, mine.signal)).filter((p) => p.at && p.name).map((p) => ({ n: [p.name, p.state !== p.name && p.state ? p.state : p.country].filter(Boolean).join(', ').slice(0, 80), lat: p.at[0], lon: p.at[1] }))
                    .filter((c) => !seen.has(c.n) && seen.add(c.n)).slice(0, 5);
                if (ask !== mine) return;
                say.textContent = list.length ? '' : 'No aparece ninguna ciudad con ese nombre.';
                found.replaceChildren(...list.map((c) => button('m-city-new', c.n, () => {
                    const v = cities();
                    here = null; setCities({ list: v.list.concat(c), on: v.on || c.n }); clear(); showToast('Ciudad añadida', 'ok');
                })));
            } catch (e) {
                if (ask !== mine) return;
                found.replaceChildren(); say.textContent = navigator.onLine ? 'El buscador no responde ahora. Prueba dentro de un rato.' : 'Sin conexión.';
            } finally { clearTimeout(late); }
        }
        field.addEventListener('input', () => { stop(); found.replaceChildren(); say.textContent = ''; if (field.value.trim().length >= 3) wait = setTimeout(look, 450); });
        me.addEventListener('click', locate);
        new MutationObserver(() => { if (!$('mSettings').classList.contains('open')) clear(); else repaint(); }).observe($('mSettings'), { attributes: true, attributeFilter: ['class'] });
        repaint();
    })();
})();
