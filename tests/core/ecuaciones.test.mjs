// Ecuaciones (js/engines/ecuaciones/*; CONTEXT §9.15, ADR-021). MathJax 3.2.2 vendorizado, sin DOM (liteDOM).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iniciar, renderizar, traducirError, PLACEHOLDER } from '../../js/engines/ecuaciones/render.js';
import { GRUPOS, insertar, siguienteCasilla, casillasVacias } from '../../js/engines/ecuaciones/plantillas.js';

const MJ = await iniciar();

test('aceptación: integral con límites y fracciones → SVG de trazos (sin foreignObject ni estilos en línea) y MathML', () => {
  const tex = String.raw`\int_{0}^{\infty} \frac{x^{2}}{e^{x}-1}\,dx = \frac{\pi^{4}}{15}`;
  const t0 = performance.now(); const r = renderizar(MJ, tex, { tam: 48 }); const ms = performance.now() - t0;
  assert.equal(r.error, null); assert.ok(ms < 200, `${ms} ms`);
  assert.match(r.svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="\d+" height="\d+" viewBox="[-\d. ]+" role="img"/);
  assert.ok(!/foreignObject|style=/.test(r.svg), 'sin foreignObject ni style=');
  assert.ok((r.svg.match(/<path /g) || []).length > 10, 'glifos como trazos');
  assert.ok(r.ancho > 300 && r.ancho < 800 && r.alto > 100 && r.alto < 250, `${r.ancho}×${r.alto}`);
  assert.match(r.svg, /<title>\\int_\{0\}/); assert.match(r.mathml, /^<math xmlns="http:\/\/www.w3.org\/1998\/Math\/MathML" display="block">/);
  assert.match(r.mathml, /<msubsup>/); assert.match(r.mathml, /<mfrac>/); assert.ok(!/data-mjx/.test(r.mathml));
});

test('tamaño, color y fondo: el doble de letra da el doble de px; currentColor se reemplaza; fondo opcional', () => {
  const a = renderizar(MJ, 'x^2 + y^2', { tam: 24 }), b = renderizar(MJ, 'x^2 + y^2', { tam: 48 });
  assert.ok(Math.abs(b.ancho / a.ancho - 2) < 0.1 && Math.abs(b.alto / a.alto - 2) < 0.15, `${a.ancho}/${b.ancho}`);
  const c = renderizar(MJ, 'x', { color: '#1f3a93', fondo: '#ffffff' });
  assert.ok(!/currentColor/.test(c.svg)); assert.match(c.svg, /fill="#1f3a93"/); assert.match(c.svg, /<rect [^>]*fill="#ffffff"\/>/);
  assert.ok(!/<rect /.test(renderizar(MJ, 'x').svg), 'transparente por omisión');
  assert.ok(renderizar(MJ, String.raw`\sum_{i=1}^{n} i`, { display: false }).alto < renderizar(MJ, String.raw`\sum_{i=1}^{n} i`).alto, 'en línea es más bajo');
});

test('errores en español, sin red (sin \\require ni autoload) y vacío', () => {
  assert.equal(renderizar(MJ, String.raw`\frac{1}{`).error, 'Falta cerrar una llave «}».');
  assert.equal(renderizar(MJ, String.raw`\foo + 1`).error, String.raw`Comando desconocido: \foo.`);
  assert.equal(renderizar(MJ, 'x^').error, 'Falta lo que va después de «^» o «_».');
  assert.equal(renderizar(MJ, 'a & b').error, '«&» solo va dentro de una matriz o de un entorno de alineación.');
  assert.match(renderizar(MJ, String.raw`\require{cancel} x`).error || '', /desconocido: \\require/);
  assert.equal(traducirError('Algo raro'), 'El LaTeX tiene un error: Algo raro');
  assert.deepEqual(renderizar(MJ, '   '), { svg: '', mathml: '', ancho: 0, alto: 0, error: null, vacio: true });
  // Lo que se escribe entra escapado en el SVG (atributo y título).
  const r = renderizar(MJ, String.raw`a < b \text{"<x>"}`); assert.equal(r.error, null); assert.ok(!/<x>/.test(r.svg));
});

test('las plantillas de los 7 grupos, como botón y una vez insertadas, se dibujan sin errores', () => {
  assert.deepEqual(GRUPOS.map((g) => g.id), ['basico', 'calculo', 'matrices', 'estadistica', 'griego', 'conjuntos', 'formulas']);
  let n = 0;
  for (const g of GRUPOS) for (const [et, ins, nombre] of g.items) {
    assert.ok(nombre && nombre.length > 1, 'nombre accesible');
    for (const t of [et, ins]) { const r = renderizar(MJ, t); assert.equal(r.error, null, `${nombre}: ${t}`); n++; }
  }
  assert.ok(n > 200, `${n}`);
});

test('insertar: lo seleccionado va a la primera casilla; el cursor salta a la siguiente; espacio tras un comando', () => {
  assert.deepEqual(insertar('a+b', 3, 3, String.raw`\frac{⬚}{⬚}`), { texto: String.raw`a+b\frac{⬚}{⬚}`, seleccion: [9, 10] });
  const r = insertar('x+1', 0, 3, String.raw`\frac{⬚}{⬚}`); assert.equal(r.texto, String.raw`\frac{x+1}{⬚}`); assert.deepEqual(r.seleccion, [11, 12]);
  assert.deepEqual(insertar('2x', 1, 1, String.raw`\alpha `), { texto: String.raw`2\alpha x`, seleccion: [8, 8] });
  assert.equal(insertar('2x', 1, 1, String.raw`\mathbb{R}`).texto, String.raw`2\mathbb{R}x`);
  assert.equal(insertar('ab', 1, 1, String.raw`\pi`).texto, String.raw`a\pi b`);
  const t = String.raw`\int_{⬚}^{⬚} ⬚`;
  assert.deepEqual(siguienteCasilla(t, 0), [6, 7]); assert.deepEqual(siguienteCasilla(t, 7), [10, 11]); assert.deepEqual(siguienteCasilla(t, 14), [6, 7], 'vuelve al principio');
  assert.equal(siguienteCasilla('x', 0), null); assert.equal(casillasVacias(t), 3); assert.equal(PLACEHOLDER, '⬚');
});
