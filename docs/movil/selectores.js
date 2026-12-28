/* Calendario (versión móvil) — selectores de fecha y hora de toda la app: una hoja que sube desde abajo.
   Sustituye al dibujo de la ventanita de app.js (.dt-popup) y conserva su forma de abrirse, cerrarse y pasar el valor al campo.
   Los estilos están en selectores.css. «Tu cumpleaños» (mobile.js) usa la misma hoja con mDtSheet. */
(function () {
    'use strict';
    const p2 = (n) => String(n).padStart(2, '0'), $ = (id) => document.getElementById(id);
    const calm = matchMedia('(prefers-reduced-motion: reduce)'), ROW = 48, STEP = 5;
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
    const btn = (cls, text, fn) => { const b = mk('button', cls, text); b.addEventListener('click', fn); return b; };
    const icon = (b, name, label) => { b.innerHTML = '<i class="fas ' + name + '" aria-hidden="true"></i>'; b.setAttribute('aria-label', label); return b; };
    const dateOf = (str) => new Date(str + 'T00:00:00');
    const plus = (str, days, months) => {
        const d = dateOf(str);
        if (months) { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
        d.setDate(d.getDate() + (days || 0));
        return formatDate(d);
    };

    // ---------- La hoja: velo, asa para arrastrar y cierre ----------
    // El velo se queda hasta que la hoja termina de bajar: así el toque que la cierra no pulsa lo que hay detrás
    const veil = mk('div', 'm-dt-veil');
    document.body.append(veil);
    window.mDtSheet = {
        show(pop) { pop.classList.add('m-dt'); pop.style.transform = ''; pop.offsetWidth; veil.classList.add('on'); pop.classList.add('visible'); },
        hide(pop) { veil.classList.remove('on'); pop.style.transform = ''; pop.classList.remove('visible'); },
        // Asa: se arrastra hacia abajo para cerrar
        grip(pop, close, also) {
            const g = mk('div', 'm-dt-grip');
            [g, also].forEach((area) => {
                if (!area) return;
                let y0 = null, dy = 0, t0 = 0;
                area.addEventListener('touchstart', (e) => { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; dy = 0; t0 = Date.now(); }, { passive: true });
                area.addEventListener('touchmove', (e) => {
                    if (y0 === null) return;
                    e.preventDefault();
                    dy = Math.max(0, e.touches[0].clientY - y0);
                    pop.classList.add('m-drag'); pop.style.transform = 'translateY(' + dy + 'px)';
                }, { passive: false });
                const end = () => {
                    if (y0 === null) return;
                    y0 = null; pop.classList.remove('m-drag');
                    if (dy > 90 || (dy > 24 && dy / (Date.now() - t0) > .5)) close(); else pop.style.transform = '';
                };
                area.addEventListener('touchend', end); area.addEventListener('touchcancel', end);
            });
            return g;
        }
    };

    dtPop.classList.add('m-dt');
    dtPop.setAttribute('role', 'dialog'); dtPop.setAttribute('aria-modal', 'true');

    window.dtPlace = () => { };   // la hoja no sigue al campo
    window.dtClose = () => {
        if (!dtState) return;
        dtState.wrapper.classList.remove('dt-active');
        window.mDtSheet.hide(dtPop);
        dtState = null;
    };
    addEventListener('resize', () => { if (!dtState) veil.classList.remove('on'); });   // al girar el móvil, app.js cierra por su cuenta
    const send = (value) => { const { input } = dtState; input.value = value; dtEmit(input); window.dtClose(); };

    const NAMES = { eventStart: 'Fecha', eventEnd: 'Fecha de fin', eventRepeatUntil: 'Repetir hasta', eventStartTime: 'Hora de inicio', eventEndTime: 'Hora de fin', eventReminderTime: 'Hora del aviso' };
    const nameOf = (input) => NAMES[input.id] || input.getAttribute('aria-label') || (input.type === 'time' ? 'Hora' : 'Fecha');
    // Vaciar solo tiene sentido donde el campo es opcional
    const canClear = (input) => !input.required && !!input.value && !input.closest('.m-plus, #mSettings');
    // Primer día que se puede elegir
    const minOf = (input) => (input.id === 'eventEnd' || input.id === 'eventRepeatUntil') ? $('eventStart').value : input.min;

    window.openDateTimePicker = function (input) {
        const wrapper = input.closest('.date-input-wrapper, .time-input-wrapper');
        if (!wrapper) return;
        if (dtState && dtState.input === input) { window.dtClose(); return; }
        window.dtClose();
        colorPickerInstances.forEach((i) => i.close());
        const kind = input.type === 'time' ? 'time' : 'date';
        const base = dateOf(kind === 'date' && (input.value || minOf(input)) || formatDate(new Date()));
        dtState = { input, wrapper, kind, view: 'days', y: base.getFullYear(), m: base.getMonth() };
        wrapper.classList.add('dt-active');
        dtPop.setAttribute('aria-label', nameOf(input));
        if (kind === 'date') drawDate(); else drawTime();
        window.mDtSheet.show(dtPop);
        if (dtState.ready) dtState.ready();
        reveal(wrapper);
    };

    // Que el campo que se está cambiando se vea por encima de la hoja
    function reveal(wrapper) {
        const over = wrapper.getBoundingClientRect().bottom + 16 - (innerHeight - dtPop.offsetHeight);
        if (over <= 0) return;
        for (let p = wrapper.parentElement; p && p !== document.body; p = p.parentElement) {
            if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) { p.scrollBy({ top: over, behavior: calm.matches ? 'auto' : 'smooth' }); return; }
        }
    }

    // ---------- Fecha ----------
    function shortcuts(input) {
        const today = formatDate(new Date()), start = $('eventStart').value;
        if (input.id === 'eventEnd' && start) return [['Al día siguiente', plus(start, 1)], ['En 2 días', plus(start, 2)], ['En 1 semana', plus(start, 7)]];
        if (input.id === 'eventRepeatUntil' && start) return [['1 mes', plus(start, 0, 1)], ['3 meses', plus(start, 0, 3)], ['1 año', plus(start, 0, 12)]];
        return [['Hoy', today], ['Mañana', plus(today, 1)], ['El lunes', plus(today, (8 - new Date().getDay()) % 7 || 7)]];
    }
    function drawDate() {
        const s = dtState, { input } = s, sel = input.value, today = formatDate(new Date()), min = minOf(input), max = input.max, months = s.view === 'months';
        const off = (a, b) => !!((min && b < min) || (max && a > max));   // de a hasta b no hay ningún día que valga
        const head = mk('div', 'm-dt-head');
        const step = (n) => {
            if (months) s.y += n; else { const d = new Date(s.y, s.m + n, 1); s.y = d.getFullYear(); s.m = d.getMonth(); }
            drawDate();
            dtPop.querySelector(n < 0 ? '.m-dt-nav' : '.m-dt-nav:last-child').focus({ preventScroll: true });
        };
        const title = btn('m-dt-title', months ? String(s.y) : DT_MONTHS[s.m] + ' ' + s.y, () => { s.view = months ? 'days' : 'months'; drawDate(); });
        title.append(mk('i', 'fas fa-chevron-down')); title.setAttribute('aria-expanded', String(months));
        title.setAttribute('aria-label', title.textContent + (months ? ', volver a los días' : ', elegir mes'));
        head.append(icon(btn('m-dt-nav', '', () => step(-1)), 'fa-chevron-left', months ? 'Año anterior' : 'Mes anterior'), title,
            icon(btn('m-dt-nav', '', () => step(1)), 'fa-chevron-right', months ? 'Año siguiente' : 'Mes siguiente'));

        const chips = mk('div', 'm-dt-chips');
        shortcuts(input).forEach(([t, d]) => { const b = btn('', t, () => send(d)); b.disabled = off(d, d); if (d === sel) b.classList.add('on'); chips.append(b); });

        const body = mk('div', 'm-dt-body');
        if (months) {
            const grid = mk('div', 'm-dt-months');
            DT_MONTHS.forEach((name, i) => {
                const key = s.y + '-' + p2(i + 1), b = btn('', name.slice(0, 3), () => { s.m = i; s.view = 'days'; drawDate(); });
                b.setAttribute('aria-label', name);
                if (sel.startsWith(key)) b.classList.add('on');
                if (today.startsWith(key)) b.classList.add('today');
                b.disabled = off(key + '-01', key + '-31');
                grid.append(b);
            });
            body.append(grid);
        } else {
            const grid = mk('div', 'm-dt-days'), lead = (new Date(s.y, s.m, 1).getDay() + 6) % 7;
            DT_WEEKDAYS.forEach((d) => grid.append(mk('em', '', d)));
            for (let i = 0; i < 42; i++) {   // siempre seis semanas: las flechas no se mueven al cambiar de mes
                const d = new Date(s.y, s.m, 1 - lead + i), str = formatDate(d), b = btn('', String(d.getDate()), () => send(str));
                b.setAttribute('aria-label', d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
                if (d.getMonth() !== s.m) b.classList.add('out');
                if (str === today) { b.classList.add('today'); b.setAttribute('aria-current', 'date'); }
                if (str === sel) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
                b.disabled = off(str, str);
                grid.append(b);
            }
            body.append(grid);
        }
        const parts = [window.mDtSheet.grip(dtPop, window.dtClose, head), head, chips, body];
        if (canClear(input)) { const foot = mk('div', 'm-dt-foot'); foot.append(btn('', 'Quitar fecha', () => send(''))); parts.push(foot); }
        dtPop.replaceChildren(...parts);
    }

    // ---------- Hora ----------
    // Rueda: desplazamiento del propio navegador con parada en cada fila
    function wheel(label, onPick) {
        const box = mk('div', 'm-dt-wheel');
        box.tabIndex = 0; box.setAttribute('role', 'spinbutton'); box.setAttribute('aria-label', label);
        let values = [], at = -1, goal = null, timer = 0;
        const mark = (i) => {
            if (i === at || !box.children[i]) return false;
            if (box.children[at]) box.children[at].classList.remove('on');
            at = i; box.children[i].classList.add('on');
            box.setAttribute('aria-valuenow', values[i]); box.setAttribute('aria-valuetext', p2(values[i]));
            return true;
        };
        const read = () => { if (mark(Math.max(0, Math.min(values.length - 1, Math.round(box.scrollTop / ROW))))) onPick(values[at]); };
        const free = () => { goal = null; clearTimeout(timer); };
        box.addEventListener('scroll', () => {
            if (goal === null) { read(); return; }
            if (Math.abs(box.scrollTop - goal) < 1) free();
        }, { passive: true });
        ['touchstart', 'pointerdown', 'wheel'].forEach((t) => box.addEventListener(t, free, { passive: true }));
        const go = (v, smooth) => {
            const i = values.indexOf(v);
            if (i < 0) return;
            mark(i); free();
            goal = i * ROW;
            box.scrollTo({ top: goal, behavior: smooth && !calm.matches ? 'smooth' : 'auto' });
            // Si algo corta el movimiento, se coloca igualmente en su sitio
            timer = setTimeout(() => { if (goal !== null) { const g = goal; goal = null; box.scrollTo({ top: g, behavior: 'auto' }); } }, 700);
        };
        const pick = (i) => { if (i >= 0 && i < values.length) { go(values[i], true); onPick(values[i]); } };
        box.addEventListener('click', (e) => { const it = e.target.closest('span'); if (it) pick([...box.children].indexOf(it)); });
        box.addEventListener('keydown', (e) => { const n = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key]; if (n) { e.preventDefault(); e.stopPropagation(); pick(Math.max(0, Math.min(values.length - 1, at + n))); } });
        return {
            box, go,
            fill(list) { if (list.join() === values.join()) return; values = list; at = -1; box.replaceChildren(...list.map((v) => mk('span', '', p2(v)))); },
            off(test) { [...box.children].forEach((c, i) => c.classList.toggle('off', test(values[i]))); }
        };
    }
    // Hora de salida si el campo está vacío: una hora después del inicio, la próxima en punto si es hoy, o las 9
    function firstTime(input, start, sameDay) {
        if (input.id === 'eventEndTime' && start !== null) return sameDay ? Math.min(start + 60, 1439) : (start + 60) % 1440;
        const now = new Date();
        return $('eventStart').value === formatDate(now) ? Math.min(now.getHours() + 1, 23) * 60 : 540;
    }
    function drawTime() {
        const s = dtState, { input } = s, mins = (v) => { const m = /^(\d{2}):(\d{2})/.exec(v || ''); return m ? m[1] * 60 + +m[2] : null; };
        const isEnd = input.id === 'eventEndTime', start = isEnd ? mins($('eventStartTime').value) : null;
        const sameDay = !($('eventEnd').value && $('eventEnd').value > $('eventStart').value);
        const from = isEnd && start !== null && sameDay ? start : -1;   // la hora tiene que ser posterior a esta
        let now = mins(input.value), typed = null;                      // typed: cifras escritas en el teclado de números
        if (now === null) now = firstTime(input, start, sameDay);
        const text = (t) => p2(Math.floor(t / 60)) + ':' + p2(t % 60);

        const head = mk('div', 'm-dt-head m-dt-thead'), big = btn('m-dt-big', '', () => { typed = typed === null ? '' : null; mode(); paint(); });
        head.append(mk('b', '', nameOf(input)), big);
        const hours = wheel('Hora', (h) => { now = h * 60 + now % 60; paint(); }), minutes = wheel('Minutos', (m) => { now = now - now % 60 + m; paint(); });
        hours.fill(Array.from({ length: 24 }, (_, i) => i));
        const wheels = mk('div', 'm-dt-wheels'); wheels.append(hours.box, mk('b', '', ':'), minutes.box);
        // Teclado propio: el del móvil taparía la hoja
        const pad = mk('div', 'm-dt-pad');
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'x'].forEach((k) => {
            if (!k) { pad.append(mk('span')); return; }
            const b = btn('', k, () => press(k));
            pad.append(k === 'x' ? icon(b, 'fa-arrow-left', 'Borrar la última cifra') : b);
        });
        const body = mk('div', 'm-dt-body m-dt-tbody'); body.append(wheels, pad);
        function press(k) {
            if (k === 'x') typed = typed.slice(0, -1);
            else {
                let t = typed + k;
                if (t.length === 1 && k > '2') t = '0' + k;
                if (t.length > 4 || +t.slice(0, 2) > 23 || (t.length > 2 && t[2] > '5')) return;   // esa cifra no da una hora que exista
                typed = t;
                if (t.length === 4) { now = t.slice(0, 2) * 60 + +t.slice(2); typed = null; mode(); place(false); }
            }
            paint();
        }
        function mode() {
            const k = typed !== null;
            wheels.hidden = k; pad.hidden = !k;
            big.setAttribute('aria-pressed', String(k));
        }
        // Minutos de 5 en 5; si la hora puesta tiene otro minuto, se añade para no perderlo
        const place = (smooth) => {
            const m = now % 60, list = Array.from({ length: 60 / STEP }, (_, i) => i * STEP);
            if (m % STEP) { list.push(m); list.sort((a, b) => a - b); }
            minutes.fill(list);
            hours.go(Math.floor(now / 60), smooth); minutes.go(m, smooth);
        };

        const note = mk('p', 'm-dt-note'), chips = mk('div', 'm-dt-chips'), spans = [];
        note.setAttribute('aria-live', 'polite');
        if (from >= 0) [['30 min', 30], ['1 h', 60], ['1 h 30', 90], ['2 h', 120]].forEach(([t, n]) => {
            const b = btn('', t, () => { now = start + n; typed = null; mode(); place(true); paint(); });
            b.disabled = start + n > 1439; spans.push([b, n]); chips.append(b);
        });
        const ok = btn('m-dt-main', 'Listo', () => s.confirm()), foot = mk('div', 'm-dt-foot');
        foot.append(btn('', 'Ahora', () => { const d = new Date(); now = d.getHours() * 60 + d.getMinutes(); typed = null; mode(); place(true); paint(); }));
        if (canClear(input)) foot.append(btn('', 'Quitar', () => send('')));
        foot.append(ok);
        s.confirm = () => { if (!ok.disabled) send(text(now)); };

        function paint() {
            const bad = now <= from;
            if (typed === null) big.textContent = text(now);
            else { const t = (typed + '____').slice(0, 4).replace(/_/g, '–'); big.textContent = t.slice(0, 2) + ':' + t.slice(2); }
            big.setAttribute('aria-label', (typed === null ? text(now) + ', escribir la hora' : 'Volver a las ruedas'));
            ok.disabled = bad || typed !== null;
            if (from >= 0) {
                note.textContent = bad && typed === null ? 'Tiene que ser después de las ' + text(start) : 'Duración, desde las ' + text(start);
                note.classList.toggle('bad', bad && typed === null);
                spans.forEach(([b, n]) => b.classList.toggle('on', typed === null && now === start + n));
                hours.off((h) => h * 60 + 59 <= from); minutes.off((m) => now - now % 60 + m <= from);
            }
        }
        dtPop.replaceChildren(...[window.mDtSheet.grip(dtPop, window.dtClose, head), head, body, from >= 0 && note, from >= 0 && chips, foot].filter(Boolean));
        mode();
        s.ready = () => { place(false); paint(); };   // con la hoja ya medida: antes la rueda no se puede desplazar
    }

    // Con teclado: Intro en un botón de la hoja lo pulsa (app.js lo toma como «Listo» o cerrar)
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && dtState && e.target.closest && e.target.closest('.m-dt button')) { e.stopPropagation(); }
    }, true);
})();
