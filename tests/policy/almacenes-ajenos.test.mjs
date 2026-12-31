// Auditoría del contrato de módulos (CONTEXT §8.7, Fase 8): un módulo no lee ni escribe el almacén interno de otro
// ni lo importa. Lo compartido pasa por js/core (contratos como core/horario-fijado.js) o por ctx.projects.
// Uso: node --test tests/policy/almacenes-ajenos.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;
const MOD = path.join(ROOT, 'js/modules');
// Las herramientas son las del registro; otras carpetas de js/modules (p. ej. estampar/, la UI común de Numerar y
// Marca de agua) son código compartido a propósito, sin almacén propio.
const modulos = [...fs.readFileSync(path.join(ROOT, 'js/shell/registry.js'), 'utf8').matchAll(/\bid: '([a-z-]+)'/g)].map((m) => m[1]);
const compartidas = fs.readdirSync(MOD).filter((d) => fs.statSync(path.join(MOD, d)).isDirectory() && !modulos.includes(d));
const archivos = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? archivos(path.join(d, e.name)) : /\.m?js$/.test(e.name) ? [path.join(d, e.name)] : []);

/** Claves de «ajustes» que usa cada módulo, resolviendo constantes `const X = '...'` del mismo archivo. */
function clavesDe(src) {
  const consts = Object.fromEntries([...src.matchAll(/\b([A-Z_]+)\s*=\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));
  return [...src.matchAll(/\b(?:leer|escribir)\(\s*'ajustes'\s*,\s*('([^']+)'|([A-Z_]+))/g)].map((m) => m[2] ?? consts[m[3]] ?? `?${m[3]}`);
}

test('cada módulo usa solo sus propias claves en «ajustes»', () => {
  const dueño = {}; const usos = [];
  for (const m of modulos) for (const f of fs.existsSync(path.join(MOD, m)) ? archivos(path.join(MOD, m)) : []) for (const k of clavesDe(fs.readFileSync(f, 'utf8'))) {
    usos.push([m, k, path.relative(ROOT, f)]);
    if (/^\?/.test(k)) assert.fail(`${path.relative(ROOT, f)}: clave «${k}» sin resolver`);
  }
  // La clave es del módulo que la escribe; nadie más puede ni leerla.
  for (const [m, k] of usos) if (usos.some(([m2, k2, f]) => k2 === k && m2 === m && /escribir/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')))) dueño[k] ??= m;
  const ajenos = usos.filter(([m, k]) => dueño[k] && dueño[k] !== m).map(([m, k, f]) => `${f} usa «${k}», que es de ${dueño[k]}`);
  assert.deepEqual(ajenos, []);
  // Y ninguna clave de un módulo coincide con el nombre de otro módulo (p. ej. leer 'horarios' desde Plantillas).
  const conNombreAjeno = usos.filter(([m, k]) => modulos.includes(k) && k !== m).map(([m, k, f]) => `${f} usa «${k}»`);
  assert.deepEqual(conNombreAjeno, []);
});

test('ningún módulo importa archivos de otro módulo', () => {
  const malos = [];
  for (const m of modulos) for (const f of fs.existsSync(path.join(MOD, m)) ? archivos(path.join(MOD, m)) : []) {
    const src = fs.readFileSync(f, 'utf8');
    for (const x of src.matchAll(/(?:from\s*|import\()\s*'(\.[^']+)'/g)) {
      const dest = path.resolve(path.dirname(f), x[1]);
      const rel = path.relative(MOD, dest).split(path.sep);
      if (rel[0] !== '..' && rel[0] !== m && !compartidas.includes(rel[0])) malos.push(`${path.relative(ROOT, f)} → ${x[1]}`);
    }
  }
  assert.deepEqual(malos, []);
});

test('el contrato del horario fijado solo deja pasar los campos para dibujar', async () => {
  globalThis.indexedDB ??= undefined;
  const { limpiarBloques } = await import('../../js/core/horario-fijado.js');
  assert.deepEqual(limpiarBloques([{ dia: 1, ini: 480, fin: 600, materia: 'Química', aula: 'Q-1', secciones: [1], notas: 'privado' }, { dia: 9, ini: 1, fin: 2 }, { dia: 2, ini: 600, fin: 500 }, null]),
    [{ dia: 1, ini: 480, fin: 600, materia: 'Química', aula: 'Q-1' }]);
  assert.deepEqual(limpiarBloques('x'), []);
});
