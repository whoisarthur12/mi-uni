// Estampar (js/engines/pdf/estampar.js): plan de números, geometría con /Rotate y CropBox y, si hay python3 con
// pypdfium2, dónde caen de verdad los números al renderizar cada página tal como se ve.
// Uso: node --test tests/core/estampar.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planNumeros, cajaVisual, aPagina, origenCentrado, FORMATOS, dibujarNumeros, dibujarMarca, caracteresInvalidos } from '../../js/engines/pdf/estampar.js';

const L = await import('../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js');

test('plan de números: inicio, omitir portada y total', () => {
  assert.deepEqual(planNumeros(3), { numeros: [{ indice: 0, n: 1 }, { indice: 1, n: 2 }, { indice: 2, n: 3 }], total: 3 });
  assert.deepEqual(planNumeros(3, { omitirPrimera: true }).numeros.map((x) => x.n), [2, 3]);
  assert.deepEqual(planNumeros(3, { omitirPrimera: true, inicio: 0 }), { numeros: [{ indice: 1, n: 1 }, { indice: 2, n: 2 }], total: 2 });
  assert.equal(FORMATOS['pagina-n-de-t'].texto(3, 10), 'Página 3 de 10');
});

test('geometría: las esquinas visuales caen en las de la página para cada giro', () => {
  const box = { x: 10, y: 20, width: 600, height: 800 };
  const esq = (r) => { const c = cajaVisual(box, r); return [[0, 0], [c.W, 0], [c.W, c.H], [0, c.H]].map(([u, v]) => { const p = aPagina(c, u, v); return `${p.x},${p.y}`; }); };
  // Visual inferior izquierda → para /Rotate 90 (horario) es la esquina inferior derecha original, etc.
  assert.deepEqual(esq(0), ['10,20', '610,20', '610,820', '10,820']);
  assert.deepEqual(esq(90), ['610,20', '610,820', '10,820', '10,20']);
  assert.deepEqual(esq(180), ['610,820', '10,820', '10,20', '610,20']);
  assert.deepEqual(esq(270), ['10,820', '10,20', '610,20', '610,820']);
  assert.equal(cajaVisual(box, -90).r, 270);
  const o = origenCentrado(100, 100, 40, 10, 0); assert.deepEqual(o, { u: 80, v: 95 });
});

test('caracteres que la fuente estándar no escribe', async () => {
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
  assert.deepEqual(caracteresInvalidos(f, 'Página ñ – Ü «»'), []);
  assert.deepEqual(caracteresInvalidos(f, 'Hola 😀 ✓'), ['😀', '✓']);
});

const hayPdfium = (() => { try { execFileSync('python3', ['-I', '-c', 'import pypdfium2']); return true; } catch { return false; } })();

test('al renderizar, el número queda abajo a la derecha tal como se ve (0/90/180/270°, CropBox desplazada)', { skip: !hayPdfium && 'sin pypdfium2' }, async () => {
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
  for (const r of [0, 90, 180, 270]) { const p = d.addPage([400, 600]); p.setRotation(L.degrees(r)); p.setCropBox(20, 40, 360, 520); }
  dibujarNumeros(L, d.getPages(), f, { formato: 'n', posicion: 'abajo-derecha', tam: 40, margen: 30 });
  const marca = await L.PDFDocument.create(); const fm = await marca.embedFont(L.StandardFonts.Helvetica);
  for (const r of [0, 90]) { const p = marca.addPage([400, 600]); p.setRotation(L.degrees(r)); }
  dibujarMarca(L, marca.getPages(), fm, { texto: 'BORRADOR', opacidad: 1, angulo: 0 });
  const dir = mkdtempSync(join(tmpdir(), 'miuni-est-'));
  writeFileSync(join(dir, 'n.pdf'), await d.save()); writeFileSync(join(dir, 'm.pdf'), await marca.save());
  const py = `import sys,json,pypdfium2 as P
out=[]
for f in sys.argv[1:]:
  for pg in P.PdfDocument(f):
    im=pg.render(scale=1).to_pil().convert('L'); w,h=im.size; px=im.load()
    xs=[x for x in range(w) for y in range(0,h,2) if px[x,y]<128]; ys=[y for y in range(h) for x in range(0,w,2) if px[x,y]<128]
    out.append({"w":w,"h":h,"x0":min(xs),"x1":max(xs),"y0":min(ys),"y1":max(ys)})
print(json.dumps(out))`;
  const r = JSON.parse(execFileSync('python3', ['-I', '-c', py, join(dir, 'n.pdf'), join(dir, 'm.pdf')]).toString());
  for (const [i, g] of r.slice(0, 4).entries()) {
    // Tamaño visible: 360×520 sin girar, 520×360 girada.
    assert.deepEqual([g.w, g.h], i % 2 ? [520, 360] : [360, 520], `página ${i + 1}`);
    assert.ok(g.x0 > g.w * 0.75 && g.y0 > g.h * 0.75, `página ${i + 1} (${[0, 90, 180, 270][i]}°): número en ${JSON.stringify(g)}`);
    assert.ok(g.y1 - g.y0 > 20 && g.y1 - g.y0 < 40, `página ${i + 1}: el número se ve derecho (alto ${g.y1 - g.y0})`);
  }
  for (const g of r.slice(4)) {
    const cx = (g.x0 + g.x1) / 2; const cy = (g.y0 + g.y1) / 2;
    assert.ok(Math.abs(cx - g.w / 2) < 6 && Math.abs(cy - g.h / 2) < 8, `marca centrada: ${JSON.stringify(g)}`);
    assert.ok(g.x1 - g.x0 > g.y1 - g.y0, 'marca horizontal tal como se ve');
  }
});
