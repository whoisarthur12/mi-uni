// Genera js/engines/comun/helvetica.js: anchos de Helvetica y Helvetica-Bold (1/1000 em) para U+0020–U+00FF y
// algunas comillas y rayas, sacados de las métricas AFM que trae pdf-lib (vendorizado). Así el SVG y el PDF miden
// el texto igual sin cargar pdf-lib para maquetar.  Uso: node tools/gen-metricas-helvetica.mjs
import { writeFileSync } from 'node:fs';
import { cargarPdfLib } from '../js/engines/pdf/motores.js';
const L = await cargarPdfLib(); const doc = await L.PDFDocument.create();
const reg = await doc.embedFont(L.StandardFonts.Helvetica), neg = await doc.embedFont(L.StandardFonts.HelveticaBold);
const extra = '‘’“”–—…•€';
const chars = [...Array.from({ length: 224 }, (_, i) => String.fromCharCode(32 + i)).filter((c) => c.charCodeAt(0) < 127 || c.charCodeAt(0) > 159), ...extra];
const w = (f) => chars.map((c) => Math.round(f.widthOfTextAtSize(c, 1000)));
writeFileSync(new URL('../js/engines/comun/helvetica.js', import.meta.url), `// Generado por tools/gen-metricas-helvetica.mjs desde las métricas AFM de pdf-lib. No editar a mano.
// Anchos en milésimas de em de Helvetica y Helvetica-Bold (el texto de los SVG usa Helvetica/Arial, de métricas iguales).
const C = ${JSON.stringify(chars.join(''))};
const R = [${w(reg)}];
const B = [${w(neg)}];
const MAPA = new Map([...C].map((c, i) => [c, i]));
/** Ancho en px (o pt) de un texto en Helvetica a \`tam\`. Caracteres fuera de la tabla: el ancho de «n». */
export function medir(texto, tam, negrita = false) {
  const t = negrita ? B : R; const n = t[MAPA.get('n')]; let w = 0;
  for (const c of String(texto)) { const i = MAPA.get(c); w += i === undefined ? n : t[i]; }
  return (w * tam) / 1000;
}
// Símbolos frecuentes que Helvetica estándar (WinAnsi) no tiene: en el PDF se escriben con letras.
const EQUIV = { '≥': '>=', '≤': '<=', '≠': '!=', '≈': '~', '→': '->', '←': '<-', '↔': '<->', '⇒': '=>', '√': 'raíz ', '∞': 'inf.', '∑': 'suma ', 'π': 'pi', 'Δ': 'Delta ', 'α': 'alfa', 'β': 'beta', 'μ': 'µ', '·': '·', '−': '-', '✓': 'Sí', '✔': 'Sí', '✗': 'No', '\u00a0': ' ' };
/** Texto que Helvetica estándar puede escribir en un PDF: equivalentes para los símbolos comunes; lo demás, «?». */
export const paraPdf = (t) => [...String(t)].map((c) => (MAPA.has(c) ? c : EQUIV[c] ?? (c === '\\n' ? ' ' : '?'))).join('');
/** Parte un texto en líneas que caben en \`ancho\` (corta palabras largas si hace falta). */
export function partirLineas(texto, tam, ancho, negrita = false, max = 6) {
  const out = [];
  for (const parrafo of String(texto).split(/\\n/)) {
    let linea = '';
    for (const p of parrafo.split(/\\s+/).filter(Boolean)) {
      const prueba = linea ? \`\${linea} \${p}\` : p;
      if (medir(prueba, tam, negrita) <= ancho) { linea = prueba; continue; }
      if (linea) out.push(linea);
      let resto = p; while (medir(resto, tam, negrita) > ancho && resto.length > 1) { let k = resto.length - 1; while (k > 1 && medir(resto.slice(0, k) + '-', tam, negrita) > ancho) k--; out.push(resto.slice(0, k) + '-'); resto = resto.slice(k); }
      linea = resto;
    }
    out.push(linea);
  }
  if (out.length > max) { const r = out.slice(0, max); r[max - 1] = r[max - 1].replace(/.?$/, '…'); return r; }
  return out;
}
`);
console.log('ok', chars.length);
