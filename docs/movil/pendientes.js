/* Calendario (versión móvil) — «Sin fecha»: lo que se apunta deprisa y se organiza después.
   Es la tercera pestaña de Eventos. Cada apunte es { id, text, done, createdAt, updatedAt } y se guarda junto a los eventos (data.notes):
   por eso va también en la copia .json, en Google Drive y en «Deshacer». */
(function () {
    'use strict';
    const MAX = 2000, LONG = 300, TITLE = 120;   // TITLE: lo que admite el nombre de un evento
    const $ = (id) => document.getElementById(id);
    let list = [], converting = null, editing = null;

    // ===== Datos =====
    // Lo que llega de fuera (disco, copia, Google, GitHub) puede venir mal: se queda solo lo que sirve
    function clean(raw) {
        const used = new Set(), out = [];
        (Array.isArray(raw) ? raw : []).slice(0, MAX).forEach((n) => {
            const id = n && cleanId(n.id), text = n && cleanStr(n.text, LONG).replace(/\s+/g, ' ').trim();
            if (!id || !text || used.has(id)) return;
            used.add(id);
            const at = cleanTs(n.createdAt) || Date.now();
            out.push({ id, text, done: n.done === true, createdAt: at, updatedAt: cleanTs(n.updatedAt) || at });
        });
        return out;
    }
    list = clean((window.store.loadSync() || {}).notes);

    const basePayload = window.getFilePayload;
    window.getFilePayload = function () { return Object.assign(basePayload.apply(this, arguments), { notes: list }); };

    // ----- Deshacer: los pasos de la app (texto JSON) llevan al final los apuntes. Un paso sin ellos no los toca -----
    const MARK = ',"notes":[';   // dentro de un texto las comillas van con barra, así que no se confunde con nada
    const attach = (snap, notes) => snap.slice(0, -1) + ',"notes":' + notes + '}';
    const full = () => attach(snapState(), JSON.stringify(list));
    let known = JSON.stringify(list), incoming = null;
    window.trackUndo = function () {
        // Una copia importada o lo que baja de GitHub entra entero: la app cambia los eventos y aquí, a la vez, los apuntes
        if (incoming && events === incoming.events) { list = incoming.notes; incoming = null; paint(); }
        if (!lastSnap.includes(MARK)) lastSnap = attach(lastSnap, known);
        const cur = full();
        known = JSON.stringify(list);
        if (cur === lastSnap) return;
        undoStack.push(lastSnap);
        if (undoStack.length > UNDO_MAX) undoStack.shift();
        redoStack.length = 0;
        lastSnap = cur;
    };
    const baseSnap = window.applySnapshot;
    window.applySnapshot = function (str) {
        const at = str.lastIndexOf(MARK);
        if (at >= 0) { list = clean(JSON.parse(str.slice(at + MARK.length - 1, -1))); known = JSON.stringify(list); }
        const r = baseSnap.apply(this, arguments);
        paint();
        return r;
    };

    // ----- Copias y GitHub: si el archivo no trae apuntes (es de antes, o del PC), se conservan los de aquí -----
    const baseParse = window.parseBackupText;
    window.parseBackupText = function (text) {
        const res = baseParse.apply(this, arguments);
        incoming = null;
        if (!res.ok) return res;
        let raw = null;
        try { raw = JSON.parse(String(text).replace(/^\uFEFF/, '')).notes; } catch (e) { }
        if (!Array.isArray(raw)) return res;
        const notes = clean(raw), blank = !(events.length || files.length || folders.length || templates.length);
        res.data.notes = notes;
        // Sin nada más en el dispositivo, la app importa sin preguntar si fusiona: los apuntes de aquí no se pierden
        incoming = { events: res.data.events, notes: blank ? mergeById(list, notes).list : notes };
        return res;
    };
    // Lo llama mobile.js al preparar la fusión: así también cuentan en «Fusionar añade N elementos»
    function planNotes(plan, data) {
        if (!data.notes) return;
        plan.notes = mergeById(list, data.notes);
        const replace = incoming, merged = plan.events.list;
        incoming = { get events() { return events === merged ? merged : replace && replace.events; }, get notes() { return events === merged ? plan.notes.list : replace.notes; } };
    }

    function save() { safeSave('calendarNotes', list); paint(); }
    const find = (id) => list.find((n) => n.id === id);
    const change = (id, v) => { list = list.map((n) => (n.id === id ? Object.assign({}, n, v, { updatedAt: Date.now() }) : n)); };
    function add(text) {
        text = cleanStr(text, LONG).replace(/\s+/g, ' ').trim();
        if (!text) return null;
        if (list.length >= MAX) { showToast('Hay demasiados apuntes. Borra alguno para añadir más.'); return null; }
        const now = Date.now(), n = { id: Math.max(now, ...list.map((x) => x.id + 1)), text: text.charAt(0).toUpperCase() + text.slice(1), done: false, createdAt: now, updatedAt: now };
        list = list.concat(n);
        save();
        return n;
    }
    function toggle(id) {
        const n = find(id);
        if (!n) return;
        change(id, { done: !n.done });
        save();
        showToast(n.done ? 'Marcado como pendiente' : 'Hecho', 'ok', { label: 'Deshacer', fn: undo });
    }
    function remove(id) {
        if (!find(id)) return;
        list = list.filter((n) => n.id !== id);
        save();
        showToast('Apunte eliminado', 'ok', { label: 'Deshacer', fn: undo });
    }
    function clearDone() {
        const n = list.filter((x) => x.done).length;
        list = list.filter((x) => !x.done);
        save();
        showToast(n === 1 ? 'Apunte eliminado' : n + ' apuntes eliminados', 'ok', { label: 'Deshacer', fn: undo });
    }

    // ===== Pantalla =====
    const seg = document.querySelector('#upcomingSidebar .ev-tabs'), tab = document.createElement('div'), panel = document.createElement('div');
    tab.className = 'ev-tab'; tab.id = 'evTabNotes'; tab.tabIndex = 0; tab.setAttribute('role', 'button'); tab.setAttribute('aria-pressed', 'false'); tab.textContent = 'Sin fecha';
    $('evTabUpcoming').textContent = 'Próximos';   // con tres pestañas, «Próximos eventos» no cabe
    seg.appendChild(tab); seg.classList.add('m-ev-3');
    panel.id = 'mNotes'; panel.style.display = 'none';
    panel.innerHTML = '<form id="mNoteForm" autocomplete="off"><input type="text" id="mNoteInput" maxlength="' + TITLE + '" enterkeyhint="done" placeholder="Apunta algo sin fecha…" aria-label="Apuntar algo sin fecha">' +
        '<button type="submit" aria-label="Apuntar" disabled><i class="fas fa-plus"></i></button></form><div id="mNotesList"></div>';
    $('eventsPanel').after(panel);
    const form = $('mNoteForm'), input = $('mNoteInput'), plus = form.querySelector('button'), box = $('mNotesList');

    const baseTab = window.setEvTab;
    window.setEvTab = function (t) {
        const r = baseTab.apply(this, arguments);
        tab.classList.toggle('active', t === 'notes');
        panel.style.display = t === 'notes' ? '' : 'none';
        if (t === 'notes') { paint(); box.scrollTop = 0; } else endEdit();
        return r;
    };
    tab.addEventListener('click', () => setEvTab('notes'));
    tab.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEvTab('notes'); } });
    const showing = () => evTab === 'notes' && sidebarOpen;

    const button = (cls, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; };
    function row(n) {
        const el = document.createElement('div'), tx = document.createElement('div'), t = document.createElement('div');
        el.className = 'm-note m-swipe' + (n.done ? ' m-done' : '');
        el.dataset.key = 'n|' + n.id;
        el.__mNote = n;
        const ok = button('m-note-ok', n.done ? 'Volver a dejar pendiente' : 'Marcar como hecho', () => toggle(n.id));
        ok.appendChild(document.createElement('span'));
        tx.className = 'm-note-tx';
        t.className = 'm-note-t'; t.textContent = n.text;
        tx.appendChild(t);
        if (!n.done) {
            t.tabIndex = 0; t.setAttribute('role', 'button'); t.title = 'Cambiar el texto';
            t.addEventListener('click', () => startEdit(el, n));
            t.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); startEdit(el, n); } });
            const go = button('m-note-go', '', () => setDate(n.id));
            go.innerHTML = '<i class="fas fa-calendar-plus"></i><span>Poner fecha</span>';
            tx.appendChild(go);
        }
        el.append(ok, tx);
        window.mHaptic.onTap(ok);
        return el;
    }
    function paint() {
        if (!showing() || editing) return;   // al acabar de escribir se vuelve a pintar
        const top = box.scrollTop, todo = list.filter((n) => !n.done).sort((a, b) => b.id - a.id), done = list.filter((n) => n.done).sort((a, b) => b.updatedAt - a.updatedAt);
        box.textContent = '';
        if (!list.length) {
            box.appendChild(window.mEmpty('fas fa-inbox', 'Nada apuntado', 'Apunta aquí lo que todavía no tiene día. Cuando lo sepas, toca «Poner fecha».'));
            return;
        }
        todo.forEach((n) => box.appendChild(row(n)));
        if (done.length) {
            const h = document.createElement('h3'), c = document.createElement('span');
            c.textContent = done.length;
            h.append('Hechos', c, button('m-note-clear', 'Borrar los hechos', clearDone));
            h.lastChild.textContent = 'Borrar';
            box.appendChild(h);
            done.forEach((n) => box.appendChild(row(n)));
        }
        box.scrollTop = top;
    }

    // ----- Apuntar: el teclado se queda abierto para poder añadir varios seguidos -----
    const ready = () => { plus.disabled = !input.value.trim(); };
    input.addEventListener('input', ready);
    plus.addEventListener('mousedown', (e) => e.preventDefault());
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!input.value.trim()) { input.blur(); return; }
        if (!add(input.value)) return;
        input.value = ''; ready();
        box.scrollTop = 0;
        window.mHaptic.tick();
    });

    // ----- Tocar el texto lo cambia ahí mismo; mientras tanto, «Poner fecha» deja su sitio a «Eliminar» -----
    function startEdit(el, n) {
        if (editing) endEdit();
        const area = document.createElement('textarea'), t = el.querySelector('.m-note-t'), go = el.querySelector('.m-note-go');
        area.className = 'm-note-edit'; area.rows = 1; area.maxLength = LONG; area.value = n.text; area.setAttribute('aria-label', 'Texto del apunte'); area.enterKeyHint = 'done';
        const del = button('m-note-go m-note-del', '', () => { editing = null; remove(n.id); });
        del.innerHTML = '<i class="fas fa-trash"></i><span>Eliminar</span>';
        del.addEventListener('mousedown', (e) => e.preventDefault());   // que el campo no se cierre antes de contar el toque
        const grow = () => { area.style.height = 'auto'; area.style.height = area.scrollHeight + 'px'; };
        t.replaceWith(area); go.replaceWith(del);
        el.classList.add('m-editing'); el.classList.remove('m-swipe');
        editing = { id: n.id, area };
        grow(); area.focus(); area.setSelectionRange(area.value.length, area.value.length);
        area.addEventListener('input', grow);
        area.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); endEdit(); } else if (e.key === 'Escape') { e.stopPropagation(); area.value = n.text; endEdit(); } });
        area.addEventListener('blur', () => setTimeout(() => { if (editing && editing.area === area && document.activeElement !== area) endEdit(); }, 120));
    }
    function endEdit() {
        if (!editing) return;
        const { id, area } = editing, n = find(id), text = area.value.replace(/\s+/g, ' ').trim();
        editing = null;
        if (n && text && text !== n.text) { change(id, { text }); save(); } else paint();
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) endEdit(); });

    // ===== De apunte a evento: el formulario de siempre con el nombre puesto. El apunte se quita solo si el evento se guarda =====
    const eventForm = $('eventForm'), quick = $('mQuickText');
    const baseForm = window.showEventModal;
    window.showEventModal = function () { converting = null; return baseForm.apply(this, arguments); };
    function setDate(id) {
        const n = find(id);
        if (!n) return;
        showEventModal();
        converting = { id, before: new Set(events.map((e) => e.id)) };
        // Va como frase: si dice «el jueves a las 17:00» se entiende, y si no, el formulario pregunta el día
        quick.value = n.text;
        quick.dispatchEvent(new Event('input', { bubbles: true }));
        const title = $('eventTitle');
        if (!title.value.trim()) { title.value = n.text.slice(0, TITLE); title.dispatchEvent(new Event('input', { bubbles: true })); }
        if (n.text.length > TITLE) $('eventDescription').value = n.text;
    }
    eventForm.addEventListener('submit', () => {
        const c = converting;
        if (!c || !events.some((e) => !c.before.has(e.id))) return;   // falta algún dato, o se ha preguntado antes de guardar
        converting = null;
        list = list.filter((n) => n.id !== c.id);
        lastSnap = full(); known = JSON.stringify(list);   // mismo paso que el evento: un solo «Deshacer» devuelve el apunte
        save();
        if (sidebarOpen) showToast('Ya está en tus eventos', 'ok', { label: 'Deshacer', fn: undo });
    });

    // ===== Desde «Nuevo evento»: lo que aún no tiene día se guarda aquí (lo ofrece mobile.js junto a «Hoy» y «Mañana») =====
    function open() {
        if (!sidebarOpen) $('menuUpcoming').click();
        setEvTab('notes');
    }
    function fromForm(text) {
        if (!add(text)) return;
        $('eventModal').style.display = 'none';
        showToast('Apuntado en «Sin fecha»', 'ok', { label: 'Ver', fn: open });
    }

    window.mNotes = {
        get list() { return list; }, set list(v) { list = v; known = JSON.stringify(list); },   // google.js, al unir lo de otro dispositivo
        clean, snap: full, paint, plan: planNotes, toggle, remove, fromForm, isConverting: () => !!converting
    };
})();
