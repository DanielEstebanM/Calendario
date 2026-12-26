/* Ajustes de velocidad para la versión móvil. Los usa generar.js.
   Solo tocan el index.html del móvil y la lista del service worker; el proyecto del PC no cambia. */

// Hojas de iconos que el móvil no necesita:
//  - uicons-brands del CDN de Flaticon: bloqueaba el pintado (y sin conexión dejaba la pantalla en blanco).
//    Solo se usaba para el icono de WhatsApp, que ahora sale de Font Awesome (ver movil/mobile.css).
//  - uicons-regular-rounded: no se usa ningún icono "fi-rr-".
//  - uicons-chubby-fallback: está vacía.
const HOJAS_FUERA = [
    /\s*<link[^>]*href=['"]https:\/\/cdn-uicons\.flaticon\.com\/[^'"]*['"][^>]*>/g,
    /\s*<link[^>]*href=['"]vendor\/uicons\/uicons-regular-rounded\.css['"][^>]*>/g,
    /\s*<link[^>]*href=['"]vendor\/uicons\/uicons-chubby-fallback\.css['"][^>]*>/g
];

// Scripts que bloqueaban el arranque. Ahora los carga movil/shim.js:
//  icon-list.js justo antes de app.js, y el resto cuando la app ya está en pantalla.
const SCRIPTS_FUERA = /\s*<script src=['"]vendor\/(uicons\/icon-list|js\/(html2canvas|jspdf\.umd|pdf|jszip|docx-preview))\.min\.js['"]><\/script>|\s*<script src=['"]vendor\/uicons\/icon-list\.js['"]><\/script>/g;

// Familias de las que solo se usan unos pocos iconos (fi-sc-, fi-rc-, fi-ss-): en lugar de ~0,7 MB de CSS
// y ~1,1 MB de fuentes se usa movil/iconos/iconos-mini.css con solo esos iconos (≈7 KB en total).
// Esa hoja trae también los iconos bold/solid-rounded de la interfaz con unicode-range: las fuentes
// completas (~1 MB) solo se descargan si aparece un icono que no está ahí (selector, categorías).
const HOJAS_MINI = /\s*<link[^>]*href=['"]vendor\/uicons\/uicons-(solid-chubby|regular-chubby|solid-straight)\.css['"][^>]*>/g;

function optimizarHtml(html) {
    for (const re of HOJAS_FUERA) html = html.replace(re, '');
    html = html.replace(HOJAS_MINI, '');
    // Va después de todas las hojas de iconos: así sus @font-face con unicode-range tienen prioridad
    html = html.replace('<link rel="stylesheet" href="css/styles.css">',
        '<link rel="stylesheet" href="movil/iconos/iconos-mini.css">\n    <link rel="stylesheet" href="css/styles.css">');
    return html.replace(SCRIPTS_FUERA, '');
}

// Qué guarda el service worker al instalarse. Lo demás se guarda la primera vez que se usa.
function precachear(f) {
    if (f.endsWith('.woff')) return false;                         // Safari y Chrome usan .woff2
    if (/uicons-[a-z-]+-[A-Z0-9]{8}\.woff2?$/.test(f)) return false; // copias sueltas que nada usa
    if (f.includes('uicons-regular-rounded')) return false;          // familia sin uso
    if (f.includes('uicons-chubby-fallback')) return false;
    if (/uicons-(solid-chubby|regular-chubby|solid-straight)\.(css|woff2?)$/.test(f)) return false; // sustituidas por iconos-mini
    if (f.startsWith('Fondos/')) return false;                       // solo con temas concretos
    return true;
}

// Avisa si la app usa algún icono fi-sc-/fi-rc-/fi-ss- que no está en iconos-mini.css
// (por ejemplo, porque se ha añadido uno nuevo en el PC). Devuelve la lista de los que faltan.
function iconosQueFaltan(textoApp, cssMini) {
    const usados = new Set(textoApp.match(/fi-(sc|rc|ss)-[a-z0-9-]+/g) || []);
    return [...usados].filter(n => !cssMini.includes('.' + n + ':before'));
}

module.exports = { optimizarHtml, precachear, iconosQueFaltan };
