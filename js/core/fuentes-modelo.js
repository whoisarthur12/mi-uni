// Biblioteca de fuentes (CONTEXT §9.6): modelo puro, sin DOM ni IndexedDB, probado en Node.
// Cada fuente guarda su ficha en CSL-JSON (lo que entiende el motor de citas) más notas, etiquetas y proyecto.
// Todo lo que entra (formulario, importación, CrossRef, Open Library, copia completa) pasa por normalizarFuente:
// tipos y campos conocidos, textos limpios y con tope, nombres y fechas con forma válida.

/** Tipos de fuente en la interfaz → tipo CSL, con los campos que pide cada uno (en orden). */
export const TIPOS = [
  { id: 'book', nombre: 'Libro', campos: ['author', 'editor', 'translator', 'title', 'edition', 'publisher', 'publisher-place', 'issued', 'ISBN', 'DOI', 'URL'] },
  { id: 'chapter', nombre: 'Capítulo de libro', campos: ['author', 'title', 'editor', 'container-title', 'page', 'edition', 'publisher', 'publisher-place', 'issued', 'ISBN', 'DOI', 'URL'] },
  { id: 'article-journal', nombre: 'Artículo de revista científica', campos: ['author', 'title', 'container-title', 'volume', 'issue', 'page', 'issued', 'DOI', 'URL'] },
  { id: 'article-newspaper', nombre: 'Artículo de periódico', campos: ['author', 'title', 'container-title', 'issued', 'page', 'URL'] },
  { id: 'article-magazine', nombre: 'Artículo de revista (magacín)', campos: ['author', 'title', 'container-title', 'volume', 'issue', 'page', 'issued', 'URL'] },
  { id: 'webpage', nombre: 'Página web', campos: ['author', 'title', 'container-title', 'issued', 'URL', 'accessed'] },
  { id: 'thesis', nombre: 'Tesis', campos: ['author', 'title', 'genre', 'publisher', 'publisher-place', 'issued', 'URL'] },
  { id: 'report', nombre: 'Informe', campos: ['author', 'title', 'number', 'publisher', 'publisher-place', 'issued', 'DOI', 'URL'] },
  { id: 'paper-conference', nombre: 'Ponencia o conferencia', campos: ['author', 'title', 'editor', 'container-title', 'event-title', 'page', 'publisher', 'issued', 'DOI', 'URL'] },
  { id: 'entry-encyclopedia', nombre: 'Entrada de enciclopedia o diccionario', campos: ['author', 'title', 'editor', 'container-title', 'edition', 'publisher', 'issued', 'URL', 'accessed'] },
  { id: 'motion_picture', nombre: 'Video o película', campos: ['author', 'director', 'title', 'medium', 'publisher', 'issued', 'URL'] }, // APA 7: la plataforma (YouTube) va como editorial
  { id: 'article', nombre: 'Otro documento', campos: ['author', 'title', 'container-title', 'publisher', 'issued', 'DOI', 'URL'] },
];
const IDS_TIPO = new Set(TIPOS.map((t) => t.id));

/** Etiqueta de cada campo en la interfaz (puede depender del tipo). */
export function etiquetaCampo(campo, tipo) {
  const contenedor = { chapter: 'Título del libro', 'article-journal': 'Nombre de la revista', 'article-magazine': 'Nombre de la revista', 'article-newspaper': 'Nombre del periódico', webpage: 'Nombre del sitio web', 'paper-conference': 'Título de las actas', 'entry-encyclopedia': 'Título de la obra' }[tipo] || 'Publicado en';
  return {
    author: tipo === 'motion_picture' ? 'Autor o canal' : 'Autores', editor: 'Editores', translator: 'Traductores', director: 'Dirección',
    title: 'Título', 'container-title': contenedor, edition: 'Edición (número)', publisher: tipo === 'motion_picture' ? 'Plataforma o productora (p. ej., YouTube)' : tipo === 'thesis' ? 'Universidad' : tipo === 'report' ? 'Institución que lo publica' : 'Editorial',
    'publisher-place': 'Ciudad de publicación', issued: tipo === 'article-newspaper' || tipo === 'webpage' ? 'Fecha de publicación' : 'Año (o fecha) de publicación',
    accessed: 'Fecha de consulta', volume: 'Volumen', issue: 'Número', page: 'Páginas (p. ej., 45-78)', number: 'Número del informe', genre: 'Tipo de tesis (p. ej., Tesis de maestría)',
    'event-title': 'Nombre del congreso o evento', medium: 'Formato (p. ej., Video)', ISBN: 'ISBN', DOI: 'DOI', URL: 'Enlace (URL)',
  }[campo] || campo;
}

export const CAMPOS_NOMBRE = ['author', 'editor', 'translator', 'director'];
export const CAMPOS_FECHA = ['issued', 'accessed'];
const CAMPOS_TEXTO = ['title', 'container-title', 'collection-title', 'edition', 'publisher', 'publisher-place', 'volume', 'issue', 'page', 'number', 'genre', 'event-title', 'medium', 'ISBN', 'ISSN', 'DOI', 'URL', 'language', 'abstract', 'note'];
const MAX = { title: 500, 'container-title': 300, abstract: 2000, note: 1000, URL: 1000 };
const MAX_NOMBRES = 60;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

const texto = (v, max = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

function nombre(n) {
  if (!n || typeof n !== 'object') return null;
  const literal = texto(n.literal, 200);
  if (literal) return { literal };
  const r = { family: texto(n.family, 100), given: texto(n.given, 100) };
  for (const k of ['dropping-particle', 'non-dropping-particle', 'suffix']) { const v = texto(n[k], 40); if (v) r[k] = v; }
  if (!r.family && !r.given) return null;
  if (!r.given) delete r.given;
  if (!r.family) return { literal: r.given };
  return r;
}

/** Fecha CSL válida ({ 'date-parts': [[año, mes?, día?]] } o { literal }) o null. Acepta también «2024-03-15» o 2024. */
export function fechaCSL(f) {
  if (f == null || f === '') return null;
  if (typeof f === 'number' || typeof f === 'string') {
    const m = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(String(f).trim());
    if (m) return fechaCSL({ 'date-parts': [[+m[1], m[2] && +m[2], m[3] && +m[3]].filter(Boolean)] });
    const lit = texto(f, 60); return lit ? { literal: lit } : null;
  }
  if (typeof f !== 'object') return null;
  const dp = Array.isArray(f['date-parts']) && Array.isArray(f['date-parts'][0]) ? f['date-parts'][0] : null;
  if (dp) {
    const [a, m, d] = dp.map((x) => Number(x));
    if (!Number.isInteger(a) || a < 1 || a > 3000) return null;
    const partes = [a];
    if (Number.isInteger(m) && m >= 1 && m <= 12) { partes.push(m); if (Number.isInteger(d) && d >= 1 && d <= 31) partes.push(d); }
    return { 'date-parts': [partes] };
  }
  if (f.raw) return fechaCSL(String(f.raw));
  const lit = texto(f.literal, 60);
  return lit ? { literal: lit } : null;
}

/** Ficha CSL limpia. El id lo pone la biblioteca (no el CSL importado). */
export function normalizarCSL(c, id) {
  const e = c && typeof c === 'object' ? c : {};
  const r = { id, type: IDS_TIPO.has(e.type) ? e.type : ({ 'article-journal': 'article-journal', 'paper-conference': 'paper-conference', post: 'webpage', 'post-weblog': 'webpage', broadcast: 'motion_picture', manuscript: 'article', dataset: 'article', review: 'article-journal', standard: 'report', entry: 'entry-encyclopedia', 'entry-dictionary': 'entry-encyclopedia' }[e.type] || 'article') };
  for (const k of CAMPOS_NOMBRE) {
    const lista = (Array.isArray(e[k]) ? e[k] : []).map(nombre).filter(Boolean).slice(0, MAX_NOMBRES);
    if (lista.length) r[k] = lista;
  }
  for (const k of CAMPOS_FECHA) { const f = fechaCSL(e[k]); if (f) r[k] = f; }
  for (const k of CAMPOS_TEXTO) {
    const v = texto(Array.isArray(e[k]) ? e[k][0] : e[k], MAX[k] || 200);
    if (v) r[k] = v;
  }
  if (r.DOI) r.DOI = r.DOI.replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, '');
  if (r.URL && !/^https?:\/\//i.test(r.URL)) r.URL = `https://${r.URL.replace(/^\/+/, '')}`;
  return r;
}

/** Fuente completa de la biblioteca. Devuelve null si no tiene ni título ni autor (no se puede citar). */
export function normalizarFuente(f, { ahora = new Date(), nuevoId } = {}) {
  const e = f && typeof f === 'object' ? f : {};
  const id = ID.test(e.id || '') ? e.id : (nuevoId ? nuevoId() : null);
  if (!id) return null;
  const csl = normalizarCSL(e.csl || e, id);
  if (!csl.title && !csl.author) return null;
  const iso = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : ahora.toISOString());
  return {
    id, csl,
    notas: texto(e.notas, 2000),
    etiquetas: [...new Set((Array.isArray(e.etiquetas) ? e.etiquetas : []).map((t) => texto(t, 40).toLocaleLowerCase('es')).filter(Boolean))].slice(0, 20),
    proyectoId: ID.test(e.proyectoId || '') ? e.proyectoId : null,
    creado: iso(e.creado), modificado: iso(e.modificado),
  };
}

const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();
/** Clave principal de una fuente: DOI, si no ISBN, si no título + año. */
export function claveDuplicado(csl) { return clavesDuplicado(csl)[0]; }
/**
 * Todas sus claves (DOI, ISBN y título + año). Dos fuentes son la misma si comparten alguna: así un libro guardado a mano
 * sin ISBN se reconoce cuando luego llega por búsqueda de ISBN.
 */
export function clavesDuplicado(csl) {
  const k = [];
  if (csl.DOI) k.push(`doi:${csl.DOI.toLowerCase()}`);
  if (csl.ISBN) k.push(`isbn:${String(csl.ISBN).replace(/[^0-9X]/gi, '').toUpperCase()}`);
  if (csl.title) k.push(`t:${sinTildes(csl.title)}|${csl.issued?.['date-parts']?.[0]?.[0] || ''}`);
  return k.length ? k : [`id:${csl.id}`];
}

/** Texto para buscar en la biblioteca: autores, título, revista, año, etiquetas y notas, sin tildes. */
export function textoBusqueda(f) {
  const c = f.csl;
  const nombres = CAMPOS_NOMBRE.flatMap((k) => (c[k] || []).map((n) => n.literal || `${n.given || ''} ${n.family || ''}`));
  return sinTildes([...nombres, c.title, c['container-title'], c.publisher, c.issued?.['date-parts']?.[0]?.[0], c.DOI, c.ISBN, ...f.etiquetas, f.notas].filter(Boolean).join(' '));
}

/** «Pérez y Gómez (2014)», para listas: primer apellido (o institución), «et al.» desde 3 y año. */
export function resumenCorto(csl) {
  const as = csl.author || csl.editor || [];
  const ap = (n) => n.literal || n.family || n.given || '';
  const quien = as.length === 0 ? (csl.title || '').slice(0, 40) : as.length === 1 ? ap(as[0]) : as.length === 2 ? `${ap(as[0])} y ${ap(as[1])}` : `${ap(as[0])} et al.`;
  return `${quien} (${csl.issued?.['date-parts']?.[0]?.[0] || 's. f.'})`;
}
