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

test('fmtTamano pasa a GB desde 1000 MB y nivelCuota avisa al 80 % y al 95 %', async () => {
  const { fmtTamano, nivelCuota } = await import('../../js/core/almacen.js');
  assert.equal(fmtTamano(10_747_600_000), '10,7 GB');
  assert.equal(fmtTamano(1_048_600_000), '1 GB');
  assert.equal(fmtTamano(9_200_000), '9,2 MB');
  assert.equal(nivelCuota(null), null);
  assert.equal(nivelCuota({ fraccion: 0.5 }), 'ok');
  assert.equal(nivelCuota({ fraccion: 0.85 }), 'poco');
  assert.equal(nivelCuota({ fraccion: 0.97 }), 'critico');
});
