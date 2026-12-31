// Los créditos de la app (js/shell/creditos-datos.js) se generan desde js/vendor/VERSIONS.md: esta prueba falla si
// alguien añade una librería y no vuelve a ejecutar `node tools/gen-creditos.mjs`. También vigila el enlace AGPL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generar, creditosDe } from '../../tools/gen-creditos.mjs';
import { CODIGO_FUENTE } from '../../js/core/version.js';

const RAIZ = new URL('../../', import.meta.url).pathname;

test('creditos-datos.js está al día con VERSIONS.md y nombra cada librería vendorizada', () => {
  assert.equal(readFileSync(`${RAIZ}js/shell/creditos-datos.js`, 'utf8'), generar(), 'ejecuta: node tools/gen-creditos.mjs');
  const c = creditosDe(readFileSync(`${RAIZ}js/vendor/VERSIONS.md`, 'utf8'));
  for (const nombre of ['ghostpdl', 'citeproc', 'CSL', 'pdf-lib', 'pdf.js', 'Inter']) assert.ok(c.some((x) => x.paquete.includes(nombre)), nombre);
  assert.ok(c.every((x) => x.version && x.licencia && !/\*\*|`/.test(x.paquete + x.version + x.licencia)));
});

test('el código fuente (AGPL) se enlaza desde Inicio, Ajustes, Privacidad y Créditos', () => {
  assert.match(CODIGO_FUENTE, /^https:\/\/github\.com\/[\w-]+\/[\w-]+$/);
  for (const f of ['inicio', 'ajustes', 'privacidad', 'creditos']) assert.match(readFileSync(`${RAIZ}js/shell/vistas/${f}.js`, 'utf8'), /CODIGO_FUENTE/, f);
});
