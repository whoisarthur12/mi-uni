// Gráficos (CONTEXT §9.12): leer una tabla pegada (Excel/Sheets → TSV, CSV con «,» o «;», JSON), detectar
// encabezados, tipos de columna y el separador decimal («1.234,56» frente a «1,234.56»). Puro, sin DOM.

export const MAX_TEXTO = 2_000_000; // 2 MB pegados: más que eso no es «un gráfico sencillo»
export const MAX_FILAS = 20_000;

/** Parte CSV/TSV con comillas («"a, b"», «""» escapada). */
export function partir(texto, sep) {
  const filas = []; let fila = [], celda = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"') { if (texto[i + 1] === '"') { celda += '"'; i++; } else comillas = false; }
      else celda += c;
    } else if (c === '"' && celda.trim() === '') { comillas = true; celda = ''; }
    else if (c === sep) { fila.push(celda); celda = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && texto[i + 1] === '\n') i++; fila.push(celda); filas.push(fila); fila = []; celda = ''; }
    else celda += c;
  }
  if (celda !== '' || fila.length) { fila.push(celda); filas.push(fila); }
  return filas.map((f) => f.map((x) => x.trim())).filter((f) => f.some((x) => x !== ''));
}

/** Separador de columnas: tabulador (Excel/Sheets) > punto y coma (CSV en español) > coma. */
export function separador(texto) {
  const muestra = texto.split(/\r?\n/).filter((l) => l.trim()).slice(0, 30);
  const cuenta = (s) => { const n = muestra.map((l) => l.split(s).length - 1); return { min: Math.min(...n), max: Math.max(...n) }; };
  for (const s of ['\t', ';', ',', '|']) { const c = cuenta(s); if (c.min >= 1 && c.min === c.max) return s; }
  for (const s of ['\t', ';', ',', '|']) { if (cuenta(s).min >= 1) return s; }
  return muestra.length && muestra.every((l) => /\s{2,}/.test(l.trim())) ? 'espacios' : '\t';
}

const NUM = /^[-+−]?[\s$€£%RD.,\d]*\d[\s$€£%.,\d]*$/;
const limpiar = (s) => String(s).replace(/[\s\u00a0$€£%]|RD|US/g, '').replace('−', '-');

/**
 * Vota el separador decimal mirando las celdas con aspecto de número.
 * @returns {{ decimal: ',' | '.', seguro: boolean, coma: number, punto: number }}
 */
export function detectarDecimal(celdas) {
  let coma = 0, punto = 0, dudosoComa = 0, dudosoPunto = 0;
  for (const c of celdas) {
    if (!NUM.test(c)) continue;
    const s = limpiar(c); const ic = s.lastIndexOf(','), ip = s.lastIndexOf('.');
    if (ic >= 0 && ip >= 0) { if (ic > ip) coma++; else punto++; continue; }
    if (ic >= 0) { if (/^-?\d{1,3}(,\d{3})+$/.test(s)) dudosoPunto++; else if (/^-?\d*,\d+$/.test(s)) coma++; continue; }
    if (ip >= 0) { if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) dudosoComa++; else if (/^-?\d*\.\d+$/.test(s)) punto++; }
  }
  // «1,500» o «1.500» solos son ambiguos (miles o decimales): pesan poco y no dan seguridad.
  const c = coma + dudosoComa * 0.3, p = punto + dudosoPunto * 0.3;
  if (c === 0 && p === 0) return { decimal: ',', seguro: false, coma, punto };
  return { decimal: c > p ? ',' : '.', seguro: (coma > 0) !== (punto > 0), coma, punto };
}

/** «1.234,56» → 1234.56 con decimal ','; «1,234.56» → 1234.56 con '.'. NaN si no es un número. */
export function aNumero(v, decimal = ',') {
  if (typeof v === 'number') return v;
  const t = String(v ?? '').trim(); if (!t || !NUM.test(t)) return NaN;
  let s = limpiar(t);
  const miles = decimal === ',' ? '.' : ',';
  s = s.split(miles).join(''); if (decimal === ',') s = s.replace(',', '.');
  if ((s.match(/\./g) || []).length > 1) return NaN;
  const n = Number(s); return Number.isFinite(n) ? n : NaN;
}

/** Una tabla JSON: lista de objetos o lista de listas. */
function desdeJson(texto) {
  let v; try { v = JSON.parse(texto); } catch { return null; }
  if (v && !Array.isArray(v) && typeof v === 'object') { const k = Object.values(v).find(Array.isArray); v = k || null; }
  if (!Array.isArray(v) || !v.length) return null;
  if (v.every((x) => Array.isArray(x))) return v.map((f) => f.map((x) => (x == null ? '' : String(x))));
  if (v.every((x) => x && typeof x === 'object')) {
    const claves = [...new Set(v.flatMap((x) => Object.keys(x)))];
    return [claves, ...v.map((x) => claves.map((k) => (x[k] == null ? '' : typeof x[k] === 'object' ? JSON.stringify(x[k]) : String(x[k]))))];
  }
  return null;
}

/**
 * Lee el texto pegado.
 * @returns {{ formato: 'json'|'tsv'|'csv'|'espacios', separador, filas: string[][], decimal, decimalSeguro, avisos: string[] }}
 */
export function leerTabla(texto) {
  const avisos = [];
  if (typeof texto !== 'string' || !texto.trim()) throw Object.assign(new Error('No hay datos.'), { code: 'VACIO' });
  if (texto.length > MAX_TEXTO) throw Object.assign(new Error('Son demasiados datos para un gráfico sencillo (más de 2 MB).'), { code: 'GRANDE' });
  let filas, formato, sep = null;
  const t = texto.replace(/^\uFEFF/, '');
  if (/^\s*[[{]/.test(t) && (filas = desdeJson(t))) formato = 'json';
  else {
    sep = separador(t); formato = sep === '\t' ? 'tsv' : sep === 'espacios' ? 'espacios' : 'csv';
    filas = sep === 'espacios' ? t.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.trim().split(/\s{2,}/)) : partir(t, sep);
  }
  if (filas.length > MAX_FILAS) { avisos.push(`Solo se usan las primeras ${MAX_FILAS.toLocaleString('es')} filas.`); filas = filas.slice(0, MAX_FILAS + 1); }
  const ancho = Math.max(...filas.map((f) => f.length));
  filas = filas.map((f) => (f.length < ancho ? [...f, ...Array(ancho - f.length).fill('')] : f));
  const d = detectarDecimal(filas.slice(1).flat().slice(0, 5000));
  return { formato, separador: sep, filas, decimal: d.decimal, decimalSeguro: d.seguro, avisos };
}

/**
 * Columnas con nombre y tipo, y si la primera fila es de encabezados.
 * @returns {{ encabezados: boolean, columnas: [{ nombre, tipo: 'numero'|'texto', valores: (number|string)[] }], n }}
 */
export function columnas(filas, { decimal = ',', encabezados = null } = {}) {
  if (!filas.length) return { encabezados: false, columnas: [], n: 0 };
  const ancho = filas[0].length;
  const esNum = (c) => c !== '' && Number.isFinite(aNumero(c, decimal));
  // La primera fila es encabezado si alguna celda suya es texto y debajo hay números, o si todas son texto y
  // ninguna se repite como valor en esa columna.
  if (encabezados == null) {
    const cuerpo = filas.slice(1);
    encabezados = filas.length > 1 && filas[0].some((c, j) => !esNum(c) && cuerpo.some((f) => esNum(f[j])));
    if (!encabezados && filas.length > 1 && filas[0].every((c) => c !== '' && !esNum(c))) encabezados = filas[0].every((c, j) => !cuerpo.some((f) => f[j] === c));
  }
  const datos = encabezados ? filas.slice(1) : filas;
  const cols = [];
  for (let j = 0; j < ancho; j++) {
    const crudos = datos.map((f) => f[j] ?? '');
    const llenos = crudos.filter((c) => c !== ''); const nums = llenos.filter(esNum).length;
    const tipo = llenos.length && nums / llenos.length >= 0.8 ? 'numero' : 'texto';
    const nombre = (encabezados ? filas[0][j] : '') || `Columna ${j + 1}`;
    cols.push({ nombre, tipo, valores: tipo === 'numero' ? crudos.map((c) => (c === '' ? NaN : aNumero(c, decimal))) : crudos });
  }
  return { encabezados, columnas: cols, n: datos.length };
}
