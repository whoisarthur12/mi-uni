// files.js: qué archivos acepta una zona o un selector (lo demás necesita navegador: tests/ui/bloque6.e2e.cjs).
// Uso: node --test tests/core/files.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aceptaArchivo } from '../../js/core/files.js';

const f = (name, type = '') => ({ name, type });

test('acepta por tipo MIME, por extensión (sin importar mayúsculas) y por familia', () => {
  const pdf = 'application/pdf,.pdf';
  assert.equal(aceptaArchivo(f('Tesis.PDF'), pdf), true);            // iPhone a veces no informa el tipo
  assert.equal(aceptaArchivo(f('x', 'application/pdf'), pdf), true);
  assert.equal(aceptaArchivo(f('notas.txt', 'text/plain'), pdf), false);
  assert.equal(aceptaArchivo(f('foto.heic', 'image/heic'), 'image/*'), true);
  assert.equal(aceptaArchivo(f('foto.heic', 'image/heic'), 'image/png'), false);
  assert.equal(aceptaArchivo(f('cualquiera.bin'), ''), true);
  assert.equal(aceptaArchivo(f('copia.zip', 'application/x-zip-compressed'), '.zip,application/zip'), true);
});
