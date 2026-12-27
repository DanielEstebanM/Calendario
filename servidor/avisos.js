/* Servidor de avisos de Calendario, para Cloudflare Workers (plan gratuito).
   Se pega entero en el editor del Worker. Necesita dos cosas, y al abrir su dirección dice si falta alguna:
   - una base de datos D1 enlazada con el nombre DB;
   - un activador cron cada minuto:  * * * * *
   Solo guarda, por dispositivo, la dirección para avisarle y las horas. Ni títulos ni eventos: esos los pone el propio móvil. */
const ORIGENES = ['https://danielestebanm.github.io'];
const WEB = 'https://danielestebanm.github.io/Calendario/';
const SERVICIOS = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
const MAX_HORAS = 400, MAX_DISPOSITIVOS = 500, POR_MINUTO = 15;   // el plan gratuito permite 50 operaciones por pasada

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const texto = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));

let listo = null;
function preparar(db) {
    if (!listo) {
        listo = db.batch([
            db.prepare('CREATE TABLE IF NOT EXISTS datos (k TEXT PRIMARY KEY, v TEXT)'),
            db.prepare('CREATE TABLE IF NOT EXISTS dispositivos (url TEXT PRIMARY KEY, siguiente INTEGER, horas TEXT, caducado INTEGER DEFAULT 0)'),
            db.prepare('CREATE INDEX IF NOT EXISTS por_hora ON dispositivos (siguiente)')
        ]).catch((e) => { listo = null; throw e; });
    }
    return listo;
}
const leer = async (db, k) => { const r = await db.prepare('SELECT v FROM datos WHERE k = ?').bind(k).first(); return r ? JSON.parse(r.v) : null; };
const poner = (db, k, v) => db.prepare('INSERT INTO datos (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v').bind(k, JSON.stringify(v));

// Las claves que identifican a este servidor se crean solas la primera vez
async function claves(db) {
    const hay = await leer(db, 'claves');
    if (hay) return hay;
    const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const nuevas = { publica: b64u(await crypto.subtle.exportKey('raw', par.publicKey)), privada: await crypto.subtle.exportKey('jwk', par.privateKey) };
    await db.prepare('INSERT OR IGNORE INTO datos (k, v) VALUES (?, ?)').bind('claves', JSON.stringify(nuevas)).run();
    return leer(db, 'claves');   // si otra petición se adelantó, valen las suyas
}

// Apple pide no renovar la firma más de una vez por hora: se guarda y se reutiliza
async function firmas(db, destinos) {
    const k = await claves(db), ahora = Math.floor(Date.now() / 1000), todas = (await leer(db, 'firmas')) || {};
    let cambio = false;
    for (const aud of destinos) {
        if (todas[aud] && todas[aud].exp - ahora > 3600) continue;
        const exp = ahora + 12 * 3600, cuerpo = texto({ typ: 'JWT', alg: 'ES256' }) + '.' + texto({ aud, exp, sub: WEB });
        const llave = await crypto.subtle.importKey('jwk', k.privada, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
        const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, llave, new TextEncoder().encode(cuerpo));
        todas[aud] = { exp, t: cuerpo + '.' + b64u(firma) };
        cambio = true;
    }
    if (cambio) await poner(db, 'firmas', todas).run();
    return (aud) => 'vapid t=' + todas[aud].t + ', k=' + k.publica;
}

async function avisar(db) {
    const ahora = Date.now();
    const { results } = await db.prepare('SELECT url, siguiente, horas FROM dispositivos WHERE siguiente <= ? ORDER BY siguiente LIMIT ?').bind(ahora, POR_MINUTO).all();
    const cambios = [poner(db, 'repaso', ahora)];
    if (results.length) {
        const firma = await firmas(db, new Set(results.map((d) => new URL(d.url).origin)));
        await Promise.all(results.map(async (d) => {
            let estado = 0;
            try {
                const r = await fetch(d.url, { method: 'POST', headers: { TTL: '3600', Urgency: 'high', Authorization: firma(new URL(d.url).origin) } });
                estado = r.status;
                if (!r.ok) console.log('Aviso rechazado', estado, await r.text());
            } catch (e) { console.log('Aviso sin enviar', String(e)); }
            if ([403, 404, 410].includes(estado)) {   // esa dirección ya no vale: el móvil pedirá otra al abrir la app
                cambios.push(db.prepare("UPDATE dispositivos SET caducado = 1, siguiente = NULL, horas = '[]' WHERE url = ?").bind(d.url));
                return;
            }
            if ((estado < 200 || estado > 299) && ahora - d.siguiente < 10 * 60000) return;   // fallo pasajero: se reintenta el minuto siguiente
            const quedan = JSON.parse(d.horas).filter((h) => h > ahora);
            // «siguiente» se comprueba por si el móvil ha cambiado sus horas mientras tanto
            cambios.push(db.prepare('UPDATE dispositivos SET siguiente = ?, horas = ? WHERE url = ? AND siguiente = ?').bind(quedan[0] || null, JSON.stringify(quedan), d.url, d.siguiente));
        }));
    }
    await db.batch(cambios);
}

async function guardar(db, p) {
    const url = p && p.url;
    if (typeof url !== 'string' || url.length > 1000 || !SERVICIOS.test(url)) return { error: 'Dirección no válida' };
    if (p.fuera) { await db.prepare('DELETE FROM dispositivos WHERE url = ?').bind(url).run(); return { ok: true }; }
    const ahora = Date.now();
    const horas = [...new Set((Array.isArray(p.horas) ? p.horas : []).filter((h) => Number.isSafeInteger(h) && h > ahora - 60000))].sort((a, b) => a - b).slice(0, MAX_HORAS);
    const ya = await db.prepare('SELECT caducado FROM dispositivos WHERE url = ?').bind(url).first();
    if (ya && ya.caducado) return { ok: true, caducado: true };
    if (!ya && (await db.prepare('SELECT COUNT(*) AS n FROM dispositivos WHERE caducado = 0').first()).n >= MAX_DISPOSITIVOS) return { error: 'No caben más dispositivos' };
    await db.prepare('INSERT INTO dispositivos (url, siguiente, horas) VALUES (?, ?, ?) ON CONFLICT (url) DO UPDATE SET siguiente = excluded.siguiente, horas = excluded.horas')
        .bind(url, horas[0] || null, JSON.stringify(horas)).run();
    return { ok: true };
}

async function estado(env) {
    const fila = (bien, si, no) => '<p>' + (bien ? '✅ ' + si : '❌ ' + no) + '</p>';
    let base = false, repaso = null;
    if (env.DB) try { await preparar(env.DB); await claves(env.DB); repaso = await leer(env.DB, 'repaso'); base = true; } catch (e) { console.log(String(e)); }
    const hace = repaso ? Math.round((Date.now() - repaso) / 1000) : null, cron = hace !== null && hace < 180;
    return new Response('<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Servidor de avisos</title>' +
        '<body style="font:18px/1.5 system-ui;max-width:560px;margin:40px auto;padding:0 20px"><h1>Servidor de avisos</h1>' +
        fila(base, 'Base de datos conectada', 'Falta la base de datos: enlázala con el nombre DB') +
        fila(cron, 'Activador en marcha (último repaso hace ' + hace + ' s)', 'Falta el activador cron * * * * *. Si lo acabas de poner, puede tardar hasta 15 minutos') +
        (base && cron ? '<p><b>Todo listo.</b> Copia la dirección de esta página.</p>' : ''), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export default {
    async fetch(req, env) {
        const ruta = new URL(req.url).pathname, origen = req.headers.get('Origin');
        if (req.method === 'GET' && ruta === '/') return estado(env);
        const permitido = ORIGENES.includes(origen);
        const json = (o, status) => new Response(JSON.stringify(o), {
            status: status || (o.error ? 400 : 200),
            headers: Object.assign({ 'content-type': 'application/json', 'cache-control': 'no-store', Vary: 'Origin' }, permitido ? { 'Access-Control-Allow-Origin': origen } : {})
        });
        if (!permitido) return json({ error: 'No permitido' }, 403);
        try {
            await preparar(env.DB);
            if (req.method === 'GET' && ruta === '/clave') return json({ clave: (await claves(env.DB)).publica });
            if (req.method === 'POST' && ruta === '/horas') {
                const t = await req.text();
                if (t.length > 20000) return json({ error: 'Demasiados datos' }, 413);
                let p = null;
                try { p = JSON.parse(t); } catch (e) { }
                return json(await guardar(env.DB, p));
            }
            return json({ error: 'No existe' }, 404);
        } catch (e) { console.log(String(e)); return json({ error: 'Fallo del servidor' }, 500); }
    },
    async scheduled(evento, env, ctx) {
        ctx.waitUntil(preparar(env.DB).then(() => avisar(env.DB)));
    }
};
