// Fuentes y bibliografía (bloque 16): modelo, BibTeX/RIS/CSL JSON, motor CSL, .docx, net-guard DOI/ISBN y búsqueda.
// Uso: node --test tests/core/citas.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizarFuente, normalizarCSL, fechaCSL, claveDuplicado, clavesDuplicado, resumenCorto, textoBusqueda, TIPOS } from '../../js/core/fuentes-modelo.js';
import { deBibtex, aBibtex, deRis, aRis, deCslJson, aCslJson, importar, deLatex, nombreDeTexto, leerBib } from '../../js/engines/citas/formatos.js';
import { crearMotor, aTexto, aMarkdown, trozos } from '../../js/engines/citas/cite.js';
import { ESTILOS, estilo, ARCHIVOS_CSL } from '../../js/engines/citas/estilos.js';
import { docxDeBibliografia } from '../../js/engines/citas/docx.js';
import { normalizarDOI, normalizarISBN, urlMetadatos, consultarMetadatos, HOSTS_METADATOS, registroRed, permitirConsultas, consultasActivas } from '../../js/core/net-guard.js';
import { normalizar as normalizarAjustes } from '../../js/core/ajustes-modelo.js';
import { buscarDOI, buscarISBN } from '../../js/modules/citas/lookup.js';
import { readZip } from '../../js/core/zip.js';

const RAIZ = new URL('../../', import.meta.url).pathname;
const VEINTE = JSON.parse(fs.readFileSync(`${RAIZ}tests/fixtures/fuentes-20.json`, 'utf8'));
const LOCALES = Object.fromEntries(['es-ES', 'en-US'].map((l) => [l, fs.readFileSync(`${RAIZ}js/vendor/csl/locales-${l}.xml`, 'utf8')]));
const motor = (id) => { const e = estilo(id); return crearMotor({ styleXml: fs.readFileSync(`${RAIZ}js/vendor/csl/${e.csl}`, 'utf8'), locales: LOCALES, lang: e.lang }); };
globalThis.self ??= { location: { origin: 'http://localhost', href: 'http://localhost/' } };

// ---------- Modelo ----------
test('normalizar: tipos, nombres, fechas, textos y DOI limpios; sin título ni autor no hay fuente', () => {
  const f = normalizarFuente({ csl: { type: 'journal-article', title: '  Un\ttítulo  ', author: [{ family: 'Pérez', given: 'Ana' }, { given: 'Solo' }, {}, { literal: 'UASD' }], issued: '2024-03-15', DOI: 'https://doi.org/10.1/x', URL: 'ejemplo.org/a', foo: 'bar' }, etiquetas: ['Tesis', 'tesis', ' Cap 1 '], notas: 'nota' }, { nuevoId: () => 'f1' });
  assert.equal(f.id, 'f1'); assert.equal(f.csl.id, 'f1');
  assert.equal(f.csl.type, 'article', 'tipo desconocido → «Otro documento»');
  assert.equal(f.csl.title, 'Un título');
  assert.deepEqual(f.csl.author, [{ family: 'Pérez', given: 'Ana' }, { literal: 'Solo' }, { literal: 'UASD' }]);
  assert.deepEqual(f.csl.issued, { 'date-parts': [[2024, 3, 15]] });
  assert.equal(f.csl.DOI, '10.1/x'); assert.equal(f.csl.URL, 'https://ejemplo.org/a'); assert.equal(f.csl.foo, undefined);
  assert.deepEqual(f.etiquetas, ['tesis', 'cap 1']);
  assert.equal(normalizarFuente({ csl: { type: 'book' } }, { nuevoId: () => 'x' }), null);
  assert.equal(normalizarCSL({ type: 'post-weblog', title: 't' }, 'a').type, 'webpage');
  assert.deepEqual(fechaCSL({ 'date-parts': [[2020, 13, 40]] }), { 'date-parts': [[2020]] });
  assert.deepEqual(fechaCSL('s. f.'), { literal: 's. f.' });
  assert.equal(fechaCSL(''), null);
  assert.equal(TIPOS.length, 12);
});

test('duplicados, resumen corto y texto de búsqueda sin tildes', () => {
  assert.equal(claveDuplicado({ DOI: '10.1/ABC' }), 'doi:10.1/abc');
  assert.equal(claveDuplicado({ ISBN: '978-84-376-0494-7' }), 'isbn:9788437604947');
  assert.equal(claveDuplicado({ title: 'Cien años de soledad', issued: { 'date-parts': [[1967]] } }), claveDuplicado({ title: 'CIEN AÑOS de soledad.', issued: { 'date-parts': [[1967]] } }));
  const aMano = clavesDuplicado({ title: 'Cien años de soledad', issued: { 'date-parts': [[1967]] } });
  assert.ok(clavesDuplicado({ title: 'Cien años de soledad', ISBN: '9788437604947', issued: { 'date-parts': [[1967]] } }).some((k) => aMano.includes(k)), 'el mismo libro con y sin ISBN');
  assert.equal(resumenCorto({ author: [{ family: 'Pérez' }, { family: 'Gómez' }], issued: { 'date-parts': [[2014]] } }), 'Pérez y Gómez (2014)');
  assert.equal(resumenCorto({ author: [{ family: 'A' }, { family: 'B' }, { family: 'C' }] }), 'A et al. (s. f.)');
  assert.match(textoBusqueda(normalizarFuente({ csl: { title: 'Educación', author: [{ family: 'Núñez' }] }, etiquetas: ['Química'] }, { nuevoId: () => 'z' })), /nunez.*educacion.*quimica/);
});

// ---------- BibTeX / RIS / CSL JSON ----------
const BIB = String.raw`% comentario
@article{kucsko2013,
  author = {Kucsko, G. and Maurer, P. C. and {Universidad de Harvard}},
  title = {Nanometre-scale thermometry in a {Living} Cell},
  journal = "Nature", year = 2013, month = aug,
  volume = {500}, number = {7460}, pages = {54--58},
  doi = {10.1038/nature12373}
}
@book{garcia1967, author = {Gabriel Garc{\'\i}a M{\'a}rquez}, title = {Cien a\~nos de soledad},
  publisher = {Editorial Sudamericana}, address = {Buenos Aires}, year = {1967}, edition = {1}}
@mastersthesis{suarez2021, author = {Su\'arez, Mar\'ia}, title = {Energ\'ia solar \& escuelas}, school = {PUCMM}, year = {2021}}
@comment{nada}
@online{uasd, author = {{UASD}}, title = {Calendario}, url = {https://uasd.edu.do/c}, urldate = {2026-11-24}}`;

test('BibTeX: lee tipos, autores con «and» e instituciones, LaTeX, meses, páginas y fechas de consulta', () => {
  const its = deBibtex(BIB);
  assert.equal(its.length, 4);
  const [a, b, t, w] = its;
  assert.equal(a.type, 'article-journal');
  assert.deepEqual(a.author, [{ family: 'Kucsko', given: 'G.' }, { family: 'Maurer', given: 'P. C.' }, { literal: 'Universidad de Harvard' }]);
  assert.equal(a.title, 'Nanometre-scale thermometry in a Living Cell');
  assert.deepEqual(a.issued, { 'date-parts': [[2013, 8]] });
  assert.equal(a.page, '54-58'); assert.equal(a.issue, '7460'); assert.equal(a.DOI, '10.1038/nature12373');
  assert.deepEqual(b.author, [{ family: 'Márquez', given: 'Gabriel García' }], 'sin coma: apellido = última palabra (se avisa al revisar)');
  assert.equal(b.title, 'Cien años de soledad'); assert.equal(b['publisher-place'], 'Buenos Aires');
  assert.equal(t.type, 'thesis'); assert.equal(t.genre, 'Tesis de maestría'); assert.equal(t.publisher, 'PUCMM'); assert.equal(t.title, 'Energía solar & escuelas');
  assert.equal(w.type, 'webpage'); assert.deepEqual(w.author, [{ literal: 'UASD' }]); assert.equal(w.accessed, '2026-11-24');
  assert.equal(deLatex('Garc{\\\'\\i}a --- {\\"u}ber'), 'García — über');
  assert.deepEqual(nombreDeTexto('{Banco Central}'), { literal: 'Banco Central' });
  assert.equal(leerBib('@string{x = "y"} @misc{a, title = "A" # " B"}')[0].campos.title, 'A B');
});

test('BibTeX y RIS: exportar e importar conserva los datos de las 20 fuentes', () => {
  const limpios = VEINTE.map((x, i) => normalizarCSL(x, `id${i}`));
  const comparar = (de, nombre) => {
    const vuelta = de.map((x, i) => normalizarCSL(x, `id${i}`));
    assert.equal(vuelta.length, 20, nombre);
    for (let i = 0; i < 20; i++) {
      const o = limpios[i], v = vuelta[i];
      for (const k of ['title', 'container-title', 'volume', 'page', 'DOI', 'URL', 'ISBN', 'publisher', 'edition']) assert.equal(v[k], o[k], `${nombre} ${o.id} ${k}`);
      assert.deepEqual(v.author, o.author, `${nombre} ${o.id} autores`);
      assert.deepEqual(v.issued, o.issued, `${nombre} ${o.id} fecha`);
    }
  };
  comparar(deBibtex(aBibtex(limpios)), 'BibTeX');
  comparar(deRis(aRis(limpios)), 'RIS');
  comparar(deCslJson(aCslJson(limpios)), 'CSL JSON');
  assert.match(aBibtex(limpios), /@book\{GarciaMarquez1967,/);
  assert.match(aBibtex(limpios), /@book\{GarciaMarquez1985,/);
});

test('RIS: etiquetas habituales; importar detecta el formato o avisa', () => {
  const [r] = deRis('TY  - JOUR\r\nAU  - Pérez, Ana\r\nTI  - Título\r\nJO  - Revista\r\nPY  - 2020///\r\nSP  - 1\r\nEP  - 20\r\nSN  - 1234-5678\r\nDO  - 10.1/x\r\nER  - \r\n');
  assert.deepEqual(r, { type: 'article-journal', author: [{ family: 'Pérez', given: 'Ana' }], title: 'Título', 'container-title': 'Revista', issued: { 'date-parts': [[2020]] }, ISSN: '1234-5678', DOI: '10.1/x', page: '1-20' });
  assert.equal(importar('x.txt', 'TY  - BOOK\nTI  - A\nER  - ').formato, 'RIS');
  assert.equal(importar('refs.bib', BIB).items.length, 4);
  assert.equal(importar('a.json', '[{"type":"book","title":"T"}]').formato, 'CSL JSON');
  assert.throws(() => importar('nota.txt', 'hola'), /No reconozco el formato/);
});

// ---------- Motor CSL ----------
test('APA 7 (español): 20 fuentes de tipos distintos, ordenadas, con cursivas y «y» entre autores', () => {
  const m = motor('apa'); m.ponerItems(VEINTE);
  const bib = m.bibliografia();
  assert.equal(bib.length, 20);
  const textos = bib.map((b) => aTexto(b.html));
  const orden = [...textos].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  assert.deepEqual(textos, orden, 'orden alfabético');
  const kuc = bib.find((b) => b.id === 'art1').html;
  assert.match(kuc, /<i>Nature<\/i>, <i>500<\/i>\(7460\), 54–58/, 'revista y volumen en cursiva, número no');
  assert.match(bib.find((b) => /Metodología/.test(b.html)).html, /<i>Metodología de la investigación<\/i> \(6\.<sup>a<\/sup> ed\.\)/);
  assert.match(textos.find((t) => t.startsWith('Hernández')), /Fernández Collado, C\. y Baptista Lucio, P\./);
  assert.match(textos.find((t) => t.startsWith('Smith')), /Ward, K\./, '21 autores: APA 7 pone los 19 primeros, «…» y el último');
  assert.match(textos.find((t) => t.startsWith('Smith')), /…/);
  assert.match(textos.find((t) => t.startsWith('Khan')), /\[Video\]\. YouTube/);
  assert.equal(m.cita('art1'), '(Kucsko y Maurer, 2013)');
  assert.equal(m.cita(VEINTE.find((x) => x.title === 'Cien años de soledad').id, { narrativa: true, localizador: '12' }), 'García Márquez (1967, p. 12)');
});

test('todos los estilos del catálogo generan bibliografía y citas (incluidos APA 6 y APA 7 en inglés)', () => {
  for (const e of ESTILOS) {
    const m = motor(e.id); m.ponerItems(VEINTE.slice(0, 10));
    const bib = m.bibliografia(); assert.equal(bib.length, 10, e.id);
    assert.ok(m.cita('art1').length > 2, e.id);
  }
  const en = motor('apa-en'); en.ponerItems(VEINTE.slice(0, 3)); assert.match(aTexto(en.bibliografia().map((b) => b.html).join(' ')), /&/);
  const a6 = motor('apa6'); a6.ponerItems(VEINTE.slice(0, 10)); assert.match(aTexto(a6.bibliografia().map((b) => b.html).join('\n')), /Buenos Aires: Editorial Sudamericana/);
  const ieee = motor('ieee'); ieee.ponerItems(VEINTE.slice(0, 3)); assert.match(ieee.cita(VEINTE[1].id), /^\[2\]$/);
  assert.match(aTexto(ieee.bibliografia()[0].html), /^\[1\] /, 'IEEE: número y texto separados');
  assert.ok(ARCHIVOS_CSL.every((f) => fs.existsSync(RAIZ + f)), 'todos los archivos del catálogo existen');
});

test('HTML de citeproc → texto, Markdown y trozos', () => {
  const h = 'Kucsko, G. y Maurer, P. C. (2013). Nanometre-scale. <i>Nature</i>, <i>500</i>(7460), 54&#8211;58. Smith &#38; Co.';
  assert.equal(aTexto(h), 'Kucsko, G. y Maurer, P. C. (2013). Nanometre-scale. Nature, 500(7460), 54–58. Smith & Co.');
  assert.equal(aMarkdown(h), 'Kucsko, G. y Maurer, P. C. (2013). Nanometre-scale. *Nature*, *500*(7460), 54–58. Smith & Co.');
  assert.equal(aTexto('(6.<sup>a</sup> ed.) 2.<sup>o</sup>'), '(6.ª ed.) 2.º');
  assert.deepEqual(trozos('a<i>b</i>c').map((x) => [x.t, x.i]), [['a', false], ['b', true], ['c', false]]);
});

// ---------- .docx ----------
test('.docx de la bibliografía: título centrado, sangría francesa, cursivas como formato y doble espacio en APA', async () => {
  const m = motor('apa'); m.ponerItems(VEINTE);
  const blob = docxDeBibliografia({ titulo: 'Referencias', entradas: m.bibliografia().map((b) => b.html), estilo: estilo('apa'), formato: { fuente: 'Arial', tamanoPt: 11, papel: 'a4' } });
  const partes = {}; for (const z of await readZip(blob)) partes[z.name] = await (await z.blob()).text();
  const doc = partes['word/document.xml'];
  assert.match(doc, /<w:pPr><w:jc w:val="center"\/><\/w:pPr><w:r><w:rPr><w:b\/><w:bCs\/><\/w:rPr><w:t>Referencias<\/w:t>/);
  assert.equal((doc.match(/<w:ind w:left="720" w:hanging="720"\/>/g) || []).length, 20);
  assert.match(doc, /<w:r><w:rPr><w:i\/><w:iCs\/><\/w:rPr><w:t xml:space="preserve">Nature<\/w:t><\/w:r>/);
  assert.match(doc, /<w:pgSz w:w="11906" w:h="16838"\/>/);
  assert.match(partes['word/styles.xml'], /w:ascii="Arial"[\s\S]*w:sz w:val="22"[\s\S]*w:line="480"/);
});

// ---------- Red: DOI/ISBN (ADR-007) ----------
test('DOI e ISBN: solo identificadores válidos; la URL lleva solo ese dato', () => {
  assert.equal(normalizarDOI('https://doi.org/10.1038/nature12373'), '10.1038/nature12373');
  assert.equal(normalizarDOI('doi: 10.1000/xyz'), '10.1000/xyz');
  assert.equal(normalizarDOI('Cien años de soledad'), null);
  assert.equal(normalizarISBN('84-376-0494-X'), '9788437604947');
  assert.equal(normalizarISBN('978-0-306-40615-7'), '9780306406157');
  assert.equal(normalizarISBN('978-0-306-40615-8'), null);
  assert.equal(new URL(urlMetadatos('crossref', '10.1038/nature12373')).origin, HOSTS_METADATOS.crossref);
  assert.throws(() => urlMetadatos('crossref', 'texto libre'), /no permitida/);
  assert.throws(() => urlMetadatos('otro', '10.1000/x'), /no permitida/);
});

test('consulta: exige un gesto del usuario, sin cookies ni Referer; 404 → null; 429 y caídas con mensaje claro', async () => {
  let visto = null;
  const ok = async (url, init) => { visto = { url, init }; return { ok: true, status: 200, json: async () => ({ ok: 1 }) }; };
  await assert.rejects(consultarMetadatos('crossref', '10.1000/x', { fetchImpl: ok }), (e) => e.code === 'NO_PEDIDA');
  // Apagadas en Ajustes › Red (CONTEXT §8.4): ni siquiera se intenta.
  let llamadas = 0; permitirConsultas(false);
  await assert.rejects(consultarMetadatos('crossref', '10.1000/x', { porElUsuario: true, fetchImpl: async () => { llamadas++; return { ok: true }; } }), (e) => e.code === 'DESACTIVADA' && /Ajustes › Red/.test(e.message));
  assert.equal(llamadas, 0); assert.equal(consultasActivas(), false); permitirConsultas(true);
  assert.equal(normalizarAjustes({}).datos.consultasExternas, true, 'activadas por defecto');
  assert.equal(normalizarAjustes({ datos: { consultasExternas: false } }).datos.consultasExternas, false);
  assert.deepEqual(await consultarMetadatos('crossref', '10.1000/x', { porElUsuario: true, fetchImpl: ok }), { ok: 1 });
  assert.equal(visto.init.credentials, 'omit'); assert.equal(visto.init.referrerPolicy, 'no-referrer'); assert.equal(visto.init.method, 'GET');
  assert.ok(registroRed().ultimas.some((r) => r.externa && r.host === new URL(HOSTS_METADATOS.crossref).host));
  assert.equal(await consultarMetadatos('crossref', '10.1000/x', { porElUsuario: true, fetchImpl: async () => ({ ok: false, status: 404 }) }), null);
  await assert.rejects(consultarMetadatos('crossref', '10.1000/x', { porElUsuario: true, fetchImpl: async () => ({ ok: false, status: 429 }) }), (e) => e.code === 'RATE_LIMIT');
  await assert.rejects(consultarMetadatos('crossref', '10.1000/x', { porElUsuario: true, fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }), (e) => e.code === 'NETWORK' && /a mano/.test(e.message));
});

test('búsqueda DOI: tipos de CrossRef traducidos, títulos sin HTML; ISBN: Open Library y, si no, Google Books', async () => {
  const crossref = { type: 'journal-article', title: ['La <i>Drosophila</i> en el Caribe'], 'container-title': ['Revista X'], author: [{ family: 'Pérez', given: 'A.' }], issued: { 'date-parts': [[2020]] }, extra: 'fuera' };
  const r = await buscarDOI('https://doi.org/10.1000/abc', { fetchImpl: async () => ({ ok: true, status: 200, json: async () => crossref }) });
  assert.equal(r.item.type, 'article-journal'); assert.equal(r.item.title, 'La Drosophila en el Caribe'); assert.equal(r.item['container-title'], 'Revista X');
  assert.equal(r.item.DOI, '10.1000/abc'); assert.equal(r.item.extra, undefined); assert.equal(r.fuente, 'CrossRef');
  await assert.rejects(buscarDOI('hola'), (e) => e.code === 'INVALIDO');
  const ol = { 'ISBN:9780306406157': { title: 'Libro', subtitle: 'Sub', authors: [{ name: 'Gabriel García Márquez' }], publishers: [{ name: 'Ed' }], publish_date: 'May 1990' } };
  const l = await buscarISBN('0-306-40615-2', { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ol }) });
  assert.deepEqual(l.item.author, [{ family: 'Márquez', given: 'Gabriel García' }]); assert.equal(l.item.title, 'Libro: Sub'); assert.deepEqual(l.item.issued, { 'date-parts': [[1990]] });
  let n = 0;
  const g = await buscarISBN('9780306406157', { fetchImpl: async () => (++n === 1 ? { ok: true, status: 200, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ items: [{ volumeInfo: { title: 'G', authors: ['Ana Pérez'], publishedDate: '2001-02-03' } }] }) }) });
  assert.equal(g.fuente, 'Google Books'); assert.deepEqual(g.item.issued, { 'date-parts': [[2001]] });
  assert.equal(await buscarISBN('9780306406157', { fetchImpl: async () => ({ ok: false, status: 404 }) }), null);
});
