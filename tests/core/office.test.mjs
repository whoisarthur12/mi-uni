// Bloque 29: motor de Office → PDF (ADR-023) con los documentos sintéticos de tests/fixtures/office.
// Si existe tests/real/office (documentos reales del dueño, fuera de git), también los convierte y compara páginas.
// Uso: node --test tests/core/office.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readZip } from '../../js/core/zip.js';
import { leerXml, hijo, buscar, texto } from '../../js/engines/office/xml.js';
import { abrirPaquete, leerDocx } from '../../js/engines/office/docx.js';
import { leerXlsx, formatearNumero, fechaDeSerie } from '../../js/engines/office/xlsx.js';
import { leerPptx } from '../../js/engines/office/pptx.js';
import { aTypst, diapositivasATypst, tieneEmoji } from '../../js/engines/office/typst.js';
import { familiaDe, sustituciones, FAMILIAS, METRICAS } from '../../js/engines/office/fuentes.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const FX = path.join(ROOT, 'tests/fixtures/office');
const paquete = async (f) => abrirPaquete(await readZip(new Blob([fs.readFileSync(f)])));

test('XML: entidades, CDATA, autocierre, prefijos y comentarios', () => {
  const r = leerXml('<?xml version="1.0"?><!-- c --><w:p a="x &amp; &#233;"><w:t xml:space="preserve"> A &lt;b&gt; </w:t><w:br/><![CDATA[<raw>]]></w:p>');
  assert.equal(r.n, 'w:p'); assert.equal(r.a.a, 'x & é');
  assert.equal(texto(hijo(r, 'w:t')), ' A <b> '); assert.ok(hijo(r, 'w:br')); assert.equal(r.c[2].t, '<raw>');
  assert.equal(buscar(leerXml('<a><b><c/></b><c/></a>'), 'c').length, 2);
});

test('Excel: formatos de número y fechas como los muestra Excel en RD', () => {
  assert.equal(formatearNumero(1234.5, '#,##0.00'), '1,234.50');
  assert.equal(formatearNumero(0.375, '0.0%'), '37.5%');
  assert.equal(formatearNumero(-5, '#,##0;(#,##0)'), '(5)');
  assert.equal(formatearNumero(42, 'General'), '42');
  assert.equal(formatearNumero(0.1 + 0.2, 'General'), '0.3');
  assert.equal(formatearNumero(1500, '"RD$"#,##0'), 'RD$1,500');
  assert.equal(fechaDeSerie(46387).toISOString().slice(0, 10), '2026-12-31');
  assert.equal(fechaDeSerie(59).toISOString().slice(0, 10), '1900-02-28'); // el 29-feb-1900 de Excel no existe
  assert.equal(formatearNumero(46387, 'dd/mm/yyyy'), '31/12/2026');
  assert.equal(formatearNumero(46387.75, 'h:mm'), '18:00');
});

test('fuentes: equivalencias y que cada familia tenga sus archivos y su métrica', () => {
  assert.deepEqual(familiaDe('Times New Roman'), { familia: 'Liberation Serif', tipo: 'métrica' });
  assert.deepEqual(familiaDe('Calibri'), { familia: 'Carlito', tipo: 'métrica' });
  assert.deepEqual(familiaDe('Garamond'), { familia: 'EB Garamond', tipo: 'parecida' });
  assert.equal(familiaDe('Aptos').familia, 'Carlito');
  assert.equal(familiaDe('Fuente Rarísima').tipo, 'sustituida');
  assert.deepEqual(sustituciones(['Arial', 'Arial', 'Liberation Sans']), ['Arial → Liberation Sans (mismas medidas)']);
  for (const [f, d] of Object.entries(FAMILIAS)) { assert.ok(METRICAS[f], f); for (const a of d.archivos) assert.ok(fs.existsSync(path.join(ROOT, a)), a); }
});

test('Word: estilos, listas numeradas, tabla con fusión, imagen, cabecera y pie con PAGE/NUMPAGES', async () => {
  const ri = await leerDocx(await paquete(path.join(FX, 'informe.docx')));
  assert.deepEqual([ri.pagina.w, ri.pagina.h, ri.pagina.izq], [612, 792, 72]);
  const ps = ri.bloques.filter((b) => b.t === 'p');
  assert.deepEqual(ps.filter((b) => b.marcador).map((b) => b.marcador.texto), ['•', '•', '1.', '2.', '3.']);
  const just = ps.find((b) => b.p.jc === 'justificado'); assert.equal(just.p.primera, 36); assert.equal(just.p.linea, 360);
  const tabla = ri.bloques.find((b) => b.t === 'tabla'); assert.equal(tabla.filas.length, 8); assert.equal(tabla.filas[7].celdas[0].span, 3); assert.ok(tabla.bordes);
  assert.equal(Object.keys(ri.imagenes).length, 1);
  assert.ok(ri.bloques.some((b) => b.t === 'salto'));
  assert.ok(ri.pie[0].runs.some((r) => r.campo === 'pagina') && ri.pie[0].runs.some((r) => r.campo === 'total'));
  assert.ok(tieneEmoji(ri));
  const ref = ps.find((b) => b.runs.some((r) => /Taiz/.test(r.texto || ''))); assert.equal(ref.p.colgante, 36);
});

test('Typst: el texto del documento nunca se interpreta como código (comillas, barras, #, $)', async () => {
  const ri = { tipo: 'docx', pagina: { w: 612, h: 792, arriba: 72, abajo: 72, izq: 72, der: 72 }, base: { fuente: 'Arial', sz: 11 }, imagenes: {}, avisos: [], fuentes: [],
    bloques: [{ t: 'p', p: {}, runs: [{ texto: '"); #panic("x") \\ $x$ #import "a"', sz: 11 }] }] };
  const src = aTypst(ri).fuente;
  assert.ok(src.includes('"\\"); #panic(\\"x\\") \\\\ $x$ #import \\"a\\""'), src.slice(-200));
  assert.ok(!/[^\\]"\); #panic/.test(src));
});

test('Excel: solo hojas visibles, valores guardados, fusión y aviso de fórmulas sin resultado', async () => {
  const a = await leerXlsx(await paquete(path.join(FX, 'hoja.xlsx')));
  assert.equal(a.cifras.hojas, 2); assert.ok(a.avisos.some((x) => /ocultas/.test(x)));
  const t = a.bloques.find((b) => b.t === 'tabla');
  const valores = t.filas.map((f) => f.celdas.map((c) => c.bloques[0].runs[0].texto));
  assert.deepEqual(valores[2], ['Enero', '1,000.00', '800.00', '200.00']);
  assert.equal(t.filas[0].celdas[0].span, 4);
  assert.deepEqual(valores[6].slice(0, 2), ['Avance', '37.5%']); assert.deepEqual(valores[7].slice(0, 2), ['Fecha', '31/12/2026']);
  assert.ok(!JSON.stringify(a.bloques).includes('no debe salir'));
  const b = await leerXlsx(await paquete(path.join(FX, 'hoja-sin-valores.xlsx')));
  assert.ok(b.avisos.some((x) => /sin resultado guardado/.test(x))); assert.equal(b.cifras.sinValor, 5);
});

test('PowerPoint: 4 diapositivas 4:3, título heredado del diseño, viñetas por nivel, imagen y tabla', async () => {
  const ri = await leerPptx(await paquete(path.join(FX, 'presentacion.pptx')));
  assert.deepEqual([ri.ancho, ri.alto, ri.diapositivas.length], [720, 540, 4]);
  const d2 = ri.diapositivas[1]; const titulo = d2.formas.find((f) => f.titulo);
  assert.equal(titulo.texto.parrafos[0].runs[0].texto, 'Qué necesita la planta'); assert.ok(titulo.caja.w > 500);
  const cuerpo = d2.formas.find((f) => f.t === 'forma' && !f.titulo);
  assert.deepEqual(cuerpo.texto.parrafos.map((p) => [p.nivel, p.vineta, p.runs[0].texto]), [[0, '•', 'Luz'], [1, '–', 'Solar o artificial'], [0, '•', 'Agua'], [0, '•', 'Dióxido de carbono']]);
  assert.ok(d2.notas);
  assert.ok(ri.diapositivas[2].formas.some((f) => f.t === 'img'));
  const tb = ri.diapositivas[3].formas.find((f) => f.t === 'tabla'); assert.equal(tb.filas.length, 3);
  assert.equal(tb.filas[0].celdas[0].texto.parrafos[0].runs[0].color, 'FFFFFF');
  assert.ok(diapositivasATypst(ri).fuente.split('#page(').length - 1 === 4);
});

test('compila con Typst (WASM) en Node: el informe sale en 3 páginas Carta', async () => {
  const { createTypstCompiler } = await import('../../js/vendor/typst.ts-0.7.0/compiler.mjs');
  const ri = await leerDocx(await paquete(path.join(FX, 'informe.docx')));
  const t = aTypst(ri, { emoji: false });
  const fuentes = [...t.familias].flatMap((f) => FAMILIAS[f].archivos).map((a) => new Uint8Array(fs.readFileSync(path.join(ROOT, a))));
  const cargar = async (_, { builder }) => { for (const x of fuentes) await builder.add_raw_font(x); }; cargar._kind = 'fontLoader'; cargar._preloadRemoteFontOptions = { assets: false };
  const cc = createTypstCompiler();
  const warn = console.warn; console.warn = () => {};
  try { await cc.init({ getModule: () => fs.readFileSync(path.join(ROOT, 'js/vendor/typst-ts-web-compiler-0.7.0/typst_ts_web_compiler_bg.wasm')), getWrapper: () => import('../../js/vendor/typst-ts-web-compiler-0.7.0/typst_ts_web_compiler.mjs'), beforeBuild: [cargar] }); } finally { console.warn = warn; }
  cc.addSource('/main.typ', t.fuente); for (const [k, v] of Object.entries(t.archivos)) cc.mapShadow(k, v);
  const r = await cc.compile({ mainFilePath: '/main.typ', format: 1, diagnostics: 'full' });
  assert.ok(r.result?.length > 10000, JSON.stringify(r).slice(0, 400));
  const L = await import('../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js');
  const d = await L.PDFDocument.load(r.result);
  assert.equal(d.getPageCount(), 3); assert.deepEqual([Math.round(d.getPage(0).getWidth()), Math.round(d.getPage(0).getHeight())], [612, 792]);
});

const REAL = path.join(ROOT, 'tests/real/office');
test('documentos reales del dueño (si están): se leen todos sin error', { skip: !fs.existsSync(REAL) && 'tests/real/office no está (fuera de git)' }, async () => {
  for (const f of fs.readdirSync(REAL).filter((x) => /\.(docx|xlsx|pptx)$/.test(x))) {
    const pq = await paquete(path.join(REAL, f));
    const ri = pq.existe('xl/workbook.xml') ? await leerXlsx(pq) : pq.existe('ppt/presentation.xml') ? await leerPptx(pq) : await leerDocx(pq);
    const src = ri.tipo === 'pptx' ? diapositivasATypst(ri).fuente : aTypst(ri).fuente;
    assert.ok(src.length > 200, f);
  }
});
