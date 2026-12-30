// Lógica de «Unir y ordenar PDF» (js/modules/unir/modelo.js). Uso: node --test tests/core/unir.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mover, moverA, girar, duplicar, quitar, nombreSalida, etiquetaPagina } from '../../js/modules/unir/modelo.js';

const P = (...ks) => ks.map((k, i) => ({ k, doc: 'd1', indice: i, giro: 0 }));
const ks = (ps) => ps.map((p) => p.k).join('');

test('mover como bloque, sin saltar ni salirse de los bordes', () => {
  const ps = P('a', 'b', 'c', 'd', 'e');
  assert.equal(ks(mover(ps, new Set(['c']), -1)), 'acbde');
  assert.equal(ks(mover(ps, new Set(['c', 'd']), -1)), 'acdbe');
  assert.equal(ks(mover(ps, new Set(['a', 'c']), -1)), 'acbde');   // «a» ya está al principio y no la salta «c»
  assert.equal(ks(mover(ps, new Set(['d', 'e']), +1)), 'abcde');   // ya están al final
  assert.equal(ks(mover(ps, new Set(['b', 'c']), +1)), 'adbce');
  assert.equal(ks(ps), 'abcde');                                   // no toca la original
});

test('moverA antes o después de una página, con varias seleccionadas en su orden', () => {
  const ps = P('a', 'b', 'c', 'd', 'e');
  assert.equal(ks(moverA(ps, new Set(['e']), 'a', 'antes')), 'eabcd');
  assert.equal(ks(moverA(ps, new Set(['a', 'c']), 'e', 'despues')), 'bdeac');
  assert.equal(ks(moverA(ps, new Set(['b', 'd']), 'a', 'despues')), 'abdce');
  assert.equal(ks(moverA(ps, new Set(['b']), 'b', 'antes')), 'abcde');  // soltar sobre sí misma no cambia nada
});

test('girar, duplicar y quitar', () => {
  const ps = P('a', 'b', 'c');
  const g = girar(girar(girar(girar(ps, new Set(['b'])), new Set(['b'])), new Set(['b'])), new Set(['b', 'c']));
  assert.deepEqual(g.map((p) => p.giro), [0, 0, 90]);
  const d = duplicar(ps, new Set(['a', 'c']));
  assert.equal(d.paginas.length, 5);
  assert.deepEqual(d.paginas.map((p) => p.indice), [0, 0, 1, 2, 2]);
  assert.equal(new Set(d.paginas.map((p) => p.k)).size, 5);        // claves únicas
  assert.equal(d.nuevas.size, 2);
  assert.equal(ks(quitar(ps, new Set(['b']))), 'ac');
});

test('nombres de salida y etiquetas', () => {
  assert.equal(nombreSalida(['Tesis.PDF']), 'Tesis (ordenado).pdf');
  assert.equal(nombreSalida(['Tesis.pdf', 'anexo.pdf']), 'Tesis (unido).pdf');
  assert.equal(nombreSalida(['Tesis.pdf'], true), 'Tesis (páginas elegidas).pdf');
  assert.equal(etiquetaPagina({ indice: 2 }, { letra: 'B', nombre: 'anexo.pdf' }, true), 'B, página 3 de anexo.pdf');
});
