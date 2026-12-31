// Lector propio de .xlsx (ADR-023): cada hoja → una tabla de la RI (la misma que usa docx.js), con los valores
// que Excel guardó al cerrar el archivo. No recalcula fórmulas: si una no trae valor guardado se avisa.
import { leerXml, hijo, hijos, attr, buscar, texto } from './xml.js';
import { relaciones } from './docx.js';

export const MAX_FILAS = 3000; // por hoja; más que esto no cabe en un PDF legible y dispara la memoria
export const MAX_COLS = 40;

const col = (ref) => { let n = 0; for (const c of /^[A-Z]+/.exec(ref)[0]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
const fila = (ref) => Number(/\d+/.exec(ref)[0]) - 1;
const argb = (c) => { const v = attr(c, 'rgb'); return v && /^[0-9a-f]{8}$/i.test(v) ? v.slice(2).toUpperCase() : v && /^[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : null; };

// Formatos de número integrados de Excel (ECMA-376 §18.8.30) que importan para mostrar el valor.
const INTEGRADOS = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 14: 'dd/mm/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'dd/mm/yyyy h:mm', 37: '#,##0 ;(#,##0)', 38: '#,##0 ;[Red](#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;[Red](#,##0.00)', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0', 49: '@' };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Serie de Excel → fecha UTC (sistema 1900 con su 29-feb-1900 inexistente, o 1904). */
export function fechaDeSerie(v, en1904 = false) {
  const dias = en1904 ? v + 1462 : v < 60 ? v + 1 : v; // antes del 1-mar-1900 Excel cuenta un día de más
  return new Date(Date.UTC(1899, 11, 30) + Math.round(dias * 86400000));
}
/** Valor numérico con su formato de Excel → texto (es-DO: punto decimal, coma de miles, como Excel en RD). */
export function formatearNumero(v, fmt, en1904 = false) {
  if (fmt == null || fmt === 'General' || fmt === '@') return general(v);
  const seccion = String(fmt).split(';')[v < 0 && String(fmt).includes(';') ? 1 : 0] || fmt;
  const limpio = seccion.replace(/\[(Red|Black|Blue|Green|Color\d+|Rojo|Negro)\]/gi, '').replace(/\[\$([^\]-]*)(-[^\]]*)?\]/g, '"$1"').replace(/\\(.)/g, '"$1"').replace(/_./g, ' ').replace(/\*./g, '');
  const sinTexto = limpio.replace(/"[^"]*"/g, '');
  if (/[ymdhs]/i.test(sinTexto) && !/0|#/.test(sinTexto.replace(/\.0+/, ''))) return fecha(v, limpio, en1904);
  const pct = sinTexto.includes('%'); const x = Math.abs(pct ? v * 100 : v);
  const dec = (/\.(0+|#+)/.exec(sinTexto)?.[1] || '').length;
  if (/E\+/i.test(sinTexto)) return (v < 0 ? '-' : '') + x.toExponential(dec).toUpperCase().replace(/E\+?(-?)(\d)$/, 'E+$10$2');
  let s = x.toLocaleString('es-DO', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: sinTexto.includes(',') });
  if (!sinTexto.includes(',')) s = s.replace(/,/g, '');
  const lit = [...limpio.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  const prefijo = /^[^0#?]*"/.test(limpio) ? lit[0] : (/^\s*[$€£¥]/.exec(limpio)?.[0]?.trim() || '');
  const sufijo = /"[^"]*"\s*$/.test(limpio) && lit.length ? lit[lit.length - 1] : '';
  const parentesis = v < 0 && /\(/.test(seccion) && String(fmt).includes(';');
  return `${v < 0 && !parentesis && !String(fmt).includes(';') ? '-' : ''}${parentesis ? '(' : ''}${prefijo}${s}${pct ? '%' : ''}${sufijo && sufijo !== prefijo ? sufijo : ''}${parentesis ? ')' : ''}`.trim();
}
const general = (v) => { if (Number.isInteger(v)) return String(v); const a = Math.abs(v); if (a >= 1e11 || (a > 0 && a < 1e-9)) return v.toExponential(5).replace(/\.?0+e/, 'E').toUpperCase(); return String(Number(v.toPrecision(10))); };
function fecha(v, f, en1904) {
  const d = fechaDeSerie(v, en1904); const p2 = (n) => String(n).padStart(2, '0');
  const h24 = d.getUTCHours(); const ampm = /AM\/PM|A\/P/i.test(f);
  return f.replace(/"([^"]*)"|yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|AM\/PM|A\/P/gi, (t, lit) => {
    if (lit !== undefined) return lit;
    switch (t.toLowerCase()) {
      case 'yyyy': return d.getUTCFullYear(); case 'yy': return p2(d.getUTCFullYear() % 100);
      case 'mmmm': return d.toLocaleString('es', { month: 'long', timeZone: 'UTC' }); case 'mmm': return MESES[d.getUTCMonth()];
      case 'mm': return /h/i.test(f.slice(0, f.toLowerCase().indexOf('mm'))) ? p2(d.getUTCMinutes()) : p2(d.getUTCMonth() + 1);
      case 'm': return d.getUTCMonth() + 1;
      case 'dddd': return d.toLocaleString('es', { weekday: 'long', timeZone: 'UTC' }); case 'ddd': return d.toLocaleString('es', { weekday: 'short', timeZone: 'UTC' });
      case 'dd': return p2(d.getUTCDate()); case 'd': return d.getUTCDate();
      case 'hh': return p2(ampm ? (h24 % 12 || 12) : h24); case 'h': return ampm ? (h24 % 12 || 12) : h24;
      case 'ss': return p2(d.getUTCSeconds()); case 's': return d.getUTCSeconds();
      default: return h24 < 12 ? 'a. m.' : 'p. m.';
    }
  });
}

async function leerEstilos(pq) {
  const x = await pq.texto('xl/styles.xml'); const r = { xf: [], fuentes: [], rellenos: [], bordes: [], fmts: {} };
  if (!x) return r;
  const raiz = leerXml(x);
  for (const f of hijos(hijo(raiz, 'numFmts'), 'numFmt')) r.fmts[attr(f, 'numFmtId')] = attr(f, 'formatCode');
  for (const f of hijos(hijo(raiz, 'fonts'), 'font')) r.fuentes.push({ b: !!hijo(f, 'b') && attr(hijo(f, 'b'), 'val') !== '0', i: !!hijo(f, 'i') && attr(hijo(f, 'i'), 'val') !== '0', u: !!hijo(f, 'u'), sz: Number(attr(hijo(f, 'sz'), 'val') || 11), color: argb(hijo(f, 'color')), fuente: attr(hijo(f, 'name'), 'val') });
  for (const f of hijos(hijo(raiz, 'fills'), 'fill')) { const p = hijo(f, 'patternFill'); r.rellenos.push(p && attr(p, 'patternType') && attr(p, 'patternType') !== 'none' ? argb(hijo(p, 'fgColor')) : null); }
  for (const b of hijos(hijo(raiz, 'borders'), 'border')) r.bordes.push(['left', 'right', 'top', 'bottom'].some((k) => attr(hijo(b, k), 'style')));
  for (const xf of hijos(hijo(raiz, 'cellXfs'), 'xf')) {
    const al = hijo(xf, 'alignment');
    r.xf.push({ fmt: attr(xf, 'numFmtId'), fuente: Number(attr(xf, 'fontId') || 0), relleno: Number(attr(xf, 'fillId') || 0), borde: Number(attr(xf, 'borderId') || 0), h: attr(al, 'horizontal'), v: attr(al, 'vertical') });
  }
  return r;
}

/** xlsx → RI. */
export async function leerXlsx(pq) {
  const avisos = new Set(); const fuentes = new Set();
  const libro = leerXml(await pq.texto('xl/workbook.xml'));
  const en1904 = attr(hijo(libro, 'workbookPr'), 'date1904') === '1' || attr(hijo(libro, 'workbookPr'), 'date1904') === 'true';
  const rels = await relaciones(pq, 'xl/workbook.xml');
  const compartidas = [];
  const sst = await pq.texto('xl/sharedStrings.xml');
  if (sst) for (const si of hijos(leerXml(sst), 'si')) compartidas.push(buscar(si, 't').filter((t) => !buscarPadre(si, t, 'rPh')).map(texto).join('') || texto(hijo(si, 't')));
  const est = await leerEstilos(pq);
  const base = est.fuentes[0] || { sz: 11, fuente: 'Calibri' };
  fuentes.add(base.fuente);
  const bloques = []; const cifras = { hojas: 0, celdas: 0, sinValor: 0 };
  let apaisada = false; let primera = true;
  for (const h of hijos(hijo(libro, 'sheets'), 'sheet')) {
    if (attr(h, 'state') === 'hidden' || attr(h, 'state') === 'veryHidden') { avisos.add('Las hojas ocultas no se incluyen.'); continue; }
    const destino = rels[attr(h, 'r:id')]; if (typeof destino !== 'string') continue;
    const x = await pq.texto(destino); if (!x) continue;
    const hoja = leerXml(x);
    const celdas = new Map(); let maxF = -1, maxC = -1;
    for (const r of hijos(hijo(hoja, 'sheetData'), 'row')) {
      if (attr(r, 'hidden') === '1') continue;
      let ci = 0;
      for (const c of hijos(r, 'c')) {
        const ref = attr(c, 'r'); const f = ref ? fila(ref) : Number(attr(r, 'r')) - 1; const k = ref ? col(ref) : ci; ci = k + 1;
        const t = attr(c, 't'); const v0 = hijo(c, 'v'); const v = v0 && texto(v0) !== '' ? v0 : null; const fx = hijo(c, 'f'); const s = est.xf[Number(attr(c, 's') || 0)] || {};
        let valor = null, num = false;
        if (t === 's') valor = compartidas[Number(texto(v))] ?? '';
        else if (t === 'inlineStr') valor = buscar(hijo(c, 'is'), 't').map(texto).join('');
        else if (t === 'str') valor = texto(v);
        else if (t === 'b') valor = texto(v) === '1' ? 'VERDADERO' : 'FALSO';
        else if (t === 'e') valor = texto(v);
        else if (v) { const n = Number(texto(v)); valor = formatearNumero(n, est.fmts[s.fmt] ?? INTEGRADOS[s.fmt], en1904); num = true; }
        if (fx && !v) { cifras.sinValor++; avisos.add('Hay fórmulas sin resultado guardado (el archivo no se abrió y guardó en Excel): esas celdas salen vacías.'); }
        const fnt = est.fuentes[s.fuente] || base; const relleno = est.rellenos[s.relleno] || null;
        if (valor == null && !relleno && !est.bordes[s.borde]) continue;
        if (f >= MAX_FILAS || k >= MAX_COLS) { avisos.add(`Las hojas se cortan en ${MAX_FILAS} filas y ${MAX_COLS} columnas.`); continue; }
        if (fnt.fuente) fuentes.add(fnt.fuente);
        celdas.set(`${f},${k}`, { valor: valor ?? '', num, fnt, relleno, borde: est.bordes[s.borde], h: s.h, v: s.v });
        if (valor != null && valor !== '') { maxF = Math.max(maxF, f); maxC = Math.max(maxC, k); }
      }
    }
    if (maxF < 0) continue;
    cifras.hojas++;
    // Anchos de columna (unidades de carácter de Excel ≈ 5,25 pt + relleno).
    const anchos = Array(maxC + 1).fill(8.43 * 5.6 + 5);
    for (const c of hijos(hijo(hoja, 'cols'), 'col')) { const w = Number(attr(c, 'width') || 8.43); for (let i = Number(attr(c, 'min')) - 1; i < Math.min(Number(attr(c, 'max')), maxC + 1); i++) anchos[i] = attr(c, 'hidden') === '1' ? 0 : w * 5.6 + 5; }
    const fusiones = new Map(); const tapadas = new Set();
    for (const m of hijos(hijo(hoja, 'mergeCells'), 'mergeCell')) {
      const [a, b] = attr(m, 'ref').split(':'); if (!b) continue;
      const f0 = fila(a), c0 = col(a), f1 = Math.min(fila(b), maxF), c1 = Math.min(col(b), maxC); if (f0 > maxF || c0 > maxC) continue;
      fusiones.set(`${f0},${c0}`, { filas: f1 - f0 + 1, span: c1 - c0 + 1 });
      for (let i = f0; i <= f1; i++) for (let j = c0; j <= c1; j++) if (i !== f0 || j !== c0) tapadas.add(`${i},${j}`);
    }
    const ps = hijo(hoja, 'pageSetup');
    const ancho = anchos.reduce((s, w) => s + w, 0);
    if (attr(ps, 'orientation') === 'landscape' || ancho > 540) apaisada = true;
    const conBorde = [...celdas.values()].some((c) => c.borde);
    const filas = [];
    for (let i = 0; i <= maxF; i++) {
      const fl = [];
      for (let j = 0; j <= maxC; j++) {
        const k = `${i},${j}`; if (tapadas.has(k) || !anchos[j]) continue;
        const c = celdas.get(k); const fu = fusiones.get(k);
        cifras.celdas += c && c.valor !== '' ? 1 : 0;
        const r = c ? { texto: c.valor, b: c.fnt.b, i: c.fnt.i, u: c.fnt.u, sz: Math.min(c.fnt.sz, 14) * 0.85, color: c.fnt.color, fuente: c.fnt.fuente } : { texto: '' };
        const jc = c?.h === 'center' || c?.h === 'centerContinuous' ? 'centro' : c?.h === 'right' || (c?.num && !c?.h) ? 'derecha' : 'izquierda';
        fl.push({ col: j, span: fu?.span || 1, filas: fu?.filas || 1, fondo: c?.relleno && c.relleno !== 'FFFFFF' ? c.relleno : null, valign: c?.v === 'center' ? 'center' : c?.v === 'top' ? 'top' : null, bloques: [{ t: 'p', p: { jc, linea: 240 }, runs: [r] }] });
      }
      filas.push({ celdas: fl });
    }
    if (!primera) bloques.push({ t: 'salto' });
    primera = false;
    bloques.push({ t: 'p', p: { despues: 6, linea: 240 }, runs: [{ texto: attr(h, 'name'), b: true, sz: 12 }] });
    bloques.push({ t: 'tabla', anchos, filas, bordes: true, rejilla: !conBorde, compacta: true });
  }
  if (!cifras.hojas) throw Object.assign(new Error('El libro no tiene ninguna hoja con datos.'), { code: 'OFFICE_VACIO' });
  if (buscar(libro, 'definedName').some((d) => attr(d, 'name') === '_xlnm.Print_Area')) avisos.add('Se usa toda la zona con datos, no el «área de impresión» definida en Excel.');
  const pagina = apaisada ? { w: 792, h: 612, arriba: 36, abajo: 36, izq: 36, der: 36, cabecera: 18, pie: 18, columnas: 1 } : { w: 612, h: 792, arriba: 54, abajo: 54, izq: 36, der: 36, cabecera: 27, pie: 27, columnas: 1 };
  return { tipo: 'xlsx', pagina, bloques, cabecera: null, pie: [{ t: 'p', p: { jc: 'centro', linea: 240 }, runs: [{ campo: 'pagina', sz: 8 }] }], base: { fuente: base.fuente, sz: 9 }, imagenes: {}, fuentes: [...fuentes].filter(Boolean), avisos: [...avisos], cifras };
}
// ¿Está el nodo `t` dentro de un hijo `n` de `raiz`? (para saltar la guía fonética rPh)
function buscarPadre(raiz, t, n) { return hijos(raiz, n).some((x) => buscar(x, 't').includes(t)); }
