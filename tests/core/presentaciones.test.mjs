// Presentaciones (js/engines/presentaciones/*, js/engines/pdf/presentacion.js; CONTEXT §9.14, ADR-022).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerPresentacion, tramos, recursosDe } from '../../js/engines/presentaciones/markdown.js';
import { maquetarPresentacion, maquetarDiapositiva, envolver, svgDiapositiva, ancho, ASPECTOS } from '../../js/engines/presentaciones/maquetar.js';
import { tokensLinea } from '../../js/engines/presentaciones/resaltado.js';
import { presentacionHtml } from '../../js/engines/presentaciones/html.js';
import { crearPresentacionPdf } from '../../js/engines/pdf/presentacion.js';
import { cargarPdfLib } from '../../js/engines/pdf/motores.js';
import { iniciar, renderizar } from '../../js/engines/ecuaciones/render.js';

const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

test('Markdown: separadores, bloques, notas (Notas: y <!-- -->) y código con --- dentro', () => {
  const p = leerPresentacion('# Portada\nSubtítulo\n\n---\n## Lista\n- uno\n  - dos\n1. tres\n\nNotas:\nDecir esto.\n***\n```js\nconst a = 1;\n---\n```\n<!-- nota\nlarga -->\n\n$$\nx^2\n$$\n![Gato](img-1)\n> cita *bonita*');
  assert.equal(p.diapositivas.length, 3); assert.deepEqual(p.errores, []);
  const [a, b, c] = p.diapositivas;
  assert.deepEqual(a.bloques.map((x) => x.t), ['titulo', 'parrafo']);
  assert.deepEqual(b.bloques.map((x) => x.t), ['titulo', 'lista', 'lista']); assert.deepEqual(b.bloques[1].items.map((x) => x.nivel), [1, 2]); assert.equal(b.notas, 'Decir esto.');
  assert.deepEqual(c.bloques.map((x) => x.t), ['codigo', 'formula', 'imagen', 'cita']); assert.equal(c.bloques[0].texto, 'const a = 1;\n---'); assert.equal(c.notas, 'nota\nlarga');
  assert.deepEqual(recursosDe(p), { imagenes: ['img-1'], formulas: ['x^2'] });
  assert.match(leerPresentacion('```\nsin cerrar').errores[0].texto, /no se cierra/);
});

test('tramos: negrita, cursiva, código, escapes y casos que no deben activarse', () => {
  assert.deepEqual(tramos('a **b** *c* `d`').map((r) => [r.texto, r.neg, r.ita, r.mono]), [['a ', false, false, false], ['b', true, false, false], [' ', false, false, false], ['c', false, true, false], [' ', false, false, false], ['d', false, false, true]]);
  assert.equal(tramos('2 ** 3 y a * b').length, 1, 'sin cierre no hay negrita ni cursiva');
  assert.equal(tramos('mi_variable_larga').length, 1); assert.equal(tramos('\\*literal\\*')[0].texto, '*literal*');
});

test('envolver: ninguna línea pasa del ancho; las palabras largas se cortan', () => {
  const runs = tramos('La **fotosíntesis** convierte la energía de la luz en energía química dentro de los cloroplastos de las plantas verdes');
  const ls = envolver(runs, 26, 400);
  assert.ok(ls.length >= 3);
  for (const l of ls) { const u = l[l.length - 1]; assert.ok(u.dx + ancho(u.texto, 26, u.fuente) <= 400.5); }
  const larga = envolver(tramos('x'.repeat(200)), 26, 300); assert.ok(larga.length > 1);
});

test('resaltado: claves, cadenas, comentarios y números en JS, Python y SQL', () => {
  const t = (l, g) => tokensLinea(l, g).map((x) => `${x.tipo}:${x.texto}`);
  assert.deepEqual(t('const a = "x"; // ok', 'js'), ['clave:const', 'texto: a = ', 'cadena:"x"', 'texto:; ', 'comentario:// ok']);
  assert.deepEqual(t('def f(n): return 2 # doble', 'python'), ['clave:def', 'texto: f(n): ', 'clave:return', 'texto: ', 'numero:2', 'texto: ', 'comentario:# doble']);
  assert.deepEqual(t('SELECT x FROM t', 'sql'), ['clave:SELECT', 'texto: x ', 'clave:FROM', 'texto: t']);
  assert.deepEqual(t('texto sin lenguaje', ''), ['texto:texto sin lenguaje']);
});

test('aceptación: 15 diapositivas con imágenes, código y una fórmula → PDF del tamaño exacto, sin cortes; y HTML autónomo', async () => {
  const MJ = await iniciar(); const partes = ['# Fotosíntesis\nBiología · Grupo 3'];
  for (let i = 1; i < 15; i++) partes.push(`# Tema ${i}\n${i % 3 === 0 ? '![Hoja](img-1)' : i % 3 === 1 ? '```python\nfor l in [100, 500]:\n    print(l * 2)  # μmol\n```' : '$$\\int_0^1 \\frac{x^2}{\\sqrt{1+x^3}}\\,dx$$'}\n- Punto con **negrita** y texto bastante largo para que tenga que partirse en dos líneas\n- Otro punto\n\nNotas: decir ${i}`);
  const pres = leerPresentacion(partes.join('\n\n---\n\n')); assert.equal(pres.diapositivas.length, 15);
  const fs = {}; for (const tex of recursosDe(pres).formulas) fs[tex] = renderizar(MJ, tex, { tam: 32 });
  for (const aspecto of ['16:9', '4:3']) {
    const ds = maquetarPresentacion(pres, { aspecto, medidas: { formulas: fs, imagenes: { 'img-1': { w: 1600, h: 1200 } } } });
    assert.deepEqual(ds.flatMap((d) => d.avisos), [], aspecto);
    const [W, H] = ASPECTOS[aspecto];
    // Sin cortes: todo lo dibujado queda dentro de la diapositiva y por encima del pie.
    for (const d of ds) for (const f of d.figs) {
      if (f.t === 'linea') for (const r of f.runs) { assert.ok(r.x >= 0 && r.x + ancho(r.texto, f.tam, r.fuente) <= W - 40, `${aspecto} x ${r.texto}`); assert.ok(f.y <= H - 10 && f.y >= f.tam, `${aspecto} y ${f.y}`); }
      if (f.t === 'imagen' || f.t === 'formula') assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= W && f.y + f.h <= H - 40, `${aspecto} ${f.t}`);
    }
    assert.ok(ds.some((d) => d.figs.some((f) => f.t === 'imagen')) && ds.some((d) => d.figs.some((f) => f.t === 'formula')));
    const rec = { formulas: Object.fromEntries(Object.keys(fs).map((k) => [k, { png: PNG }])), imagenes: { 'img-1': { bytes: PNG, tipo: 'image/png' } } };
    const { bytes, avisos } = await crearPresentacionPdf(ds, rec, { titulo: 'Fotosíntesis' }); assert.deepEqual(avisos, []);
    const L = await cargarPdfLib(); const doc = await L.PDFDocument.load(bytes); assert.equal(doc.getPageCount(), 15);
    for (const pg of doc.getPages()) assert.deepEqual([pg.getWidth(), pg.getHeight()], [W, H]);
    assert.ok(bytes.length < 80_000, `${bytes.length} B`);
    const svgs = ds.map((d, i) => svgDiapositiva(d, { formulas: fs, imagenes: { 'img-1': { url: 'data:image/png;base64,AAAA' } } }, { id: `d${i}` }));
    assert.ok(svgs.every((s) => !/foreignObject/.test(s)));
    const html = presentacionHtml(svgs, { titulo: 'Fotosíntesis <x>', notas: ds.map((d) => d.notas), aspecto });
    assert.ok(!/(src|href)="https?:/.test(html), 'sin red'); assert.equal((html.match(/<section class="d"/g) || []).length, 15);
    assert.match(html, /<title>Fotosíntesis &lt;x&gt;<\/title>/); assert.match(html, /<aside class="n">decir 1<\/aside>/);
  }
});

test('una diapositiva que no cabe baja la letra y, si ni así, avisa; la portada se genera con los datos del perfil', () => {
  const mucho = leerPresentacion(`# Mucho\n${Array.from({ length: 12 }, (_, i) => `- Punto ${i}`).join('\n')}`).diapositivas[0];
  const m = maquetarDiapositiva(mucho, { numero: 2, total: 3 }); assert.ok(m.escala < 1); assert.deepEqual(m.avisos, []);
  const demasiado = leerPresentacion(`# Demasiado\n${Array.from({ length: 40 }, (_, i) => `- Punto ${i}`).join('\n')}`).diapositivas[0];
  assert.match(maquetarDiapositiva(demasiado, { numero: 4 }).avisos[0], /Diapositiva 4: no cabe/);
  const ds = maquetarPresentacion(leerPresentacion('# Hola\n- a'), { portada: { titulo: 'Mi trabajo', subtitulo: 'Química', nombre: 'Ana', fecha: '31 de diciembre de 2026' } });
  assert.equal(ds.length, 2); assert.equal(ds[0].tipo, 'portada');
  const textos = ds[0].figs.filter((f) => f.t === 'linea').map((f) => f.runs.map((r) => r.texto).join(''));
  assert.deepEqual(textos, ['Mi trabajo', 'Química', 'Ana · 31 de diciembre de 2026']);
  assert.match(maquetarDiapositiva(leerPresentacion('# X\n![a](img-9)').diapositivas[0], { numero: 1 }).avisos[0], /no encuentro la imagen «img-9»/);
});
