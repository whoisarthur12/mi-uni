// Importar y exportar fuentes (CONTEXT §9.6): BibTeX, RIS y CSL JSON ⇄ CSL-JSON. Lógica pura, probada en Node.
// Lo que sale de aquí es un borrador: la biblioteca lo normaliza (core/fuentes-modelo.js) y el usuario lo revisa.

// ---------- Nombres ----------
/** «García Márquez, Gabriel», «Gabriel García», «{Universidad Autónoma de Santo Domingo}» → nombre CSL. */
export function nombreDeTexto(s) {
  const t = String(s || '').trim();
  if (!t) return null;
  if (/^\{.*\}$/.test(t)) return { literal: t.slice(1, -1).trim() }; // BibTeX: entre llaves = institución
  const partes = t.split(',').map((x) => x.trim()).filter(Boolean);
  if (partes.length >= 2) return { family: partes[0], given: partes.slice(1).join(', ') };
  const pal = t.split(/\s+/);
  if (pal.length === 1) return { literal: t };
  return { family: pal.at(-1), given: pal.slice(0, -1).join(' ') };
}
const nombreATexto = (n) => (n.literal ? `{${n.literal}}` : [n.family, n.given].filter(Boolean).join(', '));

// ---------- LaTeX mínimo de BibTeX ----------
const ACENTOS = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', c: '\u0327', '=': '\u0304', '.': '\u0307', u: '\u0306', v: '\u030c' };
export function deLatex(s) {
  let t = String(s);
  t = t.replace(/\\([`'^"~=.]|[cuv](?=[\s{]))\s*\{?\\?([A-Za-z])\}?/g, (m, a, l) => (l === 'i' ? 'i' : l) + (ACENTOS[a] || ''));
  t = t.replace(/\\ss\b\s?/g, 'ß').replace(/\\o\b\s?/g, 'ø').replace(/\\aa\b\s?/g, 'å').replace(/\\ae\b\s?/g, 'æ');
  t = t.replace(/\\([&%$#_{}])/g, '$1').replace(/---/g, '—').replace(/--/g, '–').replace(/``|''/g, '"').replace(/~/g, '\u00a0');
  t = t.replace(/\\(?:textit|emph|textbf|textrm|textsc|mkbibitalic)\s*\{([^{}]*)\}/g, '$1').replace(/[{}]/g, '');
  return t.normalize('NFC').replace(/\s+/g, ' ').trim();
}
const aLatex = (s) => String(s).replace(/([&%$#_])/g, '\\$1').replace(/[{}]/g, '');

// ---------- BibTeX ----------
const TIPO_BIB = { article: 'article-journal', book: 'book', inbook: 'chapter', incollection: 'chapter', inproceedings: 'paper-conference', conference: 'paper-conference', proceedings: 'book', phdthesis: 'thesis', mastersthesis: 'thesis', thesis: 'thesis', techreport: 'report', report: 'report', manual: 'book', booklet: 'book', online: 'webpage', electronic: 'webpage', www: 'webpage', webpage: 'webpage', video: 'motion_picture', movie: 'motion_picture', inreference: 'entry-encyclopedia', misc: 'article', unpublished: 'article' };
const BIB_DE_TIPO = { 'article-journal': 'article', 'article-magazine': 'article', 'article-newspaper': 'article', book: 'book', chapter: 'incollection', 'paper-conference': 'inproceedings', thesis: 'phdthesis', report: 'techreport', webpage: 'online', motion_picture: 'misc', 'entry-encyclopedia': 'inreference', article: 'misc' };
const MESES = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12, ene: 1, abr: 4, ago: 8, dic: 12 };

/** Entradas de un .bib → [{ clave, tipo, campos }] (texto crudo de cada campo, sin LaTeX resuelto). */
export function leerBib(texto) {
  const out = []; const s = String(texto); let i = 0;
  while ((i = s.indexOf('@', i)) !== -1) {
    const m = /^@\s*([A-Za-z]+)\s*([{(])/.exec(s.slice(i));
    if (!m) { i++; continue; }
    const tipo = m[1].toLowerCase(); const cierre = m[2] === '{' ? '}' : ')';
    let j = i + m[0].length; let prof = 1; const ini = j;
    while (j < s.length && prof > 0) { const c = s[j]; if (c === '{' || (c === '(' && cierre === ')')) prof++; else if (c === '}' || (c === ')' && cierre === ')')) prof--; j++; }
    const cuerpo = s.slice(ini, j - 1); i = j;
    if (['comment', 'preamble', 'string'].includes(tipo)) continue;
    const coma = cuerpo.indexOf(',');
    const clave = (coma === -1 ? cuerpo : cuerpo.slice(0, coma)).trim();
    const campos = {}; let k = coma === -1 ? cuerpo.length : coma + 1;
    while (k < cuerpo.length) {
      const mc = /^\s*([A-Za-z][\w:-]*)\s*=\s*/.exec(cuerpo.slice(k));
      if (!mc) break;
      k += mc[0].length; let valor = '';
      const partes = [];
      for (;;) {
        const c = cuerpo[k];
        if (c === '{') { let p = 1; let x = k + 1; while (x < cuerpo.length && p > 0) { if (cuerpo[x] === '{') p++; else if (cuerpo[x] === '}') p--; x++; } partes.push(cuerpo.slice(k + 1, x - 1)); k = x; }
        else if (c === '"') { let x = k + 1; let p = 0; while (x < cuerpo.length && !(cuerpo[x] === '"' && p === 0)) { if (cuerpo[x] === '{') p++; else if (cuerpo[x] === '}') p--; x++; } partes.push(cuerpo.slice(k + 1, x)); k = x + 1; }
        else { const mv = /^[\w.:-]+/.exec(cuerpo.slice(k)); if (mv) { partes.push(mv[0]); k += mv[0].length; } }
        const mm = /^\s*#\s*/.exec(cuerpo.slice(k)); if (mm) { k += mm[0].length; continue; }
        break;
      }
      valor = partes.join('');
      campos[mc[1].toLowerCase()] = valor;
      const sig = /^\s*,?/.exec(cuerpo.slice(k)); k += sig[0].length;
    }
    out.push({ clave, tipo, campos });
  }
  return out;
}

function nombresBib(v) {
  // « and » separa autores, salvo dentro de llaves.
  const lista = []; let prof = 0; let actual = '';
  const tokens = String(v).split(/(\s+and\s+|[{}])/i);
  for (const t of tokens) {
    if (t === '{') prof++; else if (t === '}') prof--;
    if (prof === 0 && /^\s+and\s+$/i.test(t)) { lista.push(actual); actual = ''; } else actual += t;
  }
  lista.push(actual);
  return lista.map((x) => x.trim()).filter(Boolean).map((x) => {
    const inst = /^\{[^{}]*\}$/.test(x);
    const n = nombreDeTexto(inst ? `{${deLatex(x)}}` : deLatex(x));
    return n;
  }).filter(Boolean);
}

export function deBibtex(texto) {
  return leerBib(texto).map(({ clave, tipo, campos: c }) => {
    const t = TIPO_BIB[tipo] || 'article';
    const x = (k) => (c[k] != null ? deLatex(c[k]) : '');
    const it = { type: t === 'article' && c.url && !c.journal ? 'webpage' : t, _clave: clave };
    if (c.author) it.author = nombresBib(c.author);
    if (c.editor) it.editor = nombresBib(c.editor);
    if (c.translator) it.translator = nombresBib(c.translator);
    it.title = x('title');
    const contenedor = x('journal') || x('journaltitle') || x('booktitle') || x('howpublished');
    if (contenedor && !/^\\url/.test(c.howpublished || '')) it['container-title'] = contenedor;
    const anio = (x('year') || x('date')).match(/\d{4}/)?.[0];
    const fecha = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/.exec(x('date'));
    const mes = MESES[x('month').slice(0, 3).toLowerCase()] || Number(x('month')) || (fecha ? Number(fecha[2]) : 0);
    if (anio) it.issued = { 'date-parts': [[Number(anio), ...(mes ? [mes] : []), ...(fecha?.[3] ? [Number(fecha[3])] : [])]] };
    if (c.volume) it.volume = x('volume');
    if (c.number) it[t === 'report' ? 'number' : 'issue'] = x('number');
    if (c.issue) it.issue = x('issue');
    if (c.pages) it.page = x('pages').replace(/\s*[–—-]+\s*/g, '-');
    it.publisher = x('publisher') || x('school') || x('institution') || x('organization') || undefined;
    if (c.address || c.location) it['publisher-place'] = x('address') || x('location');
    if (c.edition) it.edition = x('edition');
    if (c.doi) it.DOI = x('doi');
    const url = (c.url || '').replace(/\\url\{([^}]*)\}/, '$1').trim() || (c.howpublished || '').match(/\\url\{([^}]*)\}/)?.[1];
    if (url) it.URL = url;
    if (c.isbn) it.ISBN = x('isbn');
    if (c.issn) it.ISSN = x('issn');
    if (c.urldate) it.accessed = x('urldate').slice(0, 10);
    if (tipo === 'mastersthesis') it.genre = 'Tesis de maestría';
    else if (tipo === 'phdthesis') it.genre = 'Tesis doctoral';
    else if (c.type) it.genre = x('type');
    if (c.note) it.note = x('note');
    if (c.abstract) it.abstract = x('abstract');
    for (const k of Object.keys(it)) if (it[k] === undefined || it[k] === '') delete it[k];
    return it;
  });
}

const anio = (csl) => csl.issued?.['date-parts']?.[0]?.[0];
const claveSegura = (s) => String(s || 'fuente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 30) || 'fuente';

export function aBibtex(items) {
  const usadas = new Map();
  return items.map((it) => {
    const primero = (it.author || it.editor || [])[0];
    let clave = `${claveSegura(primero?.family || primero?.literal || it.title?.split(' ')[0])}${anio(it) || ''}`;
    const veces = usadas.get(clave) || 0; usadas.set(clave, veces + 1);
    if (veces) clave += String.fromCharCode(97 + veces);
    const tipo = it.type === 'thesis' && /maestr|master/i.test(it.genre || '') ? 'mastersthesis' : BIB_DE_TIPO[it.type] || 'misc';
    const f = [];
    const pon = (k, v) => { if (v != null && v !== '') f.push(`  ${k} = {${v}}`); };
    for (const k of ['author', 'editor', 'translator']) if (it[k]?.length) pon(k, it[k].map(nombreATexto).map((n) => (n.startsWith('{') ? n : aLatex(n))).join(' and '));
    pon('title', it.title && `{${aLatex(it.title)}}`);
    const cont = it['container-title'] && aLatex(it['container-title']);
    pon(tipo === 'article' ? 'journal' : ['incollection', 'inproceedings'].includes(tipo) ? 'booktitle' : tipo === 'online' || tipo === 'misc' ? 'howpublished' : 'journal', cont);
    pon('year', anio(it));
    const dp = it.issued?.['date-parts']?.[0] || [];
    if (dp[1]) pon('month', dp[1]);
    if (dp[2]) pon('date', `${dp[0]}-${String(dp[1]).padStart(2, '0')}-${String(dp[2]).padStart(2, '0')}`); // biblatex: así no se pierde el día
    pon('volume', it.volume); pon(it.type === 'report' ? 'number' : 'number', it.issue || it.number);
    pon('pages', it.page && it.page.replace(/\s*[-–]\s*/, '--'));
    pon(tipo === 'phdthesis' || tipo === 'mastersthesis' ? 'school' : tipo === 'techreport' ? 'institution' : 'publisher', it.publisher && aLatex(it.publisher));
    pon('address', it['publisher-place'] && aLatex(it['publisher-place']));
    pon('edition', it.edition); pon('doi', it.DOI); pon('url', it.URL); pon('isbn', it.ISBN); pon('issn', it.ISSN);
    const acc = it.accessed?.['date-parts']?.[0]; if (acc) pon('urldate', acc.map((v, i) => (i ? String(v).padStart(2, '0') : v)).join('-'));
    if (it.genre && !['phdthesis', 'mastersthesis'].includes(tipo)) pon('type', aLatex(it.genre));
    pon('note', it.note && aLatex(it.note));
    return `@${tipo}{${clave},\n${f.join(',\n')}\n}`;
  }).join('\n\n') + '\n';
}

// ---------- RIS ----------
const TIPO_RIS = { JOUR: 'article-journal', JFULL: 'article-journal', EJOUR: 'article-journal', BOOK: 'book', EBOOK: 'book', CHAP: 'chapter', ECHAP: 'chapter', CONF: 'paper-conference', CPAPER: 'paper-conference', THES: 'thesis', RPRT: 'report', ELEC: 'webpage', WEB: 'webpage', BLOG: 'webpage', NEWS: 'article-newspaper', MGZN: 'article-magazine', VIDEO: 'motion_picture', MPCT: 'motion_picture', ENCYC: 'entry-encyclopedia', DICT: 'entry-encyclopedia', GEN: 'article' };
const RIS_DE_TIPO = { 'article-journal': 'JOUR', book: 'BOOK', chapter: 'CHAP', 'paper-conference': 'CPAPER', thesis: 'THES', report: 'RPRT', webpage: 'ELEC', 'article-newspaper': 'NEWS', 'article-magazine': 'MGZN', motion_picture: 'VIDEO', 'entry-encyclopedia': 'ENCYC', article: 'GEN' };
const fechaRis = (v) => { const m = /^(\d{4})(?:[/-](\d{1,2})?(?:[/-](\d{1,2}))?)?/.exec(String(v).trim()); return m ? { 'date-parts': [[+m[1], ...(m[2] ? [+m[2]] : []), ...(m[2] && m[3] ? [+m[3]] : [])]] } : undefined; };

export function deRis(texto) {
  const items = []; let it = null; let sp = '', ep = '';
  for (const linea of String(texto).replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = /^([A-Z][A-Z0-9])  -\s?(.*)$/.exec(linea);
    if (!m) continue;
    const [, tag, v0] = m; const v = v0.trim();
    if (tag === 'TY') { it = { type: TIPO_RIS[v] || 'article' }; sp = ep = ''; continue; }
    if (!it) continue;
    if (tag === 'ER') { if (sp) it.page = ep ? `${sp}-${ep}` : sp; items.push(it); it = null; continue; }
    // En RIS las personas van «Apellido, Nombre»; sin coma es una institución (no se parte).
    const lista = (k) => { const n = v.includes(',') ? nombreDeTexto(v) : v ? { literal: v } : null; if (n) (it[k] ||= []).push(n); };
    switch (tag) {
      case 'AU': case 'A1': lista('author'); break;
      case 'A2': case 'ED': lista('editor'); break;
      case 'A4': lista('translator'); break;
      case 'TI': case 'T1': it.title ||= v; break;
      case 'T2': case 'JO': case 'JF': case 'BT': case 'J2': case 'JA': it['container-title'] ||= v; break;
      case 'PY': case 'Y1': case 'DA': if (!it.issued || tag === 'DA') it.issued = fechaRis(v) || it.issued; break;
      case 'Y2': it.accessed = fechaRis(v); break;
      case 'VL': it.volume = v; break;
      case 'IS': it[it.type === 'report' ? 'number' : 'issue'] = v; break;
      case 'SP': sp = v; break;
      case 'EP': ep = v; break;
      case 'PB': it.publisher = v; break;
      case 'CY': case 'PP': it['publisher-place'] = v; break;
      case 'ET': it.edition = v; break;
      case 'SN': if (/^[\dX-]{10,17}$/i.test(v.replace(/\s/g, '')) && v.replace(/[^\dX]/gi, '').length >= 10) it.ISBN = v; else it.ISSN = v; break;
      case 'DO': it.DOI = v; break;
      case 'UR': case 'L2': it.URL ||= v; break;
      case 'M3': it.genre ||= v; break;
      case 'N1': it.note = v; break;
      case 'AB': case 'N2': it.abstract = v; break;
      default:
    }
  }
  return items;
}

export function aRis(items) {
  return items.map((it) => {
    const l = [`TY  - ${RIS_DE_TIPO[it.type] || 'GEN'}`];
    const pon = (t, v) => { if (v != null && v !== '') l.push(`${t}  - ${v}`); };
    for (const n of it.author || []) pon('AU', n.literal || [n.family, n.given].filter(Boolean).join(', '));
    for (const n of it.editor || []) pon('A2', n.literal || [n.family, n.given].filter(Boolean).join(', '));
    for (const n of it.translator || []) pon('A4', n.literal || [n.family, n.given].filter(Boolean).join(', '));
    pon('TI', it.title); pon('T2', it['container-title']);
    const d = it.issued?.['date-parts']?.[0];
    if (d) { pon('PY', d[0]); if (d.length > 1) pon('DA', `${d[0]}/${String(d[1]).padStart(2, '0')}/${d[2] ? String(d[2]).padStart(2, '0') : ''}`); }
    const a = it.accessed?.['date-parts']?.[0]; if (a) pon('Y2', a.map((v, i) => (i ? String(v).padStart(2, '0') : v)).join('/'));
    pon('VL', it.volume); pon('IS', it.issue || it.number);
    const [sp, ep] = String(it.page || '').split(/\s*[-–]\s*/); pon('SP', sp); pon('EP', ep);
    pon('PB', it.publisher); pon('CY', it['publisher-place']); pon('ET', it.edition);
    pon('SN', it.ISBN || it.ISSN); pon('DO', it.DOI); pon('UR', it.URL); pon('M3', it.genre); pon('N1', it.note);
    l.push('ER  - ');
    return l.join('\r\n');
  }).join('\r\n\r\n') + '\r\n';
}

// ---------- CSL JSON ----------
export function deCslJson(texto) {
  const j = JSON.parse(String(texto).replace(/^\uFEFF/, ''));
  const lista = Array.isArray(j) ? j : Array.isArray(j?.items) ? j.items : [j];
  return lista.filter((x) => x && typeof x === 'object');
}
export const aCslJson = (items) => `${JSON.stringify(items.map(({ id, ...r }) => ({ id, ...r })), null, 2)}\n`;

/** Detecta el formato por la extensión y, si no, por el contenido. */
export function formatoDe(nombre, texto) {
  const ext = /\.([a-z]+)$/i.exec(nombre || '')?.[1]?.toLowerCase();
  if (ext === 'bib' || ext === 'bibtex') return 'bibtex';
  if (ext === 'ris') return 'ris';
  if (ext === 'json') return 'csljson';
  const t = String(texto).trimStart();
  if (t.startsWith('[') || t.startsWith('{')) return 'csljson';
  if (/^TY {2}- /m.test(t)) return 'ris';
  if (/@\s*[a-z]+\s*[{(]/i.test(t)) return 'bibtex';
  return null;
}
export function importar(nombre, texto) {
  const f = formatoDe(nombre, texto);
  if (f === 'bibtex') return { formato: 'BibTeX', items: deBibtex(texto) };
  if (f === 'ris') return { formato: 'RIS', items: deRis(texto) };
  if (f === 'csljson') return { formato: 'CSL JSON', items: deCslJson(texto) };
  throw Object.assign(new Error('No reconozco el formato: usa un archivo BibTeX (.bib), RIS (.ris) o CSL JSON (.json).'), { code: 'FORMATO' });
}
