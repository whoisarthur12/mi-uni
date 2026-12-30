// Buscador global (CONTEXT §9.0.b, ADR-014): herramientas, proyectos y archivos guardados. Lógica pura,
// probada en Node. Todo ocurre en el dispositivo: el índice se arma con lo que ya hay en IndexedDB.
//  - Sin distinguir tildes ni mayúsculas («portadas» = «PORTADAS» = «pórtadas»).
//  - Varias palabras: deben aparecer TODAS (en cualquier campo y orden).
//  - Sinónimos de uso estudiantil («achicar» → comprimir, «carátula» → portada).
//  - Tolera una letra de más, de menos o cambiada en palabras de 5 letras o más («comprimri»).

export const normal = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const palabras = (s) => normal(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Grupos de sinónimos: buscar cualquiera equivale a buscar el grupo entero. */
export const SINONIMOS = [
  ['comprimir', 'reducir', 'achicar', 'bajar', 'aligerar', 'peso', 'pesa', 'liviano', 'pequeno', 'tamano'],
  ['unir', 'juntar', 'combinar', 'fusionar', 'pegar', 'ordenar'],
  ['dividir', 'separar', 'partir', 'cortar', 'extraer'],
  ['cita', 'citas', 'citar', 'referencia', 'referencias', 'bibliografia', 'fuentes', 'apa'],
  ['portada', 'portadas', 'caratula', 'caratulas', 'tapa', 'presentacion'],
  ['pdf', 'pdfs'],
  ['proyecto', 'proyectos', 'trabajo', 'tarea', 'tesis'],
  ['archivo', 'archivos', 'documento', 'documentos'],
];
const GRUPO = new Map();
for (const g of SINONIMOS) for (const w of g) GRUPO.set(w, g);

/** ¿a y b difieren en, como mucho, una inserción, borrado, sustitución o trasposición? */
export function casiIgual(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** Variantes de un término de búsqueda: él mismo y sus sinónimos. */
const variantes = (t) => GRUPO.get(t) || [t];

/**
 * Puntúa un término contra los campos de un elemento. 0 = no aparece.
 * Peso por campo (titulo 3, claves 2, texto 1) × calidad (palabra que empieza así 3, dentro 2, sinónimo o typo 1).
 */
function puntuarTermino(t, campos) {
  let mejor = 0;
  for (const { peso, texto, ps } of campos) {
    let q = 0;
    if (ps.some((p) => p.startsWith(t))) q = 3;
    else if (texto.includes(t)) q = 2;
    else if (variantes(t).some((v) => v !== t && ps.some((p) => p.startsWith(v)))) q = 1;
    else if (t.length >= 5 && ps.some((p) => [p, p.slice(0, t.length), p.slice(0, t.length + 1), p.slice(0, t.length - 1)].some((x) => casiIgual(t, x)))) q = 1;
    mejor = Math.max(mejor, peso * q);
  }
  return mejor;
}

/**
 * Elementos: { tipo, id, titulo, claves?: string[], texto?: string, ... }. Devuelve los que contienen todos los
 * términos, de mayor a menor puntuación (empate: el orden de entrada). Consulta vacía: todos, sin tocar el orden.
 */
export function buscar(consulta, elementos) {
  const ts = palabras(consulta);
  if (!ts.length) return elementos.slice();
  const out = [];
  elementos.forEach((e, i) => {
    const campos = [
      { peso: 3, texto: normal(e.titulo) },
      { peso: 2, texto: normal((e.claves || []).join(' ')) },
      { peso: 1, texto: normal(e.texto) },
    ].map((c) => ({ ...c, ps: palabras(c.texto) }));
    let total = 0;
    for (const t of ts) { const p = puntuarTermino(t, campos); if (!p) return; total += p; }
    out.push({ e, total, i });
  });
  return out.sort((a, b) => b.total - a.total || a.i - b.i).map((x) => x.e);
}

/** Arma el índice con el catálogo de herramientas, los proyectos y los recursos (solo metadatos). */
export function indice({ herramientas = [], proyectos = [], recursos = [] } = {}) {
  const nombreProyecto = new Map(proyectos.map((p) => [p.id, p.nombre]));
  return [
    ...herramientas.map((t) => ({ tipo: 'herramienta', id: t.id, titulo: t.nombre, claves: [...(t.claves || []), t.categoria || ''], texto: t.desc, ref: t })),
    ...proyectos.map((p) => ({ tipo: 'proyecto', id: p.id, titulo: p.nombre, claves: ['proyecto'], texto: '', ref: p })),
    ...recursos.filter((r) => nombreProyecto.has(r.proyectoId)).map((r) => ({
      tipo: 'archivo', id: r.id, titulo: r.nombre, claves: [r.tipo || '', extension(r.nombre)], texto: nombreProyecto.get(r.proyectoId), ref: r,
    })),
  ];
}
const extension = (n) => (/\.([a-z0-9]{1,5})$/i.exec(n || '') || [, ''])[1];
