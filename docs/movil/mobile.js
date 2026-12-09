/* Calendario (versión móvil) — gestos y ajustes que solo existen en el móvil.
   Se carga después de app.js y no modifica el comportamiento del PC. */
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
            document.getElementById(forward ? 'nextMonth' : 'prevMonth').click();
            slide(document.getElementById('calendar'));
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
    // Ajustes solo gestiona sus propios menús flotantes: no cierra documentos, agenda ni próximos eventos.
    function closeOthers(except) {
        if (except !== 'settings') {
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
            if (wasOpen) { e.stopImmediatePropagation(); e.preventDefault(); return; }
            // Agenda <-> Documentos: el panel que se va desaparece al instante (en iOS dos paneles a pantalla completa animándose a la vez van lentos)
            if (key === 'agenda' || key === 'docs') {
                const h = document.documentElement;
                h.classList.add('m-swap'); clearTimeout(window.__mSwap);
                window.__mSwap = setTimeout(() => h.classList.remove('m-swap'), 450);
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

    // ===== Título de Documentos igual que el de Agenda (icono + texto) =====
    (function () {
        const ds = document.getElementById('documentsSidebar');
        if (!ds || ds.querySelector('.m-doc-title')) return;
        const t = document.createElement('div');
        t.className = 'm-doc-title';
        t.innerHTML = '<i class="fi fi-sr-document"></i><span>Documentos</span>';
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
        nb.innerHTML = '<i class="fi fi-sr-angle-small-left m-ic-opt"></i><i class="fi fi-sr-trash m-ic-del"></i>';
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

    // ===== Móvil (<= 600px): eventos como puntos (de 3 en 3, máx. 8 y "+N") y festivos con punto =====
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
            list.slice(0, 8).forEach(ev => {
                const dot = document.createElement('span'); dot.className = 'event-dot'; dot.style.backgroundColor = catColor(ev); box.appendChild(dot);
            });
            if (list.length > 8) { const m = document.createElement('span'); m.className = 'm-more'; m.textContent = '+' + (list.length - 8); box.appendChild(m); }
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

// ===== Barra inferior: marca el botón del panel abierto (.m-sel) y desliza un recuadro hasta él =====
(function () {
    const map = [['menuUpcoming', 'upcomingSidebar'], ['menuAgenda', 'agendaPopup'], ['menuDocuments', 'documentsSidebar'], ['menuSettings', 'configSubmenu'], ['menuAddEvent', 'eventModal']];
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
