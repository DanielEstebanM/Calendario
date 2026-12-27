/* Calendario (versión móvil) — gestos y ajustes que solo existen en el móvil.
   Se carga después de app.js y no modifica el comportamiento del PC. */

// ===== Festivos con dibujo y tu cumpleaños (27/12/2026) =====
// Los dibujos están en movil/festivos/ y su sitio, su letra y su color, al final de mobile.css.
(function () {
    'use strict';
    const KEY = 'mCumple';   // «mes-día-adorno»; vacío si se ha quitado
    HOLIDAYS['1-14'].key = 'valentin'; HOLIDAYS['9-31'].key = 'brujas'; HOLIDAYS['11-25'].key = 'navidad';
    _holidayYears.clear();   // app.js ya ha dibujado un mes con los nombres de antes
    const ART = ['valentin', 'brujas', 'navidad', 'ano-nuevo', 'reyes', 'padre', 'madre', 'pascua', 'cumple-1', 'cumple-2', 'cumple-3'];
    ART.forEach((k) => { IMAGE_HOLIDAYS.add(k); HOLIDAY_MODAL_CLASSES.push('holiday-modal-' + k); });

    function parse(v) {
        const m = /^(\d{1,2})-(\d{1,2})-([123])$/.exec(v || '');
        if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > new Date(2024, +m[1], 0).getDate()) return null;
        return { month: +m[1], day: +m[2], art: +m[3] };
    }
    const get = () => { try { return parse(localStorage.getItem(KEY)); } catch (e) { return null; } };

    const base = window.holidaysOfYear, years = new Map();
    window.holidaysOfYear = function (y) {
        if (years.has(y)) return years.get(y);
        const map = Object.assign({}, base(y));
        // Si el día ya era festivo, se queda con los dos nombres y sigue contando como festivo
        const put = (dt, key, name) => {
            const s = formatDate(dt), was = map[s] && map[s].key !== 'puente' ? map[s] : null;
            map[s] = { key, name: was ? was.name + ' · ' + name : name, off: !!(was && was.off), skip: !!(was && (was.skip || was.key === 'regional')) };
        };
        const redraw = (m, d, key) => { const s = formatDate(new Date(y, m, d)); if (map[s]) map[s] = Object.assign({}, map[s], { key }); };
        redraw(0, 1, 'ano-nuevo'); redraw(0, 6, 'reyes');
        put(new Date(y, 2, 19), 'padre', 'Día del Padre');
        put(easterSunday(y), 'pascua', 'Domingo de Pascua');
        put(new Date(y, 4, 1 + (7 - new Date(y, 4, 1).getDay()) % 7), 'madre', 'Día de la Madre');   // primer domingo de mayo
        const c = get();
        if (c) put(new Date(y, c.month - 1, Math.min(c.day, new Date(y, c.month, 0).getDate())), 'cumple-' + c.art, '¡Feliz cumpleaños!');   // el 29 de febrero pasa al 28
        years.set(y, map);
        return map;
    };
    const skippable = window.isSkippableHoliday;
    window.isSkippableHoliday = (d) => skippable(d) || !!(getHoliday(d) || {}).skip;

    function refresh(first) {
        years.clear();
        try {
            if (!first) renderCalendar();   // al arrancar ya lo dibuja más abajo la vista del móvil: no hace falta dos veces
            if (typeof selectedDay !== 'string' || !selectedDay) return;
            applyDayModalHoliday(selectedDay);
            if (window.mFestName) window.mFestName(selectedDay);
        } catch (e) { }
    }
    window.mBirthday = {
        get,
        set(v) {
            const text = v ? v.month + '-' + v.day + '-' + v.art : '';
            if (text && !parse(text)) return;
            try { localStorage.setItem(KEY, text); } catch (e) { }
            refresh();
        },
        // Al restaurar una copia o al sincronizar
        apply(s) { if (typeof s[KEY] === 'string') { window.mBirthday.set(parse(s[KEY])); if (window.mBirthday.paint) window.mBirthday.paint(); } }
    };
    refresh(true);
})();

// ===== Librerías de documentos: se cargan la primera vez que hacen falta (mLibs, en shim.js) =====
(function () {
    'use strict';
    const read = window.readStoredBuffer, text = window.attachmentPlainText, out = window.exportAsPdfNow;
    window.readStoredBuffer = async (file) => (await Promise.all([read(file), window.mLibs(file.ext)]))[0];
    window.attachmentPlainText = async (buf, ext) => { await window.mLibs(ext); return text(buf, ext); };
    window.exportAsPdfNow = async () => { await window.mLibs('salida').catch(() => { }); return out(); };   // si falla, avisa la propia función
})();

(function () {
    'use strict';

    // ===== Gestos de deslizar =====
    // false: deslizar a la IZQUIERDA va al siguiente (mes/día) y a la DERECHA al anterior (lo habitual).
    // true : al revés (derecha = siguiente).
    const RIGHT_SWIPE_GOES_FORWARD = false;
    const MIN_DX = 60;        // px mínimos en horizontal
    const MAX_MS = 800;       // duración máxima del gesto
    const EDGE = 24;          // zona de los bordes que se ignora (gestos del sistema y menús laterales)

    const g = (fn) => { try { return fn(); } catch (e) { return undefined; } };
    let st = null;

    function swipeContext(el) {
        const day = document.getElementById('dayEventsModal');
        if (day && day.style.display === 'flex') {
            if (el.closest('.m-swipe')) return null;   // deslizar sobre un evento lo completa o lo borra
            if (el.closest('#dayEventsModal .modal-header') || el.closest('#dayEventsModal .modal-content')) { const mc = el.closest('#dayEventsModal .modal-content'); const r = mc.getBoundingClientRect(); return (window.__lastTouchY - r.top > 58) ? 'day' : null; }
            // hoja acoplada: deslizar sobre el calendario cambia de mes
            const busy = g(() => sidebarOpen) || g(() => documentsSidebarOpen) || g(() => agendaPopupOpen) ||
                g(() => isSearchMode) || g(() => docEditorIsOpen()) ||
                document.getElementById('pdfViewerPanel').classList.contains('open');
            return (!busy && el.closest('main')) ? 'month' : null;
        }
        const blocked = g(() => anyModalOpen()) || g(() => sidebarOpen) || g(() => documentsSidebarOpen) ||
            g(() => agendaPopupOpen) || g(() => isSearchMode) || g(() => docEditorIsOpen()) ||
            document.getElementById('pdfViewerPanel').classList.contains('open');
        if (blocked) return null;
        return el.closest('main') ? 'month' : null;
    }

    document.addEventListener('touchstart', (e) => {
        st = null;
        if (e.touches.length !== 1) return;
        const t = e.touches[0], el = e.target; window.__lastTouchY = t.clientY;
        if (!el || !el.closest) return;
        if (t.clientX < EDGE || t.clientX > window.innerWidth - EDGE || t.clientY < EDGE) return;
        if (el.closest('input, textarea, select, [contenteditable="true"]')) return;
        const ctx = swipeContext(el);
        if (!ctx) return;
        st = { x: t.clientX, y: t.clientY, t: Date.now(), ctx };
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
        if (!st) return;
        const s = st; st = null;
        const t = e.changedTouches[0];
        const dx = t.clientX - s.x, dy = t.clientY - s.y;
        if (Date.now() - s.t > MAX_MS || Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 1.6) return;
        const forward = (dx > 0) === RIGHT_SWIPE_GOES_FORWARD;
        const slide = (el) => {
            if (el && el.animate) el.animate(
                [{ opacity: 0.25, transform: 'translateX(' + (dx > 0 ? -40 : 40) + 'px)' }, { opacity: 1, transform: 'none' }],
                { duration: 200, easing: 'ease-out' });
        };
        if (s.ctx === 'month') {
            document.getElementById(forward ? 'nextMonth' : 'prevMonth').click();   // la animación del mes va con la cabecera, más abajo
        } else if (s.ctx === 'day' && typeof selectedDay === 'string' && selectedDay) {
            showDayEvents(addDaysStr(selectedDay, forward ? 1 : -1));
            slide(document.getElementById('dayEventsList'));
        }
    }, { passive: true });

    // ===== Hoja de eventos acoplada bajo el calendario =====
    // El día seleccionado (por defecto hoy) muestra siempre sus eventos; se re-acopla al cerrar otras ventanas.
    const dayModal = document.getElementById('dayEventsModal');
    let dockTimer = null;
    function todayString() {
        const d = new Date(), p = (n) => String(n).padStart(2, '0');
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }
    function dockCheck() {
        clearTimeout(dockTimer);
        dockTimer = setTimeout(() => {
            if (!dayModal) return;
            const blocked = g(() => anyModalOpen()) || g(() => sidebarOpen) || g(() => documentsSidebarOpen) ||
                g(() => agendaPopupOpen) || g(() => isSearchMode) || g(() => docEditorIsOpen()) ||
                document.getElementById('pdfViewerPanel').classList.contains('open');
            if (blocked) return;
            const d = (typeof selectedDay === 'string' && selectedDay) ? selectedDay : todayString();
            g(() => showDayEvents(d));
        }, 120);
    }
    if (dayModal) {
        document.body.classList.add('m-dock');
        const mo = new MutationObserver(dockCheck);
        document.querySelectorAll('.modal').forEach(m => mo.observe(m, { attributes: true, attributeFilter: ['style', 'class'] }));
        ['upcomingSidebar', 'documentsSidebar', 'docEditorPanel', 'pdfViewerPanel', 'agendaPopup'].forEach(id => {
            const el = document.getElementById(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
        });
        const sc = document.querySelector('.calendar-container');
        if (sc) mo.observe(sc, { attributes: true, attributeFilter: ['class'] });
        dockCheck();
        // la app carga los datos de forma asíncrona: reintenta hasta que el calendario esté pintado
        let tries = 0;
        const iv = setInterval(() => {
            const t = document.getElementById('dayEventsTitle');
            if (++tries > 20 || (t && t.textContent !== 'Eventos del día')) { clearInterval(iv); return; }
            dockCheck();
        }, 400);
    }


    // ===== Color de fondo: cambio instantáneo; modo oscuro: transición =====
    let ntTimer = null, thTimer = null;
    function instant() {
        document.documentElement.classList.add('m-notrans');
        clearTimeout(ntTimer);
        ntTimer = setTimeout(() => document.documentElement.classList.remove('m-notrans'), 450);
    }
    // Cambio claro/oscuro: sin transiciones mientras se repinta (en iOS las transiciones con desenfoque van a tirones)
    function themeFade() {
        const h = document.documentElement;
        h.classList.add('m-notrans');
        clearTimeout(thTimer);
        void document.body.offsetHeight;
        // Pequeño empujón de repintado para que iOS no se quede "pillado" hasta el siguiente toque
        requestAnimationFrame(() => {
            document.body.style.opacity = '0.999';
            requestAnimationFrame(() => { document.body.style.opacity = ''; });
        });
        thTimer = setTimeout(() => h.classList.remove('m-notrans'), 200);
    }
    const dmb = document.getElementById('darkModeBtn');
    if (dmb) dmb.addEventListener('click', themeFade, true);
    document.querySelectorAll('.color-submenu-item, #colorSubmenu button').forEach((el) => el.addEventListener('click', instant, true));

    // ===== Al abrir un menú se cierra el que estuviera abierto =====
    // Ajustes es ahora una pantalla más: al abrirla se cierran las otras, y al revés.
    function closeOthers(except) {
        if (except !== 'settings') window.mSettings && window.mSettings.close();
        {
            g(() => { if (except !== 'upcoming' && sidebarOpen) closeSidebarFunc(); });
            g(() => { if (except !== 'docs' && documentsSidebarOpen) document.getElementById('closeDocumentsSidebar').click(); });
            g(() => { if (except !== 'agenda' && agendaPopupOpen) closeAgendaFunc(); });
            g(() => { closeConfigSubmenu(); });
        }
    }
    [['menuUpcoming', 'upcoming'], ['menuAgenda', 'agenda'], ['menuDocuments', 'docs'], ['menuSettings', 'settings'], ['menuAddEvent', 'add']].forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('click', (e) => {
            // Pulsar otra vez el icono de un panel abierto lo cierra (Eventos, Agenda y Documentos)
            let wasOpen = false;
            g(() => {
                if (key === 'upcoming' && sidebarOpen) { closeSidebarFunc(); wasOpen = true; }
                else if (key === 'agenda' && agendaPopupOpen) { closeAgendaFunc(); wasOpen = true; }
                else if (key === 'docs' && documentsSidebarOpen) { document.getElementById('closeDocumentsSidebar').click(); wasOpen = true; }
            });
            if (key === 'settings' && window.mSettings.isOpen()) { window.mSettings.close(); wasOpen = true; }
            if (wasOpen) { e.stopImmediatePropagation(); e.preventDefault(); return; }
            // Si ya había otro panel abierto, el cambio es instantáneo (en iOS dos paneles a pantalla completa animándose a la vez van lentos)
            if (key !== 'add' && document.body.classList.contains('m-panel-open')) {
                const h = document.documentElement;
                h.classList.add('m-swap'); clearTimeout(window.__mSwap);
                window.__mSwap = setTimeout(() => h.classList.remove('m-swap'), 300);
            }
            if (key === 'settings') {   // pantalla de Ajustes (sustituye a la fila de seis iconos)
                e.stopImmediatePropagation(); e.preventDefault();
                closeOthers('settings'); window.mSettings.open();
                return;
            }
            closeOthers(key);
        }, true);
    });
    // Al cerrarse el submenú de ajustes, se van con él los colores y el menú de importar/exportar
    (function () {
        const cs = document.getElementById('configSubmenu') || document.querySelector('.config-submenu');
        if (!cs) return;
        new MutationObserver(() => {
            if (!cs.classList.contains('open')) { g(() => closeColorSubmenu()); g(() => closeIoMenu()); }
        }).observe(cs, { attributes: true, attributeFilter: ['class'] });
    })();
    // Colores y exportar/importar comparten sitio: abrir uno cierra el otro
    const byId = (id) => document.getElementById(id);
    if (byId('bgColorBtn')) byId('bgColorBtn').addEventListener('click', () => g(() => closeIoMenu()), true);
    ['exportBtn', 'importBtn'].forEach((id) => { if (byId(id)) byId(id).addEventListener('click', () => g(() => closeColorSubmenu()), true); });

    // Fecha/hora vacías: iOS no muestra nada en estos inputs; se pinta un marcador (--:-- / dd/mm/aaaa) sobre el recuadro
    (function () {
        const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        if (!desc || !desc.get || !desc.set) return;
        const PH = { time: '--:--', date: 'dd/mm/aaaa' };
        function mark(el) {
            if (el.type !== 'date' && el.type !== 'time') return;
            const w = el.parentElement; if (!w) return;
            w.classList.add('m-ph-wrap'); w.setAttribute('data-ph', PH[el.type]);
            w.classList.toggle('m-empty', !desc.get.call(el));
        }
        const all = () => document.querySelectorAll('input[type="date"], input[type="time"]').forEach(mark);
        all();
        // la app asigna .value por código (plantillas, limpiar, editar…): se revisa a menudo mientras el formulario está abierto
        setInterval(() => { const m = document.getElementById('eventModal'); if (m && m.style.display !== 'none' && getComputedStyle(m).display !== 'none') all(); }, 250);
        ['input', 'change', 'click', 'focusout'].forEach(ev => document.addEventListener(ev, (e) => { if (e.target && e.target.matches && e.target.matches('input[type="date"], input[type="time"]')) mark(e.target); else setTimeout(all, 0); }, true));
    })();

    // ===== Título de Documentos igual que el de Agenda =====
    (function () {
        const ds = document.getElementById('documentsSidebar');
        if (!ds || ds.querySelector('.m-doc-title')) return;
        const t = document.createElement('div');
        t.className = 'm-doc-title';
        t.textContent = 'Documentos';
        ds.insertBefore(t, ds.firstChild);
    })();

    // ===== Color de cada carpeta (para su chapa) =====
    const dc = document.getElementById('documentsContent');
    if (dc) {
        const paint = () => dc.querySelectorAll('.folder-header').forEach((h) => {
            const c = h.style.backgroundColor;
            if (c && h.style.getPropertyValue('--fc') !== c) h.style.setProperty('--fc', c);
        });
        new MutationObserver(paint).observe(dc, { childList: true, subtree: true });
        paint();
    }

    // ===== Arrastrar la hoja de eventos para agrandarla =====
    (function () {
        const mc = document.querySelector('#dayEventsModal .modal-content');
        if (!mc) return;
        let drag = null;
        const MIN = 130;
        const maxH = () => Math.round(window.innerHeight - 64 - 14 - 8 - 150);
        mc.addEventListener('touchstart', (e) => {
            if (e.touches.length !== 1) return;
            const r = mc.getBoundingClientRect(), y = e.touches[0].clientY - r.top;
            if (y > 58) return;   // solo la línea de arriba y el título del día
            drag = { y: e.touches[0].clientY, h: r.height - (64 + 14 + 8) };
            mc.classList.add('m-dragging');
        }, { passive: true });
        mc.addEventListener('touchmove', (e) => {
            if (!drag) return;
            const dy = drag.y - e.touches[0].clientY;
            drag.raw = drag.h + dy;
            const h = Math.max(MIN, Math.min(maxH(), drag.h + dy));
            document.body.style.setProperty('--m-dock-h', h + 'px');
            e.preventDefault();
        }, { passive: false });
        const end = () => {
            if (drag) {
                const hide = drag.raw !== undefined && drag.raw < MIN - 50;
                drag = null; mc.classList.remove('m-dragging');
                if (hide) { document.body.style.removeProperty('--m-dock-h'); setDockHidden(true); }
            }
        };
        mc.addEventListener('touchend', end, { passive: true });
        mc.addEventListener('touchcancel', end, { passive: true });
    })();

    // ===== Documentos importados que no están en este dispositivo =====
    // El archivo de un Word/PDF importado en otro dispositivo no viaja en la copia de seguridad (.json):
    // se avisa y se ofrece añadirlo desde los archivos del móvil.
    const docs = window.__movilDocs || new Set();
    const isMissing = (f) => !!f && isAttachment(f) && !!f.stored && !docs.has(f.stored);

    function relinkDocument(file) {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.hidden = true; inp.setAttribute('data-movil-relink', '1');
        inp.accept = '.' + file.ext;
        inp.addEventListener('change', async () => {
            const f = inp.files && inp.files[0];
            inp.remove();
            if (!f) return;
            const ext = (f.name.split('.').pop() || '').toLowerCase();
            if (ext !== file.ext) { showToast('El archivo debe ser .' + file.ext + ' (como el original).'); return; }
            const res = await window.store.saveDocument({ name: f.name, data: await f.arrayBuffer() });
            if (!res || !res.ok) { showToast((res && res.error) || 'No se pudo guardar el archivo.'); return; }
            const target = files.find(x => x.id === file.id);
            if (!target) return;
            target.stored = res.stored; target.size = res.size;
            safeSave('calendarFiles', files);
            renderDocuments();
            showToast('Archivo añadido a este móvil', 'ok');
        });
        document.body.appendChild(inp);
        inp.click();
    }

    function askForFile(file) {
        showConfirmModal({
            title: 'Archivo no disponible en este móvil',
            message: '"' + file.title + '" se importó en otro dispositivo y el archivo no viaja en la copia de seguridad, ' +
                'solo su ficha. Puedes añadir aquí el mismo archivo (.' + file.ext + ') desde los archivos de tu móvil para poder abrirlo.',
            cancelText: 'Cerrar', deleteText: 'Añadir archivo', variant: 'save',
            onConfirm: () => relinkDocument(file)
        });
    }

    ['openAttachmentInApp', 'openAttachmentWith', 'openAttachment'].forEach((name) => {
        const orig = window[name];
        if (typeof orig !== 'function') return;
        window[name] = function (file) {
            if (isMissing(file)) { askForFile(file); return; }
            return orig.apply(this, arguments);
        };
    });

    // ===== Word / PDF: un solo botón de opciones que despliega «abrir con», «renombrar» y «quitar» =====
    function closeActs(except) { document.querySelectorAll('.file-item.m-open').forEach((x) => { if (x !== except) x.classList.remove('m-open'); }); }
    function setupActs(el, file) {
        const acts = el.querySelector('.file-actions');
        const old = acts && acts.querySelector('.danger');
        if (!old || !isAttachment(file)) return;
        acts.classList.add('m-acts');
        const nb = old.cloneNode(false);   // sin los listeners originales
        nb.className = 'file-action-btn danger m-opt';
        nb.title = 'Opciones';
        nb.innerHTML = '<i class="fas fa-ellipsis m-ic-opt"></i><i class="fi fi-sr-trash m-ic-del"></i>';
        nb.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (!el.classList.contains('m-open')) { closeActs(el); el.classList.add('m-open'); }
            else { el.classList.remove('m-open'); deleteAttachment(file); }
        });
        old.replaceWith(nb);
        acts.querySelectorAll('.file-action-btn:not(.m-opt)').forEach((b, i) => b.classList.add(i === 0 ? 'm-a2' : 'm-a1'));
    }
    // Al tocar fuera del documento desplegado, se vuelve a un solo botón
    document.addEventListener('pointerdown', (e) => {
        const open = document.querySelector('.file-item.m-open');
        if (open && !open.contains(e.target)) open.classList.remove('m-open');
    }, true);

    // Marca en la lista los documentos cuyo archivo no está aquí
    const origCreate = window.createFileElement;
    if (typeof origCreate === 'function') {
        window.createFileElement = function (file) {
            const el = origCreate.apply(this, arguments);
            try {
                setupActs(el, file);
                if (isMissing(file)) {
                    el.classList.add('doc-missing');
                    const d = el.querySelector('.file-description');
                    if (d) d.textContent = 'Sin archivo en este móvil · ' + d.textContent;
                }
            } catch (e) { }
            return el;
        };
        // Los documentos que ya estaban pintados se vuelven a dibujar con la marca
        try { renderDocuments(); } catch (e) { }
    }

    // ===== Ocultar / mostrar la hoja de eventos del día (con transición) =====
    function setDockHidden(v) { document.body.classList.toggle('m-dock-hidden', !!v); }
    (function () {
        const grp = document.querySelector('#dayEventsModal .day-step-group');
        if (grp && !document.getElementById('mDockHide')) {
            const b = document.createElement('button');
            b.type = 'button'; b.id = 'mDockHide'; b.className = 'day-step'; b.setAttribute('aria-label', 'Ocultar el listado de eventos');
            b.innerHTML = '<i class="fas fa-chevron-down"></i>';
            b.addEventListener('click', () => setDockHidden(true));
            grp.appendChild(b);
        }
        const cal = document.getElementById('calendar');
        if (cal) cal.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('.calendar-day')) setDockHidden(false); });
    })();

    // ===== Móvil (<= 600px): eventos como puntos (de 3 en 3, máx. 6 y "+N" encima) y festivos con punto =====
    const PHONE = window.matchMedia('(max-width: 600px)');
    const origCreateDay = window.createDayElement;
    if (typeof origCreateDay === 'function') {
        window.createDayElement = function () {
            const el = origCreateDay.apply(this, arguments);
            try { if (PHONE.matches) phoneCell(el); } catch (e) { }
            return el;
        };
        const catColor = (ev) => {
            const c = ev.categoryId ? categories.find(x => x.id === ev.categoryId) : null;
            return (c && c.type !== 'image' && c.color) ? c.color : '#999';
        };
        function phoneCell(el) {
            const dateStr = el.getAttribute('data-date');
            const tag = el.querySelector('.holiday-tag');
            if (tag) {
                tag.remove();
                const d = document.createElement('span'); d.className = 'm-fest-dot'; el.appendChild(d);
            }
            el.querySelectorAll('.events-container, .extra-events-indicator').forEach(n => n.remove());
            const list = sortEventsForDay(dateStr, getEventsForDay(dateStr));
            if (!list.length) return;
            const box = document.createElement('div'); box.className = 'm-dots';
            list.slice(0, 6).forEach(ev => {
                const dot = document.createElement('span'); dot.className = 'event-dot' + (isEventDone(ev) ? ' m-done' : ''); dot.style.backgroundColor = catColor(ev); dot.style.color = catColor(ev); box.appendChild(dot);
            });
            if (list.length > 6) { const m = document.createElement('span'); m.className = 'm-more'; m.textContent = '+' + (list.length - 6); box.appendChild(m); }
            el.appendChild(box);
        }
        const rerender = () => { try { renderCalendar(); } catch (e) { } };
        if (PHONE.addEventListener) PHONE.addEventListener('change', rerender); else if (PHONE.addListener) PHONE.addListener(rerender);
        rerender();
    }

    // ===== Festivo dentro del día (móvil): debajo de la fecha, en el listado =====
    const origShowDay = window.showDayEvents;
    if (typeof origShowDay === 'function') {
        const updateFest = (d) => {
            const mc = document.querySelector('#dayEventsModal .modal-content'); if (!mc) return;
            let f = document.getElementById('mDayFest');
            if (!f) {
                f = document.createElement('div'); f.id = 'mDayFest'; f.className = 'm-day-fest';
                const hd = mc.querySelector('.modal-header'); hd.parentNode.insertBefore(f, hd.nextSibling);
            }
            const h = g(() => getHoliday(d));
            if (h && h.name) { f.textContent = h.name; f.classList.add('on'); } else { f.textContent = ''; f.classList.remove('on'); }
        };
        window.mFestName = updateFest;
        window.showDayEvents = function (d) {
            const r = origShowDay.apply(this, arguments);
            try { updateFest(d); } catch (e) { }
            return r;
        };
        if (typeof selectedDay === 'string' && selectedDay) g(() => updateFest(selectedDay));
    }

    // ===== Invitación abierta con un enlace (…/index.html#d=…) =====
    (function () {
        const m = /[#?&]d=([A-Za-z0-9_\-]+)/.exec(location.hash + location.search);
        if (m && typeof importInviteLink === 'function') {
            importInviteLink('d=' + m[1]);
            try { history.replaceState(null, '', location.pathname); } catch (e) { }
        }
    })();
})();

// ===== Categorías fijas (dic 2026): «Cumple», además de Tareas y Planes, y un icono para las tres =====
(function () {
    'use strict';
    const OFF = 'mCatNoIcon', KEY = 'birthdays', NAME = 'Cumple';
    const ICONS = { tasks: 'fi-sr-list-check', plans: 'fi-sr-glass-cheers', [KEY]: 'fi-sr-cake-birthday' };
    const icon = (key) => '<i class="fi ' + ICONS[key] + '"></i>';
    let off = {};   // a las que se les ha quitado el icono a mano no se les vuelve a poner
    try { off = JSON.parse(localStorage.getItem(OFF)) || {}; } catch (e) { }
    LOCKED_CATEGORY_KEYS[KEY] = NAME;
    DEFAULT_CATEGORIES.push({ id: 8, name: NAME, color: '#e0469b', type: 'color', key: KEY });
    DEFAULT_CATEGORIES.forEach((c) => { if (ICONS[c.key]) c.icon = icon(c.key); });

    const base = ensureDefaultCategories;
    ensureDefaultCategories = function () {
        // Si ya había una de cumpleaños, pasa a ser la fija y conserva su color, su icono y sus eventos
        if (!categories.some((c) => c.key === KEY || String(c.name).trim().toLowerCase() === NAME.toLowerCase())) {
            const own = categories.find((c) => !c.key && /^cumple(s|a[ñn]os?)$/i.test(String(c.name).trim().normalize('NFC')));
            if (own) own.name = NAME;
        }
        let changed = base();
        categories.forEach((c) => { if (ICONS[c.key] && !c.icon && !off[c.key]) { c.icon = icon(c.key); changed = true; } });
        return changed;
    };
    document.getElementById('editCategoryForm').addEventListener('submit', () => {
        const c = categories.find((x) => x.id === editingCategoryId);
        if (!c || !ICONS[c.key]) return;
        if (editCategoryIconPreviewEl.querySelector('i, img')) delete off[c.key]; else off[c.key] = 1;
        try { localStorage.setItem(OFF, JSON.stringify(off)); } catch (e) { }
    }, true);
    if (ensureDefaultCategories()) {
        safeSave('eventCategories', categories);
        lastSnap = snapState(); undoStack.length = 0;
        renderCategorySelector(); renderCalendar(); loadUpcomingEvents();
    }
})();

// ===== Pantalla de Ajustes (dic 2026): lo esencial arriba y lo demás plegado en «Notificaciones» y «Avanzado» =====
(function () {
    'use strict';
    const LAST_BACKUP = 'mLastBackup', THEME = 'mTheme';
    const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

    const row = (id, title, sub, icon) =>
        '<button type="button" class="m-set-row" id="' + id + '">' + (icon ? '<i class="' + icon + ' m-set-ic"></i>' : '') +
        '<span class="m-set-tx"><b>' + title + '</b><small>' + sub + '</small></span><i class="fas fa-chevron-right m-set-go"></i></button>';

    const el = document.createElement('div');
    el.id = 'mSettings';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'Ajustes');
    el.innerHTML =
        '<div class="m-set-scroll"><h2 class="m-set-title">Ajustes</h2><button type="button" class="m-set-x" aria-label="Cerrar"><i class="fas fa-times"></i></button>' +
        '<section class="m-set-card m-set-pad"><h3>Copia de seguridad</h3><p id="mSetBackupTxt"></p>' +
        '<button type="button" class="m-set-main" id="mSetBackup"><i class="fi fi-sr-file-download"></i>Guardar copia ahora</button>' +
        '<button type="button" class="m-set-main m-set-soft" id="mSetRestore">Restaurar una copia</button>' +
        '<small class="m-set-note">Lleva tus eventos, documentos, Word, PDF y ajustes. Guárdala fuera del móvil, por ejemplo en iCloud Drive o Google Drive.</small></section>' +
        '<section class="m-set-card m-set-pad"><h3>Apariencia</h3>' +
        '<div class="m-set-seg" role="group" aria-label="Tema"><span class="m-set-pill"></span>' +
        '<button type="button" data-theme-opt="light">Claro</button><button type="button" data-theme-opt="dark">Oscuro</button><button type="button" data-theme-opt="auto">Automático</button></div>' +
        '<div class="m-set-colors" role="group" aria-label="Color de fondo"><span class="m-set-ring"></span></div></section>' +
        '<section class="m-set-card"><button type="button" class="m-set-row m-set-adv" id="mSetBirth" aria-expanded="false" aria-controls="mSetBirthBox">' +
        '<span class="m-set-tx"><b>Tu cumpleaños</b><small id="mBirthTxt"></small></span><i class="fas fa-chevron-down m-set-go"></i></button><div id="mSetBirthBox" class="m-set-fold"><div><div class="m-birth">' +
        '<span class="m-birth-lb" id="mBirthDayLb">Día</span><span class="m-birth-lb" id="mBirthMonthLb">Mes</span>' +
        '<button type="button" class="m-birth-sel" id="mBirthDay" aria-labelledby="mBirthDayLb mBirthDay" aria-haspopup="dialog" aria-expanded="false"><b></b><i class="fas fa-chevron-down"></i></button><button type="button" class="m-birth-sel" id="mBirthMonth" aria-labelledby="mBirthMonthLb mBirthMonth" aria-haspopup="dialog" aria-expanded="false"><b></b><i class="fas fa-chevron-down"></i></button>' +
        '<div class="m-birth-art" role="group" aria-label="Adorno"></div>' +
        '<button type="button" class="m-set-main" id="mBirthSave">Guardar</button><button type="button" class="m-set-main m-set-soft" id="mBirthDrop">Quitar</button></div></div></div></section>' +
        '<section class="m-set-card"><button type="button" class="m-set-row m-set-adv" id="mSetNoti" aria-expanded="false" aria-controls="mSetNotiBox">' +
        '<span class="m-set-tx"><b>Notificaciones</b></span><i class="fas fa-chevron-down m-set-go"></i></button><div id="mSetNotiBox" class="m-set-fold"><div>' +
        '<button type="button" class="m-set-row" id="mSetSound" role="switch">' +
        '<span class="m-set-tx"><b>Sonido de avisos</b><small>Los avisos llegan con la app abierta</small></span><span class="m-set-switch"></span></button></div></div></section>' +
        '<section class="m-set-card"><button type="button" class="m-set-row m-set-adv" id="mSetAdv" aria-expanded="false" aria-controls="mSetAdvBox">' +
        '<span class="m-set-tx"><b>Avanzado</b></span><i class="fas fa-chevron-down m-set-go"></i></button><div id="mSetAdvBox" class="m-set-fold"><div>' +
        row('mSetImport', 'Importar eventos', 'Archivo .ics de Google, Apple u Outlook') +
        row('mSetExport', 'Exportar solo los eventos', 'Archivo .ics para otro calendario') +
        row('mSetSync', 'Sincronizar con el PC', '') +
        '</div></div></section></div>';
    document.body.appendChild(el);
    const $ = (id) => document.getElementById(id);

    // ---- Textos y estados ----
    function backupText() {
        const t = Number(read(LAST_BACKUP));
        if (!t) return 'Todavía no has guardado ninguna copia en este móvil';
        const d = new Date(t), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
        const days = Math.round((day(new Date()) - day(d)) / 864e5);
        const when = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
        return 'Última copia: ' + when + ', ' + (days <= 0 ? 'hoy' : days === 1 ? 'ayer' : 'hace ' + days + ' días');
    }
    function syncText() {
        if (!(window.ghSync && window.ghSync.active())) return 'Sin activar. Usa tu cuenta de GitHub';
        let at = null;
        try { at = JSON.parse(read('calGhSync')).at; } catch (e) { }
        return at ? 'Activada. Último intercambio: ' + new Date(at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Activada con GitHub';
    }
    // Marca la opción elegida; --i es su posición, y con ella la marca se desliza (como la del menú de abajo)
    function select(group, isOn) {
        const g = el.querySelector(group);
        g.querySelectorAll('button').forEach((b, i) => {
            const on = isOn(b);
            b.setAttribute('aria-pressed', String(on));
            if (on) g.style.setProperty('--i', i);
        });
    }
    function paint() {
        $('mSetBackupTxt').textContent = backupText();
        if (window.mAccount) window.mAccount.paint();
        $('mSetSync').querySelector('small').textContent = syncText();
        const theme = ['auto', 'light', 'dark'].includes(read(THEME)) ? read(THEME) : (isDarkMode ? 'dark' : 'light');
        select('.m-set-seg', (b) => b.dataset.themeOpt === theme);
        select('.m-set-colors', (b) => b.dataset.color === bgColorName);
        $('mSetSound').setAttribute('aria-checked', String(!!notifSoundOn));
    }

    // ---- Copia de seguridad completa: un solo .json con los datos, los Word/PDF y los ajustes ----
    // Sigue siendo el formato de siempre (version 1) con dos apartados más, así que la app del PC también lo abre.
    const MAX_DOCS = 100 * 1024 * 1024;   // con esto el archivo no pasa del máximo que admite el PC (150 MB)
    const SETTINGS = [THEME, 'darkMode', 'bgColor', 'notifSound', 'inviteWebBase', 'mAgendaView', 'mCumple'];
    const isDoc = (f) => !!f && f.kind === 'attachment' && typeof f.stored === 'string';
    const here = (f) => (window.__movilDocs || new Set()).has(f.stored);
    const toBase64 = (buf) => new Promise((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(r.error);
        r.readAsDataURL(new Blob([buf]));
    });
    const fromBase64 = (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
    const nDocs = (n) => n + (n === 1 ? ' documento' : ' documentos');

    async function buildBackup() {
        const settings = {};
        SETTINGS.forEach((k) => { const v = read(k); if (v !== null) settings[k] = v; });
        const main = JSON.stringify(Object.assign({}, getFilePayload(), { settings }));
        const parts = [main.slice(0, -1), ',"attachments":['];
        let used = 0, n = 0, left = 0;
        // Primero los pequeños: si no caben todos, que entren los más posibles
        for (const f of files.filter(isDoc).sort((a, b) => (a.size || 0) - (b.size || 0))) {
            const r = here(f) ? await window.store.readDocument(f.stored) : null;
            if (!r || !r.ok || used + r.data.byteLength > MAX_DOCS) { left++; continue; }
            used += r.data.byteLength;
            parts.push((n++ ? ',' : '') + JSON.stringify({ stored: f.stored, ext: f.ext }).slice(0, -1) + ',"data":"', await toBase64(r.data), '"}');
        }
        parts.push(']}');
        const name = 'calendario-backup-' + formatDate(new Date()) + '.json';
        return { file: new File(parts, name, { type: 'application/json' }), left };
    }
    // La fecha solo se anota cuando el archivo ha salido de la app
    function saved(b, text) {
        write(LAST_BACKUP, String(Date.now()));
        paint();
        if (!b.left) { showToast(text, 'ok'); return; }
        showConfirmModal({
            title: 'Copia guardada, con una falta',
            message: nDocs(b.left) + ' Word o PDF no ' + (b.left === 1 ? 'va' : 'van') + ' en la copia: el archivo no está en este móvil o no cabe (máximo 100 MB entre todos). Lo demás está completo.',
            cancelText: 'Cerrar', deleteText: 'Entendido', variant: 'save'
        });
    }
    function downloadBackup(b) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b.file); a.download = b.file.name; a.style.display = 'none';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        saved(b, 'Copia guardada en Descargas');
    }
    const touch = window.matchMedia('(pointer: coarse)');
    async function deliver(b, again) {
        const data = { files: [b.file] };
        if (!touch.matches || !navigator.share || !navigator.canShare || !navigator.canShare(data)) return downloadBackup(b);
        const fresh = again || !!(navigator.userActivation && navigator.userActivation.isActive);
        try { await navigator.share(data); } catch (e) {
            if (e && e.name === 'AbortError') { showToast('No se ha guardado la copia'); return; }
            // Con el toque reciente, el motivo es que el navegador no comparte .json (Android): se descarga.
            // Si preparar la copia ha tardado, el móvil pide otro toque para abrir la hoja de compartir.
            if (fresh || !e || e.name !== 'NotAllowedError') return downloadBackup(b);
            showConfirmModal({
                title: 'Tu copia está lista', message: 'Elige dónde guardarla: en Archivos, en tu nube o en un chat contigo.',
                cancelText: 'Cancelar', deleteText: 'Guardar copia', variant: 'save',
                onConfirm: () => deliver(b, true), onCancel: () => showToast('No se ha guardado la copia')
            });
            return;
        }
        saved(b, 'Copia guardada');
    }
    let making = false;
    window.exportJSON = async function () {
        if (making) return;
        making = true;
        const end = busyStart('Preparando la copia…');
        let b;
        try { b = await buildBackup(); } finally { end(); making = false; }
        await deliver(b, false);
    };
    $('mSetBackup').addEventListener('click', () => {
        window.exportJSON().catch((err) => { console.error(err); showToast('No se pudo guardar la copia'); });
    });

    // ---- Restaurar: los Word/PDF y los ajustes se apartan y lo demás sigue el camino de siempre ----
    $('mSetRestore').addEventListener('click', () => $('importFile').click());

    function applySettings(s) {
        const v = (k) => (typeof s[k] === 'string' ? s[k] : null);
        const theme = v(THEME);
        if (['light', 'dark', 'auto'].includes(theme)) write(THEME, theme);
        if (theme || v('darkMode')) applyDarkMode(theme === 'auto' ? systemDark.matches : theme ? theme === 'dark' : v('darkMode') === 'true');
        if (v('bgColor') && Object.prototype.hasOwnProperty.call(bgColors, v('bgColor'))) applyBgColor(v('bgColor'));
        if (v('notifSound')) { notifSoundOn = v('notifSound') !== 'false'; write('notifSound', String(notifSoundOn)); }
        if (v('inviteWebBase')) setInviteWebBase(v('inviteWebBase'));
        if (['3', '7'].includes(v('mAgendaView'))) write('mAgendaView', v('mAgendaView'));
        window.mBirthday.apply(s);
        if (window.mDailyApply) window.mDailyApply(s);   // movil/posponer.js
        paint();
    }
    async function restoreDocs(list) {
        if (!list.length) return;
        const end = busyStart('Restaurando documentos…', 0);
        let failed = 0;
        try {
            for (const d of list) {
                let r = null;
                try { r = await window.store.restoreDocument({ stored: d.stored, ext: d.ext, data: fromBase64(d.data) }); } catch (e) { console.error(e); }
                if (!r || !r.ok) failed++;
            }
        } finally { end(); }
        if (failed) showToast(nDocs(failed) + ' Word o PDF no se ' + (failed === 1 ? 'ha' : 'han') + ' podido restaurar. Puede que falte espacio en el móvil.');
    }

    const input = $('importFile'), basePlan = window.planMerge;
    let pass = false, endImport = null;
    document.addEventListener('change', async (e) => {
        if (e.target !== input) return;
        if (pass) { pass = false; return; }
        const f = input.files[0];
        if (!f || !/\.json$/i.test(f.name) || !f.size) return;   // esos avisos ya los da la app
        e.stopImmediatePropagation();
        const end = busyStart('Leyendo la copia…');
        let raw = null;
        try { raw = JSON.parse((await f.text()).replace(/^\uFEFF/, '')); } catch (err) { } finally { end(); }
        let out = f, docs = [], settings = null;
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            const list = Array.isArray(raw.files) ? raw.files.filter(isDoc) : [];
            const used = new Set(list.map((x) => x.stored));
            const inside = (Array.isArray(raw.attachments) ? raw.attachments : []).filter((d) => d && typeof d.data === 'string' && used.has(d.stored));
            const carried = new Set(inside.map((d) => d.stored));
            docs = inside.filter((d) => !here(d));
            // Si la copia no trae un archivo que aquí sí está (mismo documento, otro identificador), se conserva el de aquí
            list.forEach((x) => {
                if (here(x) || carried.has(x.stored)) return;
                const mine = files.find((y) => y.id === x.id && isDoc(y) && y.ext === x.ext && here(y));
                if (mine) { x.stored = mine.stored; x.size = mine.size; }
            });
            if (raw.settings && typeof raw.settings === 'object') settings = raw.settings;
            delete raw.attachments; delete raw.settings;
            out = new File([JSON.stringify(raw)], f.name, { type: 'application/json' });
            const ready = new Set([...carried, ...list.filter(here).map((x) => x.stored)]);
            window.planMerge = function (d) {   // los documentos cuyo archivo viene en la copia también se fusionan
                const plan = basePlan.apply(this, arguments);
                plan.files = mergeById(files, d.files, (x) => isDoc(x) && !ready.has(x.stored));
                return plan;
            };
        }
        // La app pregunta con su ventana de siempre; al aceptar se guardan antes los archivos
        if (endImport) endImport();
        const ask = window.showConfirmModal;
        endImport = () => { window.showConfirmModal = ask; window.planMerge = basePlan; endImport = null; };
        window.showConfirmModal = function (o) {
            endImport();
            const replace = (fn) => async () => { await restoreDocs(docs); fn(); if (settings) applySettings(settings); };
            const merges = !!o.onAlt;   // con tres botones, el principal fusiona y el otro sustituye
            const n = Object.assign({}, o);
            if (o.onConfirm) n.onConfirm = merges ? async () => { await restoreDocs(docs); o.onConfirm(); } : replace(o.onConfirm);
            if (o.onAlt) n.onAlt = replace(o.onAlt);
            if (settings && o.onConfirm) n.message += merges ? ' Al sobrescribir también se ponen el tema y los ajustes de la copia.' : ' También se ponen el tema y los ajustes de la copia.';
            return ask.call(this, n);
        };
        const dt = new DataTransfer();
        dt.items.add(out);
        pass = true;
        input.files = dt.files;
        if (pass) input.dispatchEvent(new Event('change', { bubbles: true }));
    }, true);

    $('mSetSync').addEventListener('click', () => $('syncBtn').click());

    // ---- Tema y color: el aspecto anterior se funde con el nuevo ----
    // Se funden dos imágenes de la pantalla en vez de animar cada color: con desenfoques, en iOS iba a tirones
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    let noAnim = null, turn = 0;
    function still(fn) {
        root.classList.add('m-notrans');
        clearTimeout(noAnim);
        fn();
        noAnim = setTimeout(() => root.classList.remove('m-notrans'), 250);
    }
    function fade(fn, tapped) {
        const change = () => { still(fn); paint(); };
        if (calm.matches) return change();
        const me = ++turn;
        if (document.startViewTransition) {
            // Los selectores quedan fuera del fundido, para que su marca se vea deslizarse
            root.classList.toggle('m-fade-set', !!tapped);
            const t = document.startViewTransition(change);
            t.ready.catch(() => { });   // otro toque seguido la interrumpe: no es un error
            t.finished.catch(() => { }).then(() => { if (me === turn) root.classList.remove('m-fade-set'); });
            return;
        }
        // iOS anterior al 18: un velo del color del tema tapa el cambio
        change();
        const veil = document.createElement('div');
        veil.className = 'm-veil';
        document.body.appendChild(veil);
        veil.addEventListener('animationend', () => veil.remove());
    }
    el.querySelectorAll('[data-theme-opt]').forEach((b) => b.addEventListener('click', () => {
        const v = b.dataset.themeOpt;
        write(THEME, v);
        paint();   // la marca se mueve ya; el modo cambia cuando la animación tapa la pantalla
        setDark(v === 'auto' ? systemDark.matches : v === 'dark');
    }));
    // Cambio de modo: se repite la animación de inicio. Si el aspecto ya es ese (automático y oscuro, por ejemplo), nada
    function setDark(dark) {
        if (dark === isDarkMode) return;
        const change = () => { still(() => applyDarkMode(dark)); paint(); };
        if (calm.matches || document.getElementById('mIntro')) return change();
        window.mIntroAgain(dark, change);
    }
    // Con la app en segundo plano, iOS cambia de modo un instante para sus capturas: se mira al volver
    const onSystem = () => { if (!document.hidden && read(THEME) === 'auto') setDark(systemDark.matches); };
    document.addEventListener('visibilitychange', onSystem);
    if (systemDark.addEventListener) systemDark.addEventListener('change', onSystem); else systemDark.addListener(onSystem);

    const colors = el.querySelector('.m-set-colors');
    Object.keys(bgColors).forEach((key) => {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.color = key; b.setAttribute('aria-label', bgColors[key].name);
        const dot = document.createElement('span');
        dot.style.background = (/color:\s*(rgb\([^)]*\))/.exec(bgColors[key].icon) || [])[1] || 'rgb(' + bgColors[key].color2 + ')';
        b.appendChild(dot);
        b.addEventListener('click', () => fade(() => applyBgColor(key), true));
        colors.appendChild(b);
    });

    $('mSetSound').addEventListener('click', () => { $('notifSoundBtn').click(); paint(); });

    el.querySelector('.m-set-x').addEventListener('click', () => window.mSettings.close());

    // ---- Apartados plegados: Tu cumpleaños, Notificaciones y Avanzado ----
    ['mSetBirth', 'mSetNoti', 'mSetAdv'].forEach((id) => {
        const head = $(id), fold = $(id + 'Box'), isOpen = () => head.getAttribute('aria-expanded') === 'true';
        fold.inert = true;
        head.addEventListener('click', () => {
            const open = !isOpen();
            head.setAttribute('aria-expanded', String(open));
            fold.inert = !open;
            if (!open) return;
            // La pantalla baja a la vez que se abre: hasta ver todo el apartado o, si no cabe, hasta dejar su título arriba
            const box = el.firstChild, t0 = performance.now(), from = box.scrollTop;
            const follow = (t) => {
                const k = Math.min(1, Math.max(0, t - t0) / 350), edge = box.getBoundingClientRect(), card = head.parentElement.getBoundingClientRect();
                const top = card.top - edge.top - parseFloat(getComputedStyle(box).paddingTop), below = id === 'mSetAdv' ? box.scrollHeight - box.clientHeight - box.scrollTop : card.bottom - edge.bottom + 110;
                const goal = box.scrollTop + Math.max(0, Math.min(top, below));
                box.scrollTop = from + (Math.max(from, goal) - from) * (1 - Math.pow(1 - k, 3));
                if (k < 1 && isOpen()) requestAnimationFrame(follow);
            };
            requestAnimationFrame(follow);
        });
    });
    // ---- Tu cumpleaños: día, mes y adorno ----
    (function () {
        const day = $('mBirthDay'), month = $('mBirthMonth'), arts = el.querySelector('.m-birth-art'), save = $('mBirthSave'), drop = $('mBirthDrop');
        const names = Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString('es-ES', { month: 'long' }));
        const cap = (t) => t[0].toUpperCase() + t.slice(1);
        let art = 1, d = 0, m = 0;   // 0: sin elegir
        // El selector usa la misma ventanita que las fechas de los eventos (.dt-popup), sin año: los días o los meses
        const pop = document.createElement('div');
        let from = null;
        pop.className = 'dt-popup m-birth-pop'; pop.setAttribute('role', 'dialog');
        document.body.append(pop);
        const place = () => {
            const r = from.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, up = r.top - h - 6;
            const top = r.bottom + 6 + h <= innerHeight - 8 ? r.bottom + 6 : (up >= 8 ? up : Math.max(8, innerHeight - h - 8));
            pop.style.top = top + 'px'; pop.style.left = Math.max(8, Math.min(r.left, month.getBoundingClientRect().right - w)) + 'px';
        };
        const shut = () => { if (!from) return; from.setAttribute('aria-expanded', 'false'); pop.classList.remove('visible'); from = null; };
        const openPop = (btn, byKey) => {
            if (from === btn) { shut(); return; }
            shut();
            const isDay = btn === day, last = m ? new Date(2024, m, 0).getDate() : 31, grid = document.createElement('div');
            grid.className = isDay ? 'dt-grid' : 'dt-months';
            (isDay ? Array.from({ length: 31 }, (_, i) => i + 1) : names).forEach((t, i) => {
                const o = document.createElement('button'), on = i + 1 === (isDay ? d : m);
                o.type = 'button'; o.className = (isDay ? 'dt-day' : 'dt-month') + (on ? ' sel' : ''); o.textContent = isDay ? t : cap(t).slice(0, 3);
                o.setAttribute('aria-pressed', String(on));
                if (!isDay) o.setAttribute('aria-label', t);
                if (isDay && t > last) { o.classList.add('disabled'); o.disabled = true; }
                o.addEventListener('click', () => {
                    if (isDay) d = i + 1; else { m = i + 1; if (d > new Date(2024, m, 0).getDate()) d = 0; }
                    shut(); mark();
                    if (byKey) btn.focus();
                });
                grid.append(o);
            });
            pop.replaceChildren(grid); pop.setAttribute('aria-label', isDay ? 'Día' : 'Mes');
            from = btn; btn.setAttribute('aria-expanded', 'true');
            place(); pop.classList.add('visible');
            if (byKey) (grid.querySelector('.sel') || grid.firstChild).focus({ preventScroll: true });
        };
        [day, month].forEach((b) => b.addEventListener('click', (e) => openPop(b, e.detail === 0)));
        document.addEventListener('mousedown', (e) => { if (from && !pop.contains(e.target) && !from.contains(e.target)) shut(); }, true);
        document.addEventListener('keydown', (e) => { if (from && e.key === 'Escape') { const b = from; e.preventDefault(); e.stopImmediatePropagation(); shut(); b.focus(); } }, true);
        window.addEventListener('scroll', (e) => { if (!from || pop.contains(e.target)) return; const r = from.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) shut(); else place(); }, true);
        window.addEventListener('resize', shut);
        // Al cerrar Ajustes o plegar el apartado, la ventanita se va con ellos
        new MutationObserver(() => { if (!el.classList.contains('open') || $('mSetBirth').getAttribute('aria-expanded') !== 'true') shut(); }).observe(el, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-expanded'] });
        ['Tarta', 'Globos', 'Regalo'].forEach((n, i) => {
            const b = document.createElement('button');
            b.type = 'button'; b.innerHTML = '<span class="m-birth-' + (i + 1) + '"></span>' + n;
            b.addEventListener('click', () => { art = i + 1; mark(); });
            arts.append(b);
        });
        function mark() {
            [...arts.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === art)));
            const c = window.mBirthday.get();
            day.firstChild.textContent = d || 'Elige'; month.firstChild.textContent = m ? cap(names[m - 1]) : 'Elige';
            save.disabled = !d || !m || !!(c && c.day === d && c.month === m && c.art === art);
        }
        function show() {
            const c = window.mBirthday.get();
            m = c ? c.month : 0; d = c ? c.day : 0; art = c ? c.art : 1;
            $('mBirthTxt').textContent = c ? 'El ' + c.day + ' de ' + names[c.month - 1] : 'Ese día saldrá adornado todos los años';
            drop.hidden = !c;
            mark();
        }
        save.addEventListener('click', () => { window.mBirthday.set({ day: d, month: m, art }); show(); showToast('Cumpleaños guardado', 'ok'); });
        drop.addEventListener('click', () => { window.mBirthday.set(null); show(); showToast('Cumpleaños quitado'); });
        window.mBirthday.paint = show;
        show();
    })();
    $('mSetImport').addEventListener('click', () => $('importIcsFile').click());
    $('mSetExport').addEventListener('click', () => exportICS());

    // Al cerrar la ventana de sincronización se actualiza el texto de la fila
    new MutationObserver(() => { if (window.mSettings.isOpen()) paint(); }).observe($('ghSyncModal'), { attributes: true, attributeFilter: ['style'] });

    window.mSettings = {
        isOpen: () => el.classList.contains('open'),
        open: () => { still(paint); window.mBirthday.paint(); el.firstChild.scrollTop = 0; el.classList.add('open'); },
        close: () => el.classList.remove('open'),
        keys: SETTINGS, apply: applySettings, backupText   // los usan también google.js y account.js
    };
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && window.mSettings.isOpen() && !anyModalOpen()) window.mSettings.close();
    });
})();

// ===== Paneles a pantalla completa abiertos: lo de detrás no necesita su propio desenfoque =====
(function () {
    const ids = ['upcomingSidebar', 'agendaPopup', 'documentsSidebar', 'mSettings'];
    const f = () => document.body.classList.toggle('m-panel-open', ids.some((id) => document.getElementById(id).classList.contains('open')));
    ids.forEach((id) => new MutationObserver(f).observe(document.getElementById(id), { attributes: true, attributeFilter: ['class'] }));
    f();
})();

// ===== Buscador (móvil) =====
(function () {
    'use strict';
    const phone = window.matchMedia('(max-width: 600px)');

    // Al cerrar la búsqueda la app centraba «hoy» desplazando la página, y la cabecera quedaba bajo la hora del iPhone
    document.getElementById('closeSearch').addEventListener('click', () => {
        if (!phone.matches) return;
        const today = document.querySelector('#calendar .calendar-day.today');
        if (today) today.scrollIntoView = () => { };
        window.scrollTo(0, 0);
    });

    // Transición: se apunta dónde está cada pieza, la página cambia de una vez y cada pieza se desliza desde donde estaba.
    // Solo se mueven transform y opacity, así el móvil no tiene que recolocar nada en cada fotograma.
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const parts = ['weekdays', 'weekdaysMobile', 'calendar', 'mSearchList'], root = document.documentElement;
    let before = null, calmDown = null;
    const look = () => parts.map((id) => { const e = document.getElementById(id); return e && e.offsetHeight ? e.getBoundingClientRect().top : null; });
    function glide() {
        if (before || !phone.matches || calm.matches) return;
        before = { at: look(), mode: isSearchMode };
        root.classList.add('m-seek');
        clearTimeout(calmDown); calmDown = setTimeout(() => root.classList.remove('m-seek'), 650);
        requestAnimationFrame(() => {   // antes de pintar: el salto no llega a verse
            const was = before.at, swap = before.mode !== isSearchMode, now = look();
            before = null;
            parts.forEach((id, i) => {
                if (now[i] === null) return;
                const e = document.getElementById(id), fresh = swap || was[i] === null;
                e.getAnimations().forEach((a) => a.cancel());   // una sola animación por pieza: dos a la vez no las mueve la gráfica
                let by = was[i] === null ? 0 : was[i] - now[i];
                if (Math.abs(by) > 160) by = 0;
                if (fresh && !by) by = 28;                      // lo que aparece nuevo sube un poco mientras se aclara
                if (!by && !fresh) return;
                // La pequeña espera es para el teclado: el iPhone lo prepara justo al tocar la lupa y se comía el principio
                e.animate([{ transform: 'translateY(' + by + 'px)', opacity: fresh ? 0 : 1 }, { transform: 'none', opacity: 1 }],
                    { duration: fresh ? 380 : 460, delay: 50, fill: 'backwards', easing: 'cubic-bezier(.35, 0, .15, 1)' });
            });
        });
    }
    ['searchToggle', 'closeSearch'].forEach((id) => document.getElementById(id).addEventListener('click', glide, true));
    ['enterSearchMode', 'exitSearchMode', 'clearSearchResults'].forEach((n) => {
        const run = window[n];
        window[n] = function () { if (n !== 'enterSearchMode' || !isSearchMode) glide(); return run.apply(this, arguments); };
    });

    // Lista con los eventos encontrados: las casillas del móvil solo tienen puntos y no dicen cuál es
    const cal = document.getElementById('calendar');
    const box = document.createElement('div');
    box.id = 'mSearchList';
    cal.parentNode.insertBefore(box, cal.nextSibling);
    const MAX = 50;

    function nextDate(ev, today) {
        if (!ev.repeat) return ev.start;
        const o = eventOccurrences(ev, today, addDaysStr(today, 370))[0];
        return o ? o.start : ev.start;
    }
    function render(list) {
        box.textContent = '';
        const today = formatDate(new Date());
        const items = list.map((ev) => ({ ev, date: nextDate(ev, today) }));
        const past = (i) => (i.ev.end && !i.ev.repeat ? i.ev.end : i.date) < today;
        // Primero lo que viene (de antes a después) y luego lo pasado (lo más reciente primero)
        items.sort((a, b) => (past(a) - past(b)) || (past(a) ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) ||
            String(a.ev.startTime || '').localeCompare(String(b.ev.startTime || '')));
        const h = document.createElement('p');
        h.className = 'm-sr-count';
        h.textContent = list.length === 1 ? '1 evento encontrado' : list.length + ' eventos encontrados';
        box.appendChild(h);
        items.slice(0, MAX).forEach(({ ev, date }) => {
            const cat = ev.categoryId ? categories.find((c) => c.id === ev.categoryId) : null;
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'm-sr-item';
            const dot = document.createElement('span');
            dot.className = 'm-sr-dot';
            dot.style.background = (cat && cat.type !== 'image' && cat.color) || '#999';
            const tx = document.createElement('span'); tx.className = 'm-sr-tx';
            const t = document.createElement('b'); t.textContent = ev.title;
            const s = document.createElement('small');
            const d = parseD(date);
            const opts = { weekday: 'short', day: 'numeric', month: 'long' };
            if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
            s.textContent = d.toLocaleDateString('es-ES', opts) +
                (ev.startTime ? ', ' + ev.startTime.slice(0, 5) + (ev.endTime ? ' - ' + ev.endTime.slice(0, 5) : '') : '');
            tx.appendChild(t); tx.appendChild(s);
            b.appendChild(dot); b.appendChild(tx);
            b.addEventListener('click', () => {
                document.body.classList.remove('m-dock-hidden');
                goToEventAndGlow(ev.id, date);
                window.scrollTo(0, 0);
            });
            box.appendChild(b);
        });
        if (items.length > MAX) {
            const more = document.createElement('p');
            more.className = 'm-sr-count';
            more.textContent = 'Y ' + (items.length - MAX) + ' más. Escribe algo más para afinar.';
            box.appendChild(more);
        }
    }
    const origPaint = window.paintSearchResults;
    window.paintSearchResults = function (list) { render(list); return origPaint.apply(this, arguments); };
    const origNone = window.showNoSearchResults;
    window.showNoSearchResults = function () { box.textContent = ''; return origNone.apply(this, arguments); };

    // Al ir a un evento (búsqueda o aviso) se cierra Ajustes si estaba abierto
    const origGo = window.goToEventAndGlow;
    window.goToEventAndGlow = function () { window.mSettings.close(); return origGo.apply(this, arguments); };
})();

// ===== Aviso al guardar un evento que coincide en hora con otro =====
(function () {
    'use strict';
    const form = document.getElementById('eventForm');
    const val = (id) => document.getElementById(id).value;
    const DAYS = 60;   // en eventos que se repiten se miran los próximos 60 días
    let confirmed = false;

    const mins = (day, base, time) => dayDiff(base, day) * 1440 + Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    function range(o, base) {
        const a = mins(o.start, base, o.startTime);
        const b = o.endTime ? mins(o.end || o.start, base, o.endTime) : a;
        return [a, Math.max(b, a + 1)];   // sin hora de fin cuenta como un instante
    }
    function candidate() {
        const start = val('eventStart'), end = val('eventEnd');
        const ev = { start, end: end && end !== start ? end : null, startTime: val('eventStartTime') || null, endTime: val('eventEndTime') || null };
        ev.repeat = ev.end ? null : (val('eventRepeat') || null);
        ev.repeatUntil = ev.repeat && ev.repeat !== 'monthWeekly' ? (val('eventRepeatUntil') || null) : null;
        if (ev.repeat) { ev.repeatExcept = [...repeatExceptSet]; ev.repeatSkipHolidays = reSkipEl.checked; }
        return ev;
    }
    function findClashes(ev) {
        const from = ev.start, to = addDaysStr(ev.end || ev.start, ev.repeat ? DAYS : 0);
        const mine = eventOccurrences(ev, from, to).map((o) => range(o, from));
        const out = [];
        events.forEach((other) => {
            if (other.id === editingEventId || !other.startTime) return;
            const hit = eventOccurrences(other, from, to).find((o) => {
                if (isEventDone(o)) return false;
                const [a, b] = range(o, from);
                return mine.some(([c, d]) => a < d && c < b);
            });
            if (hit) out.push(hit);
        });
        return out;
    }
    const sameTime = (a, b) => ['start', 'end', 'startTime', 'endTime', 'repeat', 'repeatUntil'].every((k) => (a[k] || null) === (b[k] || null));

    document.addEventListener('submit', (e) => {
        if (e.target !== form) return;
        // Ya se guardó y el formulario está cerrado: un segundo envío crearía el evento otra vez
        if (getComputedStyle(document.getElementById('eventModal')).display === 'none') { e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (confirmed) { confirmed = false; return; }
        let clashes = [];
        try {
            const ev = candidate();
            if (!ev.start || !ev.startTime || !val('eventTitle').trim() || validateEventForm()) return;   // los errores los enseña la app
            const old = editingEventId && events.find((x) => x.id === editingEventId);
            if (old && sameTime(old, ev)) return;   // solo se ha cambiado el texto, la categoría…
            clashes = findClashes(ev).map((o) => '«' + o.title + '» (' +
                (o.start !== ev.start ? parseD(o.start).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ', ' : '') +
                o.startTime.slice(0, 5) + (o.endTime ? ' - ' + o.endTime.slice(0, 5) : '') + ')');
        } catch (err) { console.error(err); return; }   // ante cualquier problema, se guarda como siempre
        if (!clashes.length) return;
        e.preventDefault(); e.stopImmediatePropagation();
        showConfirmModal({
            title: 'Coincide con otro evento',
            message: 'A esa hora ya tienes ' + clashes.slice(0, 3).join(', ') + (clashes.length > 3 ? ' y ' + (clashes.length - 3) + ' más' : '') + '.',
            cancelText: 'Cambiar la hora', deleteText: 'Guardar igual', variant: 'save',
            onConfirm: () => {
                confirmed = true;
                if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
                confirmed = false;
            }
        });
    }, true);
})();

// ===== Barra inferior: marca el botón del panel abierto (.m-sel) y desliza un recuadro hasta él =====
(function () {
    const map = [['menuUpcoming', 'upcomingSidebar'], ['menuAgenda', 'agendaPopup'], ['menuDocuments', 'documentsSidebar'], ['menuSettings', 'mSettings'], ['menuAddEvent', 'eventModal']];
    const menu = document.querySelector('.left-menu');
    if (!menu) return;
    const pill = document.createElement('span');
    pill.className = 'm-sel-pill';
    menu.insertBefore(pill, menu.firstChild);
    const isOpen = (el) => !!el && (el.id === 'eventModal' ? getComputedStyle(el).display !== 'none' : (el.classList.contains('open') || el.classList.contains('active') || el.classList.contains('show')));
    let wasOn = false;
    function place(animate) {
        const sel = menu.querySelector('.left-menu-icon.m-sel');
        if (!sel) { pill.classList.remove('on'); wasOn = false; return; }
        const m = menu.getBoundingClientRect(), r = sel.getBoundingClientRect();
        const first = !wasOn || !animate;
        if (first) pill.classList.add('m-nomove');
        pill.style.width = r.width + 'px'; pill.style.height = r.height + 'px';
        pill.style.transform = 'translate(' + (r.left - m.left - 1) + 'px,' + (r.top - m.top - 1) + 'px)';
        if (first) { void pill.offsetWidth; pill.classList.remove('m-nomove'); }
        pill.classList.add('on'); wasOn = true;
    }
    let prevOpen = [], current = null;
    let syncT = null;
    function sync(animate) {
        // Al cambiar de panel, el anterior se cierra un instante antes de que se abra el nuevo: se espera a que se asiente
        clearTimeout(syncT);
        if (animate === false) { doSync(false); return; }
        syncT = setTimeout(() => doSync(true), 60);
    }
    function doSync(animate) {
        const open = map.filter(([b, p]) => isOpen(document.getElementById(p))).map(([b]) => b);
        const fresh = open.filter((b) => prevOpen.indexOf(b) < 0);
        if (fresh.length) current = fresh[fresh.length - 1];
        else if (open.indexOf(current) < 0) current = open.length ? open[open.length - 1] : null;
        prevOpen = open;
        map.forEach(([b]) => { const bt = document.getElementById(b); if (bt) bt.classList.toggle('m-sel', b === current); });
        place(animate !== false);
    }
    map.forEach(([b, p]) => { const el = document.getElementById(p); if (el) new MutationObserver(() => sync(true)).observe(el, { attributes: true, attributeFilter: ['class', 'style'] }); });
    window.addEventListener('resize', () => place(false));
    window.addEventListener('orientationchange', () => setTimeout(() => place(false), 300));
    sync(false);
})();

// ===== Mientras Documentos está abierto, se atenúa el calendario de detrás (el panel es translúcido sin desenfoque) =====
(function () {
    const ds = document.getElementById('documentsSidebar');
    if (!ds) return;
    const f = () => document.body.classList.toggle('m-docs-open', ds.classList.contains('open'));
    new MutationObserver(f).observe(ds, { attributes: true, attributeFilter: ['class'] });
    f();
})();

// ===== Entender una frase: «Dentista el jueves a las 17:00» -> título, día, hora… =====
// Recibe el texto, la fecha actual y lo que ya hay en la app (categorías, lugares, eventos); no toca la pantalla. Lo que reconoce lo quita del texto y lo que queda es el título.
window.mParsePhrase = (function () {
    'use strict';
    const WD = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };
    const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const WORDS = { un: 1, una: 1, uno: 1, primero: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13,
        catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23,
        veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, 'treinta y uno': 31, 'treinta y cinco': 35, cuarenta: 40, 'cuarenta y cinco': 45, cincuenta: 50 };
    const NUM = '(\\d{1,2}|' + Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|') + ')';
    const DAY = '(' + Object.keys(WD).join('|') + ')';
    const MONTH = '(' + MONTHS.join('|') + '|setiembre)';
    const PART = '(manana|tarde|noche|madrugada)';
    // Hora: número, minutos y parte del día -> 4 grupos: hora, minutos con cifras, minutos hablados, parte del día
    const TIME = NUM + '(?:(?:[:.]| (?=\\d\\d(?: |$|,)))(\\d{2})|( y (?:media|cuarto|' + NUM.slice(1, -1) + ')| menos (?:cuarto|' + NUM.slice(1, -1) + ')))?' +
        '(?: ?(?:horas|hs|h))?(?: en punto)?(?: ?(am|pm|a\\. ?m\\.?|p\\. ?m\\.?)(?![a-z])| (?:de|por) la ' + PART + ')?';
    const TG = 5;   // grupos que ocupa TIME
    const DUR = '(?:(media hora)|(hora y media)|' + NUM + ' horas?( y media| y cuarto)?|' + NUM + ' ?(?:minutos|min))';
    const num = (s) => (/^\d+$/.test(s) ? Number(s) : WORDS[s]);
    const pad = (n) => String(n).padStart(2, '0');
    const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const valid = (y, m, d) => { const x = new Date(y, m, d); return x.getMonth() === ((m % 12) + 12) % 12 && x.getDate() === d ? x : null; };
    const hhmm = (min) => pad(Math.floor(min / 60) % 24) + ':' + pad(min % 60);

    // ---- Categorías: cómo suele llamarse cada tipo y qué palabras lo delatan ----
    const KINDS = [
        ['gym gimnasio deporte deportes fitness entreno entrenamiento ejercicio', 'gym gimnasio entreno entrenar entrenamiento pierna piernas pecho espalda biceps triceps hombro hombros abdomen gluteo cardio pesas crossfit yoga pilates correr running natacion nadar futbol padel tenis baloncesto partido'],
        ['salud medico medicos medicina', 'dentista medico medica doctor doctora hospital clinica fisio fisioterapeuta psicologo psicologa analitica analisis vacuna revision oculista dermatologo dermatologa pediatra ginecologo ginecologa ambulatorio urgencias pastilla pastillas medicamento operacion ortodoncia'],
        ['educacion estudios estudio uni universidad uned clase clases colegio instituto formacion academia', 'examen examenes clase clases uni universidad uned tutoria pec estudiar repasar deberes profesor profesora instituto colegio academia seminario biblioteca practicas'],
        ['trabajo curro oficina empresa laboral', 'reunion oficina cliente clientes jefe jefa turno entrevista presentacion trabajo curro'],
        ['cumple cumples cumpleanos', 'cumple cumples cumpleanos'],
        ['social amigos familia ocio', 'cena cenar comida comer fiesta boda bautizo comunion quedar quedada cafe cerveza cervezas amigos amigas familia'],
        ['planes plan ocio viajes viaje', 'cine concierto viaje viajar teatro excursion vuelo tren hotel museo escapada playa festival'],
        ['tareas recados pendientes', 'comprar compra llamar pagar limpiar lavadora enviar renovar banco itv recado recados tramite gestion'],
        ['personal', 'peluqueria peluquero peluquera corte barberia']
    ].map(([names, words]) => ({ names: names.split(' '), words: words.split(' ') }));
    const plain = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    // Letras de diferencia entre dos palabras: el dictado escribe «jim» por «gym»
    function distance(a, b) {
        let row = Array.from({ length: b.length + 1 }, (_, i) => i);
        for (let i = 1; i <= a.length; i++) {
            const next = [i];
            for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            row = next;
        }
        return row[b.length];
    }
    const kindOf = (name) => { const w = plain(name).split(' '); return KINDS.filter((k) => k.names.some((n) => w.includes(n))); };
    // La categoría que se ha nombrado: igual, que empiece así, del mismo tipo («gimnasio» -> Gym) o que suene parecido
    function findCategory(said, cats) {
        const q = plain(said);
        if (!q) return null;
        const near = (n) => distance(q, n) <= (q.length >= 6 ? 2 : 1);
        return cats.find((c) => plain(c.name) === q) || (q.length > 1 && cats.find((c) => plain(c.name).startsWith(q))) || cats.find((c) => plain(c.name).split(' ').includes(q)) ||
            (q === 'jim' && cats.find((c) => plain(c.name) === 'gym')) || cats.find((c) => q.length > 2 && near(plain(c.name))) ||
            cats.find((c) => kindOf(c.name).some((k) => k.names.includes(q))) || null;
    }
    function guessCategory(title, place, ctx) {
        const cats = ctx.categories, t = plain(title), words = (t + ' ' + plain(place)).split(' ').filter(Boolean);
        if (!t) return null;
        // Lo mismo que la última vez que hubo un evento con ese título
        const old = ctx.history.filter((e) => plain(e.title) === t).pop();
        const same = old && cats.find((c) => c.id === old.categoryId);
        if (same) return same;
        let best = null, top = 0;
        cats.forEach((c) => {
            const name = plain(c.name), kinds = kindOf(c.name);
            let score = name && (' ' + words.join(' ') + ' ').includes(' ' + name + ' ') ? 5 : 0;
            words.forEach((w, i) => { if (kinds.some((k) => k.words.includes(w))) score += 1 + 1 / (i + 2); });   // a igualdad, manda la primera palabra
            if (score > top) { top = score; best = c; }
        });
        return best;
    }

    // ---- Lugares: lo que va detrás de «en», salvo que no sea un sitio ----
    const NOT_PLACE = new RegExp('^(?:linea|online|remoto|persona|directo|vivo|familia|pareja|grupo|equipo|serio|general|total|breve|coche|moto|bici|bicicleta|tren|bus|autobus|avion|barco|metro$|taxi|pdf|word|' +
        'ingles|frances|aleman|italiano|espanol|castellano|catalan|gallego|euskera|valenciano|portugues|chino|japones|efectivo|metalico|caso|cuanto|vez|ello|eso|esto|que|marcha|ayunas|paz|secreto|blanco|negro|orden|horario|\\d+$)(?: |$)');
    const BEFORE_EN = /(?:^|[^a-z])(?:master|grado|doctorado|curso|experto|experta|especialista|licenciatura|titulo|certificado|pensar|piensa|creer|confiar|interes|interesado|interesada)\s*$/;

    return function (text, now, ctx) {
        now = now || new Date();
        ctx = Object.assign({ categories: [], history: [], places: [], noPlace: false }, ctx);
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const orig = ' ' + String(text || '').replace(/\s+/g, ' ').trim() + ' ';
        // Minúsculas y sin tildes, letra a letra para que las posiciones coincidan con el original
        let s = Array.from(orig.normalize('NFC')).map((c) => (c.normalize('NFD')[0].toLowerCase() + ' ')[0]).join('');
        const src = Array.from(orig.normalize('NFC'));
        const cut = new Array(src.length).fill(false);
        const out = { title: '', date: null, endDate: null, start: null, end: null, repeat: null, until: null, reminder: null, important: false, category: null, categoryHow: null, location: '', locationHow: null, notes: [] };

        // Busca una expresión como palabra completa; si fn no la rechaza (false), la da por usada
        function take(re, fn) {
            const m = new RegExp('(^|[^a-z0-9])(?:' + re + ')(?![a-z0-9])').exec(s);
            if (!m) return false;
            const from = m.index + m[1].length, to = m.index + m[0].length;
            if (fn && fn(m.slice(2)) === false) return false;
            for (let i = from; i < to; i++) cut[i] = true;
            s = s.slice(0, from) + '\u0001'.repeat(to - from) + s.slice(to);
            return true;
        }

        // ---- Órdenes del principio: «Crea un evento para…», «Apúntame…» ----
        take('(?:oye |vale |por favor )?(?:(?:crea|crear|creame|anade|anadir|anademe|apunta|apuntar|apuntame|pon|poner|ponme|agenda|agendar|agendame|programa|programar|nuevo|nueva)' +
            '(?: (?:un|una))?(?: (?:nuevo |nueva )?(?:evento|recordatorio)(?: (?:llamado|titulado|que se llame|de|para))?)?)(?= )',
            () => /^\s*(?:oye |vale |por favor )?(?:crea|anad|apunt|pon|agend|program|nuev)/.test(s));

        // ---- «Categoría Gym», «en la categoría de trabajo», «sin categoría» ----
        if (take('sin categoria', () => { out.categoryHow = 'none'; })) { /* a propósito, sin ninguna */ }
        else {
            const names = ctx.categories.map((c) => plain(c.name)).filter(Boolean).sort((a, b) => b.length - a.length);
            const pre = '(?:(?:en|con|de|y) )?(?:la )?(?:categoria|etiqueta):?(?: (?:de|del|la|el|es))?';
            const said = (g) => {
                const c = findCategory(g[0], ctx.categories);
                if (c) { out.category = c; out.categoryHow = 'said'; }
                else out.notes.push('No tienes ninguna categoría «' + g[0] + '».');
            };
            (names.length && take(pre + ' (' + names.map((n) => n.replace(/ /g, '[^a-z0-9]+')).join('|') + ')', said)) ||
                take(pre + ' ([a-z0-9]+)', said) || take(pre, () => { out.notes.push('Di también el nombre de la categoría.'); });
        }
        // «en la calle 14 de abril» no es una fecha
        s = s.replace(new RegExp('(?:calle|c/|avenida|avda|av|plaza|paseo|parque|estacion) (?:del? )?' + NUM + ' de ' + MONTH), (m) => m.replace(/\d/g, 'x').replace(/ de /g, ' xx '));

        // ---- Aviso: «avísame 10 minutos antes» ----
        take('(?:y )?(?:avisame|avisa|recuerdamelo|recuerdame|recordatorio|con aviso|con recordatorio|aviso)(?: de)?(?: (?:un|1) (dia)|(?: con)? ' + DUR + ') antes', (g) => {
            const min = g[0] ? 1440 : duration(g.slice(1));
            const opts = [5, 10, 15, 30, 60, 120, 1440];
            const best = opts.reduce((a, b) => (Math.abs(b - min) < Math.abs(a - min) ? b : a));
            if (best !== min) out.notes.push('El aviso más parecido que hay es ' + (best >= 60 ? best / 60 + ' h' : best + ' min') + ' antes.');
            out.reminder = best;
        });
        take('(?:recuerdame|acuerdame|recordarme)(?: que tengo(?: que)?| que)?(?= )', () => /^\s*(?:recuerdame|acuerdame|recordarme)/.test(s));
        take('(?:es |muy )?importante', () => { out.important = true; });

        function duration(g) {
            if (g[0]) return 30;
            if (g[1]) return 90;
            if (g[2]) return num(g[2]) * 60 + (g[3] === ' y media' ? 30 : g[3] ? 15 : 0);
            return num(g[4]);
        }

        // ---- Repetición ----
        let weekly = null;
        take('(?:todos los|cada|los) ' + DAY + 's?(?:(?:,| y) (?:los )?' + DAY + 's?)*', (g) => {
            const m = /(todos los|cada|los) [a-z, ]+/.exec(s);
            weekly = WD[g[0]]; out.repeat = 'weekly';
            if (g[1]) out.notes.push('Un evento solo puede repetirse un día de la semana: lo pongo los ' + g[0] + (g[0].endsWith('s') ? '' : 's') + '.');
            return !!m;
        });
        take('(?:cada|todas las) (?:dos|2|tres|3|quince|15) (?:semanas|dias|meses)', () => { out.notes.push('La app no puede repetir cada varias semanas o días: tendrás que ponerlo a mano.'); });
        if (!out.repeat) {
            [['daily', 'todos los dias|cada dia|diariamente|a diario'], ['weekly', 'todas las semanas|cada semana|semanalmente'], ['monthly', 'todos los meses|cada mes|mensualmente'], ['yearly', 'todos los anos|cada ano|anualmente']]
                .some(([k, re]) => take(re, () => { out.repeat = k; }));
        }

        // ---- Horas ----
        // Sin decir mañana o tarde, de 1 a 7 se entiende de la tarde, que es lo normal en una cita
        function toMin(g, part) {
            let h = num(g[0]), m = 0;
            if (g[1]) m = Number(g[1]);
            else if (g[2]) {
                const w = g[2].trim().replace(/^(y|menos) /, ''), v = w === 'media' ? 30 : w === 'cuarto' ? 15 : num(w);
                m = g[2].startsWith(' menos') ? -v : v;
            }
            if (h > 24 || m > 59) return null;
            const p = (g[3] ? (g[3][0] === 'a' ? 'manana' : 'tarde') : g[4]) || part;
            const exact = !p && (g[0].length === 2 && g[0][0] === '0');   // «05:30» es de madrugada
            let next = false;
            if (p === 'manana' || p === 'madrugada') { if (h === 12) h = 0; }
            else if (p === 'tarde') { if (h < 12) h += 12; }
            else if (p === 'noche') { if (h === 12) { h = 0; next = true; } else if (h >= 6 && h < 12) h += 12; }
            else if (!exact && h >= 1 && h <= 7) h += 12;
            if (h === 24) { h = 0; next = true; }
            return { min: h * 60 + m, next, part: p || null, loose: !p && !exact };
        }
        let start = null, end = null, part = null, tonight = false;
        const partOf = () => { const m = new RegExp('(?:^|[^a-z])(?:(?:por|de) la|esta) ' + PART + '(?![a-z])').exec(s); return m ? m[1] : null; };
        const NOT = '(?! (?:personas|anos|euros|km|kilos|veces|dias|horas|minutos|semanas))';
        const las = '(?:las? )';
        function range(g) {
            const a = g.slice(0, TG), b = g.slice(TG, TG * 2);
            const shared = b[4] || (b[3] ? (b[3][0] === 'a' ? 'manana' : 'tarde') : null) || partOf();
            const e = toMin(b, shared); if (!e) return false;
            let x = toMin(a, shared); if (!x) return false;
            // «de 11 a 1 de la tarde»: el principio es de la mañana
            if (shared && !a[4] && !a[3] && x.min >= e.min) { const y = toMin(a, 'manana'); if (y && y.min < e.min) x = y; }
            start = x; end = e;
        }
        take('(?:de|desde|a)(?: ' + las + '| )' + TIME + ' (?:a|hasta) ' + las + '?' + TIME + NOT, range) ||
            take('entre ' + las + '?' + TIME + ' y ' + las + '?' + TIME + NOT, range);
        if (!start) {
            const one = (g) => { const t = toMin(g, partOf()); if (!t) return false; start = t; };
            take('(?:a|al|para|sobre|hacia|desde|de)? ?' + las + TIME, (g) => (/(?:^|[^a-z])(?:a|para|sobre|hacia|desde|de) las? /.test(s) ? one(g) : false)) ||
                take('(?:a |sobre |hacia )?(?=\\d{1,2}(?:[:.]\\d{2}(?!\\d)| ?(?:h|hs|am|pm|a\\. ?m|p\\. ?m)(?![a-z])))' + TIME, one) ||
                take('(?=' + NUM + ' (?:de|por) la ' + PART + ')' + TIME, (g) => one(g.slice(2))) ||
                take('las ' + TIME + '(?= *$|\\u0001|,)', one) ||
                take('(?:a|al) ?mediodia|a medio dia|al medio dia', () => { start = { min: 720, next: false, part: 'x' }; }) ||
                take('a (?:la )?medianoche', () => { start = { min: 0, next: true, part: 'x' }; });
        }
        // Parte del día suelta: «mañana por la tarde», «esta noche»
        take('(?:por|en|de) la ' + PART, (g) => { part = g[0]; });
        take('esta ' + PART, (g) => { part = g[0]; tonight = true; });
        let dur = null;
        if (start && !end) take('(?:durante |y dura |que dura |dura |de )?(?:unos |unas )?' + DUR, (g) => { dur = duration(g); });

        // ---- Días ----
        const PRE = '(?:(?:para|desde|a partir de|en|del|de) )?';
        const nextWd = (w, sameOk) => { const n = (w - today.getDay() + 7) % 7; return add(today, n === 0 && !sameOk ? 7 : n); };
        function dayOf(d, m, y) {   // día suelto: el próximo que haya con ese número
            if (m !== null && m !== undefined) {
                if (y !== null && y !== undefined) return valid(y, m, d);
                const x = valid(today.getFullYear(), m, d);
                return x && x >= today ? x : valid(today.getFullYear() + 1, m, d);
            }
            for (let i = 0; i < 12; i++) { const x = valid(today.getFullYear(), today.getMonth() + i, d); if (x && x >= today) return x; }
            return null;
        }
        const mon = (t) => (t === 'setiembre' ? 8 : MONTHS.indexOf(t));
        const year = (t) => (t ? (t.length === 2 ? 2000 + Number(t) : Number(t)) : null);
        const ofMonth = '(?: de)? ' + MONTH + '(?: (?:de |del )?(\\d{4}))?';
        const DATE = '(?:' + DAY + ',? )?(?:el )?(?:dia )?' + NUM + ofMonth;

        if (out.repeat) {   // «hasta el 30 de junio», «hasta junio»
            take('hasta (?:el )?' + DATE, (g) => { const d = dayOf(num(g[1]), mon(g[2]), year(g[3])); if (!d) return false; out.until = iso(d); }) ||
                take('hasta (?:el )?(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}|\\d{2}))?', (g) => { const d = dayOf(Number(g[0]), Number(g[1]) - 1, year(g[2])); if (!d) return false; out.until = iso(d); }) ||
                take('hasta (?:finales de |fin de )?' + MONTH, (g) => { const d = dayOf(1, mon(g[0])); out.until = iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); });
        }
        let date = null, endDate = null;
        const set = (d) => { if (!d) return false; date = d; };
        const fromTo = (a, b) => { if (!a || !b || b <= a) return false; date = a; endDate = b; };
        // Varios días
        take('(?:del|desde el) (?:dia )?' + NUM + '(?: de ' + MONTH + ')? (?:al|hasta el) (?:dia )?' + NUM + '(?:' + ofMonth + ')?', (g) => {
            const m2 = g[3] ? mon(g[3]) : g[1] ? mon(g[1]) : null, y = year(g[4]);
            const a = dayOf(num(g[0]), g[1] ? mon(g[1]) : m2, y); if (!a) return false;
            const b = m2 === null ? valid(a.getFullYear(), a.getMonth(), num(g[2])) : valid(a.getFullYear() + (m2 < a.getMonth() ? 1 : 0), m2, num(g[2]));
            return fromTo(a, b);
        }) || take('(?:del|desde el) ' + DAY + ' (?:al|hasta el) ' + DAY, (g) => {
            const a = nextWd(WD[g[0]], true); let n = (WD[g[1]] - WD[g[0]] + 7) % 7; return fromTo(a, add(a, n || 7));
        });
        if (!date) {
            take(PRE + DATE, (g) => set(dayOf(num(g[1]), mon(g[2]), year(g[3])))) ||
                take(PRE + '(?:' + DAY + ',? )?(?:el )?(?:dia )?(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}|\\d{2}))?', (g) => (Number(g[2]) < 1 || Number(g[2]) > 12 ? false : set(dayOf(Number(g[1]), Number(g[2]) - 1, year(g[3]))))) ||
                take(PRE + '(?:el )?' + DAY + ',? (?:dia )?(\\d{1,2})', (g) => set(dayOf(Number(g[1])))) ||
                take('pasado manana', () => set(add(today, 2))) ||
                take('(?:dentro de|en|de aqui a) ' + NUM + ' (dias?|semanas?|mes(?:es)?)', (g) => {
                    const n = num(g[0]);
                    return set(g[1][0] === 'd' ? add(today, n) : g[1][0] === 's' ? add(today, n * 7) : new Date(today.getFullYear(), today.getMonth() + n, Math.min(today.getDate(), new Date(today.getFullYear(), today.getMonth() + n + 1, 0).getDate())));
                }) ||
                take(PRE + '(?:el |este )?' + DAY + ' de (?:la semana que viene|la proxima semana|la semana proxima)', (g) => {
                    const monday = add(today, 7 - ((today.getDay() + 6) % 7)); return set(add(monday, (WD[g[0]] + 6) % 7));
                }) ||
                take(PRE + '(?:la semana que viene|la proxima semana|la semana proxima),? (?:el )?' + DAY, (g) => {
                    const monday = add(today, 7 - ((today.getDay() + 6) % 7)); return set(add(monday, (WD[g[0]] + 6) % 7));
                }) ||
                take(PRE + 'este ' + DAY, (g) => set(nextWd(WD[g[0]], true))) ||
                take(PRE + '(?:el )?(?:proximo )?' + DAY + '(?: que viene| proximo)?', (g) => set(nextWd(WD[g[0]], false))) ||
                take(PRE + '(?:el |este )?hoy(?: mismo)?', () => set(today)) ||
                take(PRE + 'manana(?: mismo)?', () => set(add(today, 1))) ||
                take(PRE + '(?:el )?dia ' + NUM, (g) => set(dayOf(num(g[0])))) ||
                take('(?:para |del )?el (\\d{1,2})', (g) => set(dayOf(Number(g[0]))));
        }
        if (!date && weekly !== null) date = nextWd(weekly, true);
        if (!date && tonight) date = today;

        // ---- Se juntan día y hora ----
        if (start) {
            let a = start.min;
            // «hoy a las 9» dicho por la tarde: son las nueve de la noche
            if (start.loose && date && +date === +today && a < 720 && a < now.getHours() * 60 + now.getMinutes() && a + 720 > now.getHours() * 60 + now.getMinutes()) a += 720;
            out.start = hhmm(a);
            if (start.next && date) { date = add(date, 1); if (endDate) endDate = add(endDate, 1); }
            let b = null;
            if (end) { b = end.min; if (b <= a && end.loose) b += b + 720 < 1440 ? 720 : b >= 720 ? -720 : 0; }
            else if (dur) b = a + dur;
            if (b !== null) {
                out.end = hhmm(b);
                if (date && !endDate && (b >= 1440 || b <= a)) endDate = add(date, 1);   // acaba pasada la medianoche
            }
        }
        if (part && !start) out.notes.push('Has dicho «por la ' + (part === 'manana' ? 'mañana' : part) + '», pero falta la hora exacta.');
        if (date) out.date = iso(date);
        if (endDate) {
            out.endDate = iso(endDate);
            if (out.repeat) { out.repeat = null; out.until = null; out.notes.push('Un evento de varios días no se puede repetir.'); }
        }

        // ---- Lugar ----
        const pick = (from, to) => src.slice(from, to).join('').replace(/^[\s:]+|[\s,.;:]+$/g, '').replace(/^(?:el|la|los|las)\s+/i, '');
        const use = (from, to, cutFrom, how) => {
            let name = pick(from, to);
            if (!name) return false;
            const known = ctx.places.find((x) => plain(x) === plain(name));
            out.location = known || name[0].toUpperCase() + name.slice(1);
            out.locationHow = how;
            for (let i = cutFrom; i < to; i++) cut[i] = true;
            s = s.slice(0, cutFrom) + '\u0001'.repeat(to - cutFrom) + s.slice(to);
            return true;
        };
        // Dicho tal cual: «ubicación calle Mayor 5, Madrid»
        const told = /(^|[^a-z0-9])((?:(?:en|con) )?(?:la )?(?:ubicacion|direccion)(?: es| en)?|lugar:)[: ]+([^\u0001;]+)/.exec(s);
        if (told) { const a = told.index + told[1].length, b = told.index + told[0].length; use(b - told[3].length, b, a, 'said'); }
        if (!out.location && !ctx.noPlace) {
            const re = /(^|[^a-z0-9])en ([^\u0001,;.]+)/g;
            for (let m; (m = re.exec(s));) {
                const a = m.index + m[1].length, start = a + 3;
                // Acaba en «con», «para»… o al final
                let body = m[2].replace(/ (?:con|para|porque|y luego|y despues) .*$/, '').replace(/ (?:con|para|y)\s*$/, '');
                const bare = body.replace(/^(?:el|la|los|las|mi|un|una) /, ''), skip = body.length - bare.length;
                if (NOT_PLACE.test(bare) || (!skip && BEFORE_EN.test(s.slice(0, a))) || !bare.trim()) { re.lastIndex = start; continue; }
                // Un lugar que ya conoce la app acaba donde acaba su nombre: «en el gym pierna»
                const known = ctx.places.map(plain).filter((x) => x && (bare.trim() + ' ').startsWith(x + ' ') && !/^ del? /.test(bare.slice(x.length))).sort((x, y) => y.length - x.length)[0];
                if (known) body = body.slice(0, skip + known.length);
                use(start, start + body.length, a, 'en');
                break;
            }
        }

        // ---- Lo que queda es el título ----
        let t = src.map((c, i) => (cut[i] ? '\u0001' : c)).join('').replace(/\u0001+/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:])/g, '$1').trim();
        for (let prev = null; prev !== t;) {
            prev = t;
            t = t.replace(/^(?:[\s,.;:\-]+|(?:de|del|para|y|que|a las?|tengo(?: que)?|es)\s+)/i, '')
                .replace(/(?:[\s,.;:\-]+|\s(?:de|del|el|la|las|los|para|a|al|en|y|con|por|que|desde|hasta|es))$/i, '');
        }
        if (/^(?:de|del|el|la|las|los|para|a|al|en|y|con|por|que|es)$/i.test(t)) t = '';
        out.title = t ? t[0].toUpperCase() + t.slice(1) : '';
        if (!out.categoryHow) {
            out.category = guessCategory(out.title, out.location, ctx);
            if (out.category) out.categoryHow = 'guess';
        }
        return out;
    };
})();

// ===== Vibración suave =====
// Android vibra con navigator.vibrate. El iPhone no lo tiene: solo da un toque al pulsar de verdad un interruptor nativo,
// así que en los botones elegidos se pone encima uno invisible. En los gestos (deslizar, mantener pulsado) lo hace solo hasta iOS 26.4.
window.mHaptic = (function () {
    'use strict';
    const canVibrate = typeof navigator.vibrate === 'function';
    const hasSwitch = !canVibrate && 'switch' in document.createElement('input');
    function makeLabel() {
        const label = document.createElement('label'), input = document.createElement('input');
        label.className = 'm-hap'; label.setAttribute('aria-hidden', 'true');
        input.type = 'checkbox'; input.setAttribute('switch', ''); input.tabIndex = -1;
        label.appendChild(input);
        return label;
    }
    let loose = null;
    const tick = () => {
        if (canVibrate) { navigator.vibrate(12); return; }
        if (!hasSwitch) return;
        if (!loose) { loose = makeLabel(); loose.classList.add('m-hap-loose'); document.body.appendChild(loose); }
        loose.click();
    };
    // Vibra cada vez que se pulsa el botón. Si la app le cambia el contenido, hay que volver a llamarla
    const onTap = (btn) => {
        if (!btn) return;
        if (canVibrate) {
            if (!btn.dataset.hap) { btn.dataset.hap = '1'; btn.addEventListener('click', () => navigator.vibrate(12)); }
            return;
        }
        if (!hasSwitch || btn.querySelector('.m-hap')) return;
        const label = makeLabel();
        btn.classList.add('m-hap-host');
        // El toque lo recibe el interruptor; al botón se le pasa como una pulsación normal
        label.addEventListener('click', (e) => {
            e.stopPropagation();
            if (e.target !== label) return;
            // Parar el evento no evita que un botón de enviar envíe el formulario por su cuenta: con la pulsación de después serían dos
            const submits = btn.type === 'submit';
            if (submits) btn.type = 'button';
            setTimeout(() => { if (submits) btn.type = 'submit'; btn.click(); }, 0);
        });
        btn.appendChild(label);
    };
    return { tick, onTap };
})();
(function () {
    'use strict';
    const { onTap } = window.mHaptic;
    const all = () => document.querySelectorAll('#mSettings .m-set-seg button, #mSettings .m-set-colors button, #mSetSound, #mSetBackup, #eventForm .form-actions button[type="submit"]').forEach(onTap);
    all();
    const orig = window.showConfirmModal;   // cambia el texto del botón cada vez, y con él se lleva el interruptor
    window.showConfirmModal = function () { const r = orig.apply(this, arguments); onTap(document.getElementById('confirmDeleteBtn')); return r; };
})();

// ===== Avisos con «Deshacer»: solo el último, porque deshacer siempre va sobre el último cambio =====
(function () {
    'use strict';
    const orig = window.showToast;
    window.showToast = function (message, kind, action) {
        if (action) document.querySelectorAll('#toastHost .app-toast').forEach((t) => { if (t.querySelector('button')) t.remove(); });
        return orig.apply(this, arguments);
    };
})();

// ===== Deslizar un evento: a la derecha, hecho; a la izquierda, borrar =====
(function () {
    'use strict';
    const LIMIT = 84;   // px para que cuente
    // Cada tarjeta recuerda su evento y el día concreto (en los que se repiten, cada día es uno)
    const origDay = window.addEventToDayList;
    window.addEventToDayList = function (ev, target) {
        const r = origDay.apply(this, arguments);
        const el = (target || document.getElementById('dayEventsList')).lastElementChild;
        if (el) { el.__mEv = ev; el.classList.add('m-swipe'); }
        return r;
    };
    const origCard = window.evBuildCard;
    window.evBuildCard = function (ev) {
        const el = origCard.apply(this, arguments);
        if (el) { el.__mEv = ev; el.classList.add('m-swipe'); }
        return el;
    };

    // «Próximos eventos» no pasa por una función por tarjeta: se empareja cada una con su evento, en el mismo orden que la app
    const origNext = window.loadUpcomingEventsNow;
    window.loadUpcomingEventsNow = function () {
        const r = origNext.apply(this, arguments);
        const today = formatDate(new Date()), cards = document.querySelectorAll('#upcomingEventsList > .upcoming-event-item');
        const list = events.flatMap((ev) => eventOccurrences(ev, today, addDaysStr(today, 120)))
            .filter((ev) => !isEventDone(ev) && ev.start >= today).sort((x, y) => new Date(x.start) - new Date(y.start)).slice(0, cards.length);
        cards.forEach((el, i) => {
            const t = el.querySelector('.upcoming-event-item-title');
            if (list[i] && t && t.textContent === String(list[i].title)) { el.__mEv = list[i]; el.classList.add('m-swipe'); }
        });
        return r;
    };

    function refresh() {
        renderCalendar(); loadUpcomingEvents();
        if (agendaPopupOpen) renderAgenda();
        if (document.getElementById('dayEventsModal').style.display === 'flex' && selectedDay) showDayEvents(selectedDay);
    }
    function removed(text) {
        safeSave('calendarEvents', events);
        refresh();
        showToast(text, 'ok', { label: 'Deshacer', fn: undo });
    }
    function removeAll(id) { events = events.filter((e) => e.id !== id); removed('Evento eliminado'); }
    function removeOne(id, day) {
        const ev = events.find((e) => e.id === id);
        if (!ev) return;
        if (day === ev.start) {   // el primero: la serie pasa a empezar en el siguiente
            const next = eventOccurrences(ev, addDaysStr(day, 1), addDaysStr(day, 366 * 5))[0];
            if (!next) { removeAll(id); return; }
            ev.start = next.start;
            if (ev.end) ev.end = next.end;
        } else ev.repeatExcept = [...new Set([...(ev.repeatExcept || []), day])].sort();
        removed('Eliminado solo ese día');
    }
    function del(view) {
        const ev = events.find((e) => e.id === view.id);
        if (!ev) return;
        if (!ev.repeat) { removeAll(ev.id); return; }
        showConfirmModal({
            title: 'Eliminar evento', message: '«' + ev.title + '» se repite. ¿Qué quieres eliminar?',
            cancelText: 'Cancelar', deleteText: 'Solo este día', altText: 'Todos los días',
            onConfirm: () => removeOne(ev.id, view.start), onAlt: () => removeAll(ev.id)
        });
    }
    function done(view) {
        const was = isEventDone(view);
        toggleEventDone(view.id, view.start);
        showToast(was ? 'Marcado como pendiente' : 'Evento completado', 'ok', { label: 'Deshacer', fn: () => toggleEventDone(view.id, view.start) });
    }

    let sw = null;
    function reset(animate) {
        const c = sw; sw = null;
        if (!c || !c.bg) return;
        c.el.style.transition = animate ? 'transform .22s ease' : 'none';
        c.el.style.transform = '';
        setTimeout(() => { c.bg.remove(); c.el.style.transition = ''; c.el.classList.remove('m-swiping'); }, animate ? 230 : 0);
    }
    document.addEventListener('touchstart', (e) => {
        if (sw) reset(false);
        if (e.touches.length !== 1) return;
        const el = e.target.closest && e.target.closest('.m-swipe');
        if (!el || !el.__mEv || !el.parentElement) return;
        const t = e.touches[0];
        sw = { el, x: t.clientX, y: t.clientY, bg: null, dx: 0, past: false };
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
        if (!sw) return;
        const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
        if (!sw.bg) {
            if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { sw = null; return; }   // está bajando por la lista
            if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
            const bg = sw.bg = document.createElement('div'), list = sw.el.parentElement;
            bg.className = 'm-swipe-bg';
            bg.innerHTML = '<span class="m-sw-ok"><i class="fas fa-check"></i><b></b></span><span class="m-sw-del"><b>Eliminar</b><i class="fas fa-trash"></i></span>';
            bg.querySelector('.m-sw-ok b').textContent = isEventDone(sw.el.__mEv) ? 'Pendiente' : 'Hecho';
            if (getComputedStyle(list).position === 'static') list.style.position = 'relative';
            bg.style.cssText = 'left:' + sw.el.offsetLeft + 'px;top:' + sw.el.offsetTop + 'px;width:' + sw.el.offsetWidth + 'px;height:' + sw.el.offsetHeight + 'px;border-radius:' + getComputedStyle(sw.el).borderRadius;
            list.insertBefore(bg, sw.el);
            sw.el.classList.add('m-swiping');
        }
        if (e.cancelable) e.preventDefault();
        sw.dx = dx;
        const past = Math.abs(dx) >= LIMIT;
        if (past !== sw.past) { sw.past = past; if (past) window.mHaptic.tick(); }
        sw.bg.className = 'm-swipe-bg ' + (dx > 0 ? 'm-to-ok' : 'm-to-del') + (past ? ' m-past' : '');
        sw.el.style.transition = 'none';
        sw.el.style.transform = 'translateX(' + (past ? Math.sign(dx) * (LIMIT + (Math.abs(dx) - LIMIT) * 0.5) : dx) + 'px)';
    }, { passive: false });
    document.addEventListener('touchend', () => {
        if (!sw) return;
        const { el, dx, past, bg } = sw;
        if (!bg) { sw = null; return; }
        const view = el.__mEv;
        const go = past ? (dx > 0 ? done : del) : null;
        if (go === del && !view.repeat) {   // se va por la izquierda
            sw = null;
            el.style.transition = 'transform .2s ease-in'; el.style.transform = 'translateX(-110%)';
            setTimeout(() => { bg.remove(); go(view); }, 200);
            return;
        }
        reset(true);
        if (go) setTimeout(() => go(view), 230);
    }, { passive: true });
    document.addEventListener('touchcancel', () => reset(true), { passive: true });
})();

// ===== Mantener pulsado un día: nuevo evento con esa fecha =====
(function () {
    'use strict';
    const cal = document.getElementById('calendar');
    let hold = null, swallow = 0;
    const cancel = () => { if (hold) { clearTimeout(hold.t); hold.day.classList.remove('m-hold'); hold = null; } };
    cal.addEventListener('touchstart', (e) => {
        cancel();
        const day = e.touches.length === 1 && e.target.closest('.calendar-day');
        if (!day || !day.dataset.date || isSearchMode) return;
        const t = e.touches[0];
        // Sobre un evento se espera algo más, por si el móvil deja arrastrarlo a otro día
        hold = { day, x: t.clientX, y: t.clientY, t: setTimeout(() => {
            const date = day.dataset.date;
            cancel(); swallow = Date.now();
            window.mHaptic.tick();
            showEventModal(date);
        }, e.target.closest('.event') ? 650 : 480) };
        day.classList.add('m-hold');
    }, { passive: true });
    cal.addEventListener('touchmove', (e) => {
        if (hold && Math.hypot(e.touches[0].clientX - hold.x, e.touches[0].clientY - hold.y) > 10) cancel();
    }, { passive: true });
    cal.addEventListener('dragstart', cancel);
    cal.addEventListener('contextmenu', (e) => { if (hold || Date.now() - swallow < 1000) e.preventDefault(); });
    // Al levantar el dedo no cuenta además como un toque en el día
    document.addEventListener('touchend', (e) => { if (swallow) { swallow = 0; if (e.cancelable) e.preventDefault(); } cancel(); }, { passive: false });
    document.addEventListener('touchcancel', () => { swallow = 0; cancel(); }, { passive: true });
})();

// ===== Crear un evento con una frase, escrita o hablada =====
(function () {
    'use strict';
    const modal = document.getElementById('eventModal'), form = document.getElementById('eventForm');
    const f = (id) => document.getElementById(id);
    const box = document.createElement('section');
    box.className = 'm-quick';
    box.innerHTML = '<label class="m-q-label" for="mQuickText">Dilo o escríbelo en una frase</label>' +
        '<div class="m-q-field"><textarea id="mQuickText" rows="1" maxlength="300" enterkeyhint="done" autocomplete="off" placeholder="Dentista el jueves a las 17:00"></textarea>' +
        '<button type="button" id="mQuickMic" aria-label="Dictar el evento"><i class="fas fa-microphone"></i></button></div>' +
        '<p class="m-q-hint" role="status"></p><div class="m-q-out" hidden><div class="m-q-got"></div><div class="m-q-miss" role="status"></div>' +
        '<button type="button" class="m-q-go"></button></div>';
    form.parentNode.insertBefore(box, form);
    const text = f('mQuickText'), mic = f('mQuickMic'), hint = box.querySelector('.m-q-hint'), out = box.querySelector('.m-q-out');
    const got = box.querySelector('.m-q-got'), miss = box.querySelector('.m-q-miss'), go = box.querySelector('.m-q-go');
    let base = null;      // fecha con la que se abrió el formulario
    let dayKnown = false; // el día se ha elegido (al abrir, a mano o en la frase), no es el de hoy por defecto
    let filled = {};      // lo último que la frase puso en cada campo
    let filling = false, created = null;
    let baseCat = null, catTouched = false;   // categoría por defecto del formulario; y si se ha elegido otra a mano
    let noPlace = '';                         // «eso no es un lugar»: lo de detrás de «en» se queda en el título

    // ---- Del texto al formulario: así se ve lo entendido y se puede retocar ----
    const DEFAULTS = () => ({ eventTitle: '', eventStart: base, eventEnd: '', eventStartTime: '', eventEndTime: '', eventRepeat: '', eventRepeatUntil: '', eventReminder: '', eventLocation: '' });
    function put(values) {
        filling = true;
        const def = DEFAULTS();
        Object.keys(def).forEach((id) => {
            const v = values[id] || '', el = f(id);
            if (v) { el.value = v; filled[id] = v; }
            else if (filled[id] !== undefined) { if (el.value === filled[id]) el.value = def[id]; delete filled[id]; }   // ya no está en la frase
            else return;
            if (id === 'eventRepeat' || id === 'eventReminder') csSync(id);
            else if (id === 'eventLocation') renderPlaces();   // sin avisar al campo, que abriría sus sugerencias
            else el.dispatchEvent(new Event('input', { bubbles: true }));
        });
        ['eventTitle', 'eventStart', 'eventEnd', 'eventStartTime', 'eventEndTime'].forEach((id) => clearFieldError(f(id)));
        syncRepeatUI(); syncReminderTimeUI(); validateDates(); validateTimes();
        filling = false;
    }
    let last = null;
    function read() {
        const known = [...places.map((x) => x.name), ...new Set(events.map((e) => e.location).filter(Boolean))];
        let r = last = window.mParsePhrase(text.value, new Date(), { categories, history: events, places: known, noPlace: false });
        if (noPlace && r.locationHow === 'en' && r.location === noPlace) r = last = window.mParsePhrase(text.value, new Date(), { categories, history: events, places: known, noPlace: true });
        put({
            eventTitle: r.title.slice(0, 120), eventStart: r.date, eventEnd: r.endDate, eventStartTime: r.start, eventEndTime: r.end,
            eventRepeat: r.repeat, eventRepeatUntil: r.until, eventReminder: r.reminder === null ? '' : String(r.reminder), eventLocation: r.location
        });
        // Si la categoría se ha tocado a mano, solo la cambia una dicha con todas las letras
        if (!catTouched || r.categoryHow === 'said' || r.categoryHow === 'none') {
            const id = r.categoryHow === 'none' ? null : r.category ? r.category.id : baseCat;
            if (id !== selectedCategoryId) { selectedCategoryId = id; updateCategorySelection(); }
        }
        if (r.important) { f('eventImportant').checked = true; filled.imp = true; }
        else if (filled.imp) { f('eventImportant').checked = false; delete filled.imp; }
        paint();
    }

    // ---- Lo entendido y lo que falta ----
    const fmt = (d) => {
        const x = parseD(d), o = { weekday: 'long', day: 'numeric', month: 'long' };
        if (x.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
        return x.toLocaleDateString('es-ES', o);
    };
    const chip = (cls, icon, label, value) => {
        const s = document.createElement('span'); s.className = 'm-q-chip ' + cls;
        const i = document.createElement('i'); i.className = 'fas ' + icon; s.appendChild(i);
        s.appendChild(document.createTextNode(label + (value ? ': ' : '')));
        if (value) { const b = document.createElement('b'); b.textContent = value; s.appendChild(b); }
        return s;
    };
    const pick = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); return b; };
    const chooseDay = (d) => { f('eventStart').value = d; dayKnown = true; f('eventStart').dispatchEvent(new Event('input', { bubbles: true })); syncRepeatUI(); paint(); };
    function paint() {
        const on = !!text.value.trim();
        out.hidden = !on;
        if (!on) return;
        const title = f('eventTitle').value.trim(), day = (dayKnown || filled.eventStart) && f('eventStart').value, end = f('eventEnd').value;
        const a = f('eventStartTime').value, b = f('eventEndTime').value, rep = f('eventRepeat').value, rem = f('eventReminder');
        got.textContent = '';
        const ok = (l, v) => got.appendChild(chip('ok', 'fa-check', l, v));
        const no = (l) => got.appendChild(chip('no', 'fa-exclamation', l));
        if (title) ok('Título', title); else no('Falta el título');
        if (day) ok('Día', fmt(day) + (end && end !== day ? ' al ' + fmt(end) : '')); else no('Falta el día');
        if (a) ok('Hora', a + (b ? ' - ' + b : '')); else got.appendChild(chip('opt', 'fa-clock', 'Sin hora'));
        const cat = categories.find((c) => c.id === selectedCategoryId), loc = f('eventLocation').value.trim();
        if (loc) {
            const c = chip('ok', 'fa-location-dot', 'Lugar', loc);
            if (last && last.locationHow === 'en' && loc === last.location) {   // deducido: se puede devolver al título
                const x = document.createElement('button');
                x.type = 'button'; x.className = 'm-q-x'; x.setAttribute('aria-label', 'No es un lugar, dejarlo en el título'); x.innerHTML = '<i class="fas fa-xmark"></i>';
                x.addEventListener('click', () => { noPlace = last.location; read(); });
                c.appendChild(x);
            }
            got.appendChild(c);
        }
        if (cat && (catTouched || (last && last.category))) ok('Categoría', cat.name);
        else got.appendChild(chip('opt', 'fa-tag', cat ? 'Categoría: ' + cat.name + ' (por defecto)' : 'Sin categoría'));
        if (rep) ok('Se repite', f('eventRepeat').selectedOptions[0].text.toLowerCase());
        if (rem.value) ok('Aviso', rem.selectedOptions[0].text.toLowerCase());
        if (f('eventImportant').checked) ok('Importante');

        miss.textContent = '';
        const say = (t) => { const p = document.createElement('p'); p.textContent = t; miss.appendChild(p); };
        ((last && last.notes) || []).forEach(say);
        if (!title) say('¿Cómo se llama el evento? Añádelo a la frase.');
        if (!day) {
            say('¿Qué día es?');
            const row = document.createElement('div'), t = formatDate(new Date());
            row.className = 'm-q-pick';
            row.appendChild(pick('Hoy', () => chooseDay(t)));
            row.appendChild(pick('Mañana', () => chooseDay(addDaysStr(t, 1))));
            miss.appendChild(row);
        }
        if (title && day && !a) say('No has dicho la hora. Añádela a la frase o créalo sin hora.');
        go.disabled = !title || !day;
        go.textContent = go.disabled ? 'Faltan datos para crearlo' : a ? 'Crear evento' : 'Crear sin hora';
        window.mHaptic.onTap(go);
    }

    function grow() { text.style.height = 'auto'; text.style.height = text.scrollHeight + 'px'; }
    text.addEventListener('input', () => { grow(); say(''); read(); });
    text.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); text.blur(); } });
    form.addEventListener('input', (e) => { if (filling) return; if (e.target.id === 'eventStart') dayKnown = true; paint(); });
    form.addEventListener('change', (e) => { if (filling) return; if (e.target.id === 'eventStart') dayKnown = true; paint(); });

    form.addEventListener('click', (e) => { if (e.target.closest('.category-option, .place-chip')) setTimeout(() => { if (e.target.closest('.category-option')) catTouched = true; paint(); }, 0); });

    go.addEventListener('click', () => {
        if (go.disabled) return;
        stopMic();
        if (f('eventReminder').value) f('eventReminder').dispatchEvent(new Event('change', { bubbles: true }));   // aquí la app pide permiso para avisar
        created = new Set(events.map((e) => e.id));
        if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    // Después de guardar (también si antes hubo que confirmar que coincide con otro)
    form.addEventListener('submit', () => {
        const before = created; created = null;
        const ev = before && events.find((e) => !before.has(e.id));
        if (!ev) return;
        const first = ev.repeat ? (eventOccurrences(ev, ev.start, addDaysStr(ev.start, 400))[0] || ev).start : ev.start;
        if (agendaPopupOpen) renderAgenda();   // creado desde la Agenda: se sigue en ella
        else { goToEventAndGlow(ev.id, first); window.scrollTo(0, 0); }
        showToast('Evento creado', 'ok', { label: 'Deshacer', fn: undo });
    });

    const origShow = window.showEventModal;
    window.showEventModal = function (date, ev) {
        const r = origShow.apply(this, arguments);
        stopMic();
        box.hidden = !!ev;
        text.value = ''; text.style.height = ''; last = null; filled = {}; created = null;
        base = f('eventStart').value; dayKnown = !!date; baseCat = selectedCategoryId; catTouched = false; noPlace = '';
        say(''); paint();
        modal.querySelector('.modal-content').scrollTop = 0;
        return r;
    };
    new MutationObserver(() => { if (getComputedStyle(modal).display === 'none') stopMic(); }).observe(modal, { attributes: true, attributeFilter: ['style', 'class'] });

    // ---- Voz ----
    // Las webs instaladas en la pantalla de inicio del iPhone no tienen reconocimiento de voz (WebKit 225298):
    // allí se usa el micrófono del teclado, que escribe en este mismo campo.
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const installedIOS = navigator.standalone === true;
    const KEYBOARD = 'Ahora toca el micrófono del teclado y di la frase.';
    let rec = null, keyboardOnly = !Rec || installedIOS;
    function say(t) { hint.textContent = t; hint.hidden = !t; }
    function stopMic() { const r = rec; rec = null; box.classList.remove('m-listening'); mic.setAttribute('aria-label', 'Dictar el evento'); kbOff(); if (r) { try { r.abort(); } catch (e) { } } }
    function useKeyboard() { kbMode(); text.focus(); text.setSelectionRange(text.value.length, text.value.length); kbWait(); }

    // Con el teclado: una web no puede encender su micrófono ni saber si está escuchando. El botón late hasta que
    // entra texto; se nota que es dictado porque entra por palabras y no letra a letra.
    const QUIET = 2500;   // ms sin texto nuevo: se ha dejado de hablar
    let armed = false, quiet = 0, size = 0, letters = 0;
    function kbMode() { box.classList.toggle('m-q-kb', keyboardOnly); }   // el toque del botón lo recibe el propio campo
    function kbWait() {
        clearTimeout(quiet);
        armed = true; letters = 0; size = text.value.length;
        box.classList.remove('m-listening'); box.classList.add('m-waiting');
        say(KEYBOARD);
    }
    function kbOff() {
        clearTimeout(quiet);
        if (!armed) return;
        armed = false;
        box.classList.remove('m-waiting', 'm-listening');
        say('');
    }
    text.addEventListener('input', (e) => {
        const grown = text.value.length - size, type = e.inputType || '';
        size = text.value.length;
        if (!armed) return;
        const on = box.classList.contains('m-listening');
        if (/^insertFrom/.test(type)) { kbOff(); return; }   // pegado
        if (/Dictation/i.test(type) || grown > 1 || (on && !/^delete/.test(type) && grown !== 1)) {
            letters = 0;
            box.classList.remove('m-waiting'); box.classList.add('m-listening');
        } else if (grown === 1 && ++letters > 2) { kbOff(); return; }   // está escribiendo a mano
        if (!box.classList.contains('m-listening')) { say(KEYBOARD); return; }
        say('Te escucho…');
        clearTimeout(quiet);
        // Sigue atento mientras el teclado esté abierto: si se vuelve a hablar, se enciende otra vez
        quiet = setTimeout(() => { box.classList.remove('m-listening'); say(''); window.mHaptic.tick(); }, QUIET);
    });
    text.addEventListener('blur', kbOff);

    // Efecto al pulsar, y el toque sobre el micrófono cuando lo recibe el campo
    const field = box.querySelector('.m-q-field');
    const onMic = (x, y) => { const m = mic.getBoundingClientRect(); return x >= m.left - 6 && x <= m.right + 8 && y >= m.top - 6 && y <= m.bottom + 8; };
    const release = () => mic.classList.remove('m-press');
    let from = null;
    field.addEventListener('pointerdown', (e) => {
        from = onMic(e.clientX, e.clientY) ? { x: e.clientX, y: e.clientY } : null;
        if (from) mic.classList.add('m-press');
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => field.addEventListener(t, release));
    text.addEventListener('click', (e) => {
        if (!keyboardOnly || !from || !onMic(e.clientX, e.clientY)) return;
        from = null;
        window.mHaptic.tick();
        kbWait();
    });
    function listen() {
        const before = text.value.trim();
        const me = rec = new Rec();
        me.lang = 'es-ES'; me.interimResults = true; me.continuous = false; me.maxAlternatives = 1;
        let heard = false;
        me.onresult = (e) => {
            if (rec !== me) return;
            const said = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim();
            if (!said) return;
            heard = true;
            text.value = (before ? before + ' ' : '') + said;
            grow(); read();
        };
        me.onerror = (e) => {
            if (rec !== me) return;
            stopMic();
            if (e.error === 'no-speech') say('No te he oído. Toca el micrófono y prueba otra vez.');
            else if (e.error === 'not-allowed') say('El micrófono no tiene permiso. Actívalo en los ajustes del navegador o usa el del teclado.');
            else if (e.error === 'network') say('La voz necesita internet. Puedes escribir la frase.');
            else if (e.error !== 'aborted') { keyboardOnly = true; useKeyboard(); }   // el móvil no da el servicio
        };
        me.onend = () => { if (rec !== me) return; stopMic(); if (heard) { say(''); window.mHaptic.tick(); } else say('No te he oído. Toca el micrófono y prueba otra vez.'); };
        try { me.start(); } catch (err) { stopMic(); keyboardOnly = true; useKeyboard(); return; }
        box.classList.add('m-listening');
        mic.setAttribute('aria-label', 'Dejar de escuchar');
        say('Te escucho…');
    }
    mic.addEventListener('click', () => {
        if (rec) { try { rec.stop(); } catch (e) { stopMic(); } return; }
        if (keyboardOnly) useKeyboard(); else { text.blur(); listen(); }
    });
    kbMode();
    say('');
})();

// ===== App instalada en iPhone: al cerrarse el teclado, los toques vuelven a su sitio =====
// iOS puede dejar la página desplazada por dentro (WebKit 254861): se ve bien, pero el dedo cae en otro lado hasta que algo se mueve.
(function () {
    'use strict';
    const vv = window.visualViewport;
    if (navigator.standalone !== true || !vv) return;
    const editing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
    let timer = 0;
    function settle() {
        if (editing() || vv.scale > 1.01) return;
        const x = window.scrollX, y = window.scrollY;
        window.scrollTo(x, y > 0 ? y - 1 : 1);
        requestAnimationFrame(() => window.scrollTo(x, y));
    }
    const later = () => { clearTimeout(timer); timer = setTimeout(settle, 350); };   // cuando el teclado ya ha bajado
    document.addEventListener('focusout', later);
    vv.addEventListener('resize', () => { if (vv.offsetTop > 0) later(); });
})();

// ===== Agenda: tocar un evento lleva a él, y desde allí se puede volver =====
// En la vista de hoy no hacía nada, y en la semanal solo abría el día. La app no guarda en la tarjeta de qué evento es:
// se busca por su día, su título y su altura en la rejilla.
(function () {
    'use strict';
    const body = document.getElementById('agendaBody');
    const hour = (t) => Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60;
    function find(card) {
        const cell = card.closest('.wk-col, .wk-allcell');
        let day = agendaDate;
        if (cell) {
            const i = [...cell.parentElement.querySelectorAll(':scope > .' + cell.classList[0])].indexOf(cell);
            day = addDaysStr(weekStartOf(agendaDate), i);
        }
        const span = card.querySelector('.event-title-sm');
        const tip = card.getAttribute('data-tooltip') || card.title || '';
        const timed = !card.classList.contains('wk-chip');
        const list = getEventsForDay(day).map((e) => dayView(e, day)).filter((e) => !!e.startTime === timed && (span ? span.textContent === String(e.title) : tip.startsWith(e.title)));
        if (!list.length) return null;
        if (timed && list.length > 1) {
            const grid = card.closest('.wk-body, .agenda-grid'), first = cell ? 0 : AGENDA_START_HOUR, hours = cell ? 24 : AGENDA_END_HOUR - AGENDA_START_HOUR + 1;
            const at = first + parseFloat(card.style.top) / (parseFloat(grid.style.height) / hours);
            list.sort((a, b) => Math.abs(hour(a.startTime) - at) - Math.abs(hour(b.startTime) - at));
        }
        return { id: list[0].id, day };
    }
    body.addEventListener('click', (e) => {
        const card = e.target.closest('.agenda-event-item'), hit = card && find(card);
        if (!hit) return;
        e.stopPropagation(); e.preventDefault();
        if (!window.mPeek(hit, card)) openFromAgenda(hit);
    }, true);
    function openFromAgenda(hit) {
        const was = { mode: agendaMode, date: agendaDate, top: body.scrollTop, left: body.scrollLeft };
        document.body.classList.remove('m-dock-hidden');
        goToEventAndGlow(hit.id, hit.day);
        window.scrollTo(0, 0);
        showToast('Evento abierto', 'ok', { label: 'Volver a Agenda', fn: () => {
            openAgendaFunc();
            agendaMode = was.mode; agendaDate = was.date;
            renderAgenda();
            const back = () => { body.scrollTop = was.top; body.scrollLeft = was.left; };
            back(); requestAnimationFrame(back);
        } });
    }
    window.mOpenFromAgenda = openFromAgenda;
    window.mFindInAgenda = find;
})();

// ===== Al abrir: aviso si hace tiempo de la última copia de seguridad =====
(function () {
    'use strict';
    const DAYS = 7, SNOOZE = 3, KEY = 'mBackupAsk', DAY = 864e5;
    const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    function lastSafe() {   // cuenta también lo que ya se ha guardado con la sincronización
        let sync = 0;
        try { if (window.ghSync && window.ghSync.active()) sync = +new Date(JSON.parse(get('calGhSync')).at) || 0; } catch (e) { }
        return Math.max(Number(get('mLastBackup')) || 0, sync, window.mGoogle ? window.mGoogle.lastSync() : 0);
    }
    function ask() {
        const now = Date.now(), last = lastSafe();
        if (!events.length || now - last < DAYS * DAY || now - (Number(get(KEY)) || 0) < SNOOZE * DAY) return;
        if (document.querySelector('.m-backup') || window.mSettings.isOpen() || document.body.classList.contains('m-panel-open') || getComputedStyle(document.getElementById('eventModal')).display !== 'none') { setTimeout(ask, 20000); return; }
        const el = document.createElement('div');
        el.className = 'm-backup'; el.setAttribute('role', 'status');
        el.innerHTML = '<b></b><p>Guárdala para no perder tus eventos si le pasa algo al móvil.</p><div><button type="button" class="m-b-no">Ahora no</button><button type="button" class="m-b-yes">Guardar copia</button></div>';
        el.querySelector('b').textContent = last ? 'Tu última copia es de hace ' + Math.floor((now - last) / DAY) + ' días' : 'Todavía no tienes ninguna copia';
        const close = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 260); };
        el.querySelector('.m-b-no').addEventListener('click', () => { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { } close(); });
        el.querySelector('.m-b-yes').addEventListener('click', () => { close(); document.getElementById('mSetBackup').click(); });
        window.mHaptic.onTap(el.querySelector('.m-b-yes'));
        document.body.appendChild(el);
        void el.offsetWidth; el.classList.add('show');
    }
    setTimeout(ask, 2500);
    // La app instalada puede pasar días sin cerrarse: también se mira al volver a ella
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(ask, 1500); });
})();

// ===== Aviso de «no hay nada»: el mismo en Inicio, Eventos y Documentos =====
window.mEmpty = function (icon, title, text, action, fn) {
    const box = document.createElement('div'), ring = document.createElement('span'), i = document.createElement('i'), h = document.createElement('b'), p = document.createElement('p');
    box.className = 'm-nothing'; ring.className = 'm-nothing-i'; i.className = icon; h.textContent = title; p.textContent = text;
    ring.appendChild(i); box.append(ring, h, p);
    if (action) {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = action; b.addEventListener('click', fn); box.appendChild(b);
    }
    return box;
};

// ===== Agenda: Día / 3 días / Semana, «todo el día», deslizar y tocar un hueco =====
(function () {
    'use strict';
    const body = document.getElementById('agendaBody'), popup = document.getElementById('agendaPopup');
    const VIEW = 'mAgendaView', H = AGENDA_HOUR_HEIGHT;
    const btn = (id) => document.getElementById(id);
    let weekView = '3';
    try { weekView = localStorage.getItem(VIEW) === '7' ? '7' : '3'; } catch (e) { }
    const view = () => (agendaMode === 'day' ? 'day' : weekView);

    // ---- Selector, con la misma marca deslizante que en Ajustes ----
    const seg = document.createElement('div');
    seg.className = 'm-ag-seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Vista de la agenda');
    seg.innerHTML = '<span class="m-ag-pill"></span><button type="button" data-v="day">Día</button><button type="button" data-v="3">3 días</button><button type="button" data-v="7">Semana</button>';
    btn('agendaModeBtn').before(seg);
    const nav = popup.querySelector('.agenda-nav');
    btn('agendaPrev').after(btn('agendaTodayBtn'));   // ‹ Hoy ›
    seg.querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => {
            const v = b.dataset.v;
            if (v === view()) return;
            if (v === 'day') agendaMode = 'day';   // el día que se estaba viendo
            else {
                agendaMode = 'week'; weekView = v;
                try { localStorage.setItem(VIEW, v); } catch (e) { }
            }
            renderAgenda();
            if (v !== 'day') body.scrollTop = 7 * H - 12;
            else if (agendaDate === formatDate(new Date())) scrollAgendaToNow();
            else toFirst();
            fade(0);
        });
        window.mHaptic.onTap(b);
    });
    function toFirst() {   // un día que no es hoy empieza por su primer evento
        const tops = [...body.querySelectorAll('.agenda-event-item')].map((x) => parseFloat(x.style.top) || 0);
        body.scrollTop = Math.max(0, (tops.length ? Math.min(...tops) : 8 * H) - H);
    }
    // Al cambiar de día se mantiene la hora, salvo que así no se viera ningún evento
    function keepInSight() {
        if (agendaMode !== 'day') return;
        const seen = [...body.querySelectorAll('.agenda-event-item')].map((x) => [parseFloat(x.style.top) || 0, x.offsetHeight]);
        if (seen.length && !seen.some(([y, h]) => y + h > body.scrollTop + 10 && y < body.scrollTop + body.clientHeight - 20)) toFirst();
    }
    ['agendaPrev', 'agendaNext'].forEach((id) => btn(id).addEventListener('click', keepInSight));
    function fade(dir) {
        const el = body.firstElementChild;
        if (!el || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        el.animate([{ opacity: 0.2, transform: dir ? 'translateX(' + dir * 36 + 'px)' : 'none' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
    }

    const origHeader = window.updateAgendaHeader;
    window.updateAgendaHeader = function () {
        const r = origHeader.apply(this, arguments), v = view();
        seg.style.setProperty('--i', ['day', '3', '7'].indexOf(v));
        seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
        popup.classList.toggle('m-v-3', v === '3'); popup.classList.toggle('m-v-7', v === '7'); popup.classList.toggle('m-v-day', v === 'day');
        if (v !== 'day') {
            const a = parseD(weekStartOf(agendaDate)), b = parseD(addDaysStr(weekStartOf(agendaDate), 6));
            const m = (d, o) => d.toLocaleDateString('es-ES', { month: o });
            btn('agendaTitle').textContent = a.getMonth() === b.getMonth() ? a.getDate() + ' al ' + b.getDate() + ' de ' + m(b, 'long') : a.getDate() + ' ' + m(a, 'short') + ' al ' + b.getDate() + ' ' + m(b, 'short');
        }
        return r;
    };

    // ---- Eventos sin hora: franja fija encima de las horas ----
    const strip = document.createElement('div');
    strip.className = 'm-allday'; strip.hidden = true;
    const free = document.createElement('p');
    free.className = 'm-ag-empty'; free.hidden = true;
    body.before(strip, free);
    function paintStrip(list) {
        strip.textContent = '';
        strip.hidden = !list.length;
        if (!list.length) return;
        const cap = document.createElement('span');
        cap.className = 'm-ad-cap'; cap.textContent = 'Todo el día';
        const wrap = document.createElement('div');
        wrap.className = 'm-ad-list';
        const day = agendaDate;
        list.forEach((ev) => {
            const cat = ev.categoryId ? categories.find((c) => c.id === ev.categoryId) : null, b = document.createElement('button');
            b.type = 'button'; b.className = 'm-ad-chip' + (isEventDone(ev) ? ' m-done' : '');
            let ink = '';
            if (cat && cat.type === 'image' && cat.backgroundImage) { b.style.backgroundImage = 'url("' + cat.backgroundImage + '")'; b.classList.add('m-img'); ink = '#fff'; }
            else if (cat) { b.style.backgroundColor = cat.color; ink = getContrastColor(cat.color, false); }
            if (ink) b.style.setProperty('--ink', ink);
            b.textContent = ev.title;
            b.addEventListener('click', () => window.mOpenFromAgenda({ id: ev.id, day }));
            wrap.appendChild(b);
        });
        strip.append(cap, wrap);
    }

    // Un día sin eventos con hora también enseña sus horas: así se puede tocar un hueco
    const origDay = window.buildAgenda;
    window.buildAgenda = function () {
        const day = agendaDate, all = getEventsForDay(day), timed = (e) => !!dayView(e, day).startTime;
        paintStrip(all.filter((e) => !timed(e)));
        free.hidden = all.some(timed);
        if (all.some(timed)) return origDay.apply(this, arguments);
        const real = window.getEventsForDay;
        window.getEventsForDay = () => [{ id: -1, title: '', start: day, startTime: '00:00', endTime: '00:30' }];
        try { origDay.apply(this, arguments); } finally { window.getEventsForDay = real; }
        body.querySelectorAll('.agenda-event-item').forEach((x) => x.remove());
        free.textContent = all.length ? 'Nada más con hora. Toca un hueco para añadir algo.' : 'Día libre. Toca un hueco para añadir algo.';
    };
    const origWeek = window.buildWeekAgenda;
    window.buildWeekAgenda = function () {
        paintStrip([]); free.hidden = true;
        const r = origWeek.apply(this, arguments), row = body.querySelector('.wk-allday');
        if (row && !row.querySelector('.wk-chip')) row.remove();
        else if (row) row.querySelector('.wk-gutter').textContent = 'Todo el día';
        return r;
    };

    // ---- «Semana»: en columnas tan estrechas el texto salía partido. Cada bloque lleva el icono de su categoría
    // (o la inicial del evento), y al tocarlo se lee entero abajo ----
    function marks() {
        body.querySelectorAll('.wk .agenda-event-item').forEach((card) => {
            const t = card.querySelector('.event-title-sm'), name = (t ? t.textContent : card.dataset.tooltip || card.title || '').trim();
            card.setAttribute('aria-label', name);
            if (card.querySelector('.event-icon-sm') || !name) return;
            const b = document.createElement('b');
            b.className = 'm-wk-l'; b.textContent = Array.from(name)[0].toUpperCase();
            if (t) b.style.color = t.style.color;
            card.prepend(b);
        });
    }
    const peek = document.createElement('button');
    peek.type = 'button'; peek.className = 'm-peek';
    peek.innerHTML = '<span class="m-pk-dot"></span><span class="m-pk-tx"><b></b><small></small></span><span class="m-pk-go">Ver</span>';
    popup.appendChild(peek);
    let peeked = null;
    function hidePeek() { peek.classList.remove('show'); body.querySelectorAll('.m-picked').forEach((x) => x.classList.remove('m-picked')); peeked = null; }
    window.mPeek = (hit, card) => {
        if (view() !== '7') return false;
        const raw = getEventsForDay(hit.day).find((e) => e.id === hit.id), ev = raw && dayView(raw, hit.day);
        if (!ev) return false;
        if (card.classList.contains('m-picked')) { hidePeek(); return true; }
        hidePeek();
        peeked = hit; card.classList.add('m-picked');
        const cat = categories.find((c) => c.id === ev.categoryId), dot = peek.firstChild;
        dot.style.background = cat && cat.type === 'image' && cat.backgroundImage ? 'center / cover url("' + cat.backgroundImage + '")' : cat ? cat.color : 'var(--m-ink2)';
        peek.querySelector('b').textContent = ev.title;
        const day = parseD(hit.day).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' });
        peek.querySelector('small').textContent = day[0].toUpperCase() + day.slice(1) + ' · ' + (ev.timeLabel || (ev.startTime ? ev.startTime.slice(0, 5) + (ev.endTime ? ' - ' + ev.endTime.slice(0, 5) : '') : 'Todo el día')) + (ev.location ? ' · ' + ev.location : '');
        peek.classList.add('show');
        return true;
    };
    peek.addEventListener('click', () => { const hit = peeked; hidePeek(); if (hit) window.mOpenFromAgenda(hit); });

    // ---- La semana se abre por hoy y, al repintarse, no pierde el sitio ----
    let shown = '', landEnd = false;
    const toToday = () => {
        const cols = [...body.querySelectorAll('.wk-col')], i = cols.findIndex((c) => c.classList.contains('today'));
        body.scrollLeft = landEnd ? 1e5 : i > 0 ? cols[i].offsetLeft - cols[0].offsetLeft : 0;
    };
    const origRender = window.renderAgenda;
    window.renderAgenda = function () {
        const left = body.scrollLeft, key = agendaMode === 'week' ? weekView + weekStartOf(agendaDate) : 'day';
        const r = origRender.apply(this, arguments);
        if (key === 'day') body.scrollLeft = 0; else if (key === shown) body.scrollLeft = left; else toToday();
        shown = key; landEnd = false;
        hidePeek();
        if (view() === '7') marks();
        return r;
    };
    const origClose = window.closeAgendaFunc;
    window.closeAgendaFunc = function () { shown = ''; hidePeek(); return origClose.apply(this, arguments); };
    btn('agendaTodayBtn').addEventListener('click', () => { if (agendaMode === 'week') toToday(); });

    // ---- Deslizar cambia de día o de semana. En «3 días» primero se recorre la semana ----
    let st = null;
    body.addEventListener('touchstart', (e) => {
        const t = e.touches[0];
        st = e.touches.length === 1 && t.clientX > 24 && t.clientX < innerWidth - 24 ? { x: t.clientX, y: t.clientY, t: Date.now(), left: body.scrollLeft } : null;
    }, { passive: true });
    body.addEventListener('touchcancel', () => { st = null; }, { passive: true });
    body.addEventListener('touchend', (e) => {
        const s = st; st = null;
        if (!s) return;
        const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
        if (Date.now() - s.t > 800 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
        const n = dx < 0 ? 1 : -1;
        if (view() === '3' && (n > 0 ? s.left < body.scrollWidth - body.clientWidth - 2 : s.left > 2)) return;
        landEnd = view() === '3' && n < 0;
        btn(n > 0 ? 'agendaNext' : 'agendaPrev').click();
        fade(n);
    }, { passive: true });

    // ---- Tocar un hueco: evento nuevo a esa hora ----
    const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    body.addEventListener('click', (e) => {
        if (e.target.closest('.agenda-event-item, .wk-head, .wk-allday')) return;
        const col = e.target.closest('.wk-col'), grid = col || e.target.closest('.agenda-grid');
        if (!grid) return;
        if (peeked) { hidePeek(); return; }   // con un evento elegido, tocar fuera solo lo suelta
        const day = col ? addDaysStr(weekStartOf(agendaDate), [...body.querySelectorAll('.wk-col')].indexOf(col)) : agendaDate;
        const min = Math.max(0, Math.min(47, Math.floor((e.clientY - grid.getBoundingClientRect().top) / H * 2))) * 30;
        showEventModal(day);
        [['eventStartTime', hm(min)], ['eventEndTime', min + 60 < 1440 ? hm(min + 60) : '23:59']].forEach(([id, v]) => {
            const el = btn(id);
            el.value = v; el.dispatchEvent(new Event('input', { bubbles: true }));
        });
    });
})();

// ===== Eventos: al tocar uno se ve de verdad, Próximos por grupos y búsqueda en todos los meses =====
(function () {
    'use strict';
    const side = document.getElementById('upcomingSidebar'), nextList = document.getElementById('upcomingEventsList'), monthList = document.getElementById('evList');

    // El panel se quedaba abierto tapando el evento al que lleva
    const origGo = window.goToEventAndGlow;
    window.goToEventAndGlow = function () {
        const was = sidebarOpen && { tab: evTab, top: (evTab === 'month' ? monthList : nextList).scrollTop };
        if (was) { evCloseFilterPop(); closeSidebarFunc(); document.body.classList.remove('m-dock-hidden'); }
        const r = origGo.apply(this, arguments);
        if (was) {
            window.scrollTo(0, 0);
            showToast('Evento abierto', 'ok', { label: 'Volver a Eventos', fn: () => {
                if (sidebarOpen) return;
                setEvTab(was.tab);
                sidebarOpen = true; side.classList.add('open');
                requestAnimationFrame(() => { (was.tab === 'month' ? monthList : nextList).scrollTop = was.top; });
            } });
        }
        return r;
    };

    // ---- Próximos ----
    const LATE_DAYS = 30, LIMIT = { late: 3, later: 10 }, open = new Set();
    function isOver(o, today, now) {
        const last = o.end || o.start;
        if (last !== today) return last < today;
        if (!o.startTime) return false;
        let end = o.endTime;
        if (!end) end = String(Number(o.startTime.slice(0, 2)) + 1).padStart(2, '0') + o.startTime.slice(2, 5);   // sin hora de fin: una hora
        else if (last === o.start && end <= o.startTime) return false;   // acaba pasada la medianoche
        return end <= now;
    }
    function group(key, title, list, today) {
        const sec = document.createElement('section'), h = document.createElement('h3');
        sec.className = 'm-ev-sec m-ev-' + key;
        h.textContent = title;
        if (list.length > 1 || key === 'late') { const c = document.createElement('span'); c.textContent = list.length; h.appendChild(c); }
        sec.appendChild(h);
        const max = open.has(key) ? Infinity : LIMIT[key] || Infinity;
        list.slice(0, max).forEach((o) => {
            const card = evBuildCard(o, today), date = card.querySelector('.upcoming-event-item-date');
            if (key === 'today' || key === 'tomorrow') {   // el día ya lo dice el título del grupo
                const first = date.firstElementChild;
                if (o.end && o.end > o.start) first.textContent = 'Hasta el ' + parseD(o.end).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
                else if (o.startTime) { first.nextElementSibling.remove(); first.remove(); }
                else first.textContent = 'Todo el día';
            }
            sec.appendChild(card);
        });
        if (list.length > max) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'm-ev-more';
            b.textContent = 'Ver ' + (list.length - max) + ' más';
            b.addEventListener('click', () => { open.add(key); const top = nextList.scrollTop; loadUpcomingEventsNow(); nextList.scrollTop = top; });
            sec.appendChild(b);
        }
        nextList.appendChild(sec);
    }
    window.loadUpcomingEventsNow = function () {
        const top = nextList.scrollTop, d = new Date(), today = formatDate(d), now = d.toTimeString().slice(0, 5);
        const tomorrow = addDaysStr(today, 1), sunday = addDaysStr(weekStartOf(today), 6), nextSunday = addDaysStr(sunday, 7);
        const all = events.flatMap((ev) => eventOccurrences(ev, addDaysStr(today, -LATE_DAYS), addDaysStr(today, 120))).filter((o) => !isEventDone(o));
        const day = (o) => (o.start < today ? today : o.start);
        const order = (a, b) => day(a).localeCompare(day(b)) || (a.startTime || '').localeCompare(b.startTime || '') || a.id - b.id;
        const late = all.filter((o) => isOver(o, today, now)).sort((a, b) => order(b, a) || 0), next = all.filter((o) => !isOver(o, today, now)).sort(order);
        late.sort((a, b) => b.start.localeCompare(a.start) || (b.startTime || '').localeCompare(a.startTime || ''));   // lo último, primero
        nextList.textContent = '';
        if (!all.length) { nextList.appendChild(window.mEmpty('fi fi-sr-calendar', 'Nada por delante', 'No hay eventos próximos.')); return; }
        if (late.length) group('late', 'Atrasados', late, today);
        const inside = (from, to) => next.filter((o) => day(o) >= from && day(o) <= to);
        [['today', 'Hoy', today, today], ['tomorrow', 'Mañana', tomorrow, tomorrow], ['week', 'Esta semana', addDaysStr(today, 2), sunday],
            ['next', 'La semana que viene', [addDaysStr(sunday, 1), addDaysStr(today, 2)].sort()[1], nextSunday], ['later', 'Más adelante', addDaysStr(nextSunday, 1), '9999-12-31']]
            .forEach(([key, title, from, to]) => { const l = inside(from, to); if (l.length) group(key, title, l, today); });
        nextList.scrollTop = top;
    };
    // Mientras está abierto, lo que termina pasa solo a Atrasados
    setInterval(() => { if (sidebarOpen && evTab === 'upcoming' && !document.hidden && !document.querySelector('.m-swiping')) loadUpcomingEventsNow(); }, 60000);
    document.getElementById('menuUpcoming').addEventListener('click', () => { open.clear(); loadUpcomingEvents(); nextList.scrollTop = 0; });

    // ---- Búsqueda en todos los meses ----
    const input = document.getElementById('evSearchInput');
    input.placeholder = 'Buscar en todos los meses…';
    const searching = () => !!evQuery.trim();
    const origMonth = window.evMonthEvents;
    window.evMonthEvents = function () {
        if (!searching()) return origMonth.apply(this, arguments);
        const today = formatDate(new Date());
        // Los que se repiten salen una vez: el próximo o, si ya terminaron, el último
        return events.flatMap((ev) => {
            if (!ev.repeat) return [ev];
            const o = eventOccurrences(ev, today, addDaysStr(today, 370)).find((x) => x.start >= today) || eventOccurrences(ev, ev.start, today).pop();
            return o ? [o] : [];
        });
    };
    const origPanel = window.renderEventsPanelNow;
    window.renderEventsPanelNow = function () {
        const r = origPanel.apply(this, arguments);
        if (evTab !== 'month' || !searching()) return r;
        const cards = [...monthList.querySelectorAll('.upcoming-event-item')], today = formatDate(new Date()), year = today.slice(0, 4);
        cards.forEach((c) => {
            const ev = c.__mEv, first = c.querySelector('.upcoming-event-item-date').firstElementChild;
            if (!ev || !first) return;
            if (ev.start.slice(0, 4) !== year) first.textContent += ' ' + ev.start.slice(0, 4);
            if (ev.repeat) first.textContent += ' · Se repite';
        });
        if (evSort === 'date' && !evDesc) {   // lo que viene, antes que lo pasado
            const head = (t) => { const g = document.createElement('div'); g.className = 'ev-group'; g.textContent = t; return g; };
            const last = (c) => c.__mEv.end || c.__mEv.start;
            const ahead = cards.filter((c) => last(c) >= today), past = cards.filter((c) => last(c) < today).reverse();
            if (ahead.length && past.length) monthList.append(head('Próximos'), ...ahead, head('Pasados'), ...past);
            else if (past.length) monthList.append(...past);
        }
        const pager = document.getElementById('evPager'), t = document.createElement('span');
        t.textContent = cards.length + (cards.length === 1 ? ' resultado' : ' resultados') + ' en todos los meses';
        pager.textContent = ''; pager.appendChild(t);
        return r;
    };
    loadUpcomingEvents();
})();

// ===== Documentos: una sola lista, con Recientes arriba y las carpetas cerradas =====
(function () {
    'use strict';
    const list = document.getElementById('documentsContent'), OPEN = 'mFoldersOpen', SEEN = 'mDocsSeen';
    const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
    const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
    folderOrderMode = 'ordered';
    try { localStorage.setItem('folderOrderMode', 'ordered'); } catch (e) { }

    // ---- Carpetas: cerradas de entrada; se recuerda cuáles se dejan abiertas ----
    const openIds = new Set(load(OPEN, []).map(String)), setState = folderOpenState.set.bind(folderOpenState);
    folderOpenState.set = (id, isOpen) => {   // la app lo llama al abrir o cerrar una a mano
        if (isOpen) openIds.add(String(id)); else openIds.delete(String(id));
        save(OPEN, [...openIds]);
        return setState(id, isOpen);
    };
    let known = null;
    // Lo recién creado o movido a una carpeta se tiene que ver: se abre esa carpeta
    function reveal() {
        const now = new Map([...files.map((f) => ['f' + f.id, f.folderId]), ...folders.map((f) => ['c' + f.id, getFolderParentId(f)])]);
        if (known && known.size) {
            const fresh = [...now].filter(([k, parent]) => !known.has(k) || known.get(k) !== parent);
            if (fresh.length === 1) for (let id = fresh[0][1], n = 0; id && n < 50; n++) {
                folderOpenState.set(id, true);
                const f = folders.find((x) => x.id === id);
                id = f ? getFolderParentId(f) : null;
            }
        }
        known = now;
    }

    // ---- Recientes: lo último abierto o cambiado ----
    let seen = load(SEEN, {});
    ['openPdfViewer', 'openDocViewer', 'openDocEditor'].forEach((name) => {
        const orig = window[name];
        window[name] = function (file) {
            if (file && file.id && files.some((f) => f.id === file.id)) {
                seen[file.id] = Date.now();
                const top = Object.entries(seen).sort((a, b) => b[1] - a[1]).slice(0, 20);
                seen = Object.fromEntries(top); save(SEEN, seen);
                if (!docSearchTerm) paintRecent();
            }
            return orig.apply(this, arguments);
        };
    });
    const stamp = (f) => Math.max(seen[f.id] || 0, +new Date(f.updatedAt || f.createdAt || 0) || 0);
    const head = (text) => { const h = document.createElement('h3'); h.className = 'm-doc-h'; h.textContent = text; return h; };
    function paintRecent() {
        const old = list.querySelector('.m-recent');
        if (old) old.remove();
        if (files.length < 5) return;   // con pocos, la lista ya se ve entera
        const sec = document.createElement('section'), row = document.createElement('div');
        sec.className = 'm-recent'; row.className = 'm-recent-row';
        files.slice().sort((a, b) => stamp(b) - stamp(a)).slice(0, 6).forEach((f) => {
            const fo = folders.find((x) => x.id === f.folderId), el = createFileElement(f, fo ? fo.color || null : null);
            const b = document.createElement('button'), t = document.createElement('b'), s = document.createElement('small'), ic = el.querySelector(':scope > i');
            b.type = 'button'; b.className = 'm-recent-card' + (el.classList.contains('doc-missing') ? ' doc-missing' : '');
            t.textContent = f.title || 'Documento sin título'; s.textContent = fo ? fo.name : 'Sin carpeta';
            if (ic) b.appendChild(ic);
            b.append(t, s);
            b.addEventListener('click', () => el.click());
            row.appendChild(b);
        });
        sec.append(head('Recientes'), row);
        list.prepend(sec);
    }

    const origRender = window.renderDocuments;
    window.renderDocuments = function () {
        reveal();
        folders.forEach((f) => setState(f.id, openIds.has(String(f.id))));
        const top = list.scrollTop, side = list.querySelector('.m-recent-row'), left = side ? side.scrollLeft : 0;
        const r = origRender.apply(this, arguments);
        if (docSearchTerm) return r;
        const loose = files.filter((f) => !f.folderId || !folders.some((x) => x.id === f.folderId)).sort(sortByRecent);
        if (!folders.length) list.textContent = '';
        if (!folders.length && !files.length) {
            list.textContent = ''; list.appendChild(window.mEmpty('fi fi-sr-folder-open', 'Todavía no hay documentos', 'Crea uno o impórtalo con los botones de abajo.'));
            return r;
        }
        if (folders.length && files.length) list.prepend(head('Carpetas'));
        if (loose.length) {
            const sec = document.createElement('section');
            sec.className = 'm-loose';
            sec.append(head(folders.length ? 'Sin carpeta' : 'Documentos'), ...loose.map((f) => createFileElement(f, null)));
            list.append(sec);
        }
        paintRecent();
        list.scrollTop = top;
        const now = list.querySelector('.m-recent-row');
        if (now) now.scrollLeft = left;
        return r;
    };

    // ---- Menú «···» de cada carpeta: el mismo gesto que en Word y PDF ----
    const shut = (except) => document.querySelectorAll('.folder-header.m-open, .file-item.m-open').forEach((x) => { if (x !== except) x.classList.remove('m-open'); });
    document.addEventListener('pointerdown', (e) => { const x = document.querySelector('.folder-header.m-open'); if (x && !x.contains(e.target)) x.classList.remove('m-open'); }, true);
    function menu(host, acts, last, small) {
        acts.classList.add('m-acts');
        last.classList.add('m-opt'); last.setAttribute('aria-label', 'Opciones');
        last.innerHTML = '<i class="fas fa-ellipsis m-ic-opt"></i><i class="fi fi-sr-trash m-ic-del"></i>';
        const rest = small.filter((b) => b !== last);
        rest.forEach((b, i) => b.classList.add('m-a' + (rest.length - i)));
        // El primer toque despliega; el segundo, sobre la papelera, borra
        acts.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (b === last && !host.classList.contains('m-open')) { e.stopPropagation(); e.preventDefault(); shut(host); host.classList.add('m-open'); }
            else host.classList.remove('m-open');
        }, true);
    }
    const origFolder = window.buildFolderNode;
    window.buildFolderNode = function (folder) {
        const node = origFolder.apply(this, arguments), h = node.querySelector('.folder-header'), acts = h && h.querySelector('.folder-actions');
        if (!acts) return node;
        const btns = [...acts.querySelectorAll('button')];
        h.style.setProperty('--m-fc', h.style.backgroundColor);   // en el móvil el color va en el icono
        menu(h, acts, btns[btns.length - 1], btns);
        // Toda la cabecera abre y cierra, no solo el icono y el nombre
        h.addEventListener('click', (e) => { if (!e.target.closest('.folder-actions, .folder-name, .folder-toggle-icon')) h.querySelector('.folder-name').click(); });
        return node;
    };

    // ---- Los documentos creados aquí también se renombran, mueven y borran ----
    function editOwn(file) {
        ATTACH_KINDS.mOwn = { icon: 'fi fi-sr-document', color: 'inherit', label: 'Documento de la app' };
        try { openEditAttachmentModal({ ...file, ext: 'mOwn' }); } finally { delete ATTACH_KINDS.mOwn; }
    }
    function removeOwn(file) {
        showConfirmModal({
            title: 'Borrar documento', message: '¿Seguro que quieres borrar «' + (file.title || 'Documento sin título') + '»?', cancelText: 'Cancelar', deleteText: 'Borrar',
            onConfirm: () => {
                files = files.filter((f) => f.id !== file.id);
                safeSave('calendarFiles', files);
                renderDocuments();
                showToast('Documento borrado', 'ok', { label: 'Deshacer', fn: undo });
            }
        });
    }
    const origFile = window.createFileElement;
    window.createFileElement = function (file) {
        const el = origFile.apply(this, arguments);
        if (isAttachment(file) || el.querySelector('.file-actions')) return el;
        const acts = document.createElement('div');
        acts.className = 'file-actions m-two';
        const free = (fn) => () => {   // si está minimizado, al cerrarlo volvería a guardarse
            if (isEditorHidden && currentEditorFileId === file.id) showToast('Está minimizado. Ciérralo antes de cambiarlo.');
            else fn(file);
        };
        const mk = (icon, title, cls, fn) => {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'file-action-btn' + cls; b.title = title; b.innerHTML = '<i class="' + icon + '"></i>';
            b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
            acts.appendChild(b);
            return b;
        };
        const a = mk('fa-solid fa-marker', 'Renombrar o mover', '', free(editOwn)), z = mk('fi fi-sr-trash', 'Borrar', ' danger', free(removeOwn));
        menu(el, acts, z, [a, z]);
        el.appendChild(acts);
        return el;
    };

    // ---- Textos que hablaban de lo que ya no hay ----
    const origToast = window.showToast;
    window.showToast = function (msg, ...rest) { return origToast.call(this, typeof msg === 'string' ? msg.replace(' como archivo suelto (míralo en "Sin ordenar")', ' en «Sin carpeta»') : msg, ...rest); };
    const origConfirm = window.showConfirmModal;
    window.showConfirmModal = function (o) { if (o && o.message) o = { ...o, message: String(o.message).replace(' Podrás deshacerlo con Ctrl+Z.', '') }; return origConfirm.call(this, o); };
    renderDocuments();
})();

// ===== PDF: a lo ancho, con dos dedos para ampliar =====
(function () {
    'use strict';
    const box = document.getElementById('pdfScroll'), pages = document.getElementById('pdfPages');
    const fitWidth = () => {
        if (!pdfv.pages.length) return 1;
        return Math.max(0.25, Math.min(4, (box.clientWidth - 12) / (Math.max(...pdfv.pages.map((p) => p.wpt)) * PDF_PX)));
    };
    window.pdfFitZoom = fitWidth;
    // Cambia el zoom dejando quieto el punto (x, y) de la pantalla
    function zoomAt(z, x, y) {
        const fit = fitWidth(), old = pdfv.zoom, r = box.getBoundingClientRect(), mx = x - r.left, my = y - r.top;
        z = Math.min(4, z);
        pdfv.fit = z <= fit * 1.02 ? 'auto' : null;
        if (pdfv.fit) z = fit;
        const k = z / old, cx = (box.scrollLeft + mx) * k - mx, cy = (box.scrollTop + my) * k - my;
        pdfSetZoom(z, false);
        box.scrollLeft = cx; box.scrollTop = cy;
    }
    let pinch = null, tap = null;
    const two = (e) => { const [a, b] = e.touches; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
    box.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 2 || !pdfv.pdf) return;
        const t = two(e), r = pages.getBoundingClientRect();
        pinch = { ...t, k: 1, from: pdfv.zoom }; tap = null;
        pages.style.transformOrigin = (t.x - r.left) + 'px ' + (t.y - r.top) + 'px';
        pages.style.willChange = 'transform';
    }, { passive: true });
    box.addEventListener('touchmove', (e) => {
        if (!pinch) return;
        if (e.cancelable) e.preventDefault();
        if (e.touches.length !== 2) return;
        pinch.k = Math.max(0.6, Math.min(4 / pinch.from, two(e).d / pinch.d));
        pages.style.transform = 'scale(' + pinch.k + ')';
    }, { passive: false });
    const end = (e) => {
        if (pinch) {
            const p = pinch; pinch = null;
            pages.style.transform = pages.style.transformOrigin = pages.style.willChange = '';
            zoomAt(p.from * p.k, p.x, p.y);
            return;
        }
        // Dos toques seguidos: ampliar ahí o volver a lo ancho
        const t = e.changedTouches[0], now = Date.now();
        if (e.type === 'touchend' && e.touches.length === 0 && tap && now - tap.t < 300 && Math.hypot(t.clientX - tap.x, t.clientY - tap.y) < 24) {
            tap = null;
            if (e.cancelable) e.preventDefault();
            zoomAt(pdfv.zoom > fitWidth() * 1.1 ? 0 : fitWidth() * 2, t.clientX, t.clientY);
        } else tap = { t: now, x: t.clientX, y: t.clientY };
    };
    box.addEventListener('touchend', end, { passive: false });
    box.addEventListener('touchcancel', end, { passive: true });
})();

// ===== Word: modo lectura (letra grande, a lo ancho) o la página tal cual =====
(function () {
    'use strict';
    const panel = document.getElementById('docEditorPanel'), pages = document.getElementById('docViewerPages'), SIZES = [1, 1.15, 1.35, 1.6, 1.9];
    const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
    let reading = get('mDocPage') !== '1', size = SIZES.indexOf(Number(get('mDocSize')));
    if (size < 0) size = 1;
    const bar = document.createElement('div');
    bar.className = 'm-read-bar';
    bar.innerHTML = '<div class="m-ag-seg m-two" role="group" aria-label="Cómo se ve"><span class="m-ag-pill"></span><button type="button">Lectura</button><button type="button">Página</button></div>' +
        '<div class="m-read-size"><button type="button" aria-label="Letra más pequeña">A</button><button type="button" aria-label="Letra más grande">A</button></div>';
    panel.querySelector('.doc-editor-topbar').after(bar);
    const seg = bar.firstChild, [less, more] = bar.lastChild.children;
    function paint() {
        seg.style.setProperty('--i', reading ? 0 : 1);
        seg.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0) === reading)));
        bar.lastChild.style.visibility = reading ? '' : 'hidden';
        less.disabled = size === 0; more.disabled = size === SIZES.length - 1;
    }
    // Una sola vez por documento: sangrías pensadas para un folio, y viñetas con la fuente Symbol, que el móvil no tiene y salían en blanco
    function prepare(wrap) {
        if (wrap.dataset.mReady) return;
        wrap.dataset.mReady = '1';
        const px = (v) => parseFloat(v) || 0, soft = (v) => Math.round(v <= 24 ? v : Math.min(64, 24 + (v - 24) * .3));
        const todo = [...wrap.querySelectorAll('section.docx p')].map((p) => {
            const c = getComputedStyle(p), b = c.display === 'list-item' ? getComputedStyle(p, '::before').content : '';
            return [p, px(c.marginLeft), px(c.marginRight), px(c.textIndent), /[\uF000-\uF0FF]/.test(b)];
        });
        wrap.querySelectorAll('section.docx table').forEach((tb) => {   // una tabla ancha se desliza de lado, sin partir las palabras
            if (tb.parentElement.closest('table')) return;
            const d = document.createElement('div');
            d.className = 'm-tb'; tb.before(d); d.appendChild(tb);
        });
        todo.forEach(([p, left, right, first, bullet]) => {
            const ti = Math.max(-24, Math.min(24, first));
            p.style.setProperty('--m-ti', ti + 'px');
            p.style.setProperty('--m-ml', Math.max(soft(Math.max(0, left)), -ti) + 'px');   // la primera línea nunca empieza fuera de la pantalla
            p.style.setProperty('--m-mr', soft(Math.max(0, right)) + 'px');
            if (bullet) p.classList.add('m-bul');
        });
    }
    const orig = window.layoutViewer;
    window.layoutViewer = function () {
        const wrap = docViewerState && pages.querySelector('.docx-wrapper');
        if (wrap) { prepare(wrap); wrap.classList.toggle('m-read', reading); }
        if (!wrap || !reading) return orig.apply(this, arguments);
        wrap.style.zoom = SIZES[size];
        updateEditorCustomScrollbar();
    };
    function change(fn) {   // sin perder por dónde se iba
        const body = document.getElementById('docEditorBody'), at = body.scrollTop / Math.max(1, body.scrollHeight);
        fn(); paint(); window.layoutViewer();
        body.scrollTop = at * body.scrollHeight;
    }
    seg.querySelectorAll('button').forEach((b, i) => { b.addEventListener('click', () => change(() => { reading = i === 0; set('mDocPage', reading ? '0' : '1'); })); window.mHaptic.onTap(b); });
    less.addEventListener('click', () => change(() => { size = Math.max(0, size - 1); set('mDocSize', SIZES[size]); }));
    more.addEventListener('click', () => change(() => { size = Math.min(SIZES.length - 1, size + 1); set('mDocSize', SIZES[size]); }));
    paint();
})();

// ===== Eventos: el selector de arriba, igual que el de Agenda =====
(function () {
    'use strict';
    const tabs = document.querySelector('#upcomingSidebar .ev-tabs'), pill = document.createElement('span');
    pill.className = 'm-ag-pill';
    tabs.classList.add('m-ev-seg'); tabs.prepend(pill);
    const orig = window.setEvTab;
    const mark = () => {
        tabs.style.setProperty('--i', evTab === 'month' ? 1 : 0);
        document.getElementById('evTabUpcoming').setAttribute('aria-pressed', String(evTab !== 'month'));
        document.getElementById('evTabMonth').setAttribute('aria-pressed', String(evTab === 'month'));
    };
    window.setEvTab = function () { const r = orig.apply(this, arguments); mark(); return r; };
    mark();
})();

// ===== Eventos del día (la hoja de Inicio) =====
(function () {
    'use strict';
    const title = document.getElementById('dayEventsTitle'), list = document.getElementById('dayEventsList'), group = document.querySelector('#dayEventsModal .day-step-group');
    // Añadir pasa a la cabecera: el botón ancho ocupaba el sitio de un evento
    const add = document.createElement('button');
    add.type = 'button'; add.id = 'mDayAdd'; add.className = 'day-step'; add.setAttribute('aria-label', 'Añadir evento a este día');
    add.innerHTML = '<i class="fas fa-plus"></i>';
    add.addEventListener('click', () => document.getElementById('addEventToDay').click());
    group.prepend(add);

    const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    function when(ev, now) {   // «ahora», «en 40 min»… solo para lo de hoy que queda por hacer
        if (!ev.startTime || isEventDone(ev)) return '';
        const a = min(ev.startTime);
        let b = ev.endTime ? min(ev.endTime) : a + 1;
        if (b <= a) b = 1440;
        if (now >= a && now < b) return 'ahora';
        const left = a - now;
        if (left <= 0 || left > 180) return '';
        return 'en ' + (left < 60 ? left + ' min' : Math.floor(left / 60) + ' h' + (left % 60 ? ' ' + left % 60 + ' min' : ''));
    }
    function labels() {
        if (selectedDay !== formatDate(new Date())) return;
        const d = new Date(), now = d.getHours() * 60 + d.getMinutes();
        list.querySelectorAll('.event-item').forEach((card) => {
            const time = card.querySelector('.event-time');
            if (!time || !card.__mEv) return;
            const t = when(card.__mEv, now);
            let s = time.querySelector('.m-when');
            if (!t) { if (s) s.remove(); return; }
            if (!s) { s = document.createElement('b'); s.className = 'm-when'; time.appendChild(s); }
            if (s.textContent !== t) s.textContent = t;
        });
    }
    const orig = window.showDayEvents;
    window.showDayEvents = function (day) {
        const r = orig.apply(this, arguments), today = formatDate(new Date());
        const near = { [today]: 'Hoy', [addDaysStr(today, 1)]: 'Mañana', [addDaysStr(today, -1)]: 'Ayer' }[day], d = parseD(day), full = { day: 'numeric', month: 'long' };
        if (day.slice(0, 4) !== today.slice(0, 4)) full.year = 'numeric';
        title.textContent = near ? near + ', ' + d.toLocaleDateString('es-ES', full) : d.toLocaleDateString('es-ES', { weekday: innerWidth < 400 || full.year ? 'short' : 'long', ...full });
        const cards = [...list.querySelectorAll(':scope > .event-item')], done = cards.filter((c) => c.classList.contains('is-done'));
        if (done.length && done.length < cards.length) done.forEach((c) => list.appendChild(c));   // lo hecho, al final
        labels();
        return r;
    };
    setInterval(() => { if (!document.hidden) labels(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) labels(); });
    if (selectedDay && document.getElementById('dayEventsModal').style.display === 'flex') window.showDayEvents(selectedDay);
})();

// ===== Inicio: los filtros del buscador se quedan bajo el buscador al bajar por la página =====
(function () {
    'use strict';
    const pop = document.getElementById('searchFilterPop'), orig = window.positionSearchFilterPop;
    window.positionSearchFilterPop = function () {
        const r = orig.apply(this, arguments), base = pop.offsetParent;
        pop.style.position = 'absolute';
        pop.style.top = parseFloat(pop.style.top) - (base && base !== document.body ? base.getBoundingClientRect().top : -window.scrollY) + 'px';
        pop.style.maxHeight = Math.max(200, window.innerHeight - pop.getBoundingClientRect().top - 12) + 'px';   // en pantallas bajas no se sale
        return r;
    };
})();

// ===== Inicio: los filtros del buscador, con «Estado» como en los de Eventos =====
(function () {
    'use strict';
    const pop = document.getElementById('searchFilterPop'), chosen = new Set(), counters = {};
    const label = document.createElement('div'), chips = document.createElement('div');
    label.className = 'sfp-label'; label.textContent = 'Estado';
    chips.className = 'sfp-chips'; chips.id = 'mSfpStatus';
    pop.querySelector('.sfp-head').after(label, chips);

    // Un evento que se repite cuenta por la fecha con la que sale en la lista: la próxima
    function statusOf(ev, today) {
        const o = ev.repeat && eventOccurrences(ev, today, addDaysStr(today, 370))[0];
        return evStatusOf(o || ev, today);
    }
    const origMatch = window.eventMatchesSearch, origActive = window.hasActiveSearchFilters;
    window.hasActiveSearchFilters = function () { return chosen.size > 0 || origActive.apply(this, arguments); };
    window.eventMatchesSearch = function (ev) {
        return origMatch.apply(this, arguments) && (!chosen.size || chosen.has(statusOf(ev, formatDate(new Date()))));
    };

    function count() {
        const today = formatDate(new Date()), term = acNorm(searchInput.value.trim()), n = { done: 0, pending: 0, late: 0 };
        events.forEach((ev) => { if (origMatch(ev, term)) n[statusOf(ev, today)]++; });
        Object.keys(n).forEach((k) => { counters[k].textContent = n[k]; });
        fit('mSfpStatus');
    }
    const paint = () => chips.querySelectorAll('.sfp-chip').forEach((c) => {
        c.classList.toggle('on', chosen.has(c.dataset.v)); c.setAttribute('aria-pressed', chosen.has(c.dataset.v));
    });
    [['done', 'Hechos', '#3fb950'], ['pending', 'Pendientes', '#d29922'], ['late', 'Sin hacer', '#f85149']].forEach(([key, text, color]) => {
        const chip = document.createElement('div'), dot = document.createElement('span'), name = document.createElement('span'), num = document.createElement('span');
        chip.className = 'sfp-chip'; chip.dataset.v = key; chip.tabIndex = 0; chip.setAttribute('role', 'button');
        dot.className = 'sfp-dot'; dot.style.background = color;
        name.textContent = text;
        num.className = 'evf-count'; counters[key] = num;
        chip.append(dot, name, num);
        const toggle = () => { if (!chosen.delete(key)) chosen.add(key); paint(); onSearchFiltersChanged(); };
        chip.addEventListener('click', toggle);
        chip.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
        chips.appendChild(chip);
    });

    const origRender = window.renderSearchFilterPop, origSearch = window.searchEvents, origReset = window.resetSearchFilters;
    window.renderSearchFilterPop = function () { const r = origRender.apply(this, arguments); paint(); count(); return r; };
    const recount = () => { if (pop.classList.contains('open')) count(); };
    window.searchEvents = function () { const r = origSearch.apply(this, arguments); recount(); return r; };
    searchInput.addEventListener('input', recount);   // al escribir, la app llama a su propia búsqueda
    window.resetSearchFilters = function () { chosen.clear(); paint(); return origReset.apply(this, arguments); };
    // Categorías con su color, como en Nuevo / Editar evento
    function dress(id) {
        document.getElementById(id).querySelectorAll('.sfp-chip').forEach((chip, i) => {
            const c = categories[i - 1];
            if (!c) { chip.classList.add('m-none'); return; }
            const img = c.type === 'image' && c.backgroundImage;
            chip.classList.add('m-cat'); chip.classList.toggle('m-img', !!img);
            if (img) chip.style.backgroundImage = 'url("' + c.backgroundImage + '")';
            chip.style.setProperty('--m-c', c.color || '#888');
            chip.style.setProperty('--m-ct', !img && isLightColor(c.color || '#888') ? '#000' : '#fff');
        });
    }
    // Estados: siempre en una línea. Si no caben, se estrechan un poco, y solo al final se quitan los puntos de color
    function fit(id) {
        const row = document.getElementById(id), steps = ['m-f1', 'm-f2', 'm-f3', 'm-f4'];
        row.classList.remove(...steps);
        steps.some((c, i) => { if (row.scrollWidth <= row.clientWidth) return true; if (i) row.classList.remove(steps[i - 1]); row.classList.add(c); return false; });
    }
    // Importancia: la marca se desliza, como en el menú de abajo
    function slider(id) {
        const seg = document.getElementById(id), opts = [...seg.querySelectorAll('[data-v]')], pill = document.createElement('span');
        pill.className = 'm-ag-pill'; seg.prepend(pill);
        opts.forEach((o, i) => { o.setAttribute('role', 'button'); o.tabIndex = 0; o.addEventListener('click', () => seg.style.setProperty('--i', i)); });
        return () => {
            seg.style.setProperty('--i', Math.max(0, opts.findIndex((o) => o.classList.contains('on'))));
            opts.forEach((o) => o.setAttribute('aria-pressed', String(o.classList.contains('on'))));
        };
    }
    const dressed = (name, cats, status, imp) => {
        const o = window[name], mark = slider(imp);
        window[name] = function () { const r = o.apply(this, arguments); dress(cats); mark(); fit(status); return r; };
    };
    dressed('renderSearchFilterPop', 'sfpCategories', 'mSfpStatus', 'sfpImportance'); dressed('evRenderFilterPop', 'evfCategories', 'evfStatus', 'evfImportance');
    // El de Eventos tampoco se sale por abajo en pantallas bajas
    const center = (el) => { if (window.innerWidth <= 600) el.style.left = (window.innerWidth - el.offsetWidth) / 2 + 'px'; };
    const origPos = window.positionSearchFilterPop;
    window.positionSearchFilterPop = function () { const r = origPos.apply(this, arguments); center(pop); fit('mSfpStatus'); return r; };
    const evPop = document.getElementById('evFilterPop'), origPlace = window.evPositionFilterPop;
    window.evPositionFilterPop = function () { const r = origPlace.apply(this, arguments); center(evPop); fit('evfStatus'); evPop.style.maxHeight = Math.max(200, window.innerHeight - parseFloat(evPop.style.top) - 12) + 'px'; return r; };
    // «Limpiar»: antes de que la app repinte los resultados
    pop.addEventListener('click', (e) => { if (e.target.closest('#sfpClear')) { chosen.clear(); paint(); } }, true);
    // El botón queda marcado mientras el panel está abierto
    [[pop, 'searchFilterBtn'], [evPop, 'evFilterBtn']].forEach(([el, id]) => {
        const b = document.getElementById(id);
        new MutationObserver(() => b.classList.toggle('m-open', el.classList.contains('open'))).observe(el, { attributes: true, attributeFilter: ['class'] });
    });
})();

// ===== Documento creado en la app: la barra de formato, en dos filas y por encima del teclado =====
(function () {
    'use strict';
    const bar = document.getElementById('docFormatBar'), root = document.documentElement, vv = window.visualViewport;
    const $ = (id) => document.getElementById(id), cmd = (c) => bar.querySelector(':scope > [data-cmd="' + c + '"]');
    // Solo se mueven los botones; los submenús siguen en la barra, que es de donde cuelgan
    if (window.matchMedia('(max-width: 600px)').matches) {
        [[['m-fmt-tx', $('docStyleBtn'), $('docFontSizeBtn')], ['', $('docTextColor'), $('docHighlightColor')], ['', cmd('undo'), cmd('redo')]],
            [['', $('docBoldBtn'), $('docItalicBtn'), $('docUnderlineBtn'), cmd('strikeThrough')], ['', cmd('insertUnorderedList'), cmd('insertOrderedList'), $('docAlignBtn')], ['', $('docToolsBtn')]]].forEach((groups) => {
            const row = document.createElement('div');
            row.className = 'm-fmt-row' + (groups[0][0] ? ' m-first' : '');
            groups.forEach(([cls, ...els]) => {
                const g = document.createElement('div');
                g.className = 'm-fmt-g ' + cls; if (cls || !row.closest('.m-first')) g.style.flexGrow = cls ? 1 : els.length;
                g.append(...els.filter(Boolean)); row.appendChild(g);
            });
            bar.appendChild(row);
        });
    }
    if (!vv) return;
    // En el iPhone el teclado se pone encima de la página sin encogerla: la barra se quedaba debajo
    const place = () => {
        const open = document.getElementById('docEditorPanel').classList.contains('open');
        const kb = open ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
        root.style.setProperty('--m-kb', (kb > 100 ? kb : 0) + 'px');
        root.classList.toggle('m-kb-on', kb > 100);
        root.style.setProperty('--m-vt', (kb > 100 ? Math.max(0, Math.round(vv.offsetTop)) : 0) + 'px');
    };
    vv.addEventListener('resize', place); vv.addEventListener('scroll', place);
})();

// ===== Documento creado en la app: el texto ocupa el ancho del móvil =====
// La app lo ponía al 75 % y había que mover la hoja a los lados para leer cada línea. Ahora se ajusta al texto, no a la hoja:
// los márgenes de los lados quedan fuera de la pantalla.
(function () {
    'use strict';
    const orig = window.fitPagesToWidth, phone = window.matchMedia('(max-width: 600px)');
    window.fitPagesToWidth = function () {
        const r = orig.apply(this, arguments);
        if (docViewerState || !phone.matches) return r;
        const GAP = 14, W = docEditorBody.clientWidth;
        if (!W) return r;
        docEditorPages.style.alignItems = 'flex-start';
        docEditorBody.style.overflowX = 'hidden';
        docEditorBody.scrollLeft = 0;
        docEditorPages.querySelectorAll('.doc-editor-page').forEach((page) => {
            const cs = getComputedStyle(page), left = parseFloat(cs.paddingLeft) || 0, right = parseFloat(cs.paddingRight) || 0, w = page.offsetWidth, h = page.offsetHeight;
            const s = Math.min(1, (W - GAP * 2) / Math.max(200, w - left - right));
            page.style.transformOrigin = 'top left';
            page.style.transform = 'scale(' + s + ')';
            page.style.marginBottom = h * (s - 1) + 'px';
            page.style.marginLeft = GAP - left * s + 'px';
            page.style.marginRight = '0';
        });
        return r;
    };
})();

// ===== Nuevo / Editar evento: lo que ya hay ese día =====
// Antes era un globo que se abría con los tres puntos de «Hora», tapaba el formulario y ponía «Eventos de hoy» fuera el día que fuera.
(function () {
    'use strict';
    const form = document.getElementById('eventForm'), modal = document.getElementById('eventModal'), old = document.getElementById('dayEventsDropdown');
    const $ = (id) => document.getElementById(id);
    const box = document.createElement('div');
    box.className = 'm-busy';
    box.innerHTML = '<button type="button" class="m-busy-h" aria-expanded="false" aria-controls="mBusyList"><span class="m-busy-t"><b></b><small></small></span><i class="fas fa-chevron-down" aria-hidden="true"></i></button>' +
        '<div class="m-busy-b"><ul id="mBusyList"></ul></div>';
    old.before(box);
    const head = box.querySelector('.m-busy-h'), text = box.querySelector('b'), clash = box.querySelector('small'), list = box.querySelector('ul');
    const open = (on) => head.setAttribute('aria-expanded', String(on));
    head.addEventListener('click', () => open(head.getAttribute('aria-expanded') !== 'true'));

    const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const range = (s, e) => { const a = min(s); let b = e ? min(e) : a + 1; if (b <= a) b = 1440; return [a, b]; };
    const hours = (ev) => ev.timeLabel || (ev.startTime ? ev.startTime.slice(0, 5) + (ev.endTime ? ' - ' + ev.endTime.slice(0, 5) : '') : 'Todo el día');
    function dayName(day) {
        const today = formatDate(new Date()), near = { [today]: 'Hoy', [addDaysStr(today, 1)]: 'Mañana', [addDaysStr(today, -1)]: 'Ayer' }[day];
        if (near) return near;
        const o = { weekday: 'long', day: 'numeric', month: 'long' };
        if (day.slice(0, 4) !== today.slice(0, 4)) o.year = 'numeric';
        return 'El ' + parseD(day).toLocaleDateString('es-ES', o).replace(',', '');
    }
    let last = '';
    function render() {
        const day = $('eventStart').value, s = $('eventStartTime').value, e = $('eventEndTime').value;
        const evs = !day ? [] : getEventsForDay(day).filter((x) => x.id !== editingEventId).map((x) => dayView(x, day))
            .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));   // los de todo el día, primero
        const mine = s ? range(s, e) : null;
        const hit = (x) => { if (!mine || !x.startTime || isEventDone(x)) return false; const [a, b] = range(x.startTime, x.endTime); return mine[0] < b && a < mine[1]; };
        const key = JSON.stringify([day, s, e, editingEventId, evs.map((x) => [x.id, x.title, x.categoryId, hours(x), isEventDone(x)])]);
        if (key === last) return;
        last = key;
        box.hidden = !day;
        if (!day) return;
        const n = evs.length, name = dayName(day), past = day < formatDate(new Date()), hits = evs.filter(hit);
        text.textContent = n ? name + (past ? ' tenías ' : ' tienes ') + n + (n === 1 ? ' evento' : ' eventos') : name + (past ? ' no tenías nada' : ' no tienes nada') + (editingEventId ? ' más' : '');
        clash.textContent = hits.length ? 'Coincide con ' + hits[0].title + (hits.length > 1 ? ' y ' + (hits.length - 1) + ' más' : '') : '';
        head.disabled = !n;
        if (!n) open(false);
        list.replaceChildren(...evs.map((x) => {
            const li = document.createElement('li'), dot = document.createElement('i'), t = document.createElement('time'), tx = document.createElement('span');
            const c = x.categoryId ? categories.find((y) => y.id === x.categoryId) : null;
            if (c && c.type === 'image' && c.backgroundImage) dot.style.backgroundImage = 'url(' + c.backgroundImage + ')';
            else if (c) dot.style.backgroundColor = c.color;
            else dot.style.boxShadow = 'inset 0 0 0 2px currentColor';
            t.textContent = hours(x); tx.textContent = x.title;
            li.classList.toggle('m-hit', hit(x)); li.classList.toggle('m-ok', !!isEventDone(x));
            li.append(dot, t, tx);
            return li;
        }));
    }
    // La fecha y la hora también cambian por código (al abrir, con la frase, con una plantilla) y eso no avisa: se mira mientras está abierto
    let timer = 0;
    const shown = () => getComputedStyle(modal).display !== 'none';
    const sync = () => {
        if (shown()) { if (!timer) { open(false); last = ''; render(); timer = setInterval(() => { if (shown()) render(); else sync(); }, 300); } }
        else if (timer) { clearInterval(timer); timer = 0; }
    };
    new MutationObserver(sync).observe(modal, { attributes: true, attributeFilter: ['style', 'class'] });
    form.addEventListener('input', render);
    form.addEventListener('change', render);
    sync();
})();

// ===== Hora y batería del iPhone: por si el móvil no dice cuánto ocupan =====
// La página llega hasta arriba del todo, detrás de la hora. Lo normal es que el iPhone diga cuánto hay que bajar; si dice 0, se pone a mano.
(function () {
    'use strict';
    if (!navigator.standalone || !/iPhone/.test(navigator.userAgent)) return;
    const root = document.documentElement, probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    const check = () => {
        const tall = Math.max(screen.width, screen.height), upright = innerHeight > innerWidth;
        if (probe.offsetHeight || !upright || tall < 812 || innerHeight < tall - 2) root.style.removeProperty('--m-top');
        else root.style.setProperty('--m-top', ([852, 932, 874, 956, 912].includes(tall) ? 59 : 47) + 'px');
    };
    check(); setTimeout(check, 600);
    window.addEventListener('resize', check);
})();

// ===== Documento creado en la app: la barra de formato marca, desmarca y refleja lo que hay en el cursor =====
(function () {
    'use strict';
    const pages = docEditorPages, bar = docFormatBar, highlight = document.getElementById('docHighlightColor');
    const TOGGLES = ['bold', 'italic', 'underline', 'strikeThrough'];
    const cmdState = (c) => { try { return document.queryCommandState(c); } catch (e) { return false; } };
    const cmdValue = (c) => { try { return String(document.queryCommandValue(c) || ''); } catch (e) { return ''; } };
    const live = () => {   // cursor o selección dentro del documento
        const s = getSelection(), n = s.rangeCount ? s.anchorNode : null;
        return n && pages.contains(n) ? s : null;
    };
    const editing = () => pages.contains(document.activeElement);
    const hex = (c) => {
        const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+%?))?/.exec(c || '');
        return !m || (m[4] !== undefined && parseFloat(m[4]) === 0) ? null : '#' + m.slice(1, 4).map((v) => Number(v).toString(16).padStart(2, '0')).join('');
    };

    // --- Lo marcado sin escribir todavía (negrita + cursiva + …) ---
    // El navegador lo guarda en el cursor y lo olvida en cuanto se vuelve a colocar, y la app lo recolocaba en cada botón:
    // por eso solo valía el último pulsado y no se podía desmarcar.
    let typing = null, shown = null;   // shown: lo que enseñaba la barra antes de pulsar
    const read = () => ({ on: TOGGLES.map(cmdState), fore: hex(cmdValue('foreColor')), back: hex(cmdValue('backColor')) });
    function note(cmd) {
        const s = live(), was = shown;
        typing = s && s.isCollapsed ? { node: s.anchorNode, at: s.anchorOffset, ...read() } : null;
        if (!typing) return;
        // Con subrayado y tachado juntos, el navegador responde «marcado» aunque se acabe de quitar: vale lo que se ha pulsado
        if (!was || was.node !== typing.node || was.at !== typing.at) return;
        typing.on = TOGGLES.map((c, i) => (c === cmd ? !was.on[i] : was.on[i]));
    }
    function reapply(t) {
        const s = live();
        if (!t || !s || !s.isCollapsed || s.anchorNode !== t.node || s.anchorOffset !== t.at) return;
        TOGGLES.forEach((c, i) => { if (cmdState(c) !== t.on[i]) document.execCommand(c); });
        const now = read();
        document.execCommand('styleWithCSS', false, true);
        if (t.fore && t.fore !== now.fore) document.execCommand('foreColor', false, t.fore);
        if (t.back !== now.back) document.execCommand('hiliteColor', false, t.back || 'transparent');
        document.execCommand('styleWithCSS', false, false);
    }
    const restore = window.restoreSelection;
    window.restoreSelection = function () {
        const s = live(), r = s && s.getRangeAt(0), k = savedSelection;
        if (k && r && editing() && r.startContainer === k.startContainer && r.startOffset === k.startOffset && r.endContainer === k.endContainer && r.endOffset === k.endOffset) return;
        restore.apply(this, arguments);
        reapply(typing);
    };

    // --- Qué hay en el cursor ---
    function markAt(s) {   // color del marcador, o null
        const n = s.getRangeAt(0).startContainer;
        let el = n.nodeType === 3 ? n.parentElement : n;
        // Selección que empieza justo al final de otro trozo: cuenta el primero seleccionado
        if (!s.isCollapsed && n.nodeType === 3 && s.getRangeAt(0).startOffset === n.length) {
            const w = document.createTreeWalker(s.getRangeAt(0).commonAncestorContainer, NodeFilter.SHOW_TEXT);
            for (let x = w.nextNode(), past = false; x; x = w.nextNode()) { if (past && x.length) { el = x.parentElement; break; } if (x === n) past = true; }
        }
        if (s.isCollapsed && typing && typing.node === s.anchorNode && typing.at === s.anchorOffset) {
            const page = el.closest('.doc-editor-page');
            return typing.back && typing.back !== hex(getComputedStyle(page).backgroundColor) ? typing.back : null;
        }
        for (; el && !el.classList.contains('doc-editor-page'); el = el.parentElement) { const h = hex(el.style.backgroundColor); if (h) return h; }
        return null;
    }
    let lastMark = highlight.value;
    const sync = window.syncFormatBar;
    window.syncFormatBar = function () {
        const r = sync.apply(this, arguments), s = docEditorPanel.classList.contains('open') && live();
        if (s) {
            if (typing && (s.anchorNode !== typing.node || s.anchorOffset !== typing.at || !s.isCollapsed)) typing = null;
            const li = (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode).closest('li'), list = li && li.parentElement ? li.parentElement.nodeName : '';
            const state = typing ? typing.on : TOGGLES.map(cmdState);
            [docBoldBtn, docItalicBtn, docUnderlineBtn].forEach((b, i) => b.classList.toggle('active', state[i]));
            shown = { node: s.anchorNode, at: s.anchorOffset, on: state };
            const on = { strikeThrough: state[3], insertUnorderedList: list === 'UL', insertOrderedList: list === 'OL' };
            bar.querySelectorAll('button[data-cmd]').forEach((b) => { if (b.dataset.cmd in on) { b.classList.toggle('active', on[b.dataset.cmd]); b.setAttribute('aria-pressed', String(on[b.dataset.cmd])); } });
            [docBoldBtn, docItalicBtn, docUnderlineBtn].forEach((b) => b.setAttribute('aria-pressed', String(b.classList.contains('active'))));
            if (typing && typing.fore && document.activeElement !== docTextColor) docTextColor.value = typing.fore;
            const m = markAt(s);
            highlight.value = m || lastMark;
            highlight.classList.toggle('m-on', !!m);
        }
        paintHistory();
        return r;
    };

    // --- Deshacer y rehacer propios: el del navegador se pierde cuando la app reparte el texto en hojas ---
    let steps = [], at = -1, timer = 0, busy = false;
    const all = () => [...pages.querySelectorAll('.doc-editor-page')];
    const path = (n, off) => {
        const p = (n.nodeType === 1 ? n : n.parentElement).closest('.doc-editor-page'), way = [];
        for (let x = n; x !== p; x = x.parentNode) way.unshift([].indexOf.call(x.parentNode.childNodes, x));
        return { page: all().indexOf(p), way, off };
    };
    const caret = () => { const s = live(); if (!s) return null; const r = s.getRangeAt(0); return pages.contains(r.endContainer) && pages.contains(r.startContainer) && r.startContainer !== pages && r.endContainer !== pages ? [path(r.startContainer, r.startOffset), path(r.endContainer, r.endOffset)] : null; };
    function shot() {
        const old = at >= 0 ? steps[at].html : [];
        return {
            html: all().map((p, i) => { const h = p.innerHTML; return h === old[i] ? old[i] : h; }),   // las hojas sin cambios comparten texto en memoria
            cont: all().map((p) => !!p.firstChild && continuationBlocks.has(p.firstChild)), caret: caret()
        };
    }
    const same = (a, b) => a.html.length === b.html.length && a.html.every((h, i) => h === b.html[i]);
    function paintHistory() {
        const can = { undo: at > 0 || !!timer, redo: !timer && at < steps.length - 1 };
        bar.querySelectorAll('[data-cmd="undo"], [data-cmd="redo"]').forEach((b) => { const off = !can[b.dataset.cmd]; b.classList.toggle('m-off', off); b.setAttribute('aria-disabled', String(off)); });
    }
    function commit() {
        clearTimeout(timer); timer = 0;
        if (at >= 0 && !docViewerState) {
            const s = shot();
            if (!same(s, steps[at])) {
                steps.length = at + 1; steps.push(s); at++;
                let room = 2e7, keep = at;   // tope de memoria: unos 40 MB, o 100 pasos
                for (; keep > 0 && at - keep < 100; keep--) { room -= steps[keep].html.reduce((n, h, i) => n + (steps[keep - 1].html[i] === h ? 0 : h.length), 0); if (room < 0) break; }
                if (keep > 0 && at - keep >= 1) { steps.splice(0, keep); at -= keep; }
            } else steps[at].caret = s.caret || steps[at].caret;
        }
        paintHistory();
    }
    function changed() { if (busy || at < 0 || timer) return; timer = setTimeout(commit, 700); paintHistory(); }
    pages.addEventListener('input', changed);

    const layout = window.repaginate;
    window.repaginate = function () {   // mover texto de una hoja a otra no es un cambio de quien escribe
        const s = live(), keep = s && s.isCollapsed && editing() ? { node: s.anchorNode, at: s.anchorOffset, ...read() } : null;
        const r = layout.apply(this, arguments);
        if (docViewerState) return r;
        if (keep) reapply(keep);
        if (at < 0) { if (docEditorPanel.classList.contains('open')) { steps = [shot()]; at = 0; } }
        else if (!timer) { const c = shot(); if (!same(c, steps[at])) { c.caret = c.caret || steps[at].caret; steps[at] = c; } }
        paintHistory();
        return r;
    };
    const later = scheduleRepaginateNow;
    scheduleRepaginateNow = function () { changed(); return later.apply(this, arguments); };
    const reset = () => { clearTimeout(timer); timer = 0; steps = []; at = -1; typing = null; lastMark = highlight.value; highlight.classList.remove('m-on'); bar.querySelectorAll('button[data-cmd], #docBoldBtn, #docItalicBtn, #docUnderlineBtn').forEach((b) => b.classList.remove('active')); paintHistory(); };
    ['openDocEditor', 'closeDocEditor'].forEach((f) => { const o = window[f]; window[f] = function () { const min = f === 'openDocEditor' && isEditorHidden; if (!min) reset(); return o.apply(this, arguments); }; });

    function go(step) {
        commit();
        if (at + step < 0 || at + step >= steps.length) return;
        busy = true;
        try {
            // Al deshacer, el cursor vuelve a donde estaba el cambio
            const from = steps[at], to = steps[at += step], list = all();
            while (list.length > to.html.length) list.pop().remove();
            while (list.length < to.html.length) { const p = createNewPage(list.length + 1); pages.appendChild(p); list.push(p); }
            list.forEach((p, i) => {
                if (p.innerHTML !== to.html[i]) p.innerHTML = to.html[i];
                if (to.cont[i] && p.firstChild) continuationBlocks.add(p.firstChild);
                p.setAttribute('data-page-number', i + 1);
            });
            applyHeaderFooter(); fitPagesToWidth();
            const find = (c) => { let n = list[c.page]; if (!n) return null; for (const i of c.way) { if (!n.childNodes[i]) break; n = n.childNodes[i]; } return [n, Math.min(c.off, n.nodeType === 3 ? n.length : n.childNodes.length)]; };
            const c = to.caret || from.caret, a = c && find(c[0]), b = c && find(c[1]);
            if (a && b) {
                const r = document.createRange(), s = getSelection();
                r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
                const p = (a[0].nodeType === 1 ? a[0] : a[0].parentElement).closest('.doc-editor-page');
                p.focus({ preventScroll: true });
                s.removeAllRanges(); s.addRange(r); saveSelection();
                const q = r.getClientRects()[0] || (a[0].nodeType === 1 ? a[0] : a[0].parentElement).getBoundingClientRect(), v = docEditorBody.getBoundingClientRect();
                if (q.top < v.top + 24 || q.bottom > v.bottom - 24) docEditorBody.scrollTop += q.top - v.top - v.height / 3;
            }
            typing = null; pendingFontPx = null;
            later();
        } finally { busy = false; }
        window.syncFormatBar();
    }
    bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cmd="undo"], [data-cmd="redo"]');
        if (!b) return;
        e.stopImmediatePropagation(); e.preventDefault();
        if (b.classList.contains('m-off')) return;
        go(b.dataset.cmd === 'undo' ? -1 : 1);
    }, true);
    pages.addEventListener('beforeinput', (e) => {
        if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); go(e.inputType === 'historyUndo' ? -1 : 1); }
        else if (e.inputType === 'insertParagraph') { if (timer) commit(); }
    }, true);
    pages.addEventListener('keydown', (e) => {
        const k = (e.key || '').toLowerCase();
        if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y')) return;
        e.preventDefault(); e.stopPropagation();
        go(k === 'y' || e.shiftKey ? 1 : -1);
    }, true);

    // Cada botón es un paso aparte; y tras pulsarlo se apunta lo que ha quedado marcado en el cursor
    bar.addEventListener('click', (e) => { if (timer && e.target.closest('button') && !e.target.closest('[data-cmd="undo"], [data-cmd="redo"]')) commit(); }, true);
    const after = (cmd) => { note(cmd); const s = live(), m = s && markAt(s); if (m) lastMark = m; window.syncFormatBar(); };
    // Lo que había marcado se mira antes de que la app ejecute la orden (y vuelva a pintar la barra)
    let before = null;
    const which = (e) => { const b = e.target.closest('#docBoldBtn, #docItalicBtn, #docUnderlineBtn, button[data-cmd]'); return b && ({ docBoldBtn: 'bold', docItalicBtn: 'italic', docUnderlineBtn: 'underline' }[b.id] || b.dataset.cmd); };
    bar.addEventListener('click', (e) => { if (which(e)) before = shown; }, true);
    bar.addEventListener('click', (e) => { const c = which(e); if (c) { shown = before; after(c); } });
    ['click', 'change'].forEach((t) => document.addEventListener(t, (e) => {
        const pop = e.target.closest && e.target.closest('.doc-color-popup');
        if (!pop || !docEditorPanel.classList.contains('open') || (t === 'click' && !e.target.closest('.dcp-dot'))) return;
        if (timer) commit();
        lastMark = highlight.value;
        setTimeout(() => { if (editing()) after(); }, 0);
    }, true));
    paintHistory();
})();

// ===== Nuevo / Editar evento: los desplegables se abren dentro del formulario, como «Hoy tienes X eventos» =====
(function () {
    'use strict';
    document.querySelectorAll('#eventModal .cselect').forEach((box) => {
        const btn = box.querySelector('.cselect-btn'), menu = box.querySelector('.cselect-menu'), roll = document.createElement('div');
        roll.className = 'm-roll'; menu.before(roll); roll.appendChild(menu);
        menu.setAttribute('role', 'listbox');
        const paint = () => { btn.setAttribute('aria-expanded', String(box.classList.contains('open'))); menu.querySelectorAll('.cselect-opt').forEach((o) => { o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(o.classList.contains('selected'))); }); };
        // Al abrirse cerca de la barra de Guardar, el formulario sube lo justo para que se vea la lista
        const reveal = () => {
            const scroller = box.closest('.modal-content'), bar = scroller && scroller.querySelector('.form-actions');
            if (!bar || !box.classList.contains('open')) return;
            const r = box.getBoundingClientRect(), hidden = r.bottom + 12 - bar.getBoundingClientRect().top, room = r.top - scroller.getBoundingClientRect().top - 70;
            if (hidden > 0 && room > 0) scroller.scrollBy({ top: Math.min(hidden, room), behavior: 'smooth' });
        };
        btn.addEventListener('click', () => setTimeout(reveal, 300));
        new MutationObserver(paint).observe(box, { attributes: true, attributeFilter: ['class'] });
        paint();
    });
})();

/* ===== Adjuntar documentos: apertura, cierre y lista con transición ===== */
(function () {
    'use strict';
    const pop = document.getElementById('eventDocPicker'), list = document.getElementById('eventDocsList'), calm = matchMedia('(prefers-reduced-motion: reduce)');
    const EASE = 'cubic-bezier(.3, .8, .3, 1)';
    let timer = 0;
    const settle = () => { clearTimeout(timer); timer = 0; pop.classList.remove('m-out'); };
    // La app pone el cursor en el buscador al abrir: en el móvil sacaba el teclado encima de la lista a media animación
    document.getElementById('eventDocPickerSearch').focus = () => { };

    const close = window.closeEventDocPicker;
    window.closeEventDocPicker = function (save) {
        if (timer) return;
        const search = document.getElementById('eventDocPickerSearch');
        search.blur();
        change(() => close.call(this, save));   // la selección se aplica ya; lo que tarda es solo la hoja
        if (calm.matches) return;
        pop.classList.add('m-out');
        pop.style.display = 'flex';
        timer = setTimeout(() => { settle(); pop.style.display = 'none'; }, 260);
    };
    document.getElementById('eventDocsAddBtn').addEventListener('click', settle, true);

    // Los adjuntos entran, salen y se recolocan sin saltos
    let moving = false;
    function change(fn) {
        if (moving || calm.matches || !list.offsetParent) return fn();
        moving = true;
        const ids = eventDocIds.slice(), h = list.offsetHeight, was = new Map([...list.querySelectorAll('.ev-doc-chip')].map((c, i) => [ids[i], c.getBoundingClientRect()]));
        try { fn(); } finally { moving = false; }
        if (String(ids) === String(eventDocIds)) return;
        const now = eventDocIds.slice(), chips = [...list.querySelectorAll('.ev-doc-chip')], to = list.offsetHeight;
        if (to !== h) list.animate([{ height: h + 'px' }, { height: to + 'px' }], { duration: 260, easing: EASE });
        chips.forEach((c, i) => {
            const a = was.get(now[i]), b = c.getBoundingClientRect();
            if (!a) c.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 60, easing: EASE, fill: 'backwards' });
            else if (a.left !== b.left || a.top !== b.top) c.animate([{ transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px)' }, { transform: 'none' }], { duration: 260, easing: EASE });
        });
        const none = list.querySelector('.event-docs-empty');
        if (none) none.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    }
    // La X de un adjunto: primero se encoge y luego se quita
    list.addEventListener('click', (e) => {
        const x = e.target.closest('.ev-doc-x'), chip = x && x.closest('.ev-doc-chip');
        if (!chip || calm.matches || chip.dataset.go) return;
        e.stopPropagation(); e.preventDefault();
        if (chip.dataset.leaving) return;
        chip.dataset.leaving = '1';
        chip.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.8)' }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
        setTimeout(() => { if (chip.isConnected) { chip.dataset.go = '1'; change(() => x.click()); } }, 140);
    }, true);

    // Al elegir un documento, solo se anima su marca (la app vuelve a pintar la lista entera)
    const paint = window.renderEventDocPicker, box = document.getElementById('eventDocPickerList');
    window.renderEventDocPicker = function () {
        const old = [...box.querySelectorAll('.ev-pick-row')].map((r) => [r.textContent, r.classList.contains('selected')]);
        const r = paint.apply(this, arguments), rows = [...box.querySelectorAll('.ev-pick-row')];
        if (rows.length === old.length) rows.forEach((x, i) => { if (x.textContent === old[i][0] && !old[i][1] && x.classList.contains('selected') && pop.style.display === 'flex') x.classList.add('m-new'); });
        return r;
    };
})();

/* ===== Formularios (carpeta, categoría, guardar como, importar, GitHub): mismo diseño que Nuevo / Editar evento ===== */
(function () {
    'use strict';
    const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)'), phone = matchMedia('(max-width: 600px)');
    const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
    const head = (cls) => { const b = el('button', 'm-drop-h' + (cls ? ' ' + cls : ''), '<span class="m-drop-i"></span><b></b><i class="fas fa-chevron-down" aria-hidden="true"></i>'); b.type = 'button'; b.setAttribute('aria-expanded', 'false'); return b; };

    // Las hojas también bajan al cerrarse: la app las oculta de golpe, y aquí se mantienen lo que dura la animación
    ['folderModal', 'saveAsModal', 'importDocModal', 'ghSyncModal', 'editCategoryModal'].forEach((id) => {
        const m = $(id);
        if (!m) return;
        m.classList.add('m-sheet');
        const send = m.querySelector('form > button[type="submit"]'), foot = el('div', 'm-save');
        send.before(foot); foot.append(send);
        if (id === 'ghSyncModal') foot.append($('ghSyncOff'));
        const pane = m.querySelector('.modal-content'), form = foot.parentElement;
        // La barra solo lleva fondo cuando pasa contenido por debajo
        const long = () => m.classList.toggle('m-long', pane.scrollHeight > pane.clientHeight + 1);
        if (window.ResizeObserver) { const ro = new ResizeObserver(long); ro.observe(form); ro.observe(pane); } else m.classList.add('m-long');
        let shown = false, timer = 0;
        const hold = () => m.style.getPropertyPriority('display') === 'important';
        new MutationObserver(() => {
            if (hold()) return;
            const open = m.style.display === 'flex';
            if (open) { clearTimeout(timer); timer = 0; m.classList.remove('m-out'); shown = true; return; }
            if (!shown || timer) { if (timer) m.style.setProperty('display', 'flex', 'important'); return; }
            shown = false;
            if (calm.matches || !phone.matches) return;
            if (m.contains(document.activeElement)) document.activeElement.blur();
            m.classList.add('m-out');
            m.style.setProperty('display', 'flex', 'important');
            timer = setTimeout(() => { timer = 0; m.style.setProperty('display', 'none'); m.classList.remove('m-out'); }, 240);
        }).observe(m, { attributes: true, attributeFilter: ['style'] });
    });

    // Elegir carpeta: un desplegable que enseña la elegida y abre el árbol debajo
    [['folderParentPicker', 'folderModal'], ['saveAsFolderPicker', 'saveAsModal'], ['importDocFolderPicker', 'importDocModal']].forEach(([id, modal]) => {
        const tree = $(id);
        if (!tree) return;
        const box = el('div', 'm-drop'), h = head(), roll = el('div', 'm-drop-b');
        tree.before(box); roll.append(tree); box.append(h, roll);
        h.setAttribute('aria-controls', id);
        const set = (open) => h.setAttribute('aria-expanded', String(open));
        const paint = () => {
            const row = tree.querySelector('.tp-row.selected'), icon = row && row.querySelector('.tp-icon');
            h.querySelector('b').textContent = row ? row.querySelector('.tp-name').textContent : 'Elegir carpeta';
            const slot = h.querySelector('.m-drop-i');
            slot.textContent = '';
            if (icon) { const c = icon.cloneNode(true); c.style.setProperty('--tp-color', row.style.getPropertyValue('--tp-color')); slot.append(c); }
        };
        new MutationObserver(paint).observe(tree, { childList: true });
        h.addEventListener('click', () => set(h.getAttribute('aria-expanded') !== 'true'));
        tree.addEventListener('click', (e) => { if (e.target.closest('.tp-row')) setTimeout(() => set(false), 160); });
        new MutationObserver(() => { if ($(modal).style.display === 'none') set(false); }).observe($(modal), { attributes: true, attributeFilter: ['style'] });
        paint();
    });

    // Colores: los nueve de siempre y, al final, el personalizado
    const near = (c) => String(c || '').toLowerCase();
    const wheel = (input) => { input.classList.add('m-wheel'); input.setAttribute('aria-label', 'Color personalizado'); input.title = 'Color personalizado'; return input; };
    const custom = $('folderCustomColor'), opts = $('folderColorOptions'), face = $('folderIconPreview');
    if (custom && opts && face) {
        const grid = el('div', 'm-colors'), old = custom.closest('.custom-color-input');
        opts.before(grid); grid.append(opts, wheel(custom)); old.remove();
        const paint = () => {
            const c = near(selectedFolderColor), own = !folderColors.some((x) => near(x) === c);
            custom.classList.toggle('m-cur', own); custom.style.setProperty('--m-c', own ? c : 'transparent');
            face.style.setProperty('--m-c', c); face.style.setProperty('--m-t', getContrastText(c));
        };
        new MutationObserver(paint).observe(opts, { childList: true });
        const quit = $('removeFolderIconBtn'), has = () => { quit.disabled = !face.querySelector('img'); };
        new MutationObserver(has).observe(face, { childList: true });
        paint(); has();
        const row = face.parentElement;
        row.classList.add('m-ico-row');
        const group = $('folderName').closest('form').querySelector('#folderParentPicker').closest('.form-group');
        row.closest('.form-group').after(group);   // la ubicación, al final: es lo que menos se toca
    }

    // Categoría: vista previa con su color, colores rápidos e icono en una fila
    [['categoryColor', 'categoryIconPreview', 'categoryIconUpload', 'removeIconBtn', 'categoryColorSelector', 'categoryImagePreview', 'newCategoryName'],
        ['editCategoryColor', 'editCategoryIconPreview', 'editCategoryIconUpload', 'editRemoveIconBtn', 'editCategoryColorSelector', 'editCategoryImagePreview', 'editCategoryName']].forEach(([color, icon, upload, remove, colorBox, image]) => {
        const input = $(color), view = $(icon), up = $(upload).closest('.file-input-container'), del = $(remove), sel = $(colorBox), pic = $(image);
        const grid = el('div', 'm-colors'), holder = input.closest('.color-picker-container');
        const dots = folderColors.map((c) => {
            const d = el('button', 'color-swatch'); d.type = 'button'; d.style.setProperty('--m-c', c); d.dataset.c = c; d.setAttribute('aria-label', 'Color ' + c);
            d.addEventListener('click', () => { input.value = c; input.dispatchEvent(new Event('input', { bubbles: true })); });
            return d;
        });
        holder.before(grid); grid.append(...dots, wheel(input)); holder.classList.add('m-gone');
        const paint = () => {
            const c = near(input.value), own = !folderColors.some((x) => near(x) === c), isPic = sel.style.display === 'none' || (icon === 'categoryIconPreview' && categoryAppearanceType === 'image');
            dots.forEach((d) => { const on = near(d.dataset.c) === c; d.classList.toggle('selected', on); d.setAttribute('aria-pressed', String(on)); });
            input.classList.toggle('m-cur', own); input.style.setProperty('--m-c', own ? c : 'transparent');
            const bg = pic.style.backgroundImage;
            view.style.setProperty('--m-c', isPic ? '#8a8f9c' : c); view.style.setProperty('--m-t', isPic ? '#ffffff' : getContrastText(c));
            view.style.backgroundImage = isPic && bg && bg !== 'none' ? bg : '';
            del.disabled = !view.querySelector('i, img');
        };
        input.addEventListener('input', paint);
        [[view, { childList: true }], [$(color + 'Preview'), { attributes: true }], [sel, { attributes: true, attributeFilter: ['style'] }], [pic, { attributes: true, attributeFilter: ['style'] }]].forEach(([n, o]) => { if (n) new MutationObserver(paint).observe(n, o); });
        const row = el('div', 'm-ico-row'), acts = el('div', 'folder-icon-actions'), was = view.closest('.icon-preview-container'), line = up.closest('.new-category');
        const label = up.querySelector('.file-input-label');
        label.innerHTML = '<i class="fi fi-br-plus"></i> Subir icono';
        line.before(row); acts.append(up, del); row.append(view, acts); line.remove();
        was.querySelector('small') && row.after(was.querySelector('small')); was.remove();
        paint();
    });
    // Orden al editar: nombre, color e icono
    const look = $('editCategoryColorOption') && $('editCategoryColorOption').closest('.form-group'), ico = $('editIconPickerContainer') && $('editIconPickerContainer').closest('.form-group');
    if (look && ico) ico.before(look);
    // Al crearla el icono estaba dentro de «Color»; con «Imagen» también se puede elegir
    const inner = $('categoryColorSelector'), block = inner && inner.querySelector('.icon-upload-container');
    if (block) $('categoryImageSelector').after(block);
    document.querySelectorAll('.icon-upload-container > label, #editCategoryForm label').forEach((l) => { if (/24x24/.test(l.textContent)) l.textContent = 'Icono de la categoría'; });

    // ---- Excepciones de la repetición: un desplegable con los días por meses ----
    const flip = $('repeatExceptToggle'), panel = $('repeatExceptPanel'), days = $('repeatExceptList'), skip = $('repeatSkipHolidays'), skipRow = $('repeatSkipHolWrap'), count = $('repeatExceptCount');
    const box = el('div', 'm-drop m-exc');
    panel.before(box); box.append(flip, panel);
    box.previousElementSibling.classList.contains('repeat-except-bar') && box.previousElementSibling.remove();
    flip.className = 'm-drop-h'; flip.textContent = '';
    count.hidden = true;
    flip.append(el('b'), count, el('i', 'fas fa-chevron-down'));
    skipRow.className = 'm-skip'; skipRow.textContent = '';
    skipRow.append('Quitar los festivos', skip, el('span', 'm-sw'));
    const hint = panel.querySelector('.re-hint');
    hint.textContent = 'Toca los días en los que no se repite.';
    panel.querySelector('.repeat-except-inner').prepend(skipRow);
    const say = () => {
        const n = repeatExceptSet.size, f = skip.checked;
        flip.querySelector('b').textContent = !n && !f ? 'Ninguna' : (n ? 'Se salta ' + n + (n === 1 ? ' día' : ' días') : 'Se salta los festivos') + (n && f ? ' y los festivos' : '');
        days.querySelectorAll('.re-chip').forEach((c) => { const off = c.classList.contains('on') || (f && c.classList.contains('is-hol')); c.classList.toggle('m-off', off); c.setAttribute('aria-pressed', String(off)); });
    };
    const shorten = () => {
        const months = [...days.querySelectorAll('.m-exc-m')], old = days.querySelector('.m-exc-all');
        if (old || months.length < 5) return;
        const last = months.reduce((n, m, i) => (m.querySelector('.re-chip.on') ? i : n), 0), cut = Math.max(3, last + 1), rest = months.slice(cut);
        if (!rest.length) return;
        rest.forEach((m) => { m.hidden = true; });
        const more = el('button', 'm-exc-all'); more.type = 'button'; more.textContent = 'Ver ' + rest.length + (rest.length === 1 ? ' mes más' : ' meses más');
        more.addEventListener('click', () => { rest.forEach((m) => { m.hidden = false; }); more.hidden = true; });
        days.append(more);
    };
    const build = () => {
        const chips = [...days.querySelectorAll('.re-chip')];
        if (chips.length && !chips[0].dataset.d) {
            const dates = formOccurrenceDates();
            let month = '', sheet = null;
            chips.forEach((c, i) => {
                const d = parseD(dates[i]), key = dates[i].slice(0, 7), hol = c.classList.contains('is-hol') ? getHoliday(dates[i]) : null;
                if (key !== month) {
                    month = key;
                    const t = d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(' de ', ' ');
                    sheet = el('div', 'm-exc-m'); sheet.append(el('div', 'm-exc-t'), el('div', 'm-exc-g'));
                    sheet.firstChild.textContent = t[0].toUpperCase() + t.slice(1); sheet.lastChild.dataset.m = key;
                    days.append(sheet);
                }
                c.setAttribute('aria-label', c.textContent); c.dataset.d = dates[i]; c.textContent = '';
                const w = el('small'), n = el('b');
                w.textContent = d.toLocaleDateString('es-ES', { weekday: 'short' }).slice(0, 3); n.textContent = d.getDate();
                c.append(w, n); sheet.lastChild.append(c);
                if (hol) { const s = sheet.firstChild, x = el('span'); x.textContent = (s.querySelector('span') ? ', ' : ' · ') + d.getDate() + ' ' + hol.name; s.append(x); }
            });
        }
        // Una repetición semanal llega a un año: se ven tres meses y el resto se abre al pedirlo
        shorten();
        say();
    };
    new MutationObserver(build).observe(days, { childList: true });
    new MutationObserver(say).observe(count, { childList: true, characterData: true, subtree: true });
    skip.addEventListener('change', say);
    build();
})();

// ===== Cabecera: «hoy» destaca cuando se está viendo otro mes =====
(function () {
    'use strict';
    const head = document.getElementById('calendarHeader'), title = document.getElementById('currentMonth'), today = document.getElementById('todayBtn');
    const f = () => { const t = new Date(); const away = currentDate.getFullYear() !== t.getFullYear() || currentDate.getMonth() !== t.getMonth(); head.classList.toggle('m-away', away); today.disabled = !away; };
    // El mes entra como una sola pieza: antes se animaban las 42 casillas por separado, 42 capas para el móvil.
    // Entra de lado, igual al deslizar, con las flechas y con Hoy: desde la derecha si se avanza y desde la izquierda si se vuelve.
    const cal = document.getElementById('calendar'), calm = matchMedia('(prefers-reduced-motion: reduce)');
    const month = () => currentDate.getFullYear() * 12 + currentDate.getMonth();
    let seen = month();
    const enter = () => {
        const now = month(), from = now > seen ? 40 : -40;
        if (now === seen) return;
        seen = now;
        if (calm.matches || !cal.animate) return;
        cal.animate([{ opacity: 0, transform: 'translateX(' + from + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'ease-out', id: 'm-month' });
    };
    new MutationObserver(() => { f(); enter(); }).observe(title, { childList: true, characterData: true, subtree: true });
    // La app puede llevar abierta desde el mes pasado
    document.addEventListener('visibilitychange', () => { if (!document.hidden) f(); });
    f();
    // La X del buscador, dibujada: con la letra de iconos quedaba un poco baja
    document.getElementById('closeSearch').innerHTML = '<svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><path d="M16.5 16.5l11 11M27.5 16.5l-11 11"/></svg>';
})();

// ===== Documento minimizado: barra encima del menú, en vez de la pestaña del borde =====
// La pestaña medía 15 px y caía donde el iPhone tiene su gesto de volver al inicio.
// Vale para los de la app, los Word y los PDF; puede haber a la vez uno de la app o Word y un PDF.
(function () {
    'use strict';
    const X = '<svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><path d="M16.5 16.5l11 11M27.5 16.5l-11 11"/></svg>';
    const tab = document.getElementById('docEditorRestoreTab');
    const panel = document.getElementById('pdfViewerPanel'), overlay = document.getElementById('pdfViewerOverlay');
    const bar = document.createElement('div');
    bar.className = 'm-mini'; bar.id = 'mMini';
    document.body.appendChild(bar);
    let pdf = null;   // el PDF minimizado: el visor se esconde sin descargarlo, así vuelve por la misma página

    function piece(open, close) {
        const el = document.createElement('div');
        el.className = 'm-mini-p'; el.hidden = true;
        el.innerHTML = '<button type="button" class="m-mini-o"><i aria-hidden="true"></i><span><b></b><small></small></span></button><button type="button" class="m-mini-x">' + X + '</button>';
        el.querySelector('.m-mini-o').addEventListener('click', open);
        el.querySelector('.m-mini-x').addEventListener('click', close);
        bar.appendChild(el);
        return (name, note, icon) => {
            el.hidden = false;
            el.querySelector('b').textContent = name;
            el.querySelector('small').textContent = note;
            el.querySelector('i').className = 'fi ' + icon;
            el.querySelector('.m-mini-o').setAttribute('aria-label', 'Volver a ' + name);
            el.querySelector('.m-mini-x').setAttribute('aria-label', 'Cerrar ' + name);
        };
    }
    const setDoc = piece(() => showDocEditor(), () => exitAndSaveEditor());
    const setPdf = piece(() => showPdf(), () => closePdfViewer());
    const [docEl, pdfEl] = bar.children;

    function paint() {
        const doc = tab.classList.contains('visible');
        // Al cerrar se quita la barra entera: las piezas se vacían cuando ya no se ve
        if (doc || pdf) { docEl.hidden = !doc; pdfEl.hidden = !pdf; }
        if (doc) setDoc(docEditorTitle.textContent.trim() || 'Documento sin título', !docViewerState && isEditorDirty() ? 'Minimizado, sin guardar' : 'Minimizado', docViewerState ? 'fi-sr-file-word' : 'fi-sr-document');
        if (pdf) setPdf(pdf.title || 'PDF', 'Minimizado', 'fi-sr-file-pdf');
        document.body.classList.toggle('m-min', doc || !!pdf);
    }
    function hidePdf() {
        if (!pdfViewerFile) return;
        pdf = pdfViewerFile;
        overlay.classList.remove('open'); panel.classList.remove('open');
        paint();
    }
    function showPdf() {
        pdf = null;
        overlay.classList.add('open'); panel.classList.add('open');
        paint();
    }

    const min = document.createElement('button');
    min.type = 'button'; min.id = 'pdfViewerMin'; min.className = 'doc-control-btn yellow';
    min.setAttribute('aria-label', 'Minimizar'); min.innerHTML = '<i class="fi fi-sc-minus"></i>';
    min.addEventListener('click', hidePdf);
    document.getElementById('pdfViewerClose').before(min);

    const openPdf = window.openPdfViewer, closePdf = window.closePdfViewer, openDoc = window.openDocEditor, openWord = window.openDocViewer;
    // Abrir desde la lista el que está minimizado lo trae de vuelta, tal como se dejó
    window.openPdfViewer = function (file) {
        if (pdf && file && file.id != null && file.id === pdf.id) { showPdf(); return; }
        pdf = null; paint();
        return openPdf.apply(this, arguments);
    };
    window.closePdfViewer = function () { pdf = null; paint(); return closePdf.apply(this, arguments); };
    const same = (file) => isEditorHidden && file && file.id != null && file.id === (docViewerState ? docViewerState.file && docViewerState.file.id : currentEditorFileId);
    window.openDocEditor = function (file) { if (same(file)) { showDocEditor(); return; } return openDoc.apply(this, arguments); };
    window.openDocViewer = function (file) { if (same(file)) { showDocEditor(); return; } return openWord.apply(this, arguments); };
    // Si se borra o se cambia de nombre el PDF minimizado, la barra lo sigue
    const render = window.renderDocuments;
    window.renderDocuments = function () {
        const r = render.apply(this, arguments);
        if (pdf) { const now = files.find((f) => f.id === pdf.id); if (!now) window.closePdfViewer(); else if ((now.title || 'PDF') !== document.getElementById('pdfViewerTitle').textContent) { pdf = now; document.getElementById('pdfViewerTitle').textContent = now.title || 'PDF'; paint(); } }
        return r;
    };
    new MutationObserver(paint).observe(tab, { attributes: true, attributeFilter: ['class'] });
    paint();
})();

// ===== Inicio y Documentos: aviso cuando la búsqueda no encuentra nada =====
(function () {
    'use strict';
    const origNone = window.showNoSearchResults;
    window.showNoSearchResults = function (term, filtering) {
        const r = origNone.apply(this, arguments);
        const text = !term ? 'Ningún evento cumple los filtros.' : filtering ? 'Ningún evento con «' + term + '» en el nombre cumple los filtros.' : 'Ningún evento tiene «' + term + '» en el nombre.';
        calendarEl.textContent = '';
        calendarEl.appendChild(window.mEmpty('fi fi-sc-search', 'Sin resultados', text, filtering && 'Quitar filtros', () => document.getElementById('sfpClear').click()));
        return r;
    };
    const origDocs = window.renderDocSearchResultsNow;
    window.renderDocSearchResultsNow = function () {
        const r = origDocs.apply(this, arguments), none = documentsContent.querySelector(':scope > .no-files-message');
        if (none) none.replaceWith(window.mEmpty('fi fi-sc-search', 'Sin resultados', 'Ningún documento contiene «' + docSearchTerm + '».'));
        return r;
    };
})();

// ===== Eventos: orden en un selector deslizante, grupos con su número y mes más claro =====
(function () {
    'use strict';
    const chips = document.getElementById('evSortChips'), list = document.getElementById('evList'), pager = document.getElementById('evPager');
    const box = document.createElement('div'), label = document.createElement('div'), row = document.createElement('div'), seg = document.createElement('div'), pill = document.createElement('span');
    box.id = 'mEvSort'; label.className = 'm-sort-l'; label.textContent = 'Ordenar por'; row.className = 'm-sort-r'; seg.className = 'm-ag-seg'; pill.className = 'm-ag-pill';
    seg.style.setProperty('--n', 3); seg.appendChild(pill);
    const opts = [['date', 'Fecha'], ['category', 'Categoría'], ['importance', 'Importancia']].map(([key, text]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = text; b.dataset.k = key;
        b.addEventListener('click', () => { if (evSort === key) return; evSort = key; mark(); renderEventsPanel(); });
        seg.appendChild(b); window.mHaptic.onTap(b);
        return b;
    });
    function mark() {
        seg.style.setProperty('--i', Math.max(0, opts.findIndex((b) => b.dataset.k === evSort)));
        opts.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === evSort)));
    }
    row.appendChild(seg); box.append(label, row); chips.before(box);
    mark();

    const orig = window.renderEventsPanelNow;
    window.renderEventsPanelNow = function () {
        const r = orig.apply(this, arguments);
        if (evTab !== 'month') return r;
        mark();   // la app vuelve a «Fecha» si ya no hay importantes
        opts[2].disabled = !!chips.querySelector('.ev-chip.disabled');
        const dir = evGetDirChip();
        dir.setAttribute('aria-label', dir.title); row.appendChild(dir);

        list.querySelectorAll('.ev-group').forEach((g) => {
            let n = 0;
            for (let x = g.nextElementSibling; x && !x.classList.contains('ev-group'); x = x.nextElementSibling) n++;
            const c = document.createElement('span'); c.textContent = n; g.appendChild(c);
        });

        const q = evQuery.trim(), filtering = document.getElementById('evFilterBtn').classList.contains('has-filters'), none = list.querySelector('.ev-empty');
        if (none) {
            const month = currentDate.toLocaleDateString('es-ES', { month: 'long' });
            none.replaceWith(q || filtering
                ? window.mEmpty('fi fi-sc-search', 'Sin resultados', q ? (filtering ? 'Ningún evento con «' + q + '» cumple los filtros.' : 'Ningún mes tiene eventos con «' + q + '».') : 'Ningún evento de ' + month + ' cumple los filtros.',
                    filtering && 'Quitar filtros', () => document.getElementById('evfClear').click())
                : window.mEmpty('fi fi-sr-calendar-xmark', 'Mes libre', 'No hay eventos en ' + month + '.'));
        }

        // «Diciembre 2026 · 52 eventos», en dos líneas
        const t = pager.querySelector('span'), cut = t ? t.textContent.split(' · ') : [];
        pager.classList.toggle('m-one', cut.length < 2);
        if (cut.length === 2) {
            const m = document.createElement('b'), c = document.createElement('small');
            m.textContent = cut[0]; c.textContent = cut[1]; t.textContent = ''; t.append(m, c);
        }
        return r;
    };
    renderEventsPanel();
})();

// ===== Nuevo / Editar evento: Guardar destaca; Plantilla e Invitar, con nombre corto para que quepan en una línea =====
(function () {
    'use strict';
    const bar = document.querySelector('#eventForm .form-actions');
    [[bar.querySelector('button[type="submit"]'), 'Guardar evento'], [document.getElementById('saveTemplateBtn'), 'Plantilla', 'Guardar como plantilla'], [document.getElementById('inviteEventBtn'), 'Invitar']].forEach(([btn, name, full]) => {
        const span = document.createElement('span'), icon = btn.querySelector('i');
        [...btn.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
        span.textContent = name;
        icon.after(span);
        if (full) btn.setAttribute('aria-label', full);
    });
})();

// ===== Mantener pulsado un evento no abre nada del sistema =====
// El iPhone abre su propio menú (vista previa, compartir, guardar) al dejar pulsado un enlace, una imagen o un texto: por eso solo
// pasaba en los eventos con lugar, con icono de imagen o con documentos. Y al soltar, además, contaba como un toque.
(function () {
    'use strict';
    const CARD = '.event-item, .upcoming-event-item, .agenda-event-item, .dropdown-event-item, .event, .event-dot, .calendar-day, #agendaBody [data-event-id]';
    const LONG = 450;   // ms: a partir de aquí ya no es un toque
    let at = 0, inCard = false, held = false, down = false;
    const inside = (n) => !!(n && n.closest && n.closest(CARD));
    document.addEventListener('touchstart', (e) => { at = Date.now(); inCard = inside(e.target); held = false; down = true; }, { capture: true, passive: true });
    document.addEventListener('touchend', (e) => {
        down = false;
        held = inCard && Date.now() - at >= LONG;
        if (held && e.cancelable) e.preventDefault();
    }, { capture: true, passive: false });
    document.addEventListener('touchcancel', () => { down = false; held = inCard && Date.now() - at >= LONG; }, { capture: true, passive: true });
    const touch = () => at > 0 && Date.now() - at < 5000;
    ['contextmenu', 'dragstart'].forEach((type) => document.addEventListener(type, (e) => { if (inside(e.target) && touch()) e.preventDefault(); }, true));
    // Tras una pulsación larga en un evento no vale ningún clic, tampoco el que abriría el selector de archivos
    window.addEventListener('click', (e) => {
        const file = e.target && e.target.type === 'file';
        const holding = inCard && down && Date.now() - at >= LONG;   // el dedo sigue puesto
        if (!(held && Date.now() - at < 5000 && (file || e.isTrusted)) && !(file && holding)) return;
        e.preventDefault(); e.stopImmediatePropagation();
    }, true);
})();

// ===== Código QR (modo texto, corrección L). Se calcula aquí: la invitación no pasa por ningún servicio =====
window.mQr = (function () {
    'use strict';
    const ECC = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
    const BLOCKS = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
    const rawBits = (v) => {
        let n = (16 * v + 128) * v + 64;
        if (v > 1) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v > 6) n -= 36; }
        return n;
    };
    const capacity = (v) => Math.floor(rawBits(v) / 8) - ECC[v] * BLOCKS[v];
    const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
    function divisor(n) {
        const r = new Array(n - 1).fill(0).concat(1);
        for (let i = 0, root = 1; i < n; i++, root = mul(root, 2)) for (let j = 0; j < n; j++) { r[j] = mul(r[j], root); if (j + 1 < n) r[j] ^= r[j + 1]; }
        return r;
    }
    function rest(data, div) {
        const r = div.map(() => 0);
        data.forEach((b) => { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); });
        return r;
    }
    const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
        (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];

    // Devuelve la cuadrícula (true = negro) o null si el texto no cabe
    return function (text) {
        const bytes = [...new TextEncoder().encode(text)];
        let v = 1;
        while (v <= 40 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > capacity(v) * 8) v++;
        if (v > 40) return null;
        const bits = [], put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
        put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
        const total = capacity(v) * 8;
        put(0, Math.min(4, total - bits.length)); put(0, (8 - bits.length % 8) % 8);
        for (let p = 0xec; bits.length < total; p ^= 0xec ^ 0x11) put(p, 8);
        const data = [];
        for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

        // Bloques con su corrección, entrelazados
        const nb = BLOCKS[v], ne = ECC[v], raw = Math.floor(rawBits(v) / 8), nShort = nb - raw % nb, len = Math.floor(raw / nb), div = divisor(ne), blocks = [];
        for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k + len - ne + (i < nShort ? 0 : 1)); k += d.length; blocks.push([d, rest(d, div)]); }
        const all = [];
        for (let i = 0; i <= len - ne; i++) blocks.forEach(([d]) => { if (i < d.length) all.push(d[i]); });
        for (let i = 0; i < ne; i++) blocks.forEach(([, e]) => all.push(e[i]));

        const size = v * 4 + 17, m = Array.from({ length: size }, () => new Array(size).fill(false)), fixed = m.map((r) => r.slice());
        const set = (x, y, on) => { m[y][x] = !!on; fixed[y][x] = true; };
        for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
        [[3, 3], [size - 4, 3], [3, size - 4]].forEach(([cx, cy]) => {
            for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
                const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
                if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
            }
        });
        if (v > 1) {
            const n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, pos = [6];
            for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
            pos.forEach((cx, i) => pos.forEach((cy, j) => {
                if ((!i && !j) || (!i && j === n - 1) || (i === n - 1 && !j)) return;
                for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
            }));
        }
        const format = (mask) => {
            const d = 1 << 3 | mask;
            let r = d;
            for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
            const b = (d << 10 | r) ^ 0x5412, bit = (i) => (b >>> i) & 1;
            for (let i = 0; i <= 5; i++) set(8, i, bit(i));
            set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
            for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
            for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
            for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
            set(8, size - 8, true);
        };
        format(0);
        if (v >= 7) {
            let r = v;
            for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
            const b = v << 12 | r;
            for (let i = 0; i < 18; i++) { const a = size - 11 + i % 3, c = Math.floor(i / 3); set(a, c, (b >>> i) & 1); set(c, a, (b >>> i) & 1); }
        }
        let k = 0;
        for (let right = size - 1; right >= 1; right -= 2) {
            if (right === 6) right = 5;
            for (let q = 0; q < size; q++) for (let j = 0; j < 2; j++) {
                const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - q : q;
                if (!fixed[y][x] && k < all.length * 8) { m[y][x] = !!((all[k >>> 3] >>> (7 - (k & 7))) & 1); k++; }
            }
        }
        // La máscara que deja menos manchas y rachas largas
        const score = () => {
            let s = 0, dark = 0;
            const lines = m.concat(m[0].map((_, x) => m.map((r) => r[x])));
            lines.forEach((r) => {
                let run = 1;
                for (let i = 1; i <= size; i++) { if (i < size && r[i] === r[i - 1]) run++; else { if (run >= 5) s += run - 2; run = 1; } }
                const t = r.map(Number).join('');
                for (let i = 0; i + 11 <= size; i++) { const p = t.substr(i, 11); if (p === '10111010000' || p === '00001011101') s += 40; }
            });
            for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
                if (m[y][x]) dark++;
                if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) s += 3;
            }
            return s + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
        };
        const flip = (i) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[i](x, y) === 0) m[y][x] = !m[y][x]; };
        let best = 0, low = Infinity;
        for (let i = 0; i < 8; i++) { flip(i); format(i); const s = score(); if (s < low) { low = s; best = i; } flip(i); }
        flip(best); format(best);
        return m;
    };
})();

// ===== Invitar: la invitación como tarjeta; el enlace va por dentro y no se enseña =====
(function () {
    'use strict';
    const LOGO = 'movil/icon-192.png', calm = matchMedia('(prefers-reduced-motion: reduce)');
    const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
    const cap = (t) => t[0].toUpperCase() + t.slice(1);
    const dateText = (iso, o) => parseD(iso).toLocaleDateString('es-ES', o);

    function details(ev) {
        const full = { weekday: 'long', day: 'numeric', month: 'long' };
        const hours = ev.startTime ? ev.startTime + (ev.endTime ? ' - ' + ev.endTime : '') : '';
        return {
            month: dateText(ev.start, { month: 'short' }).replace('.', ''), day: String(parseD(ev.start).getDate()),
            when: ev.end ? 'Del ' + dateText(ev.start, { day: 'numeric', month: 'long' }) + ' al ' + dateText(ev.end, { day: 'numeric', month: 'long' }) : cap(dateText(ev.start, full)),
            hours, place: ev.location ? placeAddress(ev.location) : ''
        };
    }
    // Los datos primero y el enlace al final
    function message(ev, link) {
        const d = details(ev);
        const lines = ['Te invito a *' + ev.title + '*', '📅 ' + d.when + (d.hours ? ', ' + d.hours : '')];
        if (d.place) lines.push('📍 ' + d.place);
        return lines.join('\n') + '\n\nAñádelo a tu calendario:\n' + link;
    }
    // Para el QR se deja fuera la descripción: con menos texto se lee mejor
    const qrOf = (ev) => window.mQr(inviteLinkFor(Object.assign({}, ev, { description: '' })));
    function drawQr(ctx, grid, x, y, size) {
        const n = grid.length, s = Math.floor(size / n), o = Math.floor((size - s * n) / 2);
        ctx.fillStyle = '#111114';
        grid.forEach((r, j) => r.forEach((on, i) => { if (on) ctx.fillRect(x + o + i * s, y + o + j * s, s, s); }));
    }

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
    async function picture(ev) {
        const W = 1080, d = details(ev), logo = await image(LOGO), grid = qrOf(ev), color = (bgColors[bgColorName] || bgColors.azul).color2;
        try { await Promise.all([500, 700].map((w) => document.fonts.load(w + ' 40px Nunito'))); } catch (e) { }
        const cv = document.createElement('canvas'), ctx = cv.getContext('2d'), font = (w, s) => { ctx.font = w + ' ' + s + 'px Nunito, -apple-system, sans-serif'; };
        cv.width = W;
        font(700, 76);
        const title = wrap(ctx, ev.title, W - 256, 3);
        font(500, 42);
        const place = d.place ? wrap(ctx, d.place, W - 256, 2) : [];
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
        ctx.fillStyle = '#3f3f46'; font(700, 44); ctx.fillText('Tienes una invitación', logo ? 260 : 128, y + 54);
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
            ctx.fillStyle = '#3f3f46'; font(500, 36); ctx.textAlign = 'center'; ctx.fillText('Escanéalo para añadirlo a tu calendario', W / 2, y + qr + 56);
        }
        return new Promise((ok) => cv.toBlob(ok, 'image/png'));
    }

    window.openInviteShare = function (ev) {
        const old = document.getElementById('inviteShareModal');
        if (old) old.remove();
        const d = details(ev), ov = el('div', 'modal m-sheet'), box = el('div', 'modal-content m-inv');
        ov.id = 'inviteShareModal';
        box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Invitar');
        box.innerHTML =
            '<div class="m-inv-head"><h2>Invitar</h2><button type="button" class="m-inv-x" aria-label="Cerrar"><i class="fas fa-times"></i></button></div>' +
            '<div class="m-inv-stage"><div class="m-inv-card"><div class="m-inv-from"><img src="' + LOGO + '" alt="" draggable="false"><span>Tienes una invitación</span></div>' +
            '<div class="m-inv-main"><div class="m-inv-date"><small></small><b></b></div><div class="m-inv-tx"><b></b><span class="m-inv-when"></span><span class="m-inv-place"></span></div></div></div>' +
            '<div class="m-inv-qr" aria-hidden="true"><canvas role="img" aria-label="Código QR de la invitación"></canvas><p>Que lo escanee con la cámara de su móvil</p></div></div>' +
            '<button type="button" class="m-inv-send"><i class="fas fa-paper-plane"></i><span>Enviar invitación</span></button>' +
            '<div class="m-inv-apps"></div>' +
            '<button type="button" class="m-inv-link"><img src="' + LOGO + '" alt="" draggable="false"><span><b>Enlace de la invitación</b><small>Toca para copiarlo</small></span><i class="fi fi-sr-duplicate"></i></button>' +
            '<button type="button" class="m-inv-more" aria-expanded="false" aria-controls="mInvWeb"><span>Opciones del enlace</span><i class="fas fa-chevron-down"></i></button>' +
            '<div class="m-inv-web" id="mInvWeb"><div><label for="mInvPage">Página que abre la invitación</label><input type="text" id="mInvPage" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://tu-pagina/invitacion.html">' +
            '<p>Déjala como está si no tienes una propia. Sin página, el enlace solo se abre en un PC con Calendario.</p></div></div>';
        const q = (s) => box.querySelector(s);
        q('.m-inv-date small').textContent = d.month; q('.m-inv-date b').textContent = d.day;
        q('.m-inv-tx b').textContent = ev.title;
        q('.m-inv-when').textContent = d.when + (d.hours ? ' · ' + d.hours : '');
        q('.m-inv-place').textContent = d.place; q('.m-inv-place').hidden = !d.place;

        // La imagen se prepara al abrir: el iPhone solo deja compartir justo después del toque
        let link = inviteLinkFor(ev), pic = null, turn = 0;
        const prepare = () => {
            const me = ++turn;
            pic = null;
            picture(ev).then((b) => { if (b && me === turn) pic = new File([b], 'Invitacion.png', { type: 'image/png' }); }).catch((e) => console.error(e));
        };
        prepare();
        const text = () => message(ev, link), plain = () => text().replace('*' + ev.title + '*', '«' + ev.title + '»');

        const share = (data, instead) => navigator.share(data).catch((e) => { if (!e || e.name !== 'AbortError') instead(); });
        q('.m-inv-send').addEventListener('click', () => {
            const copy = () => copyText(plain(), 'Invitación copiada: pégala donde quieras');
            if (!navigator.share) { copy(); return; }
            const data = { title: 'Invitación: ' + ev.title, text: plain() }, files = pic && [pic];
            if (files && navigator.canShare && navigator.canShare({ files })) data.files = files;
            share(data, copy);
        });

        const apps = q('.m-inv-apps');
        const app = (icon, name, fn) => { const b = el('button', '', '<span><i class="' + icon + '"></i></span><small>' + name + '</small>'); b.type = 'button'; b.addEventListener('click', () => fn(b)); apps.append(b); return b; };
        app('fi fi-brands-whatsapp', 'WhatsApp', () => openExternalUrl('https://wa.me/?text=' + encodeURIComponent(text())));
        app('fas fa-paper-plane', 'Telegram', () => openExternalUrl('https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(plain().split('\n\n')[0])));
        app('fi fi-sr-envelope', 'Correo', () => openExternalUrl('mailto:?subject=' + encodeURIComponent('Invitación: ' + ev.title) + '&body=' + encodeURIComponent(plain())));
        app('fi fi-sr-calendar-star', 'Archivo', () => {
            const body = buildICSText([ev], { catName: 'Planes', calName: 'Plan: ' + ev.title, resolvePlaces: true });
            const name = 'Plan - ' + (ev.title.replace(/[^a-z0-9áéíóúñü\-_ ]/gi, '').trim().slice(0, 50) || 'Plan') + '.ics';
            const save = () => { downloadText(body, name, 'text/calendar;charset=utf-8'); showToast('Archivo de calendario guardado', 'ok'); };
            const files = [new File([body], name, { type: 'text/calendar' })];
            if (navigator.share && navigator.canShare && navigator.canShare({ files })) share({ files }, save); else save();
        });
        const paintQr = () => {
            const grid = qrOf(ev), cv = q('canvas');
            if (!grid) return false;
            const s = Math.max(4, Math.ceil(600 / grid.length));
            cv.width = cv.height = grid.length * s;
            drawQr(cv.getContext('2d'), grid, 0, 0, cv.width);
            return true;
        };
        app('fas fa-qrcode', 'Código QR', (b) => {
            const on = !box.classList.contains('m-qr-on');
            if (on && !paintQr()) { showToast('El evento tiene demasiado texto para un código QR'); return; }
            box.classList.toggle('m-qr-on', on); b.setAttribute('aria-pressed', String(on));
            q('.m-inv-card').setAttribute('aria-hidden', String(on)); q('.m-inv-qr').setAttribute('aria-hidden', String(!on));
        }).setAttribute('aria-pressed', 'false');

        q('.m-inv-link').addEventListener('click', () => copyText(link, 'Enlace copiado'));
        const more = q('.m-inv-more'), web = q('.m-inv-web'), page = q('#mInvPage');
        web.inert = true; page.value = inviteWebBase();
        more.addEventListener('click', () => {
            const open = more.getAttribute('aria-expanded') !== 'true';
            more.setAttribute('aria-expanded', String(open)); web.inert = !open;
            if (open) setTimeout(() => box.scrollTo({ top: box.scrollHeight, behavior: calm.matches ? 'auto' : 'smooth' }), 260);
        });
        page.addEventListener('input', () => { setInviteWebBase(page.value); link = inviteLinkFor(ev); if (box.classList.contains('m-qr-on')) paintQr(); });
        page.addEventListener('change', prepare);

        ov.append(box); document.body.append(ov); ov.style.display = 'flex';
        const close = () => {
            document.removeEventListener('keydown', onKey, true);
            if (calm.matches) { ov.remove(); return; }
            ov.classList.add('m-out'); setTimeout(() => ov.remove(), 240);
        };
        const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
        document.addEventListener('keydown', onKey, true);
        q('.m-inv-x').addEventListener('click', close);
        ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    };
})();

// ===== Recordatorios: se quitan deslizándolos hacia arriba, como los del sistema =====
(function () {
    'use strict';
    let g = null;
    document.addEventListener('touchstart', (e) => {
        g = null;
        const card = e.target.closest && e.target.closest('#remHost .rem-card');
        const host = card && card.parentElement;
        if (!card || e.touches.length > 1 || host.scrollHeight > host.clientHeight + 1) return;   // si hay tantos que se desplazan, manda el desplazamiento
        g = { card, y: e.touches[0].clientY, x: e.touches[0].clientX, dy: 0, on: false };
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
        if (!g) return;
        const dy = e.touches[0].clientY - g.y, dx = e.touches[0].clientX - g.x;
        if (!g.on) {
            if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
            if (Math.abs(dx) > Math.abs(dy)) { g = null; return; }
            g.on = true;
        }
        if (e.cancelable) e.preventDefault();
        g.dy = dy;
        g.card.style.transition = 'none';
        g.card.style.transform = 'translateY(' + (dy < 0 ? dy : dy * .15) + 'px)';
        g.card.style.opacity = dy < 0 ? Math.max(.2, 1 + dy / 160) : '';
    }, { passive: false });
    const end = (e) => {
        if (!g) return;
        const { card, dy, on } = g; g = null;
        if (!on) return;
        card.style.transition = '';
        if (e.type === 'touchend' && dy < -40) {
            card.style.transform = 'translateY(-120%)'; card.style.opacity = '0';
            card.querySelector('.rem-close').click();
        } else { card.style.transform = ''; card.style.opacity = ''; }
    };
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', end);
})();

// ===== iPhone: avisos con la app cerrada, a través del Calendario del propio iPhone =====
// iOS no deja que una web instalada programe avisos: con la app cerrada no se ejecuta nada. El Calendario del iPhone sí avisa,
// así que se le pasan los eventos con aviso en un .ics. Se recuerda lo ya pasado para no repetirlo.
(function () {
    'use strict';
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!ios) return;
    const KEY = 'mAlarmsPassed';   // { id del evento: sus datos cuando se pasó }
    let passed = {};
    try { passed = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { }

    const hasAlarm = (ev) => ev.reminder !== null && ev.reminder !== undefined && ev.reminder !== '';
    const sign = (ev) => JSON.stringify([ev.title, ev.start, ev.end, ev.startTime, ev.endTime, ev.reminder, ev.reminderTime, ev.repeat, ev.repeatUntil, ev.repeatExcept, ev.repeatSkipHolidays]);
    const fireAt = (occ) => {
        const [y, m, d] = occ.start.split('-').map(Number), [hh, mm] = (occ.startTime || occ.reminderTime || '09:00').split(':').map(Number);
        return new Date(y, m - 1, d, hh, mm).getTime() - Number(occ.reminder) * 60000;
    };
    // El evento tal como hay que pasarlo: desde la próxima vez que toca avisar, o null si ya no queda ninguna
    function upcoming(ev) {
        if (!hasAlarm(ev)) return null;
        const now = Date.now(), today = formatDate(new Date()), far = addDaysStr(today, 370);
        const occ = eventOccurrences(ev, today, ev.repeat || ev.start < far ? far : ev.start).find((o) => fireAt(o) > now && !isEventDone(o));
        if (!occ || !occ.repeat || !occ.repeatSkipHolidays || !['daily', 'weekly', 'monthWeekly'].includes(occ.repeat)) return occ || null;
        // «Menos festivos» no existe en los .ics: los del próximo año viajan como días sueltos excluidos
        const skip = (occ.repeatExcept || []).slice();
        for (let d = occ.start; d <= far; d = addDaysStr(d, occ.repeat === 'daily' ? 1 : 7)) if (isSkippableHoliday(d) && !skip.includes(d)) skip.push(d);
        return Object.assign({}, occ, { repeatExcept: skip });
    }
    const collect = (all) => events.filter((ev) => all || passed[ev.id] !== sign(ev)).map((ev) => ({ ev, out: upcoming(ev) })).filter((x) => x.out);

    const card = document.getElementById('mSetSound').parentElement;
    const row = document.createElement('button');
    row.type = 'button'; row.className = 'm-set-row'; row.id = 'mSetAlarms'; row.style.borderTop = '1px solid var(--m-set-line)';
    row.innerHTML = '<span class="m-set-tx"><b>Avisos con la app cerrada</b><small></small></span><i class="fas fa-chevron-right m-set-go"></i>';
    card.appendChild(row);
    function paint() {
        const n = collect(false).length;
        row.querySelector('small').textContent = n ? n + (n === 1 ? ' aviso' : ' avisos') + ' sin pasar al Calendario del iPhone' : 'Sin avisos nuevos que pasar al Calendario del iPhone';
    }

    async function send(list) {
        const name = 'Avisos ' + formatDate(new Date()) + '.ics', body = buildICSText(list.map((x) => x.out), { resolvePlaces: true });
        const files = [new File([body], name, { type: 'text/calendar' })];
        if (navigator.share && navigator.canShare && navigator.canShare({ files })) {
            try { await navigator.share({ files }); } catch (e) {
                if (e && e.name === 'AbortError') { showToast('No se han pasado los avisos'); return; }
                downloadText(body, name, 'text/calendar;charset=utf-8');
            }
        } else downloadText(body, name, 'text/calendar;charset=utf-8');
        list.forEach((x) => { passed[x.ev.id] = sign(x.ev); });
        const ids = new Set(events.map((ev) => String(ev.id)));
        Object.keys(passed).forEach((id) => { if (!ids.has(id)) delete passed[id]; });
        try { localStorage.setItem(KEY, JSON.stringify(passed)); } catch (e) { }
        paint();
    }
    row.addEventListener('click', () => {
        const fresh = collect(false), list = fresh.length ? fresh : collect(true);
        if (!list.length) { showToast('No tienes eventos próximos con aviso'); return; }
        const n = list.length, changed = fresh.some((x) => passed[x.ev.id]);
        showConfirmModal({
            title: fresh.length ? 'Pasar ' + n + (n === 1 ? ' aviso' : ' avisos') + ' al iPhone' : 'No hay avisos nuevos',
            message: (fresh.length ? '' : 'Si no llegaste a añadirlos, puedes pasarlos otra vez. Los que ya estén saldrán repetidos. ') +
                'Elige Calendario y toca «Añadir todo». Si no sale, guárdalo en Archivos y ábrelo desde allí.' +
                (changed ? ' Algunos han cambiado: borra el anterior en el Calendario del iPhone.' : ''),
            cancelText: 'Cancelar', deleteText: fresh.length ? 'Pasar avisos' : 'Pasar otra vez', variant: 'save',
            onConfirm: () => { send(list).catch((e) => { console.error(e); showToast('No se pudieron pasar los avisos'); }); }
        });
    });
    new MutationObserver(() => { if (window.mSettings.isOpen()) paint(); }).observe(document.getElementById('mSettings'), { attributes: true, attributeFilter: ['class'] });
})();

// ===== Evento hecho: la tarjeta pierde el color de su categoría y queda en cristal, con la marca en verde (ver mobile.css) =====
(function () {
    'use strict';
    // Eventos (mes)
    const card = window.evBuildCard;
    window.evBuildCard = function (ev) {
        const el = card.apply(this, arguments);
        if (el && isEventDone(ev)) el.classList.add('m-done');
        return el;
    };
    // Agenda: la app no distinguía los hechos
    const agenda = window.renderAgenda;
    window.renderAgenda = function () {
        const r = agenda.apply(this, arguments);
        document.querySelectorAll('#agendaBody .agenda-event-item').forEach((el) => {
            const hit = window.mFindInAgenda(el), ev = hit && getEventsForDay(hit.day).find((e) => e.id === hit.id);
            if (ev) el.classList.toggle('m-done', isEventDone(ev));
        });
        return r;
    };
    // Al marcarlo, la marca «salta» una vez
    const toggle = window.toggleEventDone;
    window.toggleEventDone = function (id) {
        const r = toggle.apply(this, arguments);
        document.querySelectorAll('.event-item.is-done[data-event-id="' + id + '"]').forEach((el) => el.classList.add('m-just'));
        return r;
    };
})();

// ===== Animación al marcar un evento como hecho y al borrarlo =====
// Todo cambio en los eventos pasa por safeSave (o por applySnapshot, al deshacer) y después se vuelven a pintar las listas.
// Se apunta dónde estaba cada tarjeta antes y, ya repintadas, se lleva cada una desde su sitio anterior al nuevo.
// Solo se mueven transform y opacity (los pinta la gráfica), y solo en las tarjetas que se ven.
(function () {
    'use strict';
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const EASE = 'cubic-bezier(.3, .9, .3, 1)', INK = 300, MOVE = 460, GONE = 280, MANY = 6;
    const TITLE = '.event-title-text, .upcoming-event-item-title, .event-title-sm, .m-pl-ev b';
    const id = (el) => document.getElementById(el);
    const isHead = (el) => el.matches('h3, .ev-group, .m-ev-more');   // títulos de grupo: solo se recolocan
    const own = (el) => (el.__mEv ? el.__mEv.id + '|' + el.__mEv.start : isHead(el) ? 'h|' + (el.firstChild ? el.firstChild.textContent : '') : '');
    const LISTS = [
        { box: () => id('dayEventsList'), items: ':scope > .event-item', key: own, on: () => id('dayEventsModal').style.display === 'flex' && !document.body.classList.contains('m-panel-open') },
        { box: () => id('evList'), items: '.upcoming-event-item, .ev-group', key: own, on: () => sidebarOpen },
        { box: () => id('upcomingEventsList'), items: '.upcoming-event-item, .m-ev-sec h3, .m-ev-more', key: own, on: () => sidebarOpen },
        { box: () => id('agendaBody'), items: '.agenda-event-item', key: (el) => { const h = window.mFindInAgenda(el); return h ? h.id + '|' + h.day : ''; }, on: () => agendaPopupOpen },
        { box: () => document.querySelector('.m-plus .modal-content'), items: '.m-pl-row', key: (el) => el.dataset.key || '', on: () => true }
    ];
    const isDone = (el) => /(^| )(is-done|m-done|m-pl-done)( |$)/.test(el.className);
    const seen = (r, b) => r.height > 0 && r.bottom > Math.max(b.top, 0) - 40 && r.top < Math.min(b.bottom, innerHeight) + 40;

    function look(list) {   // cada tarjeta: su sitio dentro de la lista y si está hecha
        const box = list.on() && list.box();
        if (!box || !box.offsetWidth) return null;
        const b = box.getBoundingClientRect(), all = new Map();
        box.querySelectorAll(list.items).forEach((el) => {
            if (el.classList.contains('m-fx-ghost')) return;
            const r = el.getBoundingClientRect(), k = seen(r, b) || r.height ? list.key(el) : '';
            if (k && !all.has(k)) all.set(k, { el, x: r.left - b.left + box.scrollLeft, y: r.top - b.top + box.scrollTop, w: r.width, h: r.height, show: seen(r, b) && r.right > b.left + 4, done: isDone(el), head: isHead(el) });
        });
        return { box, all };
    }

    let before = null;
    function prepare() {
        if (before || calm.matches || document.hidden) return;
        try { before = LISTS.map((l) => look(l)); } catch (e) { before = null; return; }
        if (!before.some((s) => s && s.all.size)) { before = null; return; }
        // Con muchos eventos la app pinta las listas un momento después, con un «Cargando…» en medio: aquí, a la vez
        const swap = [['loadUpcomingEvents', window.loadUpcomingEvents, window.loadUpcomingEventsNow], ['renderEventsPanel', window.renderEventsPanel, window.renderEventsPanelNow]];
        swap.forEach(([n, , now]) => { window[n] = now; });
        queueMicrotask(() => {   // la app ya lo ha repintado todo y la pantalla aún no se ha dibujado
            const was = before;
            before = null;
            swap.forEach(([n, base]) => { window[n] = base; });
            LISTS.forEach((l, i) => { if (was[i]) try { play(was[i], look(l)); } catch (e) { console.error(e); } });
        });
    }

    function ghost(box, o) {   // copia de la tarjeta tal y como estaba
        const g = o.el.cloneNode(true);
        g.classList.add('m-fx-ghost'); g.classList.remove('m-swipe', 'm-swiping', 'm-just');
        g.removeAttribute('data-event-id'); g.setAttribute('aria-hidden', 'true'); g.inert = true;
        g.style.transform = '';
        if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
        Object.assign(g.style, { left: o.x - box.clientLeft + 'px', top: o.y - box.clientTop + 'px', width: o.w + 'px', height: o.h + 'px', right: 'auto', bottom: 'auto' });
        box.appendChild(g);
        return g;
    }
    const run = (el, frames, opt, end) => {
        const a = el.animate(frames, Object.assign({ fill: 'backwards', easing: EASE }, opt));
        if (end) { a.onfinish = a.oncancel = end; setTimeout(end, (opt.delay || 0) + opt.duration + 400); }   // por si el móvil deja de pintar a mitad
        return a;
    };
    const px = (x, y, more) => 'translate(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px)' + (more || '');

    function strike(card, delay) {
        const t = card.querySelector(TITLE);
        if (!t) return;
        let w = '100%', n = 1;
        const st = t.style, props = ['background-image', 'background-position'];
        if (getComputedStyle(t).display !== 'inline') {
            const r = document.createRange(); r.selectNodeContents(t);
            const tops = []; [...r.getClientRects()].forEach((q) => { if (!tops.some((y) => Math.abs(y - q.top) < 4)) tops.push(q.top); });
            w = Math.min(t.clientWidth, r.getBoundingClientRect().width) + 'px';
            const h = t.clientHeight, line = parseFloat(getComputedStyle(t).lineHeight) || h;
            n = Math.max(1, Math.min(tops.length, Math.round(h / line)));
            if (n > 1) {    // nombre en varias líneas: una raya por línea
                st.setProperty(props[0], Array(n).fill('linear-gradient(currentColor, currentColor)').join(','), 'important');
                st.setProperty(props[1], Array.from({ length: n }, (_, i) => '0 ' + (h / n * (i + .56)).toFixed(1) + 'px').join(','), 'important');
            }
        }
        const size = (x) => Array(n).fill(x + ' 1.5px').join(',');
        t.classList.add('m-fx-strike');
        run(t, [{ backgroundSize: size('0px') }, { backgroundSize: size(w) }], { duration: INK + 60, delay, fill: 'both', easing: 'ease-in-out' }, () => { t.classList.remove('m-fx-strike'); if (n > 1) props.forEach((k) => st.removeProperty(k)); t.getAnimations().forEach((a) => a.cancel()); });
    }

    function play(was, now) {
        if (!now || was.box !== now.box) return;
        const box = now.box, gone = [], fresh = [], turned = [];
        was.all.forEach((o, k) => { const n = now.all.get(k); if (!n) { if (!o.head) gone.push(o); } else if (n.done !== o.done) turned.push([o, n]); });
        now.all.forEach((n, k) => { if (!was.all.has(k) && !n.head) fresh.push(n); });
        gone.forEach((o) => { const v = o.el.__mEv, ev = v && events.find((e) => e.id === v.id); o.ticked = !!ev && !o.done && (ev.doneDates || []).includes(v.start); });
        const count = gone.length + fresh.length + turned.length;
        if (!count || gone.length > MANY || fresh.length > MANY || turned.length > MANY) return;   // otra vista, o llegada de datos: sin animación
        const ticked = gone.some((o) => o.ticked), wait = ticked ? INK + 160 : turned.length ? INK - 40 : gone.length ? 90 : 0;   // primero cambia la tarjeta y luego se recolocan
        // Borrado (o ya no va en esta lista): encoge y se desvanece. Si se fue deslizando, ya no está a la vista
        gone.filter((o) => o.show).forEach((o) => {
            const g = ghost(box, o);
            if (o.ticked) {   // en Próximos lo hecho deja de salir: antes de irse se ve tachado
                const d = ghost(box, o);
                d.classList.add('m-done'); box.insertBefore(d, g);
                run(g, [{ opacity: 1 }, { opacity: 0 }], { duration: INK, easing: 'ease', fill: 'both' }, () => g.remove());
                strike(d, 40);
                run(d, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(26px) scale(.92)' }], { duration: GONE, delay: INK + 120, easing: 'ease-in', fill: 'both' }, () => d.remove());
                return;
            }
            run(g, [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'scale(1.02)', offset: .2 }, { opacity: 0, transform: 'scale(.8)' }], { duration: GONE, easing: 'ease-in', fill: 'both' }, () => g.remove());
        });
        const changed = new Set(turned.map((t) => t[1]));
        now.all.forEach((n, k) => {
            const o = was.all.get(k);
            if (!o || changed.has(n) || !(o.show || n.show)) return;
            const dx = o.x - n.x, dy = o.y - n.y;
            if (Math.abs(dx) + Math.abs(dy) > 1) run(n.el, [{ transform: px(dx, dy) }, { transform: 'none' }], { duration: MOVE, delay: wait });
        });
        // Hecho o pendiente: el aspecto anterior se funde con el nuevo, se dibuja la raya y la tarjeta viaja a su sitio
        turned.filter(([o, n]) => o.show || n.show).forEach(([o, n]) => {
            const dx = n.x - o.x, dy = n.y - o.y, far = Math.abs(dy) > 1, g = ghost(box, o);
            run(g, [{ opacity: 1 }, { opacity: 0 }], { duration: INK, easing: 'ease', fill: 'both' }, () => g.remove());
            if (n.done) strike(n.el, 40);
            if (far) {
                n.el.classList.add('m-fx-move');
                run(n.el, [{ transform: px(-dx, -dy) }, { transform: px(-dx * .5, -dy * .5, ' scale(.94)') }, { transform: 'none' }], { duration: MOVE + 80, delay: wait, easing: 'cubic-bezier(.45, .05, .25, 1)' }, () => n.el.classList.remove('m-fx-move'));
            }
        });
        fresh.filter((n) => n.show).forEach((n) => run(n.el, [{ opacity: 0, transform: 'scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 60 }));
        const none = gone.length && !now.all.size && box.querySelector('.empty-state, .ev-empty, .m-empty');
        if (none) run(none, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 180 });
    }

    ['safeSave', 'applySnapshot'].forEach((n) => {
        const base = window[n];
        window[n] = function (key) {
            if (n === 'applySnapshot' || key === 'calendarEvents') prepare();
            return base.apply(this, arguments);
        };
    });
})();

// ---------- Sin carteles emergentes: el recuadro con el texto completo venía del PC (setupTooltips en app.js) ----------
// Se quita de la página; los data-tooltip se quedan porque la agenda los usa para saber qué evento se ha tocado.
document.querySelectorAll('.app-tooltip').forEach((el) => el.remove());

// ---------- Agenda (Día y 3 días): el nombre largo ocupa las líneas que caben en su bloque, sin agrandarlo ----------
// Solo se tocan los bloques con el nombre cortado. Si aun así no cabe, se quita la hora de dentro (ya la marca su sitio en la agenda).
(() => {
    const popup = document.getElementById('agendaPopup'), LINE = 15;
    function fitNames() {
        if (popup.classList.contains('m-v-7')) return;
        const cut = (t) => t.scrollHeight > t.clientHeight + 2 || t.scrollWidth > t.clientWidth + 1;
        popup.querySelectorAll('.agenda-event-item:not(.wk-chip):not(.agenda-event-short):not(.wk-ev-narrow)').forEach((card) => {
            const t = card.querySelector('.event-title-sm'), time = card.querySelector('.event-time-sm');
            if (!t || !t.clientWidth || !cut(t)) return;
            const pad = getComputedStyle(card), below = time && card.classList.contains('agenda-event-stacked') ? time.offsetHeight : 0;
            const lines = (px) => card.style.setProperty('--m-lines', Math.max(1, Math.floor(px / LINE)));
            card.classList.add('m-fit');
            lines(card.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom) - below);
            if (!cut(t)) return;
            card.classList.add('m-fit-tight');    // con menos margen caben más líneas
            const room = card.clientHeight - 6;
            lines(room - below);
            if (!time || !cut(t)) return;
            card.classList.add('m-fit-solo');
            lines(room);
        });
    }
    const base = window.renderAgenda;
    window.renderAgenda = function () {
        const r = base.apply(this, arguments);
        fitNames();
        requestAnimationFrame(fitNames);    // al abrirse, la agenda aún no tiene medidas
        return r;
    };
})();
