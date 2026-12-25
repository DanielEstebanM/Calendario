/* Quita el "hover" en pantallas táctiles: cada regla con :hover pasa a un bloque
   @media (hover: hover) and (pointer: fine), que el móvil/tablet no cumple. No cambia nada en el PC. */
function splitTop(str, sep) {
    const out = []; let depth = 0, cur = '';
    for (const ch of str) {
        if (ch === '(' || ch === '[') depth++;
        if (ch === ')' || ch === ']') depth--;
        if (ch === sep && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); return out;
}
function process(css, depthAt) {
    let out = '', i = 0; const n = css.length;
    while (i < n) {
        // comentarios
        if (css.startsWith('/*', i)) { const e = css.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2; out += css.slice(i, end); i = end; continue; }
        // cabecera hasta '{' o ';' o '}'
        let j = i, depth = 0, inStr = null;
        for (; j < n; j++) {
            const c = css[j];
            if (inStr) { if (c === inStr && css[j - 1] !== '\\') inStr = null; continue; }
            if (c === '"' || c === "'") { inStr = c; continue; }
            if (c === '(') depth++; else if (c === ')') depth--;
            else if (depth === 0 && (c === '{' || c === ';' || c === '}')) break;
        }
        if (j >= n) { out += css.slice(i); break; }
        const term = css[j];
        if (term === ';' ) { out += css.slice(i, j + 1); i = j + 1; continue; }
        if (term === '}') { out += css.slice(i, j + 1); i = j + 1; continue; }
        const head = css.slice(i, j);
        // bloque: buscar la llave de cierre
        let k = j + 1, d = 1; inStr = null;
        for (; k < n && d > 0; k++) {
            const c = css[k];
            if (inStr) { if (c === inStr && css[k - 1] !== '\\') inStr = null; continue; }
            if (c === '"' || c === "'") { inStr = c; continue; }
            if (c === '/' && css[k + 1] === '*') { const e = css.indexOf('*/', k + 2); k = e < 0 ? n : e + 1; continue; }
            if (c === '{') d++; else if (c === '}') d--;
        }
        const body = css.slice(j + 1, k - 1);
        const h = head.trim();
        if (/^@(media|supports|layer)\b/i.test(h)) {
            out += head + '{' + process(body) + '}';
        } else if (h.startsWith('@')) {
            out += head + '{' + body + '}';           // @keyframes, @font-face…
        } else if (h.includes(':hover')) {
            const sels = splitTop(h, ',').map(s => s.trim()).filter(Boolean);
            const keep = sels.filter(s => !s.includes(':hover')), hov = sels.filter(s => s.includes(':hover'));
            if (keep.length) out += keep.join(',\n') + '{' + body + '}';
            out += '@media (hover: hover) and (pointer: fine){' + hov.join(',\n') + '{' + body + '}}';
        } else out += head + '{' + body + '}';
        i = k;
    }
    return out;
}
module.exports = (css) => process(css);
