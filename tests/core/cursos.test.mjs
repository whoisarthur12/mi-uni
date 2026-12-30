// Cursos del perfil y plantillas de proyecto (CONTEXT §8.6, §9.0.a). Uso: node --test tests/core/cursos.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, aplicarCambio, ponerCurso, quitarCurso, nombreCurso, normalizarCurso, MAX_CURSOS, POR_DEFECTO } from '../../js/core/ajustes-modelo.js';
import { PLANTILLAS, plantilla, plantillaValida } from '../../js/core/plantillas.js';
import { HERRAMIENTAS } from '../../js/shell/registry.js';

const QUI = { id: 'c1', nombre: '  Química   Orgánica ', codigo: 'QUI-201', seccion: '03', profesor: 'Dra. Peña', periodo: '2027-1' };

test('por defecto no hay cursos; un perfil viejo (sin cursos) se lee igual', () => {
  assert.deepEqual(POR_DEFECTO.cursos, []);
  assert.deepEqual(normalizar({ perfil: { nombre: 'Ana' } }).cursos, []);
});

test('normaliza cursos: espacios, campos extra, sin nombre o sin id fuera, ids repetidos fuera', () => {
  const n = normalizar({ cursos: [QUI, { id: 'c2', nombre: '' }, { nombre: 'Sin id' }, { ...QUI, nombre: 'Duplicado' }, { id: 'c3', nombre: 'Cálculo', nota: 99, archivado: 'si' }] });
  assert.deepEqual(n.cursos, [
    { id: 'c1', nombre: 'Química Orgánica', codigo: 'QUI-201', profesor: 'Dra. Peña', seccion: '03', periodo: '2027-1', archivado: false },
    { id: 'c3', nombre: 'Cálculo', codigo: '', profesor: '', seccion: '', periodo: '', archivado: false },
  ]);
  assert.equal(normalizarCurso({ id: 'tiene espacios', nombre: 'x' }), null);
});

test('añadir, editar, archivar y quitar sin tocar la lista original', () => {
  const a = ponerCurso([], QUI);
  const b = ponerCurso(a, { ...a[0], archivado: true, profesor: 'Dr. Ruiz' });
  assert.equal(a[0].archivado, false);
  assert.deepEqual([b.length, b[0].archivado, b[0].profesor], [1, true, 'Dr. Ruiz']);
  assert.deepEqual(quitarCurso(b, 'c1'), []);
  assert.throws(() => ponerCurso(a, { id: 'c9', nombre: '  ' }), /nombre/);
  const llenos = Array.from({ length: MAX_CURSOS }, (_, i) => ({ id: `k${i}`, nombre: `C${i}` })).map(normalizarCurso);
  assert.throws(() => ponerCurso(llenos, { id: 'otro', nombre: 'Uno más' }), /archiva/);
  assert.equal(ponerCurso(llenos, { id: 'k0', nombre: 'Editado' }).length, MAX_CURSOS);
});

test('aplicarCambio conserva los cursos si el cambio no los trae, y los reemplaza si los trae', () => {
  const con = normalizar({ cursos: [QUI] });
  assert.equal(aplicarCambio(con, { formato: { papel: 'a4' } }).cursos.length, 1);
  assert.equal(aplicarCambio(con, { cursos: [] }).cursos.length, 0);
});

test('nombre legible del curso', () => {
  assert.equal(nombreCurso(normalizarCurso(QUI)), 'Química Orgánica (QUI-201, sec. 03)');
  assert.equal(nombreCurso({ nombre: 'Cálculo' }), 'Cálculo');
});

test('plantillas de CONTEXT §8.6 y sus sugerencias apuntan a herramientas que existen', () => {
  assert.deepEqual(PLANTILLAS.map((p) => p.id), ['trabajo', 'investigacion', 'presentacion', 'datos', 'libre']);
  const ids = new Set(HERRAMIENTAS.map((t) => t.id));
  for (const p of PLANTILLAS) for (const s of p.sugiere) assert.ok(ids.has(s), `${p.id} → ${s}`);
  assert.equal(plantilla('no-existe').id, 'libre');
  assert.equal(plantillaValida('datos'), true);
});
