// Guarda de salida de la app (js/engines/pdf/output-guard.js): qué cuenta como contenido legible.
// Uso: node --test tests/core/output-guard.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { contentPaints, isBinaryGarbage, stripStrings, pagesStatus } from '../../js/engines/pdf/output-guard.js';

const L = await import('../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js');
// Bytes de glifos como los escribe un PDF válido: «(», «)» y «\» van escapados (PDF 32000-1, 7.3.4.2).
const glifos = (n, seed) => bin(n, seed).replace(/[()\\]/g, '\\$&');
const bin = (n, seed = 7) => { let x = seed; let s = ''; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; s += String.fromCharCode((x >>> 16) & 255); } return s; };

test('cadenas literales: anidadas, con escapes y sin cerrar', () => {
  assert.equal(stripStrings('BT (Hola (mundo)) Tj ET'), 'BT () Tj ET');
  assert.equal(stripStrings('(a\\) b) Tj (c) Tj'), '() Tj () Tj');
  assert.equal(stripStrings('[(Ho) -20 (la)] TJ'), '[() -20 ()] TJ');
  assert.equal(stripStrings('xx (no es texto) yy'), 'xx (no es texto) yy');
  assert.equal(stripStrings('x (sin cerrar ÿÿÿ'), 'x (sin cerrar ÿÿÿ');
});

test('contenido normal, imagen en línea, vacío y basura binaria', () => {
  assert.equal(contentPaints('BT /F1 12 Tf 72 712 Td (Hola) Tj ET'), true);
  assert.equal(contentPaints('q 100 0 0 100 0 0 cm /Im1 Do Q'), true);
  assert.equal(contentPaints('q BI /W 2 /H 1 /BPC 8 /CS /G ID ÿ\u0000 EI Q'), true);
  assert.equal(contentPaints('q 1 0 0 1 0 0 cm Q'), false);
  assert.equal(contentPaints(''), false);
  assert.equal(contentPaints(String.fromCharCode(...randomBytes(4000)) + ' f '), false);
});

test('texto con códigos de glifo binarios (fuente subconjunto) NO es basura (caso real del bloque 13)', () => {
  // Como la salida de Ghostscript del PDF real: muchas cadenas cortas con bytes > 126.
  const linea = (k) => `1 0 0 1 ${72 + k} 700 Tm (${glifos(14, k)}) Tj\n`;
  const t = `q BT /R27 10 Tf\n${Array.from({ length: 120 }, (_, k) => linea(k)).join('')}ET Q`;
  assert.equal(isBinaryGarbage(t), false);
  assert.equal(contentPaints(t), true);
});

test('contenido cifrado (basura con paréntesis sueltos al azar) se sigue detectando', () => {
  for (let k = 1; k <= 20; k++) {
    const t = bin(3000, k * 31) + ' (' + bin(500, k);
    assert.equal(isBinaryGarbage(t), true, `semilla ${k}`);
  }
});

test('pagesStatus: página con texto de glifos binarios', async () => {
  const d = await L.PDFDocument.create();
  const p = d.addPage([612, 792]);
  const s = d.context.flateStream(`BT /F1 10 Tf ${Array.from({ length: 80 }, (_, k) => `(${glifos(12, k)}) Tj`).join(' ')} ET`);
  p.node.set(L.PDFName.of('Contents'), d.context.register(s));
  const doc = await L.PDFDocument.load(await d.save());
  assert.deepEqual(pagesStatus(L, doc), ['contenido']);
});
