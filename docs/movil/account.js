/* Calendario (versión móvil) — la cuenta: tarjeta de perfil arriba en Ajustes y pantalla «Tu cuenta».
   Solo es la parte que se ve; la sesión y la sincronización están en google.js (window.mGoogle). */
(function () {
    'use strict';
    const settings = document.getElementById('mSettings'), main = settings.querySelector('.m-set-scroll');
    const row = (id, title, sub, cls) => '<button type="button" class="m-set-row ' + (cls || '') + '" id="' + id + '">' +
        '<span class="m-set-tx"><b>' + title + '</b><small>' + sub + '</small></span><i class="fas fa-chevron-right m-set-go"></i></button>';

    // ---- Tarjeta de Ajustes ----
    const card = document.createElement('button');
    card.type = 'button'; card.id = 'mAccCard'; card.className = 'm-set-card';
    card.innerHTML = '<span class="m-acc-face"></span><span class="m-set-tx"><b></b><small></small></span><i class="fas fa-chevron-right m-set-go"></i>';
    main.insertBefore(card, main.querySelector('.m-set-card'));

    // ---- Pantalla ----
    const page = document.createElement('div');
    page.id = 'mAccount'; page.className = 'm-set-scroll'; page.inert = true; page.tabIndex = -1;
    page.innerHTML =
        '<div class="m-acc-top"><button type="button" class="m-acc-back" aria-label="Volver a Ajustes"><i class="fas fa-chevron-left"></i></button><h2 class="m-set-title">Tu cuenta</h2></div>' +
        '<div class="m-acc-view" id="mAccOut">' +
        '<section class="m-set-card m-acc-hero"><span class="m-acc-halo"></span><span class="m-acc-face"></span><h3>Tu calendario, en todas partes</h3>' +
        '<p>Entra con tu cuenta de Google y tendrás lo mismo en todos tus dispositivos.</p></section>' +
        '<section class="m-set-card m-acc-list"><div><i class="fas fa-sync-alt"></i><span>Lo que apuntas en un sitio aparece en los demás</span></div>' +
        '<div><i class="fas fa-shield-alt"></i><span>Si pierdes el dispositivo, tus eventos y documentos siguen a salvo</span></div>' +
        '<div><i class="fas fa-lock"></i><span>Se guarda en una carpeta privada de tu Google Drive. La app no ve tus otros archivos</span></div></section>' +
        '<button type="button" class="m-set-main" id="mAccLogin"><i class="fa-brands fa-google"></i>Continuar con Google</button></div>' +
        '<div class="m-acc-view" id="mAccIn">' +
        '<section class="m-set-card m-acc-hero"><span class="m-acc-halo"></span>' +
        '<button type="button" class="m-acc-photo" id="mAccPhoto" aria-label="Cambiar la foto"><span class="m-acc-face"></span><span class="m-acc-cam"><i class="fas fa-camera"></i></span></button>' +
        '<button type="button" class="m-acc-name" id="mAccName" aria-label="Cambiar el nombre"><b></b><i class="fas fa-pen"></i></button>' +
        '<input type="text" id="mAccNameIn" maxlength="60" autocomplete="off" enterkeyhint="done" aria-label="Tu nombre" hidden>' +
        '<p id="mAccMail"></p><button type="button" class="m-acc-reset" id="mAccReset">Usar la foto de Google</button></section>' +
        '<section class="m-set-card m-acc-stats"><div><b></b><small></small></div><div><b></b><small></small></div><div><b></b><small></small></div></section>' +
        '<section class="m-set-card m-set-pad"><h3>Sincronización</h3><p class="m-acc-state" id="mAccState"><span></span></p>' +
        '<button type="button" class="m-set-main" id="mAccSync"><i class="fas fa-sync-alt"></i>Sincronizar ahora</button></section>' +
        '<section class="m-set-card m-acc-devs"><h3>Tus dispositivos</h3><div id="mAccDevs"></div></section>' +
        '<section class="m-set-card">' + row('mAccSave', 'Guardar una copia', '') + row('mAccLoad', 'Restaurar una copia', 'Desde un archivo guardado antes') + '</section>' +
        '<section class="m-set-card">' + row('mAccExit', 'Cerrar sesión', 'Solo en este dispositivo') +
        row('mAccErase', 'Eliminar mis datos de Google', 'Borra lo guardado en tu Drive', 'm-acc-bad') + '</section>' +
        '<small class="m-acc-since" id="mAccSince"></small></div>' +
        '<a class="m-acc-legal" href="privacidad.html">Privacidad y condiciones</a>' +
        '<input type="file" accept="image/*" id="mAccFile" hidden>';
    settings.appendChild(page);
    const $ = (id) => document.getElementById(id);
    const G = () => window.mGoogle;
    const NONE = { on: false, name: '', photo: '', devices: [] };

    // ---- Foto, o la inicial si no hay ----
    function face(el, s) {
        const key = s.on ? s.photo || 'i' + s.name : '';
        if (el.dataset.key === key && el.firstChild) return;
        el.dataset.key = key;
        el.textContent = '';
        const letter = () => { el.textContent = (Array.from(s.name.trim())[0] || '?').toLocaleUpperCase('es'); };
        if (!s.on) { const i = document.createElement('i'); i.className = 'fas fa-user'; el.appendChild(i); return; }
        if (!s.photo) { letter(); return; }
        const img = new Image();
        img.alt = ''; img.draggable = false; img.referrerPolicy = 'no-referrer';
        img.onerror = letter;   // foto de internet y sin conexión
        img.src = s.photo;
        el.appendChild(img);
    }

    // ---- Textos ----
    const sameDay = (t, ago) => { const d = new Date(); d.setDate(d.getDate() - ago); return new Date(t).toDateString() === d.toDateString(); };
    const day = (t) => sameDay(t, 0) ? 'hoy' : sameDay(t, 1) ? 'ayer' : 'el ' + new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
    const hour = (t) => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    function stateText(s) {   // [texto, color del punto]
        if (s.busy) return ['Sincronizando…', 'busy'];
        if (s.problem) return [s.problem, 'warn'];
        if (s.expired) return [(s.dirty ? 'Hay cambios sin subir. ' : '') + ({ semana: 'Google cierra la sesión cada 7 días porque la app está en «Testing». ', retirado: 'Google ha retirado el permiso. ', servidor: 'La última vez el servidor no contestó y el permiso duró una hora. ' }[s.why] || '') + 'Toca «Sincronizar ahora» para entrar otra vez', 'warn'];
        if (s.dirty) return ['Subiendo tus últimos cambios…', 'busy'];
        const keep = s.week ? '. Google cerrará la sesión cada 7 días: la app está en «Testing»' : s.auto ? '. La sesión se renueva sola' : '';
        return [s.at ? 'Al día. Última vez, ' + day(s.at) + ' a las ' + hour(s.at) + keep : 'Todavía sin sincronizar', s.at && !s.week ? 'ok' : 'warn'];
    }
    const DEVICE_ICON = { iPhone: 'fa-mobile-alt', 'Móvil Android': 'fa-mobile-alt', iPad: 'fa-tablet-alt', 'Tableta Android': 'fa-tablet-alt' };

    function paint() {
        const s = G() ? G().state() : NONE;
        card.querySelector('b').textContent = s.on ? s.name : 'Inicia sesión';
        card.querySelector('small').textContent = !s.on ? 'Ten lo mismo en otro dispositivo' : s.problem || s.expired ? 'Toca para ponerte al día' : s.at ? 'Sincronizado ' + day(s.at) + ' a las ' + hour(s.at) : s.email;
        settings.querySelectorAll('.m-acc-face').forEach((f) => face(f, f.closest('#mAccOut') ? NONE : s));
        if (!page.classList.contains('open')) return;
        $('mAccOut').hidden = s.on; $('mAccIn').hidden = !s.on;
        if (!s.on) return;
        $('mAccName').firstChild.textContent = s.name;
        $('mAccMail').textContent = s.email;
        $('mAccReset').hidden = !s.ownPhoto;
        const month = formatDate(new Date()).slice(0, 7), n = [[events.length, 'evento', 'eventos'], [events.filter((e) => e.start.slice(0, 7) === month).length, 'este mes', 'este mes'], [files.length, 'documento', 'documentos']];
        page.querySelectorAll('.m-acc-stats div').forEach((d, i) => { d.firstChild.textContent = n[i][0].toLocaleString('es-ES'); d.lastChild.textContent = n[i][0] === 1 ? n[i][1] : n[i][2]; });
        const [text, tone] = stateText(s);
        $('mAccState').dataset.tone = tone;
        $('mAccState').firstChild.textContent = text;
        $('mAccSync').setAttribute('aria-busy', String(s.busy));
        const box = $('mAccDevs');
        box.textContent = '';
        s.devices.slice().sort((a, b) => (b.id === s.device) - (a.id === s.device) || b.at - a.at).forEach((d) => {
            const el = document.createElement('div'), i = document.createElement('i'), tx = document.createElement('span'), b = document.createElement('b'), sm = document.createElement('small'), me = d.id === s.device;
            i.className = 'fas ' + (DEVICE_ICON[d.name] || 'fa-laptop');
            tx.className = 'm-set-tx'; b.textContent = d.name;
            sm.textContent = me ? 'Este dispositivo' : 'Usado ' + day(d.at);
            tx.append(b, sm); el.append(i, tx);
            if (!me) {
                const x = document.createElement('button');
                x.type = 'button'; x.className = 'm-acc-drop'; x.textContent = 'Quitar';
                x.setAttribute('aria-label', 'Quitar ' + d.name + ', ' + sm.textContent.toLowerCase());
                x.addEventListener('click', () => showConfirmModal({
                    title: 'Quitar «' + d.name + '»', message: sm.textContent + '. Se quita de la lista y tus datos no cambian. Si todavía usas ese dispositivo, volverá a salir cuando abras la app en él.',
                    cancelText: 'Cancelar', deleteText: 'Quitar', onConfirm: () => G().dropDevice(d.id)
                }));
                el.appendChild(x);
            }
            box.appendChild(el);
        });
        box.parentNode.hidden = !s.devices.length;
        $('mAccSave').querySelector('small').textContent = window.mSettings.backupText();
        $('mAccSince').textContent = s.since ? 'Tu cuenta en Astra, desde el ' + new Date(s.since).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    }

    // ---- Nombre ----
    const input = $('mAccNameIn');
    let editing = false;
    $('mAccName').addEventListener('click', () => {
        editing = true;
        input.value = G().state().name;
        $('mAccName').hidden = true; input.hidden = false;
        input.focus(); input.select();
    });
    function endName(save) {
        if (!editing) return;
        editing = false;
        const v = input.value.replace(/\s+/g, ' ').trim();
        input.hidden = true; $('mAccName').hidden = false;
        if (save && v !== G().state().name) G().setName(v);   // vacío: vuelve el de Google
    }
    input.addEventListener('blur', () => endName(true));
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
        if (e.key === 'Escape') { e.stopPropagation(); endName(false); }
    });

    // ---- Foto: se recorta en cuadrado por el centro y se reduce ----
    $('mAccPhoto').addEventListener('click', () => $('mAccFile').click());
    $('mAccReset').addEventListener('click', () => G().setPhoto(null));
    $('mAccFile').addEventListener('change', () => {
        const f = $('mAccFile').files[0];
        $('mAccFile').value = '';
        if (!f) return;
        const url = URL.createObjectURL(f), img = new Image();
        img.onerror = () => { URL.revokeObjectURL(url); showToast('No se puede abrir esa imagen. Prueba con otra.'); };
        img.onload = () => {
            const SIDE = 320, k = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement('canvas'), x = c.getContext('2d');
            c.width = c.height = SIDE;
            x.fillStyle = '#fff'; x.fillRect(0, 0, SIDE, SIDE);
            x.drawImage(img, (img.naturalWidth - k) / 2, (img.naturalHeight - k) / 2, k, k, 0, 0, SIDE, SIDE);
            URL.revokeObjectURL(url);
            G().setPhoto(c.toDataURL('image/jpeg', 0.85));
        };
        img.src = url;
    });

    // ---- Botones ----
    $('mAccLogin').addEventListener('click', () => G().login());
    $('mAccSync').addEventListener('click', () => G().sync());
    $('mAccSave').addEventListener('click', () => $('mSetBackup').click());
    $('mAccLoad').addEventListener('click', () => $('mSetRestore').click());
    $('mAccExit').addEventListener('click', () => showConfirmModal({
        title: 'Cerrar sesión', message: 'Tus datos seguirán en tu Google Drive. ¿Quieres dejarlos también en este dispositivo?',
        cancelText: 'Cancelar', deleteText: 'Cerrar y dejarlos aquí', altText: 'Cerrar y quitarlos de aquí', variant: 'save',
        onConfirm: () => G().signOut(false), onAlt: () => G().signOut(true)
    }));
    $('mAccErase').addEventListener('click', () => showConfirmModal({
        title: '¿Eliminar tus datos de Google?', message: 'Se borra lo que la app guarda en tu Drive y se cierra la sesión. Lo de este dispositivo se queda. Si tienes la sesión abierta en otro, ciérrala allí antes: si no, volverá a subirlo.',
        cancelText: 'Cancelar', deleteText: 'Eliminar', onConfirm: () => G().eraseCloud()
    }));

    // ---- Abrir y cerrar ----
    let from = null;
    function show(on) {
        if (on) { page.scrollTop = 0; if (!window.mSettings.isOpen()) document.getElementById('menuSettings').click(); }
        else endName(true);
        page.classList.toggle('open', on); settings.classList.toggle('m-acc-open', on);
        page.inert = !on; main.inert = on;
        paint();
        if (on) { from = document.activeElement; page.focus({ preventScroll: true }); } else if (from === card) card.focus({ preventScroll: true });
    }
    card.addEventListener('click', () => show(true));
    page.querySelector('.m-acc-back').addEventListener('click', () => show(false));
    window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || editing || !page.classList.contains('open') || !window.mSettings.isOpen()) return;
        if ([...document.querySelectorAll('.modal')].some((m) => m.id !== 'dayEventsModal' && getComputedStyle(m).display !== 'none')) return;
        e.stopImmediatePropagation(); show(false);
    }, true);
    // Al entrar otra vez en Ajustes se empieza por Ajustes
    const open = window.mSettings.open;
    window.mSettings.open = () => { if (page.classList.contains('open')) show(false); open(); };

    window.mAccount = { open: () => show(true), paint };
    paint();
})();
