// DOI / ISBN → borrador CSL-JSON (CONTEXT §9.6, ADR-007). Único archivo de la herramienta que usa la excepción de red
// del net-guard (lo vigila tests/policy/net-guard-scope.test.mjs). El usuario SIEMPRE revisa y corrige antes de guardar.
import { normalizarDOI, normalizarISBN, consultarMetadatos } from '../../core/net-guard.js';

const QUEDA = ['type', 'title', 'container-title', 'author', 'editor', 'translator', 'issued', 'volume', 'issue', 'page', 'DOI', 'URL', 'publisher', 'publisher-place', 'ISBN', 'ISSN', 'edition', 'genre'];
const elegir = (o) => Object.fromEntries(QUEDA.filter((k) => o[k] != null && o[k] !== '').map((k) => [k, o[k]]));

// El «CSL-JSON» de CrossRef usa sus propios tipos (medido en S5: «journal-article»). Sin traducirlos, citeproc
// formatea un artículo como «En Nature (Vol. 500…)».
export const TIPOS_CROSSREF = {
  'journal-article': 'article-journal', 'book-chapter': 'chapter', 'book-section': 'chapter', 'book-part': 'chapter',
  'proceedings-article': 'paper-conference', 'posted-content': 'article', dissertation: 'thesis', 'reference-entry': 'entry-encyclopedia',
  monograph: 'book', 'edited-book': 'book', 'reference-book': 'book', 'book-set': 'book', 'book-series': 'book',
  'report-component': 'report', report: 'report', book: 'book', standard: 'report', dataset: 'article',
};

/** «Gabriel García Márquez» → apellido = última palabra. Los apellidos compuestos no se pueden deducir: se avisa. */
function partirNombre(completo) {
  const p = String(completo).trim().split(/\s+/);
  return p.length === 1 ? { literal: p[0] } : { family: p.at(-1), given: p.slice(0, -1).join(' ') };
}
const anio = (s) => { const m = /\d{4}/.exec(s || ''); return m ? { 'date-parts': [[+m[0]]] } : undefined; };
// Los títulos de CrossRef traen a veces HTML (<i>, <sub>); aquí van como texto plano.
const plano = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** Devuelve { item, fuente, revisar[] } o null si no existe. Lanza con code INVALIDO, RATE_LIMIT, TIMEOUT, NETWORK… */
export async function buscarDOI(entrada, { fetchImpl } = {}) {
  const doi = normalizarDOI(entrada);
  if (!doi) throw Object.assign(new Error('Ese DOI no tiene un formato válido: debe empezar por «10.»'), { code: 'INVALIDO' });
  const j = await consultarMetadatos('crossref', doi, { porElUsuario: true, fetchImpl });
  if (!j) return null;
  const it = elegir(j);
  for (const k of ['title', 'container-title']) if (it[k] != null) it[k] = plano(Array.isArray(it[k]) ? it[k][0] : it[k]);
  it.type = TIPOS_CROSSREF[it.type] || it.type;
  return { item: { ...it, DOI: doi }, fuente: 'CrossRef', revisar: ['las mayúsculas del título (APA: solo la primera palabra y los nombres propios)', 'los apellidos compuestos'] };
}

export async function buscarISBN(entrada, { fetchImpl } = {}) {
  const isbn = normalizarISBN(entrada);
  if (!isbn) throw Object.assign(new Error('Ese ISBN no es válido: revisa los números (el último es de control).'), { code: 'INVALIDO' });
  // Principal: Open Library. Google Books, solo de respaldo y sin clave (decisión del dueño): puede fallar por cuota.
  const ol = await consultarMetadatos('openlibrary', isbn, { porElUsuario: true, fetchImpl }).catch((e) => ({ __error: e }));
  const b = ol && !ol.__error && ol[`ISBN:${isbn}`];
  if (b) {
    return {
      item: { type: 'book', title: plano(b.title + (b.subtitle ? `: ${b.subtitle}` : '')), author: (b.authors || []).map((a) => partirNombre(a.name)), publisher: b.publishers?.[0]?.name, 'publisher-place': b.publish_places?.[0]?.name, issued: anio(b.publish_date), ISBN: isbn },
      fuente: 'Open Library', revisar: ['los apellidos (Open Library separa mal los compuestos)', 'la editorial', 'la edición'],
    };
  }
  const g = await consultarMetadatos('googlebooks', isbn, { porElUsuario: true, fetchImpl }).catch((e) => { if (ol?.__error) throw ol.__error; return null; });
  const v = g?.items?.[0]?.volumeInfo;
  if (!v) { if (ol?.__error) throw ol.__error; return null; }
  return {
    item: { type: 'book', title: plano(v.title + (v.subtitle ? `: ${v.subtitle}` : '')), author: (v.authors || []).map(partirNombre), publisher: v.publisher, issued: anio(v.publishedDate), ISBN: isbn },
    fuente: 'Google Books', revisar: ['los apellidos (compuestos)', 'la editorial', 'la edición'],
  };
}
