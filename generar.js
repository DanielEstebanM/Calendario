/* Genera la versión móvil (carpeta "web") a partir del proyecto del PC.
   No modifica nada del proyecto del PC: solo lo lee.

   Uso:   node generar.js                (usa ../Calendario)
          node generar.js "C:\ruta\al\proyecto\Calendario"
*/
const fs = require('fs');
const path = require('path');
const { optimizarHtml, precachear, iconosQueFaltan } = require('./optimizar.js');

const SRC = path.resolve(process.argv[2] || path.join(__dirname, '..', 'Calendario'));
const OUT = path.join(__dirname, 'web');
const MOV = path.join(__dirname, 'src');

if (!fs.existsSync(path.join(SRC, 'Calendar.html'))) {
    console.error('No encuentro Calendar.html en: ' + SRC + '\nIndica la carpeta del proyecto del PC como argumento.');
    process.exit(1);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'movil'), { recursive: true });

// Copia de recursos del proyecto del PC (solo lectura)
// Los fondos de festivos del PC no se copian: el móvil lleva sus propios dibujos (movil/festivos)
for (const d of ['css', 'js', 'vendor']) {
    if (fs.existsSync(path.join(SRC, d))) fs.cpSync(path.join(SRC, d), path.join(OUT, d), { recursive: true });
}

// Sin "hover" en pantallas táctiles (cada regla :hover pasa a @media (hover:hover) and (pointer:fine))
const cssFile = path.join(OUT, 'css', 'styles.css');
if (fs.existsSync(cssFile)) fs.writeFileSync(cssFile, require('./hover.js')(fs.readFileSync(cssFile, 'utf8')));

// index.html a partir de Calendar.html
let html = fs.readFileSync(path.join(SRC, 'Calendar.html'), 'utf8');
const must = (cond, msg) => { if (!cond) { console.error('Aviso: ' + msg); } };

must(/<meta name="viewport"[^>]*>/.test(html), 'no se encontró la etiqueta viewport');
html = html.replace(/<meta name="viewport"[^>]*>/,
    '<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">\n' +
    '    <meta name="theme-color" content="#4f6685">\n' +
    '    <meta name="mobile-web-app-capable" content="yes">\n' +
    '    <meta name="apple-mobile-web-app-capable" content="yes">\n' +
    '    <meta name="apple-mobile-web-app-title" content="Calendario">\n' +
    '    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n' +
    '    <link rel="manifest" href="manifest.webmanifest">\n' +
    '    <link rel="apple-touch-icon" href="movil/icon-192.png">');

must(/<link rel="icon"[^>]*>/.test(html), 'no se encontró el favicon');
html = html.replace(/<link rel="icon"[^>]*>/, '<link rel="icon" type="image/png" href="movil/icon-192.png">');

must(html.includes('<link rel="stylesheet" href="css/styles.css">'), 'no se encontró styles.css');
html = html.replace('<link rel="stylesheet" href="css/styles.css">',
    '<link rel="stylesheet" href="css/styles.css">\n    <link rel="stylesheet" href="movil/mobile.css">');

must(html.includes('<script src="js/app.js"></script>'), 'no se encontró app.js');
html = html.replace('<script src="js/app.js"></script>', '<script src="movil/shim.js"></script>');
html = optimizarHtml(html);   // menos cosas que bloqueen el arranque en el móvil (ver optimizar.js)
fs.writeFileSync(path.join(OUT, 'index.html'), html);

// Ficheros propios de la versión móvil
for (const f of ['shim.js', 'mobile.js', 'google.js', 'account.js', 'posponer.js', 'push.js', 'mobile.css', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'icono-claro-180.png', 'icono-oscuro-180.png']) {
    fs.copyFileSync(path.join(MOV, f), path.join(OUT, 'movil', f));
}
fs.copyFileSync(path.join(MOV, 'manifest.webmanifest'), path.join(OUT, 'manifest.webmanifest'));
fs.copyFileSync(path.join(MOV, 'privacidad.html'), path.join(OUT, 'privacidad.html'));   // la exige Google para publicar el inicio de sesión
fs.cpSync(path.join(MOV, 'festivos'), path.join(OUT, 'movil', 'festivos'), { recursive: true });
fs.cpSync(path.join(MOV, 'iconos'), path.join(OUT, 'movil', 'iconos'), { recursive: true });

// Iconos reducidos: aviso si falta alguno (habría que añadirlo a movil/iconos/iconos-mini.css)
{
    const leer = (f) => fs.existsSync(path.join(OUT, f)) ? fs.readFileSync(path.join(OUT, f), 'utf8') : '';
    const texto = ['index.html', 'js/app.js', 'css/styles.css', 'movil/mobile.js', 'movil/mobile.css', 'movil/google.js', 'movil/account.js', 'movil/posponer.js', 'movil/push.js', 'movil/shim.js'].map(leer).join('\n');
    const faltan = iconosQueFaltan(texto, leer('movil/iconos/iconos-mini.css'));
    if (faltan.length) console.error('Aviso: estos iconos no están en movil/iconos/iconos-mini.css y no se verán en el móvil: ' + faltan.join(', '));
}

// Service worker con la lista de ficheros a guardar para uso sin conexión
const all = [];
(function walk(dir) {
    for (const n of fs.readdirSync(dir)) {
        const p = path.join(dir, n);
        if (fs.statSync(p).isDirectory()) walk(p);
        else all.push(path.relative(OUT, p).split(path.sep).join('/'));
    }
})(OUT);
const files = ['./'].concat(all.filter(f => f !== 'sw.js' && precachear(f)));
const version = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
let sw = fs.readFileSync(path.join(MOV, 'sw.js'), 'utf8');
sw = sw.replace('__VERSION__', () => version).replace('__FILES__', () => JSON.stringify(files, null, 1));
fs.writeFileSync(path.join(OUT, 'sw.js'), sw);

const mb = all.reduce((s, f) => s + fs.statSync(path.join(OUT, f)).size, 0) / 1048576;
console.log('Versión móvil generada en: ' + OUT);
console.log(files.length + ' archivos · ' + mb.toFixed(1) + ' MB · versión ' + version);
