// Portadas (bloque 15): maqueta, .docx y PDF. Uso: node --test tests/core/portada.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLANTILLAS, contenido, maquetar, partirLineas, fechaLarga, PAPEL_PT } from '../../js/engines/portada/modelo.js';
import { docxDePortada, esc } from '../../js/engines/portada/docx.js';
import { crearPortadaPdf, tipoImagen } from '../../js/engines/pdf/portada.js';
import { readZip } from '../../js/core/zip.js';

const DATOS = { titulo: 'Efectos del uso de redes sociales en el rendimiento académico', autor: 'María Peña', matricula: '2023-0456', universidad: 'Universidad Autónoma de Santo Domingo', facultad: 'Facultad de Humanidades', carrera: 'Escuela de Psicología', materia: 'Metodología de la Investigación', codigo: 'PSI-210', seccion: '04', profesor: 'Dr. José Ramírez', fecha: '2027-01-15', ciudad: 'Santo Domingo, D. N.' };
const FORMATO = { papel: 'carta', margenCm: 2.54, fuente: 'Times New Roman', tamanoPt: 12, interlineado: 2, alinear: 'centro' };
const medir = (s, t) => s.length * t * 0.5; // medida aproximada para probar la maqueta sin pdf-lib
const textos = (m) => m.elementos.filter((e) => e.tipo === 'texto').map((e) => e.texto);

test('fecha larga en español, sin zona horaria', () => {
  assert.equal(fechaLarga('2027-01-15'), '15 de enero de 2027');
  assert.equal(fechaLarga('2026-12-31'), '31 de diciembre de 2026');
  assert.equal(fechaLarga('2026-02-01'), '1 de febrero de 2026');
  assert.equal(fechaLarga(''), '');
  assert.equal(fechaLarga('mañana'), 'mañana');
});

test('APA 7: orden, negrita del título, 3 líneas antes, una en blanco y número de página', () => {
  const m = maquetar({ plantilla: 'apa', datos: DATOS, formato: FORMATO, medir });
  assert.deepEqual(textos(m), [DATOS.titulo, 'María Peña', 'Facultad de Humanidades, Universidad Autónoma de Santo Domingo', 'PSI-210: Metodología de la Investigación', 'Dr. José Ramírez', '15 de enero de 2027']);
  const [tit, autor, afil] = m.elementos;
  const lh = 12 * 1.15 * 2;
  assert.equal(tit.negrita, true); assert.equal(autor.negrita, false);
  assert.ok(Math.abs(tit.y - (72 + 3 * lh)) < 0.01, `título en ${tit.y}`);
  assert.ok(Math.abs(autor.antes - lh) < 0.01, 'una línea en blanco entre título y autor');
  assert.equal(afil.antes, 0);
  assert.equal(m.numeroPagina, true); assert.equal(m.interlineado, 2); assert.equal(m.desborda, false);
  assert.ok(m.elementos.every((e) => e.alinear === 'centro'));
});

test('APA sin facultad usa la carrera; sin código, solo la materia; campos vacíos no dejan renglones', () => {
  const m = maquetar({ plantilla: 'apa', datos: { ...DATOS, facultad: '', codigo: '', profesor: '  ' }, formato: FORMATO, medir });
  assert.deepEqual(textos(m).slice(2), ['Escuela de Psicología, Universidad Autónoma de Santo Domingo', 'Metodología de la Investigación', '15 de enero de 2027']);
});

test('universitaria: etiquetas solo si hay valor, universidad en mayúsculas, fecha y ciudad abajo', () => {
  const m = maquetar({ plantilla: 'generica', datos: { ...DATOS, profesor: '' }, formato: { ...FORMATO, interlineado: 1.5 }, medir });
  const t = textos(m);
  assert.equal(t[0], 'UNIVERSIDAD AUTÓNOMA DE SANTO DOMINGO');
  assert.ok(t.includes('Asignatura: Metodología de la Investigación (PSI-210)'));
  assert.ok(t.includes('Presentado por:') && t.includes('Matrícula: 2023-0456'));
  assert.ok(!t.includes('Presentado a:'), 'sin profesor no sale la etiqueta');
  const ultimo = m.elementos.at(-1);
  assert.equal(ultimo.texto, '15 de enero de 2027');
  const fondo = ultimo.y + ultimo.alto; const limite = PAPEL_PT.carta[1] - 72;
  assert.ok(fondo <= limite && fondo > limite - 20, `la fecha queda pegada al margen de abajo (${fondo} de ${limite})`);
  const tema = m.elementos.find((e) => e.texto === 'Tema:');
  assert.ok(tema.y > 250 && tema.y < 500, 'el bloque del centro queda en el centro');
});

test('con logo: el logo va primero, escalado a 3,2 cm de alto como mucho y centrado', () => {
  const m = maquetar({ plantilla: 'logo', datos: DATOS, formato: FORMATO, logo: { ancho: 400, alto: 300 }, medir });
  const [logo, uni] = m.elementos;
  assert.equal(logo.tipo, 'logo'); assert.equal(logo.y, 72);
  assert.ok(Math.abs(logo.alto - 90) < 0.01 && Math.abs(logo.ancho - 120) < 0.01);
  assert.ok(uni.y >= 72 + 90, 'el texto empieza debajo del logo');
  assert.equal(maquetar({ plantilla: 'logo', datos: DATOS, formato: FORMATO, logo: null, medir }).elementos[0].tipo, 'texto', 'sin logo, la plantilla sigue funcionando');
});

test('sobria: título 1,6 veces más grande; A4 cambia el tamaño de página', () => {
  const m = maquetar({ plantilla: 'sobria', datos: DATOS, formato: { ...FORMATO, papel: 'a4', interlineado: 1.5 }, medir });
  const tit = m.elementos.find((e) => e.texto === DATOS.titulo);
  assert.equal(tit.tam, 12 * 1.6); assert.equal(tit.negrita, true);
  assert.deepEqual([m.pagina.ancho, m.pagina.alto], PAPEL_PT.a4);
});

test('partir líneas: por palabras, y una palabra larguísima se corta', () => {
  assert.deepEqual(partirLineas('uno dos tres cuatro', 7 * 6, (s) => s.length * 6), ['uno dos', 'tres', 'cuatro']);
  assert.deepEqual(partirLineas('abcdefghij', 4, (s) => s.length), ['abcd', 'efgh', 'ij']);
  assert.deepEqual(partirLineas('hola', 100, (s) => s.length), ['hola']);
});

test('desborda: un título enorme no cabe en una página y se avisa', () => {
  const m = maquetar({ plantilla: 'generica', datos: { ...DATOS, titulo: 'palabra '.repeat(400) }, formato: FORMATO, medir });
  assert.equal(m.desborda, true);
  assert.equal(maquetar({ plantilla: 'generica', datos: DATOS, formato: FORMATO, medir }).desborda, false);
});

test('todas las plantillas con datos vacíos no fallan', () => {
  for (const p of PLANTILLAS) { const m = maquetar({ plantilla: p.id, datos: {}, formato: FORMATO, medir }); assert.equal(m.elementos.length, 0, p.id); }
  assert.ok(contenido('apa', DATOS).length === 1);
});

async function partes(blob) {
  const zs = await readZip(blob); const o = {};
  for (const z of zs) o[z.name] = new Uint8Array(await (await z.blob()).arrayBuffer());
  return o;
}
const txt = (u) => new TextDecoder().decode(u);

test('.docx: partes, página Carta, márgenes, fuente, interlineado doble, encabezado con PAGE (APA)', async () => {
  const m = maquetar({ plantilla: 'apa', datos: DATOS, formato: FORMATO, medir });
  const p = await partes(docxDePortada(m, { titulo: DATOS.titulo, autor: DATOS.autor }));
  for (const k of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/_rels/document.xml.rels', 'word/styles.xml', 'word/settings.xml', 'word/header1.xml', 'docProps/core.xml']) assert.ok(p[k], k);
  const doc = txt(p['word/document.xml']);
  assert.match(doc, /<w:pgSz w:w="12240" w:h="15840"\/>/);
  assert.match(doc, /<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/);
  assert.match(doc, /<w:headerReference w:type="default" r:id="rIdEncabezado"\/>/);
  assert.equal((doc.match(/<w:p>/g) || []).length, 6);
  assert.match(doc, /<w:spacing w:before="1656" w:after="0"\/><w:jc w:val="center"\/><w:rPr><w:b\/>/, 'título: 3 líneas dobles antes (3 × 27,6 pt) y en negrita');
  assert.match(txt(p['word/header1.xml']), /<w:instrText xml:space="preserve"> PAGE <\/w:instrText>/);
  assert.match(txt(p['word/styles.xml']), /w:ascii="Times New Roman"[\s\S]*<w:sz w:val="24"\/>[\s\S]*w:line="480" w:lineRule="auto"/);
  assert.match(txt(p['docProps/core.xml']), /<dc:title>Efectos del uso/);
});

test('.docx: escapa XML, A4, sin encabezado fuera de APA, logo como imagen relacionada', async () => {
  assert.equal(esc('a<b & "c"\u0001'), 'a&lt;b &amp; &quot;c&quot;');
  const m = maquetar({ plantilla: 'logo', datos: { ...DATOS, titulo: 'R&D <prueba>' }, formato: { ...FORMATO, papel: 'a4' }, logo: { ancho: 400, alto: 300 }, medir });
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  const p = await partes(docxDePortada(m, { logo: { bytes: png, tipo: 'png' } }));
  const doc = txt(p['word/document.xml']);
  assert.match(doc, /R&amp;D &lt;prueba&gt;/);
  assert.match(doc, /<w:pgSz w:w="11906" w:h="16838"\/>/);
  assert.ok(!p['word/header1.xml'] && !/headerReference/.test(doc));
  assert.match(doc, /<wp:extent cx="1524000" cy="1143000"\/>/, 'logo de 120 × 90 pt');
  assert.deepEqual([...p['word/media/logo.png']], [...png]);
  assert.match(txt(p['word/_rels/document.xml.rels']), /Id="rIdLogo"[^>]*Target="media\/logo.png"/);
  assert.match(txt(p['[Content_Types].xml']), /Extension="png" ContentType="image\/png"/);
});

test('PDF: una página Carta, texto con tildes y comillas, metadatos; letras fuera de WinAnsi → «?»', async () => {
  assert.equal(tipoImagen(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'jpeg');
  assert.equal(tipoImagen(new Uint8Array([1, 2, 3, 4])), null);
  const r = await crearPortadaPdf({ plantilla: 'generica', datos: { ...DATOS, titulo: 'El «caso» Ñandú — π' }, formato: { ...FORMATO, interlineado: 1.5 } });
  const L = await import('../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js');
  const d = await L.PDFDocument.load(r.bytes);
  assert.equal(d.getPageCount(), 1);
  assert.deepEqual(Object.values(d.getPage(0).getSize()), [612, 792]);
  assert.equal(d.getTitle(), 'El «caso» Ñandú — π'); assert.equal(d.getAuthor(), 'María Peña');
  assert.equal(r.sustituidos, 1, 'solo la π no está en WinAnsi');
  assert.equal(r.maqueta.desborda, false);
});
