// «Imágenes a PDF» (js/engines/pdf/imagenes.js): tipo por firma, datos del JPEG, quitar EXIF/GPS sin recomprimir y
// orientación EXIF aplicada girando el dibujo (comprobado con pdfium). Los JPEG de prueba los hace PIL.
// Uso: node --test tests/core/imagenes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tipoImagen, infoJpeg, limpiarJpeg, giraCuarto, tamanoPagina, encajar, dibujoOrientado, medidaRecomprimir } from '../../js/engines/pdf/imagenes.js';

const L = await import('../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js');
const hay = (m) => { try { execFileSync('python3', ['-I', '-c', `import ${m}`]); return true; } catch { return false; } };
const PIL = hay('PIL'), PDFIUM = hay('pypdfium2');
const dir = mkdtempSync(join(tmpdir(), 'miuni-img-'));

// JPEG de 200×100 guardado, con el cuarto superior izquierdo rojo, orientación EXIF `o` y GPS.
function jpeg(o) {
  const f = join(dir, `o${o}.jpg`);
  execFileSync('python3', ['-I', '-c', `import sys
from PIL import Image
im=Image.new('RGB',(200,100),(255,255,255))
for x in range(100):
  for y in range(50): im.putpixel((x,y),(220,20,20))
ex=Image.Exif(); ex[0x0112]=int(sys.argv[2]); ex[0x010F]='CamaraPrueba'
gps={1:'N',2:(18.0,28.0,0.0),3:'W',4:(69.0,56.0,0.0)}; ex[0x8825]=gps
im.save(sys.argv[1], quality=95, exif=ex.tobytes())`, f, String(o)]);
  return new Uint8Array(readFileSync(f));
}

test('tipo de imagen por su firma', () => {
  const b = (...x) => new Uint8Array([...x, ...new Array(16).fill(0)]);
  assert.equal(tipoImagen(b(0xff, 0xd8, 0xff, 0xe0)), 'jpeg');
  assert.equal(tipoImagen(b(0x89, 0x50, 0x4e, 0x47)), 'png');
  const t = (s) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
  assert.equal(tipoImagen(t('RIFF\0\0\0\0WEBPVP8 ')), 'webp');
  assert.equal(tipoImagen(t('\0\0\0\x18ftypheic\0\0\0\0')), 'heic');
  assert.equal(tipoImagen(t('\0\0\0\x18ftypavif\0\0\0\0')), 'avif');
  assert.equal(tipoImagen(t('GIF89a\0\0\0\0\0\0')), 'gif');
  assert.equal(tipoImagen(t('%PDF-1.7\n\0\0\0\0')), null);
});

test('maqueta: papel, orientación automática, encajar y medida al recomprimir', () => {
  assert.deepEqual(tamanoPagina({ papel: 'carta' }, 4000, 3000), [792, 612]);
  assert.deepEqual(tamanoPagina({ papel: 'carta', orientacion: 'vertical' }, 4000, 3000), [612, 792]);
  assert.deepEqual(tamanoPagina({ papel: 'a4' }, 3000, 4000), [595.28, 841.89]);
  assert.deepEqual(tamanoPagina({ papel: 'imagen', margen: 'sin' }, 4000, 2000), [792, 396]);
  const r = encajar([612, 792], 'normal', 4000, 3000); // ancho manda: 540 × 405, centrado
  assert.deepEqual([r.x, Math.round(r.y), r.w, Math.round(r.h)], [36, 194, 540, 405]);
  assert.deepEqual(medidaRecomprimir(8000, 6000, 4000), [4000, 3000]);
  assert.deepEqual(medidaRecomprimir(1200, 900, 2000), [1200, 900]);
  const [w, h] = medidaRecomprimir(6000, 6000, 6000); assert.ok(w * h <= 16_000_000);
});

test('JPEG: tamaño, orientación EXIF y quitar EXIF/GPS sin tocar la imagen', { skip: !PIL && 'sin PIL' }, () => {
  const b = jpeg(6);
  assert.deepEqual(infoJpeg(b), { ancho: 200, alto: 100, orientacion: 6, componentes: 3 });
  const txt = (x) => Buffer.from(x).toString('latin1');
  assert.ok(txt(b).includes('Exif') && txt(b).includes('CamaraPrueba'));
  const { bytes, quitados } = limpiarJpeg(b);
  assert.equal(quitados, 1);
  assert.ok(!txt(bytes).includes('Exif') && !txt(bytes).includes('CamaraPrueba'));
  assert.deepEqual(infoJpeg(bytes), { ancho: 200, alto: 100, orientacion: 1, componentes: 3 });
  // Los datos de la imagen (desde SOS) son idénticos: no se recomprimió.
  const sos = (x) => { for (let i = 0; i < x.length - 1; i++) if (x[i] === 0xff && x[i + 1] === 0xda) return x.subarray(i); };
  assert.ok(Buffer.from(sos(b)).equals(Buffer.from(sos(bytes))));
  // PIL lo sigue abriendo igual.
  const f = join(dir, 'limpio.jpg'); writeFileSync(f, bytes);
  assert.equal(execFileSync('python3', ['-I', '-c', 'import sys; from PIL import Image; im=Image.open(sys.argv[1]); print(im.size, dict(im.getexif()))', f]).toString().trim(), '(200, 100) {}');
});

test('orientación EXIF 1, 3, 6 y 8: el rojo queda donde se ve en la foto (pdfium)', { skip: !(PIL && PDFIUM) && 'sin PIL o pypdfium2' }, async () => {
  // Cómo se ve la foto con cada orientación: el cuarto rojo guardado arriba a la izquierda queda…
  const esperado = { 1: 'arriba-izquierda', 3: 'abajo-derecha', 6: 'arriba-derecha', 8: 'abajo-izquierda' };
  for (const o of [1, 3, 6, 8]) {
    const inf = infoJpeg(jpeg(o));
    const ancho = giraCuarto(o) ? inf.alto : inf.ancho, alto = giraCuarto(o) ? inf.ancho : inf.alto;
    const pdf = await L.PDFDocument.create(); const img = await pdf.embedJpg(limpiarJpeg(jpeg(o)).bytes);
    const tam = tamanoPagina({ papel: 'imagen', margen: 'sin' }, ancho, alto); const pg = pdf.addPage(tam);
    const d = dibujoOrientado(encajar(tam, 'sin', ancho, alto), o);
    pg.drawImage(img, { x: d.x, y: d.y, width: d.width, height: d.height, rotate: L.degrees(d.rotar) });
    const f = join(dir, `p${o}.pdf`); writeFileSync(f, await pdf.save());
    const r = JSON.parse(execFileSync('python3', ['-I', '-c', `import sys,json,pypdfium2 as P
im=P.PdfDocument(sys.argv[1])[0].render(scale=1).to_pil().convert('RGB'); w,h=im.size; px=im.load()
rojo=lambda x,y: px[x,y][0]>150 and px[x,y][1]<90
q=[(int(w*.25),int(h*.25),'arriba-izquierda'),(int(w*.75),int(h*.25),'arriba-derecha'),(int(w*.25),int(h*.75),'abajo-izquierda'),(int(w*.75),int(h*.75),'abajo-derecha')]
print(json.dumps({"w":w,"h":h,"rojo":[n for x,y,n in q if rojo(x,y)]}))`, f]).toString());
    assert.deepEqual(r.rojo, [esperado[o]], `orientación ${o}: ${JSON.stringify(r)}`);
    assert.equal(r.w > r.h, !giraCuarto(o), `orientación ${o}: página ${r.w}×${r.h}`);
  }
});
