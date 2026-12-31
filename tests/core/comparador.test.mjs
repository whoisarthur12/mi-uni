// Comparador (js/engines/text/diff.js, informe.js, engines/pdf/informe-comparacion.js; CONTEXT §9.9, ADR-017).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { myers, comparar, unidadesPalabra, parrafosDe, parecido, emparejar } from '../../js/engines/text/diff.js';
import { informeHtml, resumen, textoOpciones } from '../../js/engines/text/informe.js';
import { crearInformePdf } from '../../js/engines/pdf/informe-comparacion.js';

/** Aplica las operaciones y comprueba que reconstruyen a y b; devuelve el número de ediciones. */
function ediciones(a, b, ops) {
  let i = 0, j = 0, d = 0;
  for (const [op, n] of ops) {
    if (op === '=') { for (let t = 0; t < n; t++) assert.equal(a[i++], b[j++]); }
    else if (op === '-') { i += n; d += n; } else { j += n; d += n; }
  }
  assert.equal(i, a.length); assert.equal(j, b.length);
  return d;
}

test('Myers: reconstruye las dos secuencias con el mínimo de ediciones (ejemplo del artículo y 3.000 al azar)', () => {
  assert.equal(ediciones([...'ABCABBA'], [...'CBABAC'], myers([...'ABCABBA'], [...'CBABAC'])), 5);
  // Fuerza bruta de la distancia de edición (solo inserciones y borrados) para comparar.
  const lcs = (a, b) => { const F = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0)); for (let x = 1; x <= a.length; x++) for (let y = 1; y <= b.length; y++) F[x][y] = a[x - 1] === b[y - 1] ? F[x - 1][y - 1] + 1 : Math.max(F[x - 1][y], F[x][y - 1]); return F[a.length][b.length]; };
  let r = 3; const azar = (n) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r % n; };
  for (let t = 0; t < 3000; t++) {
    const a = Array.from({ length: azar(12) }, () => String(azar(4))), b = Array.from({ length: azar(12) }, () => String(azar(4)));
    assert.equal(ediciones(a, b, myers(a, b)), a.length + b.length - 2 * lcs(a, b));
  }
  assert.deepEqual(myers([], []), []);
  assert.equal(myers([...'abcdef'], [...'uvwxyz'], 3), null, 'tope de ediciones');
});

test('unidades de palabra: signos aparte, espacios pegados; opciones de mayúsculas, signos y espacios', () => {
  const u = unidadesPalabra('Hola,  mundo.', { espacios: true });
  assert.deepEqual(u.map((x) => x.k), ['Hola', ',', 'mundo', '.']);
  assert.equal(u.map((x) => x.s).join(''), 'Hola,  mundo.', 'nada se pierde');
  assert.deepEqual(unidadesPalabra('Hola,  mundo.', { espacios: true, signos: true, mayusculas: true }).map((x) => x.k), ['hola', 'mundo']);
  assert.deepEqual(unidadesPalabra('a  b', { espacios: false }).map((x) => x.k), ['a', '   ', 'b'].map((k, i) => (i === 1 ? ' ' + '  ' : k)));
  assert.deepEqual(parrafosDe('uno\ndos\n\ntres', { saltos: true }), ['uno dos', 'tres']);
  assert.deepEqual(parrafosDe('uno\ndos\n\ntres', { saltos: false }), ['uno', 'dos', 'tres']);
});

test('compara por palabra: lo cambiado dentro de un párrafo, y párrafos nuevos y quitados aparte', () => {
  const A = 'El gato come pescado.\n\nSegundo igual.\nEste párrafo se borra entero.';
  const B = 'La gata come pescado fresco.\n\nSegundo igual.\nUno totalmente nuevo aquí.';
  const r = comparar(A, B);
  assert.deepEqual(r.bloques.map((b) => b.tipo), ['modificado', 'igual', 'eliminado', 'añadido']);
  assert.deepEqual(r.bloques[0].inline, [['-', 'El gato ', 1], ['+', 'La gata ', 1], ['=', 'come pescado '], ['+', 'fresco', 2], ['=', '.']]);
  assert.equal(r.cambios, 4);
  assert.deepEqual(r.bloques[0].a.map((s) => s[1]).join(''), 'El gato come pescado.', 'el lado anterior se lee entero');
  assert.deepEqual(r.bloques[0].b.map((s) => s[1]).join(''), 'La gata come pescado fresco.');
  assert.equal(r.stats.anadidas, 7); assert.equal(r.stats.eliminadas, 7); // 2 + 1 dentro del párrafo + 4 del nuevo; 2 + 5 del quitado
});

test('niveles oración y párrafo, y opciones que no cuentan como cambio', () => {
  const A = 'Primera oración. Segunda oración igual. Tercera.';
  const B = 'Primera oración cambiada. Segunda oración igual. Tercera.';
  const o = comparar(A, B, { nivel: 'oracion' });
  assert.deepEqual(o.bloques[0].inline.filter((s) => s[0] !== '=').map((s) => s.slice(0, 2)), [['-', 'Primera oración. '], ['+', 'Primera oración cambiada. ']]);
  const p = comparar(A, B, { nivel: 'parrafo' });
  assert.deepEqual(p.bloques[0].inline, [['-', A, 1], ['+', B, 1]]);
  assert.equal(comparar('Hola, Mundo.', 'hola mundo', { mayusculas: true, signos: true }).cambios, 0);
  assert.equal(comparar('Hola, Mundo.', 'hola mundo').cambios > 0, true);
  assert.equal(comparar('uno\ndos', 'uno dos', { saltos: true }).cambios, 0);
});

test('empareja cada párrafo editado con su nueva versión aunque se quiten y añadan otros alrededor', () => {
  assert.ok(parecido('el proceso de la fotosíntesis ocurre en la hoja', 'el proceso de la fotosíntesis ocurre en las hojas') > 0.7);
  assert.ok(parecido('el proceso de la fotosíntesis ocurre en la hoja', 'la célula de la planta tiene una pared de celulosa') < 0.25);
  const D = ['uno dos tres cuatro cinco', 'seis siete ocho nueve diez', 'once doce trece catorce quince'];
  const I = ['algo nuevo sin relación alguna', 'uno dos tres cuatro seis', 'once doce trece catorce dieciséis'];
  assert.deepEqual(emparejar(D, I), [[0, 1], [2, 2]]);
});

test('aceptación: dos versiones de 20.000 palabras en pocos segundos (aquí, en Node)', () => {
  let r = 7; const azar = (n) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r % n; };
  const V = 'el la de que y en los se del las un por con no una su para es al lo como más pero sus le ya fotosíntesis energía planta célula proceso análisis resultado estudio datos método luz agua hoja raíz'.split(' ');
  const ps = []; let w = 0;
  while (w < 20000) { const n = 80 + azar(100); ps.push(Array.from({ length: n }, () => V[azar(V.length)]).join(' ') + '.'); w += n; }
  const B = ps.map((p) => p.split(' ').map((x) => (azar(100) < 5 ? V[azar(V.length)] : x)).join(' ')).filter((_, i) => i % 40 !== 7);
  B.splice(10, 0, 'Un párrafo nuevo del todo.');
  const t0 = Date.now(); const c = comparar(ps.join('\n'), B.join('\n')); const ms = Date.now() - t0;
  assert.ok(ms < 3000, `${ms} ms`);
  assert.equal(c.stats.parrafos.anadidos, 1);
  assert.equal(c.stats.parrafos.eliminados, Math.floor((ps.length - 8) / 40) + 1);
  assert.ok(c.stats.porcentaje > 3 && c.stats.porcentaje < 12, `${c.stats.porcentaje} %`);
});

test('informe: resumen, opciones, HTML autónomo escapado y PDF que abre', async () => {
  const r = comparar('Hola <mundo> & más.', 'Hola <gente> & más.');
  const rs = resumen(r);
  assert.deepEqual(rs.cifras[3], ['1', 'cambio']);
  assert.equal(textoOpciones({ nivel: 'oracion', mayusculas: true, espacios: true }), 'Por oración, sin contar mayúsculas y espacios repetidos.');
  const html = informeHtml(r, { nombreA: 'v1.docx', nombreB: 'v2.docx', opciones: { nivel: 'palabra' } });
  assert.match(html, /^<!DOCTYPE html>/); assert.match(html, /<del>mundo<\/del><ins>gente<\/ins>/); assert.match(html, /Hola &lt;/);
  assert.doesNotMatch(html, /<script|https?:\/\//, 'sin scripts ni enlaces externos');
  const igual = informeHtml(comparar('a\nb\nc', 'a\nB\nc'), { soloCambios: true });
  assert.equal((igual.match(/párrafo sin cambios/g) || []).length, 2);
  const L = await import('../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js');
  const p = await crearInformePdf(r, { nombreA: 'v1 → ñandú', nombreB: 'v2' });
  const doc = await L.PDFDocument.load(p.bytes);
  assert.equal(doc.getPageCount(), p.paginas); assert.equal(p.sustituidos, 0);
});
