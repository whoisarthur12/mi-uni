// Buscador global (ADR-014): tildes, varias palabras, sinónimos, errores de tecleo y orden por relevancia.
// Uso: node --test tests/core/search.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscar, indice, casiIgual, normal } from '../../js/core/search.js';
import { HERRAMIENTAS } from '../../js/shell/registry.js';

const proyectos = [{ id: 'p1', nombre: 'Tesis de Biología' }, { id: 'p2', nombre: 'Informe de Química Orgánica' }];
const recursos = [
  { id: 'r1', proyectoId: 'p1', nombre: 'capítulo 2 (comprimido).pdf', tipo: 'documento' },
  { id: 'r2', proyectoId: 'p2', nombre: 'práctica 3.pdf', tipo: 'documento' },
  { id: 'r3', proyectoId: 'borrado', nombre: 'huérfano.pdf', tipo: 'documento' },
];
const IX = indice({ herramientas: HERRAMIENTAS, proyectos, recursos });
const ids = (q) => buscar(q, IX).map((e) => e.id);

test('normaliza tildes y mayúsculas', () => {
  assert.equal(normal('Carátula ÁRBOL Ñandú'), 'caratula arbol nandu');
  assert.deepEqual(ids('QUIMICA'), ['p2', 'ecuaciones', 'r2']);
  assert.deepEqual(ids('biologia'), ['p1', 'r1']);
});

test('consulta vacía devuelve todo en el mismo orden', () => {
  assert.deepEqual(buscar('   ', IX).map((e) => e.id), IX.map((e) => e.id));
});

test('el índice no incluye archivos de proyectos que ya no existen', () => {
  assert.ok(!ids('huerfano').includes('r3'));
  assert.equal(IX.filter((e) => e.tipo === 'archivo').length, 2);
});

test('sinónimos de uso estudiantil', () => {
  assert.equal(ids('achicar')[0], 'compresor');
  assert.equal(ids('bajar peso')[0], 'compresor');
  assert.equal(ids('caratula')[0], 'portadas');
  assert.equal(ids('juntar')[0], 'unir');
  assert.equal(ids('bibliografía')[0], 'citas');
});

test('varias palabras: deben aparecer todas', () => {
  assert.deepEqual(ids('capitulo pdf'), ['r1']);
  assert.deepEqual(ids('tesis capitulo'), ['r1']);
  assert.deepEqual(ids('capitulo quimica'), []);
});

test('tolera un error de tecleo en palabras de 5 letras o más', () => {
  assert.equal(ids('comprimri')[0], 'compresor');
  assert.equal(ids('biologai')[0], 'p1');
  assert.equal(ids('quimca')[0], 'p2');
  assert.deepEqual(ids('pdg'), []); // palabras cortas: sin tolerancia
  assert.ok(casiIgual('portada', 'protada') && casiIgual('tesis', 'tesiss') && !casiIgual('tesis', 'tesoro'));
});

test('el título pesa más que la descripción', () => {
  const r = buscar('pdf', IX);
  assert.equal(r[0].tipo, 'herramienta');
  assert.ok(['compresor', 'unir'].includes(r[0].id));
});

test('encuentra herramientas por categoría (INSTRUCTIONS, Fase 1)', () => {
  assert.deepEqual(ids('escritura'), ['contador', 'corrector', 'comparador', 'citas', 'portadas', 'ecuaciones']);
  assert.deepEqual(buscar('pdf', IX).filter((e) => e.tipo === 'herramienta').map((e) => e.id).sort(), ['compresor', 'dividir', 'escaner', 'firmar', 'formulario', 'imagenes-pdf', 'marca', 'metadatos', 'numerar', 'office', 'pdf-imagenes', 'presentaciones', 'unir']);
});
