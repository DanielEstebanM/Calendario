/* Astra — ratón, teclado y pantalla grande. En el móvil no hace nada (movil/shim.js pone la clase m-pc desde 1000 px). */
(function () {
    'use strict';
    const root = document.documentElement, $ = (id) => document.getElementById(id), day = $('dayEventsModal'), popup = $('agendaPopup');
    const on = () => root.classList.contains('m-pc');

    // El día va en un panel a la derecha, no en una ventana: no bloquea el teclado. Al empezar está cerrado y el mes ocupa todo el ancho
    const dock = () => { day.classList.toggle('modal', !on()); if (on()) hideDay(); else document.body.classList.remove('m-dock-hidden'); };
    const dayOpen = () => !document.body.classList.contains('m-dock-hidden');
    const hideDay = () => { document.body.classList.add('m-dock-hidden'); mark(); };

    // Los cambios al pasar el ratón venían del diseño antiguo y chocan con este: se quitan, y los nuevos están en pc.css
    let cleaned = false;
    function cleanHover() {
        if (cleaned || !on()) return;
        cleaned = true;
        const walk = (box) => {
            for (let i = box.cssRules.length - 1; i >= 0; i--) {
                const r = box.cssRules[i];
                if (r.selectorText) {
                    if (!r.selectorText.includes(':hover')) continue;
                    const keep = r.selectorText.split(/,(?![^(]*\))/).filter((s) => !s.includes(':hover'));
                    if (keep.length) r.selectorText = keep.join(','); else box.deleteRule(i);
                } else if (r.cssRules) walk(r);
            }
        };
        for (const s of document.styleSheets) if (/css\/styles\.css|movil\/(mobile|selectores)\.css/.test(s.href || '')) try { walk(s); } catch (e) { }
    }

    // Tarjetas de color: al pasar el ratón, velo blanco si el texto es oscuro y negro si es claro. Así el texto siempre se lee mejor
    const CARD = '.event, .event-item, .upcoming-event-item, .agenda-event-item, .category-option, .sfp-chip.m-cat';
    document.addEventListener('mouseover', (e) => {
        const c = on() && e.target.closest && e.target.closest(CARD);
        if (!c || c.contains(e.relatedTarget)) return;
        const t = c.querySelector('.event-title, .upcoming-event-item-title, .agenda-event-title, .event-text') || c;
        const v = (getComputedStyle(t).color.match(/[\d.]+/g) || [0, 0, 0]).map(Number);
        const g = getComputedStyle(c), clear = g.backgroundImage === 'none' && +((g.backgroundColor.match(/rgba\(.*, ([\d.]+)\)/) || [0, 1])[1]) < .5;   // sin color propio: el gris de siempre
        c.style.setProperty('--pc-v', clear ? 'var(--pc-hov)' : v[0] * .3 + v[1] * .59 + v[2] * .11 < 140 ? 'rgba(255, 255, 255, .24)' : 'rgba(0, 0, 0, .15)');
    }, true);

    // El día abierto queda señalado en el mes
    function mark() {
        document.querySelectorAll('#calendar .m-pc-sel').forEach((x) => x.classList.remove('m-pc-sel'));
        const c = on() && dayOpen() && selectedDay && document.querySelector('#calendar .calendar-day[data-date="' + selectedDay + '"]');
        if (c) c.classList.add('m-pc-sel');
    }
    new MutationObserver(mark).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    ['showDayEvents', 'renderCalendar'].forEach((k) => { const f = window[k]; window[k] = function () { const r = f.apply(this, arguments); mark(); return r; }; });

    // Casillas: el nombre entero (se corta donde acabe el sitio) y tantos eventos como quepan
    const chip = window.createEventChip;
    window.createEventChip = function (ev, text) {
        const el = chip.call(this, ev, on() ? ev.title : text);
        if (on()) {
            el.title = ev.title + (ev.startTime ? ' · ' + ev.startTime.slice(0, 5) + (ev.endTime ? ' a ' + ev.endTime.slice(0, 5) : '') : '');
        }
        return el;
    };
    const cellOf = window.createDayElement;
    window.createDayElement = function () {
        const el = cellOf.apply(this, arguments);
        if (!on()) return el;
        const more = el.querySelector('.extra-events-indicator'), fest = el.querySelector('.holiday-tag');
        if (fest) el.title = fest.textContent;
        if (more) el.querySelector('.day-header').append(more);   // los que no caben, junto al número
        return el;
    };
    function rows() {
        const cell = document.querySelector('#calendar .calendar-day');
        const n = on() && cell ? Math.max(1, Math.min(9, Math.floor((cell.offsetHeight - 11 - 21 + 3) / 24))) : 3;
        if (n !== SPAN_MAX_ROWS) { SPAN_MAX_ROWS = n; if (isSearchMode) searchEvents(); else renderCalendar(); }
    }
    let timer = 0;
    const fit = () => { clearTimeout(timer); timer = setTimeout(rows, 120); };
    addEventListener('resize', fit);

    // Al arrastrar un evento a otro día, el panel del día abierto también se pone al día
    const move = window.moveEventByDays;
    window.moveEventByDays = function () { const r = move.apply(this, arguments); if (on() && dayOpen() && selectedDay) showDayEvents(selectedDay); return r; };

    // Doble clic en un día: evento nuevo ese día. Botón derecho en un evento: sus opciones
    // Con el primer clic el mes se encoge y bajo el ratón puede quedar otro día: vale el del primero
    let first = null;
    document.addEventListener('click', (e) => {
        if (!on() || !e.isTrusted) return;
        if (e.detail < 2) { const c = e.target.closest && e.target.closest('#calendar .calendar-day'); first = c && !e.target.closest('.event') ? c.dataset.date : null; return; }
        if (!e.target.closest || !e.target.closest('#calendar')) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.detail === 2 && first && !anyModalOpen()) window.showEventModal(first);
    }, true);
    $('calendar').addEventListener('contextmenu', (e) => {
        const x = e.target.closest('.event[data-event-id]'), c = e.target.closest('.calendar-day');
        if (!on() || !x || !c) return;
        e.preventDefault(); c.click();
        const b = day.querySelector('.event-item[data-event-id="' + x.dataset.eventId + '"] .m-dots-btn');
        if (b) b.click();
    });

    // Agenda: en el PC se abre en la última vista usada, y la primera vez en Semana
    const VIEW = 'mPcAgenda', seg = popup.querySelector('.m-ag-seg');
    let mine = false;
    seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && on() && !mine) try { localStorage.setItem(VIEW, b.dataset.v); } catch (x) { } });
    let shown = false;
    new MutationObserver(() => {
        const open = popup.classList.contains('open');
        if (open === shown) return;
        shown = open;
        if (!open || !on()) return;
        let v = '7';
        try { v = localStorage.getItem(VIEW) || '7'; } catch (e) { }
        const b = seg.querySelector('[data-v="' + v + '"]');
        mine = true; if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); mine = false;
    }).observe(popup, { attributes: true, attributeFilter: ['class'] });

    // Añadir (botón o tecla N) usa el día que se está viendo en el panel
    const form = window.showEventModal;
    window.showEventModal = function (date, ev) {
        return form.call(this, !date && !ev && on() && dayOpen() && !isSearchMode && typeof selectedDay === 'string' && selectedDay ? selectedDay : date, ev);
    };

    // Un día pulsado siempre se ve: si Eventos, Documentos o Ajustes tapan la columna, se cierran
    function closeSide() {
        const open = sidebarOpen || documentsSidebarOpen || window.mSettings.isOpen();
        if (sidebarOpen) closeSidebarFunc();
        if (documentsSidebarOpen) $('closeDocumentsSidebar').click();
        if (window.mSettings.isOpen()) window.mSettings.close();
        return open;
    }
    $('calendar').addEventListener('click', (e) => { if (on() && e.target.closest('.calendar-day')) closeSide(); });

    $('closeDayEventsModal').addEventListener('click', (e) => { if (on()) { e.preventDefault(); e.stopImmediatePropagation(); hideDay(); } }, true);
    document.addEventListener('keydown', (e) => {
        if (!on() || e.ctrlKey || e.altKey || e.metaKey || anyModalOpen() || shortcutsOpen() || docEditorIsOpen() || $('pdfViewerPanel').classList.contains('open') || [...document.querySelectorAll('.m-plus, .m-map, .doc-mini-overlay, .search-filter-pop.open')].some((x) => x.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) return;
        const go = (fn) => { e.preventDefault(); e.stopImmediatePropagation(); fn(); };
        if (e.key === 'Escape') {
            if (agendaPopupOpen) go(closeAgendaFunc);
            else if (sidebarOpen || documentsSidebarOpen) { if (!isTypingTarget(e)) go(closeSide); }
            else if (searchContainer.classList.contains('visible')) go(() => closeSearch.click());
            else if (dayOpen()) go(hideDay);
            return;
        }
        if (e.key.toLowerCase() === 'm' && !isTypingTarget(e)) go(() => { });   // el menú está siempre a la vista
        // ← → : en la Agenda y en Eventos, su propio cambio de fecha; en el calendario, el día de la columna
        if (!/^Arrow(Left|Right)$/.test(e.key) || e.shiftKey || isTypingTarget(e)) return;
        const next = e.key === 'ArrowRight';
        if (agendaPopupOpen) go(() => $(next ? 'agendaNext' : 'agendaPrev').click());
        else if (sidebarOpen) go(() => { if (evTab === 'month') $(next ? 'nextMonth' : 'prevMonth').click(); });
        else if (documentsSidebarOpen || window.mSettings.isOpen()) go(() => { });
        else if (!dayOpen() && !isSearchMode && !(document.activeElement && document.activeElement.closest('.calendar-day'))) go(() => $(next ? 'nextMonth' : 'prevMonth').click());   // con el día cerrado, el mes
    }, true);

    // La chuleta (tecla ?) cuenta lo que hacen las teclas en esta versión
    const cheat = window.openShortcuts;
    window.openShortcuts = function () {
        const r = cheat.apply(this, arguments);
        if (on()) document.querySelectorAll('body *').forEach((x) => {
            if (x.children.length) return;
            const t = x.textContent;
            if (t === 'Abrir / cerrar el menú lateral') x.parentElement.hidden = true, x.parentElement.style.display = 'none';
        });
        return r;
    };

    // AvPág y RePág cambian de mes
    document.addEventListener('keydown', (e) => {
        if (!on() || !/^Page(Up|Down)$/.test(e.key) || e.ctrlKey || e.altKey || e.metaKey || isTypingTarget(e) || anyModalOpen() || docEditorIsOpen() || agendaPopupOpen || documentsSidebarOpen || isSearchMode || $('pdfViewerPanel').classList.contains('open')) return;
        e.preventDefault(); $(e.key === 'PageUp' ? 'prevMonth' : 'nextMonth').click();
    });

    const mode = () => { dock(); cleanHover(); fit(); };
    matchMedia('(min-width: 1000px)').addEventListener('change', () => setTimeout(() => { mode(); renderCalendar(); if (agendaPopupOpen) renderAgenda(); }));
    mode(); renderCalendar(); rows();
})();
