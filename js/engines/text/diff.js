// Comparación de dos versiones de un texto (CONTEXT §9.9, INSTRUCTIONS 4.2). Lógica pura, sin DOM: corre en un worker
// y en Node. Algoritmo de Myers (O((N+M)·D), «An O(ND) difference algorithm», 1986) propio, sin jsdiff (ADR-017).
// Para documentos grandes, primero se alinean los PÁRRAFOS y solo después se comparan palabras (u oraciones) dentro
// de cada pareja de párrafos parecidos: así 20.000 palabras no cuestan 20.000².
import { limpiar, oraciones as oracionesDe } from './texto.js';

/**
 * Myers con recorte de prefijo y sufijo comunes. a, b: arrays de claves (se comparan con ===).
 * Devuelve [[op, n]] con op '=', '-' (solo en a) o '+' (solo en b); o null si hacen falta más de `max` ediciones.
 */
export function myers(a, b, max = 4000) {
  let ini = 0; const N0 = a.length, M0 = b.length;
  while (ini < N0 && ini < M0 && a[ini] === b[ini]) ini++;
  let fin = 0;
  while (fin < N0 - ini && fin < M0 - ini && a[N0 - 1 - fin] === b[M0 - 1 - fin]) fin++;
  const A = a.slice(ini, N0 - fin), B = b.slice(ini, M0 - fin);
  const N = A.length, M = B.length;
  const ops = [];
  const push = (op, n) => { if (!n) return; const u = ops[ops.length - 1]; if (u && u[0] === op) u[1] += n; else ops.push([op, n]); };
  push('=', ini);
  if (N === 0 || M === 0) { push('-', N); push('+', M); push('=', fin); return ops; }
  const tope = Math.min(N + M, max);
  const off = tope + 1; const V = new Int32Array(2 * tope + 3); V[off + 1] = 0;
  const traza = []; let D = -1;
  for (let d = 0; d <= tope && D < 0; d++) {
    traza.push(V.slice(off - d, off + d + 1)); // V[k] para k ∈ [-d, d] antes de este paso… guardado para retroceder
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1;
      let y = x - k;
      while (x < N && y < M && A[x] === B[y]) { x++; y++; }
      V[off + k] = x;
      if (x >= N && y >= M) { D = d; break; }
    }
  }
  if (D < 0) return null;
  // Retroceso: traza[d] guarda V al empezar el paso d (es decir, el resultado del paso d-1) en k ∈ [-d, d].
  const rev = []; let x = N, y = M;
  for (let d = D; d > 0; d--) {
    const Vp = traza[d]; const g = (k) => Vp[k + d]; // V del paso d-1, indexado en [-d, d]
    const k = x - y;
    const arriba = k === -d || (k !== d && g(k - 1) < g(k + 1));
    const kp = arriba ? k + 1 : k - 1;
    const xp = g(kp), yp = xp - kp;
    const xm = arriba ? xp : xp + 1, ym = xm - k; // punto tras la edición, antes de la diagonal
    if (x > xm) rev.push(['=', x - xm]);
    rev.push(arriba ? ['+', 1] : ['-', 1]);
    x = xp; y = yp;
  }
  if (x > 0) rev.push(['=', x]);
  for (let i = rev.length - 1; i >= 0; i--) push(rev[i][0], rev[i][1]);
  push('=', fin);
  return ops;
}

// ---------- Unidades ----------
const RE_TOKEN = /\s+|[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu;
const ES_PAL = /[\p{L}\p{N}]/u;
const SIGNOS = /[^\s\p{L}\p{N}]/gu;

/** Opciones de normalización: { mayusculas, espacios, signos, saltos } (true = ignorar). */
export const OPCIONES = { mayusculas: false, espacios: true, signos: false, saltos: false };

/** Párrafos con su texto original. Con `saltos`, un salto simple es un espacio y solo una línea en blanco separa. */
export function parrafosDe(texto, { saltos } = OPCIONES) {
  const t = limpiar(texto);
  const ps = saltos ? t.split(/\n[ \t]*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ')) : t.split('\n');
  return ps.map((p) => p.trim()).filter(Boolean);
}

/**
 * Palabras y signos de un texto como unidades de comparación [{ k, s, pal }]: k es la clave (normalizada), s el texto
 * tal cual (con los espacios y signos ignorados pegados detrás), pal si cuenta como palabra.
 */
export function unidadesPalabra(texto, o = OPCIONES) {
  const out = []; let pre = '';
  for (const m of texto.matchAll(RE_TOKEN)) {
    const s = m[0];
    const esp = /^\s/.test(s), pal = ES_PAL.test(s);
    if ((esp && o.espacios) || (!esp && !pal && o.signos)) { if (out.length) out[out.length - 1].s += s; else pre += s; continue; }
    const k = esp ? s.replace(/\n/g, ' ') : o.mayusculas ? s.toLowerCase() : s;
    out.push({ k: esp ? ` ${k}` : k, s: pre + s, pal }); pre = '';
  }
  if (pre && out.length) out[out.length - 1].s += pre;
  return out;
}

/** Clave de una oración o un párrafo entero, con la misma normalización. */
export function clave(texto, o = OPCIONES) {
  let t = texto;
  if (o.signos) t = t.replace(SIGNOS, ' ');
  if (o.espacios || o.signos) t = t.replace(/\s+/g, ' ').trim();
  return o.mayusculas ? t.toLowerCase() : t;
}

/** Oraciones de un párrafo como unidades (con el espacio que las separa pegado a la anterior). */
function unidadesOracion(p, o) {
  const os = oracionesDe(p);
  if (!os.length) return [{ k: clave(p, o), s: p, pal: true }];
  return os.map((x, i) => ({ k: clave(x, o), s: i < os.length - 1 ? `${x} ` : x, pal: true }));
}

const contarPalabras = (s) => (s.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length;

const NORMAL = { mayusculas: true, espacios: true, signos: true };
/** Huella de un párrafo para medir parecidos: pares de palabras seguidas (y las sueltas, si es corto). */
function huella(p) {
  const w = clave(p, NORMAL).split(' ').filter(Boolean);
  // En un párrafo corto un solo cambio rompe casi todos los pares: ahí cuentan también las palabras sueltas.
  const s = new Set(w.length < 10 ? w : []); for (let k = 1; k < w.length; k++) s.add(`${w[k - 1]} ${w[k]}`);
  return s;
}
/**
 * Parecido de dos párrafos, de 0 a 1 (Dice sobre pares de palabras seguidas). Con pares y no palabras sueltas, dos
 * párrafos distintos del mismo tema no se confunden por compartir «de», «la», «que».
 */
export function parecido(a, b, ha = huella(a), hb = huella(b)) {
  if (!ha.size && !hb.size) return 1;
  let comunes = 0; for (const w of ha) if (hb.has(w)) comunes++;
  return (2 * comunes) / (ha.size + hb.size);
}

const UMBRAL_PAREJA = 0.25; // por debajo, un párrafo «cambiado» es en realidad uno quitado y otro nuevo
const MAX_CELDAS = 400000;  // tope del emparejamiento óptimo (p. ej. 630 × 630 párrafos); por encima, uno voraz

/**
 * Empareja en orden los párrafos quitados D con los añadidos I maximizando el parecido total (programación dinámica,
 * como un alineamiento de secuencias). Devuelve [[iD, iI]] crecientes.
 */
export function emparejar(D, I) {
  const n = D.length, m = I.length; if (!n || !m) return [];
  const hD = D.map(huella), hI = I.map(huella);
  const g = (x, y) => { const s = parecido(D[x], I[y], hD[x], hI[y]); return s >= UMBRAL_PAREJA ? s - UMBRAL_PAREJA + 0.01 : -1; };
  if (n * m > MAX_CELDAS) { // voraz con ventana: cada quitado busca entre los 12 añadidos siguientes
    const out = []; let pj = 0;
    for (let x = 0; x < n && pj < m; x++) {
      let mejor = -1, v = 0;
      for (let y = pj; y < Math.min(m, pj + 12); y++) { const s = g(x, y); if (s > v) { v = s; mejor = y; } }
      if (mejor >= 0) { out.push([x, mejor]); pj = mejor + 1; }
    }
    return out;
  }
  const F = new Float64Array((n + 1) * (m + 1)); const P = new Uint8Array((n + 1) * (m + 1)); // 1 diag, 2 arriba, 3 izq
  for (let x = 1; x <= n; x++) for (let y = 1; y <= m; y++) {
    const k = x * (m + 1) + y; let v = F[k - m - 1], d = 2;
    if (F[k - 1] > v) { v = F[k - 1]; d = 3; }
    const s = g(x - 1, y - 1);
    if (s > 0 && F[k - m - 2] + s > v) { v = F[k - m - 2] + s; d = 1; }
    F[k] = v; P[k] = d;
  }
  const out = []; let x = n, y = m;
  while (x > 0 && y > 0) { const d = P[x * (m + 1) + y]; if (d === 1) { out.push([x - 1, y - 1]); x--; y--; } else if (d === 2) x--; else y--; }
  return out.reverse();
}

/**
 * Pareja de párrafos → trozos [[op, textoA, textoB]] (en '-' solo cuenta textoA; en '+', textoB), o null si no se
 * compara por dentro (nivel párrafo, o demasiado distintos).
 */
function compararPareja(pa, pb, nivel, o) {
  if (nivel === 'parrafo') return null;
  const ua = nivel === 'oracion' ? unidadesOracion(pa, o) : unidadesPalabra(pa, o);
  const ub = nivel === 'oracion' ? unidadesOracion(pb, o) : unidadesPalabra(pb, o);
  const ops = myers(ua.map((u) => u.k), ub.map((u) => u.k), 3000);
  if (!ops) return null;
  const out = []; let i = 0, j = 0;
  const txt = (us, desde, n) => us.slice(desde, desde + n).map((u) => u.s).join('');
  for (const [op, n] of ops) {
    if (op === '=') { out.push(['=', txt(ua, i, n), txt(ub, j, n)]); i += n; j += n; }
    else if (op === '-') { out.push(['-', txt(ua, i, n), '']); i += n; }
    else { out.push(['+', '', txt(ub, j, n)]); j += n; }
  }
  // Un «=» de solo espacios entre dos cambios se reparte a los dos lados («‑el gato‑ +la gata+» y no picado), y dentro
  // de cada racha de cambios va primero lo quitado y luego lo añadido.
  const r = []; let menos = '', mas = '', hay = false;
  const vaciar = () => { if (menos) r.push(['-', menos, '']); if (mas) r.push(['+', '', mas]); menos = mas = ''; hay = false; };
  for (let k = 0; k < out.length; k++) {
    const [op, sa, sb] = out[k];
    if (op === '=' && hay && /^\s+$/.test(sa) && /^\s+$/.test(sb) && out[k + 1] && out[k + 1][0] !== '=') { menos += sa; mas += sb; continue; }
    if (op === '=') { vaciar(); r.push(['=', sa, sb]); continue; }
    hay = true; if (op === '-') menos += sa; else mas += sb;
  }
  vaciar();
  return r;
}

/**
 * Compara dos textos.
 * @param o { nivel: 'palabra'|'oracion'|'parrafo', mayusculas, espacios, signos, saltos }
 * @returns { bloques: [{ tipo: 'igual'|'modificado'|'añadido'|'eliminado', a, b, inline }], cambios, stats, avisos }
 *   a, b e inline son [[op, texto, nCambio?]]; nCambio numera cada cambio (1…cambios) para recorrerlos uno a uno.
 */
export function comparar(textoA, textoB, opciones = {}) {
  const o = { ...OPCIONES, ...opciones }; const nivel = o.nivel || 'palabra';
  const PA = parrafosDe(textoA, o), PB = parrafosDe(textoB, o);
  const avisos = [];
  let ops = myers(PA.map((p) => clave(p, o)), PB.map((p) => clave(p, o)), 6000);
  if (!ops) { ops = [['-', PA.length], ['+', PB.length]]; avisos.push('Los textos son casi del todo distintos.'); }
  const bloques = []; let n = 0;
  const igual = (pa, pb) => bloques.push({ tipo: 'igual', a: [['=', pa]], b: [['=', pb]], inline: [['=', pb]] });
  const quitado = (pa) => { n++; bloques.push({ tipo: 'eliminado', a: [['-', pa, n]], b: null, inline: [['-', pa, n]] }); };
  const nuevo = (pb) => { n++; bloques.push({ tipo: 'añadido', a: null, b: [['+', pb, n]], inline: [['+', pb, n]] }); };
  const pareja = (pa, pb) => {
    const r = compararPareja(pa, pb, nivel, o);
    if (!r) { n++; bloques.push({ tipo: 'modificado', a: [['-', pa, n]], b: [['+', pb, n]], inline: [['-', pa, n], ['+', pb, n]] }); return; }
    // Cada racha de trozos cambiados seguidos es un cambio, con el mismo número en a, b y la vista en línea.
    let previo = '='; const id = r.map(([op]) => { if (op !== '=' && previo === '=') n++; previo = op; return op === '=' ? undefined : n; });
    const seg = (op, s, k) => (id[k] ? [op, s, id[k]] : [op, s]);
    const a = [], b = [], inline = [];
    r.forEach(([op, sa, sb], k) => {
      if (op !== '+') a.push(seg(op, sa, k));
      if (op !== '-') b.push(seg(op, sb, k));
      inline.push(seg(op, op === '-' ? sa : sb, k));
    });
    bloques.push({ tipo: id.some(Boolean) ? 'modificado' : 'igual', a, b, inline });
  };

  let i = 0, j = 0;
  for (let k = 0; k < ops.length; k++) {
    const [op, cnt] = ops[k];
    if (op === '=') { for (let t = 0; t < cnt; t++) igual(PA[i + t], PB[j + t]); i += cnt; j += cnt; continue; }
    // Racha de quitados y añadidos: se emparejan en orden los que se parecen.
    let nd = 0, ni = 0;
    while (k < ops.length && ops[k][0] !== '=') { if (ops[k][0] === '-') nd += ops[k][1]; else ni += ops[k][1]; k++; }
    k--;
    const D = PA.slice(i, i + nd), I = PB.slice(j, j + ni);
    let x = 0, y = 0;
    for (const [px, py] of emparejar(D, I)) {
      while (x < px) quitado(D[x++]);
      while (y < py) nuevo(I[y++]);
      pareja(D[x++], I[y++]);
    }
    while (x < D.length) quitado(D[x++]);
    while (y < I.length) nuevo(I[y++]);
    i += nd; j += ni;
  }

  // Estadísticas (las palabras se cuentan como en el Contador: lo que tiene letras o números).
  let eliminadas = 0, anadidas = 0; const parrafos = { iguales: 0, modificados: 0, anadidos: 0, eliminados: 0 };
  for (const bl of bloques) {
    parrafos[{ igual: 'iguales', modificado: 'modificados', 'añadido': 'anadidos', eliminado: 'eliminados' }[bl.tipo]]++;
    for (const [op, s] of bl.inline) { if (op === '-') eliminadas += contarPalabras(s); else if (op === '+') anadidas += contarPalabras(s); }
  }
  const palabrasA = contarPalabras(PA.join(' ')), palabrasB = contarPalabras(PB.join(' '));
  const total = palabrasA + palabrasB;
  const stats = { palabrasA, palabrasB, eliminadas, anadidas, porcentaje: total ? Math.round(((eliminadas + anadidas) / total) * 1000) / 10 : 0, parrafos };
  return { bloques, cambios: n, stats, avisos };
}
