// Armador de horarios: genera las combinaciones sin choques (una sección por materia) y las ordena según las
// preferencias. Backtracking con poda: las materias con menos secciones van primero y una sección que choca con lo
// ya elegido no se explora. Puro: corre en el worker (generar-worker.js) y en Node.
import { seccionesChocan } from './modelo.js';

export const MAX_OPCIONES = 200;     // las mejores que se guardan (ordenadas)
export const MAX_NODOS = 3_000_000;  // tope de trabajo: con más, se avisa y se devuelven las mejores encontradas

/**
 * Cifras de una opción (para ordenar y para mostrar).
 * @param bloques [{ dia, ini, fin, materiaId, seccionId, profesor }]
 */
export function cifras(bloques, prefs = {}) {
  const porDia = new Map();
  for (const b of bloques) { if (!porDia.has(b.dia)) porDia.set(b.dia, []); porDia.get(b.dia).push(b); }
  let huecos = 0, temprano = 1440, tarde = 0, enDiasEvitados = 0, fueraDeHora = 0;
  for (const bs of porDia.values()) {
    bs.sort((a, b) => a.ini - b.ini);
    for (let i = 1; i < bs.length; i++) huecos += Math.max(0, bs[i].ini - bs[i - 1].fin);
  }
  for (const b of bloques) {
    temprano = Math.min(temprano, b.ini); tarde = Math.max(tarde, b.fin);
    if (prefs.evitarDias?.includes(b.dia)) enDiasEvitados++;
    if ((prefs.desde != null && b.ini < prefs.desde) || (prefs.hasta != null && b.fin > prefs.hasta)) fueraDeHora++;
  }
  const profesores = new Set(prefs.profesores || []);
  const conPreferidos = new Set(bloques.filter((b) => b.profesor && profesores.has(b.profesor)).map((b) => b.seccionId)).size;
  return { dias: porDia.size, huecos, temprano: bloques.length ? temprano : null, tarde: bloques.length ? tarde : null, enDiasEvitados, fueraDeHora, conPreferidos };
}

/** Puntos de penalización (menos es mejor). Lo que el estudiante pidió evitar pesa más que la comodidad. */
export function puntuar(c, prefs = {}) {
  let p = c.enDiasEvitados * 1000 + c.fueraDeHora * 400;
  if (prefs.huecos !== false) p += c.huecos;            // 1 punto por minuto de hueco
  if (prefs.compactar) p += c.dias * 90;                 // un día menos vale hora y media de hueco
  p -= c.conPreferidos * 120;
  return p;
}

/**
 * Genera las combinaciones válidas, ordenadas de mejor a peor.
 * @param materias [{ id, secciones: [{ id, profesor, bloques }] }] (las materias sin secciones se ignoran)
 * @param prefs ver modelo.js; fijadas: { materiaId: seccionId } obliga esa sección
 * @returns { opciones: [{ secciones: { materiaId: seccionId }, cifras, puntos }], total, revisadas, truncado, ms, sinSecciones: [id] }
 */
export function generar(materias, prefs = {}, { fijadas = {}, max = MAX_OPCIONES, maxNodos = MAX_NODOS, ahora = () => Date.now() } = {}) {
  const t0 = ahora();
  const sinSecciones = materias.filter((m) => !m.secciones.length).map((m) => m.id);
  // Candidatas por materia (una fijada deja solo esa), sin secciones vacías de horas.
  const ms = materias.filter((m) => m.secciones.length).map((m) => ({ id: m.id, secs: m.secciones.filter((s) => !fijadas[m.id] || s.id === fijadas[m.id]).filter((s) => s.bloques.length) }))
    .sort((a, b) => a.secs.length - b.secs.length);
  if (!ms.length) return { opciones: [], total: 0, revisadas: 0, truncado: false, ms: 0, sinSecciones };
  if (ms.some((m) => !m.secs.length)) return { opciones: [], total: 0, revisadas: 0, truncado: false, ms: ahora() - t0, sinSecciones, sinHoras: ms.filter((m) => !m.secs.length).map((m) => m.id) };
  // Choques entre secciones de materias distintas, calculados una vez: choca[i][a] = Set de "j:b".
  const choca = ms.map((m, i) => m.secs.map((s) => { const c = new Set(); ms.forEach((n, j) => { if (j !== i) n.secs.forEach((t, b) => { if (seccionesChocan(s, t)) c.add(j * 1000 + b); }); }); return c; }));
  const elegidas = new Array(ms.length); const mejores = []; let total = 0, nodos = 0, truncado = false;
  const insertar = (op) => { // mantiene `mejores` ordenado y con `max` como mucho
    if (mejores.length === max && op.puntos >= mejores[max - 1].puntos) return;
    let lo = 0, hi = mejores.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (mejores[mid].puntos <= op.puntos) lo = mid + 1; else hi = mid; }
    mejores.splice(lo, 0, op); if (mejores.length > max) mejores.pop();
  };
  const hoja = () => {
    total++;
    const bloques = []; const secciones = {};
    ms.forEach((m, i) => { const s = m.secs[elegidas[i]]; secciones[m.id] = s.id; for (const b of s.bloques) bloques.push({ ...b, materiaId: m.id, seccionId: s.id, profesor: s.profesor }); });
    const c = cifras(bloques, prefs);
    insertar({ secciones, cifras: c, puntos: puntuar(c, prefs) });
  };
  const bajar = (i) => {
    if (truncado) return;
    if (i === ms.length) { hoja(); return; }
    for (let a = 0; a < ms[i].secs.length; a++) {
      if (++nodos > maxNodos) { truncado = true; return; }
      let ok = true; for (let j = 0; j < i; j++) if (choca[i][a].has(j * 1000 + elegidas[j])) { ok = false; break; }
      if (!ok) continue;
      elegidas[i] = a; bajar(i + 1);
    }
  };
  bajar(0);
  return { opciones: mejores, total, revisadas: nodos, truncado, ms: ahora() - t0, sinSecciones };
}

/** Bloques de una opción, con los datos de su materia y sección (para dibujarla o exportarla). */
export function bloquesDe(materias, secciones) {
  const out = [];
  for (const m of materias) {
    const s = m.secciones.find((x) => x.id === secciones?.[m.id]); if (!s) continue;
    for (const b of s.bloques) out.push({ ...b, materiaId: m.id, materia: m.nombre, codigo: m.codigo, color: m.color, seccionId: s.id, seccion: s.nombre, profesor: s.profesor });
  }
  return out.sort((a, b) => a.dia - b.dia || a.ini - b.ini);
}
