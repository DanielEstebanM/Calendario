/* Calendario (versión móvil) — sincronización con Google Drive.
   El usuario entra con su cuenta de Google y sus datos se guardan en la carpeta privada que Drive reserva a la app
   (permiso drive.appdata: la app no ve ningún otro archivo). GitHub sigue aparte y no se toca.
   La pantalla de la cuenta está en account.js. */

// ▼▼▼ IDENTIFICADOR DE CLIENTE DE GOOGLE: pégalo entre las comillas (termina en .apps.googleusercontent.com). No es secreto. ▼▼▼
window.GOOGLE_CLIENT_ID = '363123434678-psbejviof4ithqf2asu0staq6bto8u16.apps.googleusercontent.com';
// ▲▲▲ Es lo único que hay que rellenar. ▲▲▲

(function () {
    'use strict';
    const SCOPE = 'https://www.googleapis.com/auth/drive.appdata', SCOPES = 'openid email profile ' + SCOPE;   // correo, nombre y foto, para la cuenta
    const DATA = 'calendario.json', DOC = 'doc:', CONF = 'mGoogle', DEVICE = 'mDeviceId', STATE = 'mGoogleState';
    const MIN = 60000, DAY = 864e5, BIG = 4.5 * 1024 * 1024;   // Drive admite 5 MB en una sola petición; más, por partes
    const $ = (id) => document.getElementById(id);
    const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
    const write = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) { } };

    // conf: la conexión de este dispositivo { on, id, email, gname, gphoto, token, exp, refresh, at, asked, why, week }
    //    token dura una hora; refresh (solo si se entró con el servidor) sirve para pedir otro sin volver a entrar
    //    why: por qué hay que volver a entrar (solo si no hay refresh); week: Google cierra la sesión cada 7 días («Testing»)
    let conf = read(CONF) || {};
    // La app puede estar abierta a la vez en otra ventana, o seguir viva la de antes al volver de Google: la que no sabe
    // que ya se ha entrado no puede guardar encima, o se perdería el permiso duradero y habría que entrar otra vez.
    function adopt() {
        const was = read(CONF) || {};
        if (conf.on && !was.on) { conf = {}; return; }   // se ha cerrado la sesión en otra ventana
        if (!conf.on || was.id !== conf.id) return;
        if (was.refresh && was.refresh !== conf.refresh) { conf.refresh = was.refresh; conf.week = was.week; delete conf.why; }
        if (was.token && (was.exp || 0) > (conf.exp || 0)) { conf.token = was.token; conf.exp = was.exp; }
    }
    const saveConf = (own) => { if (!own) adopt(); write(CONF, conf); };   // own: lo de aquí manda (entrar, salir, permiso retirado)
    // S: lo que este dispositivo sabe de cada elemento { acct, email, md5, dirty, fresh, profile, devices, marks: { events: { id: { t, h } | { t, d: 1 } } } }
    //    t = cuándo se cambió, h = huella de su contenido, d = borrado. Viaja DENTRO de los datos guardados: así nunca van
    //    por un lado los eventos y por otro sus marcas (un cierre a medias se leería como un borrado).
    let S = (window.store.loadSync() || {}).google || null;
    const newMarks = () => ({ acct: conf.id, email: conf.email, profile: [], devices: [], marks: null, fresh: true });   // fresh: aún no se ha unido nunca con lo de Drive
    let problem = '', running = null, again = false, applying = false, leaving = false, timer = null, rev = 0;

    // ===== Contenido: colecciones, huellas y marcas =====
    const COLS = ['events', 'categories', 'folders', 'files', 'templates', 'places', 'settings', 'profile', 'devices'];
    if (window.mNotes) COLS.push('notes');   // si pendientes.js no ha cargado, no cuentan: parecería que se han borrado todos
    const APP = COLS.slice(0, 6);   // lo que guarda la propia app; lo demás es de la cuenta y no entra en «Deshacer»
    const placeId = (p) => p.name.trim().toLowerCase();
    const readSettings = () => {
        const out = [];
        window.mSettings.keys.forEach((k) => {
            let v = null;
            try { v = localStorage.getItem(k); } catch (e) { }
            if (v === null || (k === 'darkMode' && localStorage.getItem('mTheme') === 'auto')) return;   // en Automático lo decide cada dispositivo
            out.push({ id: k, v });
        });
        return out;
    };
    const lists = () => ({ events, categories, folders, files, templates, places, settings: readSettings(), profile: S.profile || [], devices: S.devices || [], notes: window.mNotes ? window.mNotes.list : [] });
    const byId = (col, list) => new Map(list.map((x) => [String(col === 'places' ? placeId(x) : x.id), x]));

    // Huella que no cambia por el orden de los campos ni por campos vacíos (la app los añade al abrir)
    const empty = (v) => v === null || v === undefined || v === false || v === '' || (Array.isArray(v) && !v.length);
    function hash(x) {
        const s = JSON.stringify(x, (k, v) => {
            if (k === 'searchText') return undefined;   // lo calcula cada dispositivo por su cuenta
            if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
            return Object.keys(v).sort().reduce((o, n) => { if (!empty(v[n])) o[n] = v[n]; return o; }, {});
        });
        let a = 0xdeadbeef, b = 0x41c6ce57;
        for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
        a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
        b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
        return ((b >>> 0).toString(36) + (a >>> 0).toString(36));
    }

    // Compara lo que hay con las marcas y anota la hora de lo que se ha creado, cambiado o borrado
    function note() {
        const first = !S.marks, now = Date.now(), all = lists();
        if (first) { S.marks = {}; COLS.forEach((c) => { S.marks[c] = {}; }); }
        const stock = new Map(DEFAULT_CATEGORIES.map((c) => [String(c.id), hash(c)]));
        let changed = first;
        COLS.forEach((col) => {
            const marks = S.marks[col] || (S.marks[col] = {}), items = byId(col, all[col]);
            items.forEach((x, id) => {
                const h = hash(x), m = marks[id];
                if (m && !m.d && m.h === h) return;
                // Al conectar por primera vez no se sabe cuándo se cambió: cuenta como antiguo, y lo que trae la app de serie, más aún
                const t = m ? Math.max(now, m.t + 1) : !first ? now : col === 'categories' && stock.get(id) === h ? 0 : Number(x.updatedAt) || 1;
                marks[id] = { t, h };
                changed = true;
            });
            if (col === 'settings') return;
            Object.keys(marks).forEach((id) => {
                const m = marks[id];
                if (!m.d && !items.has(id)) { marks[id] = { t: Math.max(now, m.t + 1), d: 1 }; changed = true; }
                else if (m.d && now - m.t > 180 * DAY) delete marks[id];
            });
        });
        if (changed) { S.dirty = true; rev++; }
    }

    // Cada guardado de la app pasa por aquí: se anotan los cambios y se programa la subida
    const baseSave = window.store.save;
    window.store.save = function (data) {
        if (S && conf.on && !applying) {
            const was = rev;
            note();
            if (rev !== was) schedule(4000);
        }
        if (S) data.google = S;
        return baseSave(data);
    };
    const keep = () => window.store.save(getFilePayload());

    // ===== Fusión =====
    // La misma categoría creada en dos dispositivos con distinto número: se queda el menor en los dos lados
    function joinCategories(remote, first) {
        const name = (c) => String(c.name).trim().toLowerCase();
        const move = (data, marks, from, to) => {
            const cats = data.categories, i = cats.findIndex((c) => c.id === from);
            if (cats.some((c) => c.id === to)) cats.splice(i, 1); else cats[i] = Object.assign({}, cats[i], { id: to });
            const m = marks.categories;
            if (cats[i] && cats[i].id === to) m[to] = { t: (m[from] || { t: 1 }).t, h: hash(cats[i]) };
            m[from] = { t: Date.now(), d: 1 };
            ['events', 'templates'].forEach((col) => data[col].forEach((x) => {
                if (x.categoryId !== from) return;
                x.categoryId = to;
                if (marks[col][x.id]) marks[col][x.id].h = hash(x);
            }));
        };
        let moved = false;
        remote.data.categories.slice().forEach((r) => {
            const l = categories.find((c) => c.id !== r.id && (r.key ? c.key === r.key : first && !c.key && name(c) === name(r)));
            if (!l || remote.data.categories.some((c) => c.id === l.id)) return;
            moved = true;
            if (l.id < r.id) move(remote.data, remote.marks, r.id, l.id); else move({ categories, events, templates }, S.marks, l.id, r.id);
        });
        return moved;
    }

    function parseRemote(raw) {
        if (!raw || typeof raw !== 'object' || !Array.isArray(raw.events) || !Array.isArray(raw.categories)) throw Object.assign(new Error('Los datos guardados en Google Drive no se pueden leer. No se ha cambiado nada.'), { shown: true });
        if (raw.version > 1 || raw.syncVersion > 1) throw Object.assign(new Error('Tus datos vienen de una versión más nueva de Calendario. Actualiza la app en este dispositivo.'), { shown: true });
        const data = validateAppData(raw, { sanitizeHtml: true }).data, marks = {};
        data.settings = (Array.isArray(raw.settings) ? raw.settings : []).filter((x) => x && window.mSettings.keys.includes(x.id) && typeof x.v === 'string' && x.v.length < 1000).map((x) => ({ id: x.id, v: x.v }));
        data.profile = (Array.isArray(raw.profile) ? raw.profile : []).filter((x) => x && (x.id === 'name' ? typeof x.v === 'string' && x.v.length <= 60 : x.id === 'photo' ? isPhoto(x.v) : x.id === 'since' && x.v > 0)).map((x) => ({ id: x.id, v: x.v }));
        data.devices = (Array.isArray(raw.devices) ? raw.devices : []).filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string' && isFinite(x.at)).slice(0, 50).map((x) => ({ id: x.id.slice(0, 40), name: x.name.slice(0, 40), at: x.at }));
        data.notes = window.mNotes ? window.mNotes.clean(raw.notes) : [];
        COLS.forEach((col) => {
            const from = (raw.marks && raw.marks[col]) || {};
            marks[col] = {};
            Object.keys(from).forEach((id) => { const m = from[id]; if (m && isFinite(m.t)) marks[col][id] = m.d ? { t: Number(m.t), d: 1 } : { t: Number(m.t) }; });
        });
        return { data, marks };
    }

    // Gana lo último que se cambió, elemento por elemento. Devuelve true si aquí queda algo que Drive no tiene
    function merge(raw, first) {
        const remote = parseRemote(raw);
        let ahead = joinCategories(remote, first), touched = ahead;
        const all = lists(), diff = {};
        COLS.forEach((col) => {
            const mine = byId(col, all[col]), theirs = byId(col, remote.data[col]), marks = S.marks[col], rm = remote.marks[col];
            const set = new Map(), del = new Set();
            new Set([...Object.keys(rm), ...theirs.keys()]).forEach((id) => {
                const r = rm[id] || { t: 1 }, m = marks[id];
                if (r.d) {
                    if (m && m.t > r.t) { ahead = true; return; }
                    if (mine.has(id)) del.add(id);
                    marks[id] = r;
                    return;
                }
                const x = theirs.get(id);
                if (!x) return;
                if (m && m.t > r.t) { ahead = true; return; }
                const h = hash(x);
                if (!m || m.d || m.h !== h) set.set(id, x);
                marks[id] = { t: r.t, h };
            });
            Object.keys(marks).forEach((id) => { if (!rm[id] && !theirs.has(id)) ahead = true; });
            if (set.size || del.size) { diff[col] = { set, del }; touched = true; }
        });
        if (touched) apply(diff);
        return ahead;
    }

    function patch(col, list, d) {
        if (!d) return list;
        const key = (x) => String(col === 'places' ? placeId(x) : x.id), left = new Map(d.set);
        const out = list.filter((x) => !d.del.has(key(x))).map((x) => { const k = key(x), n = left.get(k); left.delete(k); return n || x; });
        return out.concat([...left.values()]);
    }
    function apply(diff) {
        applying = true;
        try {
            // «Deshacer» debe quitar solo lo que se hizo aquí: lo que llega se añade también a los pasos anteriores
            undoStack.splice(0, Math.max(0, undoStack.length - 8));
            redoStack.length = 0;
            undoStack.forEach((s, i) => {
                const old = JSON.parse(s);
                APP.forEach((col) => { old[col] = patch(col, old[col] || [], diff[col]); });
                if (old.notes) old.notes = patch('notes', old.notes, diff.notes);
                undoStack[i] = JSON.stringify(old);
            });
            events = patch('events', events, diff.events); categories = patch('categories', categories, diff.categories);
            folders = patch('folders', folders, diff.folders); files = patch('files', files, diff.files);
            templates = patch('templates', templates, diff.templates); places = patch('places', places, diff.places);
            if (diff.notes) window.mNotes.list = patch('notes', window.mNotes.list, diff.notes);
            S.profile = patch('profile', S.profile || [], diff.profile); S.devices = patch('devices', S.devices || [], diff.devices);
            if (diff.settings) {
                const v = {};
                diff.settings.set.forEach((x) => { v[x.id] = x.v; });
                window.mSettings.apply(v);
                // Si algún ajuste no se admite aquí, cuenta el que ha quedado
                byId('settings', readSettings()).forEach((x, id) => { if (diff.settings.set.has(id)) S.marks.settings[id].h = hash(x); });
            }
            ensureDefaultCategories();
            lastSnap = window.mNotes ? window.mNotes.snap() : snapState();
            repaint();
            persistToFile();   // GitHub, si se usa, también se entera
            keep();
        } finally { applying = false; }
    }
    function repaint() {
        if (selectedCategoryId && !categories.some((c) => c.id === selectedCategoryId)) selectedCategoryId = null;
        renderCalendar(); renderCategorySelector(); loadUpcomingEvents(); renderDocuments();
        renderTemplates(); refreshLocationList(); renderPlaces();
        if (window.mNotes) window.mNotes.paint();
        if (agendaPopupOpen) renderAgenda();
        if ($('dayEventsModal').style.display === 'flex' && selectedDay) showDayEvents(selectedDay);
        if (isSearchActive && (searchInput.value.trim() || hasActiveSearchFilters())) searchEvents();
    }
    // Deja el dispositivo como recién instalado (al cambiar de cuenta o al cerrar sesión borrando)
    async function clean() {
        S = null;
        if (window.ghSync && window.ghSync.active()) $('ghSyncOff').click();   // la clave de GitHub también era de quien se va, y vacío no debe subirse
        events = []; folders = []; files = []; templates = []; places = [];
        if (window.mNotes) window.mNotes.list = [];
        categories = DEFAULT_CATEGORIES.map((c) => Object.assign({}, c));
        undoStack.length = redoStack.length = 0;
        lastSnap = window.mNotes ? window.mNotes.snap() : snapState();
        repaint();
        persistToFile();
        keep();
        await window.store.flush();
        await window.store.clearDocuments();
    }

    // ===== Perfil y dispositivos =====
    const isPhoto = (v) => typeof v === 'string' && v.length < 200000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
    const own = (id) => (((S && S.profile) || []).find((x) => x.id === id) || {}).v;
    function setProfile(id, v) {   // sin valor: vuelve a valer lo de Google
        if (!conf.on || !S) return;
        S.profile = (S.profile || []).filter((x) => x.id !== id).concat(v ? [{ id, v }] : []);
        keep();   // al guardar se anota el cambio y se programa la subida
        paint();
    }
    function deviceId() {
        let id = null;
        try { id = localStorage.getItem(DEVICE); if (!id) { id = newState().slice(2); localStorage.setItem(DEVICE, id); } } catch (e) { }
        return id || 'x';
    }
    // Quitar uno de la lista (instalaciones borradas): también desaparece en los demás. Si ese aparato sigue con la sesión abierta, se vuelve a apuntar solo
    function dropDevice(id) {
        if (!conf.on || !S || id === deviceId()) return;
        S.devices = (S.devices || []).filter((d) => d.id !== id);
        keep();
        paint();
    }
    function deviceName() {
        const u = navigator.userAgent;
        if (/iPhone|iPod/.test(u)) return 'iPhone';
        if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'iPad';
        if (/Android/.test(u)) return /Mobile/.test(u) ? 'Móvil Android' : 'Tableta Android';
        return /Windows/.test(u) ? 'PC con Windows' : /Macintosh/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'Chromebook' : 'Ordenador';
    }
    // Cada dispositivo se apunta en la lista (como mucho dos veces al día, para no subir datos por esto)
    function checkIn() {
        const id = deviceId(), now = Date.now(), me = (S.devices || []).find((d) => d.id === id);
        const rest = (S.devices || []).filter((d) => d.id !== id && now - d.at < 60 * DAY);
        S.devices = leaving ? rest : rest.concat([me && now - me.at < DAY / 2 ? me : { id, name: deviceName(), at: now }]);
    }
    // Con un formulario o un documento abierto no se cambia nada por debajo: se espera a que se cierre
    // (la lista de eventos del día no cuenta: en el móvil está siempre a la vista y se vuelve a pintar)
    const busy = () => docEditorIsOpen() || [...document.querySelectorAll('.modal')].some((m) => m.id !== 'dayEventsModal' && getComputedStyle(m).display !== 'none');

    // ===== Google Drive =====
    async function explain(r) {
        let e = {};
        try { e = (await r.json()).error || {}; } catch (err) { }
        const why = ((e.errors || [])[0] || {}).reason || '';
        if (why === 'accessNotConfigured' || /has not been used|is disabled/i.test(e.message || '')) return 'Falta activar «Google Drive API» en el proyecto de Google Cloud.';
        if (why === 'storageQuotaExceeded') return 'Tu Google Drive está lleno. Libera espacio y vuelve a sincronizar.';
        if (why === 'insufficientPermissions') return 'Falta el permiso de Google Drive. Desconecta y vuelve a conectar.';
        return 'Google Drive no responde bien (' + r.status + '). Se volverá a intentar.';
    }
    async function api(path, opt) {
        const o = Object.assign({ cache: 'no-store' }, opt);
        o.headers = Object.assign({ Authorization: 'Bearer ' + conf.token }, o.headers);
        const go = () => fetch(/^https:/.test(path) ? path : 'https://www.googleapis.com/' + path, o);
        let r = await go();
        if (r.status === 401 && conf.refresh) {   // caducó antes de tiempo: se renueva y se repite una vez
            conf.token = null; saveConf(true);
            const again = await renew();
            if (again === null) throw Object.assign(new Error(LATER), { shown: true });
            if (again) { o.headers.Authorization = 'Bearer ' + conf.token; r = await go(); }
        }
        if (r.status === 401) { conf.token = null; saveConf(true); throw Object.assign(new Error('Google pide que vuelvas a entrar.'), { expired: true }); }
        if (!r.ok) throw Object.assign(new Error(await explain(r)), { shown: true });
        return r;
    }
    async function listFiles() {
        const out = [];
        let page = '';
        do {
            const j = await (await api('drive/v3/files?spaces=appDataFolder&orderBy=createdTime&pageSize=1000&fields=nextPageToken,files(id,name,md5Checksum,createdTime)' + (page ? '&pageToken=' + encodeURIComponent(page) : ''))).json();
            out.push(...(j.files || []));
            page = j.nextPageToken || '';
        } while (page);
        return out;
    }
    const download = (id) => api('drive/v3/files/' + encodeURIComponent(id) + '?alt=media');
    async function upload(id, name, blob) {
        const meta = JSON.stringify(id ? {} : { name, parents: ['appDataFolder'] });
        const path = 'upload/drive/v3/files' + (id ? '/' + encodeURIComponent(id) : '') + '?fields=id,md5Checksum&uploadType=', method = id ? 'PATCH' : 'POST';
        if (blob.size <= BIG) {
            const cut = 'cal' + Math.random().toString(36).slice(2) + Date.now();
            const body = new Blob(['--' + cut + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n--' + cut + '\r\nContent-Type: ' + blob.type + '\r\n\r\n', blob, '\r\n--' + cut + '--']);
            return (await api(path + 'multipart', { method, body, headers: { 'Content-Type': 'multipart/related; boundary=' + cut } })).json();
        }
        const start = await api(path + 'resumable', { method, body: meta, headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type } });
        return (await api(start.headers.get('Location'), { method: 'PUT', body: blob, headers: { 'Content-Type': blob.type } })).json();
    }
    const remove = (id) => api('drive/v3/files/' + encodeURIComponent(id), { method: 'DELETE' });

    // Word y PDF: cada uno es un archivo aparte, y solo se sube o se baja el que falta
    async function syncDocs(list, manual) {
        const there = new Map(list.filter((f) => f.name.startsWith(DOC)).map((f) => [f.name.slice(DOC.length), f]));
        const used = files.filter((f) => f.kind === 'attachment' && f.stored), here = window.__movilDocs;
        const up = used.filter((f) => here.has(f.stored) && !there.has(f.stored)), down = used.filter((f) => !here.has(f.stored) && there.has(f.stored));
        const end = manual && up.length + down.length ? busyStart('Sincronizando documentos…') : null;
        let failed = 0;
        try {
            for (const f of up) {
                const r = await window.store.readDocument(f.stored);
                if (r.ok) await upload(null, DOC + f.stored, new Blob([r.data], { type: 'application/octet-stream' })); else failed++;
            }
            for (const f of down) {
                const r = await window.store.restoreDocument({ stored: f.stored, ext: f.ext, data: await (await download(there.get(f.stored).id)).arrayBuffer() });
                if (!r.ok) failed++;
            }
        } finally { if (end) end(); if (down.length) renderDocuments(); }
        // Los de documentos borrados se conservan un mes, por si se deshace el borrado
        const names = new Set(used.map((f) => f.stored));
        for (const [stored, f] of there) if (!names.has(stored) && Date.now() - new Date(f.createdTime) > 30 * DAY) await remove(f.id);
        if (failed) throw Object.assign(new Error('Algún Word o PDF no se ha podido guardar. Puede que falte espacio.'), { shown: true });
    }

    async function round(manual) {
        checkIn();
        note();
        const was = JSON.stringify([S.md5, S.dirty, S.fresh]), list = await listFiles();
        const [main, ...extra] = list.filter((f) => f.name === DATA);   // dos dispositivos conectados a la vez podrían crear dos
        let ahead = !main || extra.length > 0;
        const fresh = [main, ...extra].filter((f) => f && (f !== main || f.md5Checksum !== S.md5));
        const raws = [];
        for (const f of fresh) raws.push(await (await download(f.id)).json().catch(() => null));
        if (raws.length) {
            if (busy()) { schedule(4000); return false; }
            note();   // lo que se haya cambiado mientras se descargaba
            raws.forEach((raw) => { if (merge(raw, S.fresh)) ahead = true; });
        }
        if (!own('since')) { S.profile = (S.profile || []).concat({ id: 'since', v: Date.now() }); note(); }
        if (ahead || S.dirty) {
            const sent = rev, all = lists();
            const text = JSON.stringify(Object.assign({ version: 1, syncVersion: 1, savedAt: new Date().toISOString() }, all, { marks: S.marks }));
            const r = await upload(main && main.id, DATA, new Blob([text], { type: 'application/json' }));
            S.md5 = r.md5Checksum;
            S.dirty = rev !== sent;
        } else S.md5 = main.md5Checksum;
        S.fresh = false;
        if (JSON.stringify([S.md5, S.dirty, S.fresh]) !== was) keep();
        for (const f of extra) await remove(f.id);
        conf.at = Date.now(); saveConf();
        await syncDocs(list, manual);
        paint();
        if (S.dirty) schedule(1000);
        return true;
    }

    // ===== Entrar con Google =====
    // Se va a la página de Google y se vuelve, en lugar de abrir una ventana: en la app instalada del iPhone las ventanas no pueden devolver el permiso
    const home = () => new URL('./', location.href.split(/[?#]/)[0]).href;
    // Con el servidor de avisos (servidor/avisos.js, con la clave GOOGLE_SECRET puesta) la sesión se renueva sola. Sin él,
    // Google solo da permiso para una hora y en el iPhone hay que volver a tocar «Sincronizar» cada vez.
    const LATER = 'No se ha podido renovar la sesión de Google. Se volverá a intentar';
    async function server(path, body, ms) {   // null: no contesta
        for (let i = 0; i < 50 && window.PUSH_SERVER === undefined; i++) await new Promise((ok) => setTimeout(ok, 100));   // push.js se carga después de este archivo
        const url = (window.PUSH_SERVER || '').trim().replace(/\/+$/, '');
        if (!url) return null;
        const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
        try { return await (await fetch(url + path, Object.assign({ signal: stop.signal, cache: 'no-store' }, body ? { method: 'POST', body: JSON.stringify(body) } : {}))).json(); }
        catch (e) { return null; }
        finally { clearTimeout(t); }
    }
    const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    function authUrl(state, extra) {
        const p = Object.assign({ client_id: window.GOOGLE_CLIENT_ID.trim(), redirect_uri: home(), response_type: 'token', scope: SCOPES, state }, extra);
        return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams(p);
    }
    const newState = () => 'g.' + Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    async function login() {
        if (!window.GOOGLE_CLIENT_ID.trim()) return setupHelp();
        if (!navigator.onLine) { showToast('Necesitas conexión para entrar en Google'); return; }
        window.dispatchEvent(new Event('beforeunload'));   // la app guarda lo que tenga pendiente
        await window.store.flush();
        const state = newState(), who = conf.on && conf.email ? { login_hint: conf.email } : { prompt: 'select_account' };
        // Si el servidor tarda, se insiste: entrar sin él deja un permiso de una hora y mañana habría que repetirlo
        const end = busyStart('Conectando con Google…', 600);
        let s = null;
        for (let i = 0; i < 3 && !s; i++) { if (i) await new Promise((ok) => setTimeout(ok, 800)); s = await server('/google', null, 5000); }
        end();
        if (s && s.listo) {
            // «consent»: Google solo da el permiso duradero cuando enseña la pantalla de permisos
            const verifier = b64u(crypto.getRandomValues(new Uint8Array(32)));
            Object.assign(who, {
                response_type: 'code', access_type: 'offline', prompt: who.prompt ? who.prompt + ' consent' : 'consent',
                code_challenge: b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))), code_challenge_method: 'S256'
            });
            write(STATE, { state, t: Date.now(), verifier });
        } else write(STATE, { state, t: Date.now() });
        location.assign(authUrl(state, who));
    }
    function takeToken(back) {
        conf.token = back.access_token;
        conf.exp = Date.now() + (Number(back.expires_in) || 3600) * 1000;
        if (back.refresh_token) { conf.refresh = back.refresh_token; conf.week = back.semana ? 1 : 0; delete conf.why; }
    }
    const valid = () => !!conf.token && conf.exp - Date.now() > MIN;
    // Sin servidor, Chrome y Edge pueden renovar el permiso sin preguntar. Safari no lo permite: allí hay que tocar «Sincronizar»
    const canRenew = /Chrome\//.test(navigator.userAgent) && window.top === window;
    let renewAfter = 0;
    // true: renovado; false: hay que volver a entrar; null: ahora no se puede, se reintenta más tarde
    async function renew() {
        if (conf.refresh) {
            const r = await server('/google/renovar', { r: conf.refresh }, 10000);
            if (r && r.access_token) { takeToken(r); saveConf(true); return true; }
            if (!r || !r.caducado) return null;
            delete conf.refresh; conf.why = conf.week ? 'semana' : 'retirado'; saveConf(true);   // se retiró el permiso, o lleva seis meses sin usarse
        }
        return renewHidden();
    }
    function renewHidden() {
        if (!canRenew || !conf.email || Date.now() < renewAfter) return Promise.resolve(false);
        return new Promise((done) => {
            const f = document.createElement('iframe'), state = newState();
            const finish = (ok) => { clearTimeout(t); window.removeEventListener('message', on); f.remove(); if (!ok) renewAfter = Date.now() + 10 * MIN; done(ok); };
            const on = (e) => {
                const b = e.origin === location.origin && e.source === f.contentWindow && e.data && e.data.mGoogle;
                if (!b || b.state !== state) return;
                if (b.access_token) { takeToken(b); saveConf(true); }
                finish(!!b.access_token);
            };
            const t = setTimeout(() => finish(false), 8000);
            window.addEventListener('message', on);
            f.hidden = true; f.src = authUrl(state, { prompt: 'none', login_hint: conf.email });
            document.body.appendChild(f);
        });
    }

    async function comeBack(back) {
        const sent = read(STATE);
        write(STATE, null);
        if (!sent || sent.state !== back.state || Date.now() - sent.t > 60 * MIN) return false;
        if (back.code && sent.verifier) {
            let r = null;
            for (let i = 0; i < 3 && !r; i++) r = await server('/google/entrar', { code: back.code, verifier: sent.verifier }, 15000);
            back = r && r.access_token ? r : { error: 'el servidor no responde' };
        }
        if (!back.access_token) { showToast(back.error === 'access_denied' ? 'No has dado permiso: no se ha conectado nada' : 'Google no ha dejado entrar (' + String(back.error || 'sin respuesta').slice(0, 40) + ')'); return false; }
        if (!String(back.scope || '').split(' ').includes(SCOPE)) { showToast('Falta marcar la casilla de Google Drive. Vuelve a intentarlo.'); return false; }
        const old = Object.assign({}, conf);
        takeToken(back);
        try {
            const u = await (await api('oauth2/v3/userinfo')).json();
            if (old.on && old.id && old.id !== u.sub) {
                conf = Object.assign(old, { token: null }); saveConf(true);
                showToast('Has elegido otra cuenta. Este dispositivo sincroniza con ' + old.email);
                return false;
            }
            Object.assign(conf, { id: u.sub, email: u.email || '', gname: String(u.name || '').slice(0, 60) });
            loadGooglePhoto(u.picture, u.sub);
        } catch (e) {
            conf = Object.assign(old, { token: null }); saveConf(true);
            showToast(e.shown ? e.message : 'No se ha podido conectar con Google Drive. Vuelve a intentarlo.');
            return false;
        }
        if (S && S.acct !== conf.id && (events.length || files.length || folders.length || templates.length || (window.mNotes && window.mNotes.list.length))) {
            const what = await askOther();
            if (!what) { conf = {}; saveConf(true); return false; }
            if (what === 'clean') await clean();
        }
        conf.on = true;
        if (!S || S.acct !== conf.id) S = newMarks();
        if (!conf.refresh) conf.why = 'servidor';
        delete conf.asked;
        saveConf(true);
        return true;
    }
    // En este dispositivo hay datos de otra cuenta: no se mezclan sin preguntar
    const askOther = () => new Promise((done) => showConfirmModal({
        title: 'Aquí hay datos de otra cuenta',
        message: 'Son de ' + (S.email || 'otra persona') + (S.dirty ? ' y tienen cambios que no se llegaron a subir' : '') + '. Puedes quitarlos de este dispositivo y ver solo los de ' + conf.email + ', o añadirlos a esa cuenta.',
        cancelText: 'Cancelar', deleteText: 'Ver solo los de mi cuenta', altText: 'Añadirlos a mi cuenta', variant: 'save',
        onConfirm: () => done('clean'), onAlt: () => done('join'), onCancel: () => done(null)
    }));
    async function loadGooglePhoto(url, id) {
        if (!/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(url || '')) return;
        let v = url.replace(/=s\d+(-c)?$/, '=s256-c');
        try {   // se guarda la imagen, para verla también sin conexión
            const b = await (await fetch(v)).blob();
            const d = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
            if (isPhoto(d)) v = d;
        } catch (e) { }
        if (conf.id === id) { conf.gphoto = v; saveConf(); paint(); }
    }
    function nudge() {   // como mucho una vez al día: en Ajustes se ve siempre que falta sincronizar
        if (Date.now() - (conf.asked || 0) < DAY) return;
        conf.asked = Date.now(); saveConf();
        showToast(conf.why === 'semana' ? 'Google ha cerrado la sesión: la app sigue en «Testing»' : canRenew ? 'Entra otra vez en Google para seguir al día' : 'Entra una vez más en Google. Después se renovará sola', 'ok', { label: 'Entrar', fn: login });
    }

    // ===== Cuándo se sincroniza =====
    function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => sync(false), ms); }
    async function run(manual) {
        adopt();
        if (!conf.on) return;
        if (!S) S = newMarks();   // el navegador borró los datos: se recuperan de Drive
        if (!navigator.onLine) { problem = 'Sin conexión: se hará al recuperarla'; if (manual) showToast('Sin conexión. Tus cambios se subirán al recuperarla.'); return; }
        if (!valid()) {
            const ok = manual && !conf.refresh ? false : await renew();
            if (ok === null) { problem = LATER; if (manual) showToast(LATER + '.'); return; }
            if (!ok) { problem = ''; if (manual) return login(); nudge(); return; }
        }
        const end = manual ? busyStart('Sincronizando…', 0) : null;
        try {
            const ok = await round(manual);
            problem = '';
            if (manual && ok) showToast('Sincronizado con Google', 'ok');
        } catch (e) {
            if (e.expired) { if (end) end(); if (manual) return login(); nudge(); return; }
            if (!e.shown) console.error(e);
            problem = e.shown ? e.message : 'La última vez no se pudo completar. Se volverá a intentar';
            if (manual) showToast(e.shown ? e.message : 'No se pudo sincronizar. Se volverá a intentar.');
        } finally { if (end) end(); }
    }
    function sync(manual) {
        clearTimeout(timer);
        if (running) { again = true; return running; }
        running = run(manual).catch((e) => console.error(e)).then(() => {
            running = null;
            paint();
            if (again) { again = false; schedule(500); }
        });
        paint();
        return running;
    }
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (S && S.dirty && valid()) sync(false); return; }
        if (conf.on) schedule(600);
    });
    window.addEventListener('storage', (e) => { if (e.key === CONF) { adopt(); paint(); } });   // se ha entrado o salido en otra ventana
    window.addEventListener('pageshow', (e) => { if (e.persisted && conf.on) schedule(300); });   // al volver de Google con «Atrás»
    window.addEventListener('online', () => { if (conf.on) schedule(1000); });
    setInterval(() => { if (conf.on && !document.hidden && navigator.onLine && !running) sync(false); }, MIN);

    // ===== Cerrar sesión y borrar =====
    async function signOut(clear) {
        const end = busyStart('Cerrando sesión…', 0);
        let safe = !!S && !S.dirty;
        try {
            if (running) await running;
            if (S && navigator.onLine && (valid() || (conf.refresh && await renew()))) {   // última subida, y este dispositivo sale de la lista
                leaving = true;
                const last = round(false);
                running = last.catch(() => 0).then(() => { running = null; });
                try { safe = await last && !S.dirty; } catch (e) { safe = false; }
                leaving = false;
            }
            if (clear && !safe) { showToast('No se ha borrado nada: hay cambios sin subir. Sincroniza y vuelve a intentarlo.'); return; }
            clearTimeout(timer);
            conf = {}; saveConf(true); problem = '';
            if (clear) await clean();
        } finally { end(); paint(); }
        showToast('Sesión cerrada', 'ok');
    }
    async function eraseCloud() {
        if (!valid() && !(conf.refresh && await renew())) return login();
        const end = busyStart('Eliminando…', 0);
        try {
            if (running) await running;
            clearTimeout(timer);
            for (const f of await listFiles()) await remove(f.id);
            conf = {}; saveConf(true); problem = ''; S = null;
            keep();
            showToast('Datos eliminados de Google Drive', 'ok');
        } catch (e) { showToast(e.shown ? e.message : 'No se ha podido eliminar todo. Vuelve a intentarlo.'); }
        finally { end(); paint(); }
    }
    function paint() { if (window.mAccount) window.mAccount.paint(); }

    // Solo se ve mientras no se haya puesto el identificador: da las dos direcciones exactas que pide Google
    function setupHelp() {
        const text = 'Orígenes autorizados de JavaScript:\n' + location.origin + '\n\nURIs de redireccionamiento autorizados:\n' + home();
        showConfirmModal({
            title: 'Falta el identificador de Google', message: 'Para crearlo, Google te pedirá estas dos direcciones.\n\n' + text,
            cancelText: 'Cerrar', deleteText: 'Copiar direcciones', variant: 'save',
            onConfirm: () => navigator.clipboard.writeText(text).then(() => showToast('Direcciones copiadas', 'ok'), () => showToast('No se han podido copiar'))
        });
    }

    window.mGoogle = {
        lastSync: () => (conf.on && conf.at) || 0,
        state: () => ({
            on: !!conf.on, email: conf.email || '', name: own('name') || conf.gname || (conf.email || '').split('@')[0], photo: own('photo') || conf.gphoto || '',
            ownPhoto: !!own('photo'), since: own('since') || 0, devices: (S && S.devices) || [], device: deviceId(), at: conf.at || 0,
            busy: !!running, problem, dirty: !!(S && S.dirty), expired: !valid() && !canRenew && !conf.refresh, auto: !!conf.refresh, week: !!conf.week, why: conf.why || ''
        }),
        login, signOut, eraseCloud, dropDevice, setName: (v) => setProfile('name', v), setPhoto: (v) => { if (!v || isPhoto(v)) setProfile('photo', v); },
        sync: () => { if (running) running.then(() => sync(true)); else sync(true); }
    };
    const back = window.__googleBack;
    delete window.__googleBack;
    if (back) comeBack(back).then((ok) => {
        paint();
        if (ok) { if (S.fresh) window.mAccount.open(); sync(true); } else if (conf.on) schedule(1500);
    });
    else if (conf.on) schedule(300);
})();
