// Lógica de «Dividir PDF» (js/modules/dividir/modelo.js). Uso: node --test tests/core/dividir.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerRangos, cadaN, describir, nombresPartes, leerMB } from '../../js/modules/dividir/modelo.js';

const uno = (xs) => xs.map((p) => p.map((i) => i + 1).join('.')).join(' | ');

test('rangos: formatos que escribe la gente', () => {
  assert.equal(uno(leerRangos('1-3, 5, 8-10', 10).partes), '1.2.3 | 5 | 8.9.10');
  assert.equal(uno(leerRangos('1–3;5 8—10', 10).partes), '1.2.3 | 5 | 8.9.10');   // rayas y ; y espacios
  assert.equal(uno(leerRangos('8-', 10).partes), '8.9.10');                        // hasta el final
  assert.equal(uno(leerRangos('-2', 10).partes), '1.2');                           // desde el principio
  assert.equal(uno(leerRangos(' 3 - 4 ', 10).partes), '3.4');                      // espacios dentro del rango
});

test('rangos: errores con mensaje claro', () => {
  assert.match(leerRangos('', 10).error, /Escribe/);
  assert.match(leerRangos('1-12', 10).error, /página 12 no existe: el PDF tiene 10/);
  assert.match(leerRangos('5-2', 10).error, /al revés: escribe «2-5»/);
  assert.match(leerRangos('1-3, a', 10).error, /No entiendo «a»/);
  assert.match(leerRangos('0', 10).error, /empiezan en la 1/);
});

test('cada N páginas', () => {
  assert.equal(uno(cadaN(10, 4).partes), '1.2.3.4 | 5.6.7.8 | 9.10');
  assert.equal(uno(cadaN(3, 1).partes), '1 | 2 | 3');
  assert.match(cadaN(10, 10).error, /saldría igual/);
  assert.match(cadaN(10, 0).error, /1 o más/);
  assert.match(cadaN(1000, 2).error, /500 partes/);
});

test('descripción, nombres y MB', () => {
  assert.equal(describir([0, 1, 2]), 'págs. 1-3');
  assert.equal(describir([4]), 'pág. 5');
  assert.equal(describir([0, 2]), 'págs. 1, 3');
  assert.deepEqual(nombresPartes('Tesis.pdf', [[0, 1], [2]]), ['Tesis (parte 1 de 2, págs. 1-2).pdf', 'Tesis (parte 2 de 2, pág. 3).pdf']);
  assert.equal(leerMB('4,8'), 4_800_000);
  assert.equal(leerMB('0,01'), null);
});
