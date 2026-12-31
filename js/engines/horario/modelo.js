// Armador de horarios (CONTEXT §9.10, INSTRUCTIONS 5.1): modelo de datos. Puro (sin DOM): lo usan la página, el
// worker y Node. Materia → secciones → bloques semanales. Las horas son minutos desde la medianoche.
//   estado = { version, materias: [{ id, nombre, codigo, color, secciones: [{ id, nombre, profesor, bloques: [{ dia, ini, fin, aula }] }] }],
//              prefs: { evitarDias: [dia], desde, hasta, huecos, compactar, profesores: [nombre] },
//              semestre: { inicio: 'AAAA-MM-DD', fin: 'AAAA-MM-DD' }, fijada: { [materiaId]: seccionId } | null }

/** Días: 1 = lunes … 7 = domingo (como ISO 8601). */
export const DIAS = [
  { n: 1, corto: 'Lu', largo: 'Lunes', ics: 'MO' }, { n: 2, corto: 'Ma', largo: 'Martes', ics: 'TU' },
  { n: 3, corto: 'Mi', largo: 'Miércoles', ics: 'WE' }, { n: 4, corto: 'Ju', largo: 'Jueves', ics: 'TH' },
  { n: 5, corto: 'Vi', largo: 'Viernes', ics: 'FR' }, { n: 6, corto: 'Sá', largo: 'Sábado', ics: 'SA' },
  { n: 7, corto: 'Do', largo: 'Domingo', ics: 'SU' },
];
export const dia = (n) => DIAS[n - 1];

/**
 * Colores de las materias: fondos claros con texto oscuro (contraste ≥ 7:1 con #1d1d1b), distinguibles entre sí y
 * con un borde más oscuro para quien no distingue bien los colores. Iguales en modo claro y oscuro (la tarjeta
 * del bloque lleva su propio fondo).
 */
export const COLORES = [
  { id: 'azul', fondo: '#d6e6fb', borde: '#3d6fb8' }, { id: 'naranja', fondo: '#fbe0c8', borde: '#b8611d' },
  { id: 'verde', fondo: '#d5efd9', borde: '#2f7d43' }, { id: 'morado', fondo: '#e6dcf6', borde: '#6b4bb0' },
  { id: 'rosa', fondo: '#f8d9e4', borde: '#b0406b' }, { id: 'amarillo', fondo: '#f6ecb9', borde: '#8a7413' },
  { id: 'turquesa', fondo: '#cfeeee', borde: '#1f7a7a' }, { id: 'gris', fondo: '#e4e3df', borde: '#5c5b55' },
];
export const TINTA_BLOQUE = '#1d1d1b';
export const color = (id) => COLORES.find((c) => c.id === id) || COLORES[0];

export const MAX_MATERIAS = 15;
export const MAX_SECCIONES = 20;
export const MAX_BLOQUES = 8;

/** «8:00», «08:00», «8», «14.30», «2:30 pm» → minutos; null si no es una hora válida. */
export function aMinutos(t) {
  if (typeof t === 'number') return Number.isInteger(t) && t >= 0 && t <= 1440 ? t : null;
  const m = String(t ?? '').trim().toLowerCase().match(/^(\d{1,2})(?:[:.h](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?$/);
  if (!m) return null;
  let h = Number(m[1]); const mi = Number(m[2] || 0);
  if (m[3]) { if (h < 1 || h > 12) return null; if (m[3][0] === 'p' && h !== 12) h += 12; if (m[3][0] === 'a' && h === 12) h = 0; }
  if (h > 24 || mi > 59 || (h === 24 && mi > 0)) return null;
  return h * 60 + mi;
}
/** 510 → «08:30» (para <input type="time">). */
export const aHora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** 510 → «8:30», 780 → «13:00»: como se lee en un horario. */
export const horaCorta = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

let cuenta = 0;
export const nuevoId = (p = 'x') => `${p}${Date.now().toString(36)}${(cuenta++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const texto = (v, max = 80) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaValida = (f) => typeof f === 'string' && FECHA.test(f) && !Number.isNaN(Date.parse(`${f}T12:00:00Z`)) && new Date(`${f}T12:00:00Z`).toISOString().startsWith(f);

export const vacio = () => ({ version: 1, materias: [], prefs: { evitarDias: [], desde: null, hasta: null, huecos: true, compactar: false, profesores: [] }, semestre: { inicio: '', fin: '' }, fijada: null });

function normalizarBloque(b) {
  if (!b || typeof b !== 'object') return null;
  const d = Number(b.dia); const ini = aMinutos(b.ini), fin = aMinutos(b.fin);
  if (!(d >= 1 && d <= 7) || ini == null || fin == null || fin <= ini) return null;
  return { dia: d, ini, fin, aula: texto(b.aula, 40) };
}
function normalizarSeccion(s, k) {
  if (!s || typeof s !== 'object') return null;
  return { id: ID.test(s.id || '') ? s.id : nuevoId('s'), nombre: texto(s.nombre, 20) || String(k + 1).padStart(2, '0'), profesor: texto(s.profesor),
    bloques: (Array.isArray(s.bloques) ? s.bloques : []).map(normalizarBloque).filter(Boolean).slice(0, MAX_BLOQUES) };
}
/** Devuelve siempre un estado completo y válido. Lo inválido se descarta (bloques sin hora, ids raros…). */
export function normalizar(e) {
  const v = vacio(); if (!e || typeof e !== 'object') return v;
  const usados = new Set();
  v.materias = (Array.isArray(e.materias) ? e.materias : []).filter((m) => m && typeof m === 'object' && texto(m.nombre)).slice(0, MAX_MATERIAS).map((m, i) => {
    let id = ID.test(m.id || '') && !usados.has(m.id) ? m.id : nuevoId('m'); usados.add(id);
    return { id, nombre: texto(m.nombre), codigo: texto(m.codigo, 20), color: COLORES.some((c) => c.id === m.color) ? m.color : COLORES[i % COLORES.length].id,
      secciones: (Array.isArray(m.secciones) ? m.secciones : []).slice(0, MAX_SECCIONES).map(normalizarSeccion).filter(Boolean) };
  });
  const p = e.prefs || {};
  v.prefs = {
    evitarDias: [...new Set((Array.isArray(p.evitarDias) ? p.evitarDias : []).map(Number).filter((d) => d >= 1 && d <= 7))].sort(),
    desde: aMinutos(p.desde), hasta: aMinutos(p.hasta), huecos: p.huecos !== false, compactar: p.compactar === true,
    profesores: [...new Set((Array.isArray(p.profesores) ? p.profesores : []).map((x) => texto(x)).filter(Boolean))].slice(0, 20),
  };
  const s = e.semestre || {};
  v.semestre = { inicio: fechaValida(s.inicio) ? s.inicio : '', fin: fechaValida(s.fin) ? s.fin : '' };
  if (e.fijada && typeof e.fijada === 'object') {
    const f = {}; for (const m of v.materias) { const sid = e.fijada[m.id]; if (m.secciones.some((x) => x.id === sid)) f[m.id] = sid; }
    v.fijada = Object.keys(f).length ? f : null;
  }
  return v;
}

/** ¿Se pisan dos bloques? Mismo día y los intervalos se cruzan (terminar a las 10:00 y empezar a las 10:00 no choca). */
export const chocan = (a, b) => a.dia === b.dia && a.ini < b.fin && b.ini < a.fin;
/** ¿Chocan dos secciones? */
export const seccionesChocan = (s, t) => s.bloques.some((a) => t.bloques.some((b) => chocan(a, b)));

/** Problemas de los datos, para mostrarlos antes de generar: materias sin secciones, secciones sin horas, choques internos. */
export function revisarDatos(materias) {
  const avisos = [];
  for (const m of materias) {
    if (!m.secciones.length) { avisos.push(`«${m.nombre}» no tiene secciones.`); continue; }
    for (const s of m.secciones) {
      if (!s.bloques.length) avisos.push(`«${m.nombre}», sección ${s.nombre}: no tiene horas.`);
      for (let i = 0; i < s.bloques.length; i++) for (let j = i + 1; j < s.bloques.length; j++) if (chocan(s.bloques[i], s.bloques[j])) avisos.push(`«${m.nombre}», sección ${s.nombre}: dos de sus horas se pisan.`);
    }
  }
  return avisos;
}

/**
 * Lee bloques escritos a mano, como los publica la universidad: «Lu Mi 8:00-9:30 A-204», «LuMiVi 8-10»,
 * «Martes y jueves 14:00 a 16:00, aula B2». Una línea o varias separadas por «;» o salto de línea.
 * @returns { bloques: [{ dia, ini, fin, aula }], errores: [texto] }
 */
export function leerBloques(texto) {
  // Se comparan sin tildes: «sá», «sáb» y «sábado» valen igual que «sa», «sab» y «sabado».
  const NOMBRES = [['lunes', 'lun', 'lu', 'l'], ['martes', 'mar', 'ma'], ['miercoles', 'mie', 'mi', 'x'], ['jueves', 'jue', 'ju', 'j'], ['viernes', 'vie', 'vi', 'v'], ['sabado', 'sab', 'sa', 's'], ['domingo', 'dom', 'do', 'd']];
  const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const bloques = [], errores = [];
  for (const linea of String(texto ?? '').split(/[;\n]+/).map((l) => l.trim()).filter(Boolean)) {
    const h = linea.match(/(\d{1,2}(?:[:.h]\d{2})?\s*(?:[ap]\.?\s?m\.?)?)\s*(?:-|–|a|hasta)\s*(\d{1,2}(?:[:.h]\d{2})?\s*(?:[ap]\.?\s?m\.?)?)/i);
    if (!h) { errores.push(`«${linea}»: falta la hora (por ejemplo, 8:00-9:30).`); continue; }
    const ini = aMinutos(h[1]), fin = aMinutos(h[2]);
    if (ini == null || fin == null || fin <= ini) { errores.push(`«${linea}»: la hora no es válida.`); continue; }
    const antes = sinTildes(linea.slice(0, h.index).toLowerCase()).replace(/\b(y|e|de|los|las|dias?)\b/g, ' ');
    const aula = linea.slice(h.index + h[0].length).replace(/^[\s,]*(?:aula|salón|salon|sala|edif\.?|edificio)?[\s:,-]*/i, '').trim().slice(0, 40);
    // Días: palabras («lunes y miércoles») o letras pegadas («LuMiVi», «LMV»).
    const dias = new Set();
    for (const pal of antes.split(/[\s,\/]+/).filter(Boolean)) {
      const k = NOMBRES.findIndex((ns) => ns.includes(pal));
      if (k >= 0) { dias.add(k + 1); continue; }
      let resto = pal; let ok = true;
      while (resto && ok) { ok = false; for (const largo of [3, 2, 1]) { const k2 = NOMBRES.findIndex((ns) => ns.includes(resto.slice(0, largo))); if (k2 >= 0 && resto.length >= largo) { dias.add(k2 + 1); resto = resto.slice(largo); ok = true; break; } } }
      if (resto) { dias.clear(); break; }
    }
    if (!dias.size) { errores.push(`«${linea}»: no entendí los días (por ejemplo, Lu Mi o lunes y miércoles).`); continue; }
    for (const d of [...dias].sort()) bloques.push({ dia: d, ini, fin, aula });
  }
  return { bloques, errores };
}
