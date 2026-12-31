// Generado por tools/gen-metricas-helvetica.mjs desde las métricas AFM de pdf-lib. No editar a mano.
// Anchos en milésimas de em de Helvetica y Helvetica-Bold (el texto de los SVG usa Helvetica/Arial, de métricas iguales).
const C = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~ ¡¢£¤¥¦§¨©ª«¬­®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ‘’“”–—…•€";
const R = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500,222,222,333,333,556,1000,1000,350,556];
const B = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556,278,278,500,500,556,1000,1000,350,556];
const MAPA = new Map([...C].map((c, i) => [c, i]));
/** Ancho en px (o pt) de un texto en Helvetica a `tam`. Caracteres fuera de la tabla: el ancho de «n». */
export function medir(texto, tam, negrita = false) {
  const t = negrita ? B : R; const n = t[MAPA.get('n')]; let w = 0;
  for (const c of String(texto)) { const i = MAPA.get(c); w += i === undefined ? n : t[i]; }
  return (w * tam) / 1000;
}
// Símbolos frecuentes que Helvetica estándar (WinAnsi) no tiene: en el PDF se escriben con letras.
const EQUIV = { '≥': '>=', '≤': '<=', '≠': '!=', '≈': '~', '→': '->', '←': '<-', '↔': '<->', '⇒': '=>', '√': 'raíz ', '∞': 'inf.', '∑': 'suma ', 'π': 'pi', 'Δ': 'Delta ', 'α': 'alfa', 'β': 'beta', 'μ': 'µ', '·': '·', '−': '-', '✓': 'Sí', '✔': 'Sí', '✗': 'No', ' ': ' ' };
/** Texto que Helvetica estándar puede escribir en un PDF: equivalentes para los símbolos comunes; lo demás, «?». */
export const paraPdf = (t) => [...String(t)].map((c) => (MAPA.has(c) ? c : EQUIV[c] ?? (c === '\n' ? ' ' : '?'))).join('');
/** Parte un texto en líneas que caben en `ancho` (corta palabras largas si hace falta). */
export function partirLineas(texto, tam, ancho, negrita = false, max = 6) {
  const out = [];
  for (const parrafo of String(texto).split(/\n/)) {
    let linea = '';
    for (const p of parrafo.split(/\s+/).filter(Boolean)) {
      const prueba = linea ? `${linea} ${p}` : p;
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
