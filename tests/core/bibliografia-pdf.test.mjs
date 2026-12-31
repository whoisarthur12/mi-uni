// PDF de la bibliografía (js/engines/pdf/bibliografia.js): renglones con sangría francesa o número, URL largas
// cortadas por «/», paginación y metadatos del PDF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { palabras, renglones, crearBibliografiaPdf } from '../../js/engines/pdf/bibliografia.js';
import { cargarPdfLib } from '../../js/engines/pdf/motores.js';

const APA = '<div class="csl-entry">Pérez, A., &amp; Gómez, B. (2020). <i>Biología celular y molecular</i> (6.<sup>a</sup> ed.). Editorial Universitaria. https://doi.org/10.1038/nature12373/una-ruta-muy-larga-que-no-cabe-en-un-renglon</div>';
const IEEE = '<div class="csl-entry"><div class="csl-left-margin">[1]</div><div class="csl-right-inline">A. Pérez, <i>Biología celular</i>, 6.ª ed. Santo Domingo: Editorial Universitaria, 2020.</div></div>';
const medir = (t) => t.length * 6; // 6 pt por letra: basta para la lógica de renglones

test('sangría francesa: el primer renglón empieza en 0, los demás en 36 pt y ninguno se pasa del ancho', () => {
  const ls = renglones(palabras(APA), { ancho: 300, sangria: 36, numerico: false, medir });
  assert.ok(ls.length >= 3);
  assert.equal(ls[0][0].x, 0);
  for (const l of ls.slice(1)) assert.equal(l[0].x, 36);
  for (const l of ls) { const u = l.at(-1); assert.ok(u.x + medir(u.t) <= 300.01, `${u.t} se sale`); }
  const url = ls.flat().map((s) => s.t).filter((t) => /doi|renglon|nature/.test(t));
  assert.ok(url[0].startsWith('https://'), 'la URL no se parte en «htt|ps»');
  assert.ok(url.slice(0, -1).every((t) => /[/.\-]$/.test(t)), `cortes tras / . o -: ${url.join(' | ')}`);
  assert.equal(ls.flat().find((s) => s.t === 'a').palabra.sup, true, 'el ordinal voladito se conserva');
  assert.ok(ls.flat().some((s) => s.t === 'Biología' && s.palabra.i), 'la cursiva se conserva');
});

test('estilo numérico: el número a la izquierda y el texto alineado en la columna de 36 pt', () => {
  const ls = renglones(palabras(IEEE), { ancho: 300, sangria: 36, numerico: true, medir });
  assert.equal(ls[0][0].t, '[1]'); assert.equal(ls[0][0].x, 0);
  assert.equal(ls[0][1].x, 36, 'tras el tabulador el texto empieza en la columna');
  for (const l of ls.slice(1)) assert.equal(l[0].x, 36);
});

test('PDF real: papel, páginas, título y avisos de letras que no existen en las fuentes estándar', async () => {
  const entradas = Array.from({ length: 30 }, (_, i) => APA.replace('2020', String(1990 + i)));
  const r = await crearBibliografiaPdf({ titulo: 'Referencias', entradas, estilo: { sangria: true, interlineado: 2 }, formato: { fuente: 'Times New Roman', tamanoPt: 12, papel: 'a4', margenCm: 2.5 } });
  assert.equal(r.paginas, 3, `30 entradas a doble espacio: ${r.paginas} páginas`);
  assert.equal(r.sustituidos, 0);
  const L = await cargarPdfLib(); const d = await L.PDFDocument.load(r.bytes);
  assert.equal(d.getPageCount(), r.paginas);
  assert.deepEqual(d.getPage(0).getSize(), { width: 595.28, height: 841.89 });
  assert.equal(d.getTitle(), 'Referencias');
  const raro = await crearBibliografiaPdf({ titulo: 'Referencias', entradas: [IEEE.replace('Pérez', 'Pérez ✓ ζ')], estilo: { numerico: true }, formato: { fuente: 'Arial', papel: 'carta' } });
  assert.equal(raro.sustituidos, 2); assert.equal(raro.paginas, 1);
  const p = (await L.PDFDocument.load(raro.bytes)).getPage(0).getSize(); assert.deepEqual(p, { width: 612, height: 792 });
});
