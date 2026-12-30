// Worker de «Imágenes a PDF» (Caja PDF). Lo lanza core/workers.js → runOnce (blob: + lockdown, ADR-004) y termina al
// acabar, así la memoria de las fotos se libera entera. Las imágenes se procesan UNA a una (CONTEXT §9.4).
// Entrada: { imagenes: [{ nombre, bytes: ArrayBuffer }], opciones: { papel, orientacion, margen, calidad }, titulo }
// Salida (runOnce): progress { hechas, total } · done { datos: ArrayBuffer, paginas, saltadas: [nombre], recomprimidas,
//                   sinDatos } · error { message }
//  - JPEG en «original»: se incrusta tal cual (sin recomprimir), sin EXIF/GPS, y su orientación EXIF se aplica girando
//    el dibujo en la página. Si está espejada (EXIF 2, 4, 5, 7) o es enorme, se recomprime.
//  - PNG en «original»: tal cual (pdf-lib conserva la transparencia).
//  - El resto (WebP, GIF, BMP, HEIC/AVIF si el navegador los abre) y todo en «reducida»: se dibuja en un
//    OffscreenCanvas sobre blanco y se guarda como JPEG.
import { cargarPdfLib } from './motores.js';
import { checkOutput, AVISO_GUARDA } from './output-guard.js';
import { tipoImagen, infoJpeg, limpiarJpeg, giraCuarto, tamanoPagina, encajar, dibujoOrientado, medidaRecomprimir, LADO, CALIDAD_JPEG } from './imagenes.js';

const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', heic: 'image/heic', avif: 'image/avif' };

async function recomprimir(bytes, tipo, calidad) {
  const blob = new Blob([bytes], { type: MIME[tipo] || '' });
  let bmp = await createImageBitmap(blob); // aplica la orientación EXIF (imageOrientation: 'from-image')
  const [w, h] = medidaRecomprimir(bmp.width, bmp.height, LADO[calidad]);
  try {
    const c = new OffscreenCanvas(w, h); const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h);
    const salida = await c.convertToBlob({ type: 'image/jpeg', quality: CALIDAD_JPEG[calidad] });
    return { bytes: new Uint8Array(await salida.arrayBuffer()), ancho: w, alto: h };
  } finally { bmp.close(); bmp = null; }
}

async function armar({ imagenes, opciones, titulo }) {
  const L = await cargarPdfLib();
  const pdf = await L.PDFDocument.create({ updateMetadata: false });
  const saltadas = []; let recomprimidas = 0, sinDatos = 0;
  const calidad = opciones.calidad === 'reducida' ? 'reducida' : 'original';
  for (let i = 0; i < imagenes.length; i++) {
    const { nombre } = imagenes[i];
    let bytes = new Uint8Array(imagenes[i].bytes); imagenes[i].bytes = null; // se suelta en cuanto se usa
    try {
      const tipo = tipoImagen(bytes);
      if (!tipo) { saltadas.push(nombre); continue; }
      let img, ancho, alto, orientacion = 1;
      // Si incrustarla tal cual falla (JPEG o PNG poco comunes), se intenta recomprimiéndola.
      if (tipo === 'jpeg' && calidad === 'original') try {
        const inf = infoJpeg(bytes);
        const raro = ![1, 3, 6, 8].includes(inf.orientacion) || Math.max(inf.ancho, inf.alto) > 2 * LADO.original;
        if (!raro) {
          const limpio = limpiarJpeg(bytes); if (limpio.quitados) sinDatos++;
          img = await pdf.embedJpg(limpio.bytes); orientacion = inf.orientacion;
          ancho = giraCuarto(orientacion) ? inf.alto : inf.ancho; alto = giraCuarto(orientacion) ? inf.ancho : inf.alto;
        }
      } catch { img = null; orientacion = 1; }
      else if (tipo === 'png' && calidad === 'original') try { img = await pdf.embedPng(bytes); ancho = img.width; alto = img.height; } catch { img = null; }
      if (!img) {
        const r = await recomprimir(bytes, tipo, calidad); bytes = null;
        img = await pdf.embedJpg(r.bytes); ancho = r.ancho; alto = r.alto; recomprimidas++;
        if (tipo === 'jpeg') sinDatos++; // al recomprimir tampoco pasan los datos de la cámara
      }
      const tam = tamanoPagina(opciones, ancho, alto);
      const pg = pdf.addPage(tam);
      const d = dibujoOrientado(encajar(tam, opciones.margen, ancho, alto), orientacion);
      pg.drawImage(img, { x: d.x, y: d.y, width: d.width, height: d.height, rotate: L.degrees(d.rotar) });
    } catch { saltadas.push(nombre); }
    self.postMessage({ type: 'progress', payload: { hechas: i + 1, total: imagenes.length } });
  }
  const paginas = pdf.getPageCount();
  if (!paginas) throw new Error(saltadas.length === 1 ? `No se pudo leer «${saltadas[0]}». Este navegador no abre ese tipo de imagen.` : 'No se pudo leer ninguna de las imágenes. Este navegador no abre ese tipo de imagen.');
  if (titulo) pdf.setTitle(titulo);
  pdf.setProducer('Mi Uni'); pdf.setCreator('Mi Uni');
  const datos = await pdf.save({ useObjectStreams: true });
  const g = await checkOutput(L, datos, { expectedPages: paginas, expectInk: new Array(paginas).fill(true) });
  if (!g.ok) throw new Error(`${AVISO_GUARDA} (${g.motivo})`);
  return { datos: datos.buffer, paginas, saltadas, recomprimidas, sinDatos };
}

self.onmessage = async ({ data }) => {
  try {
    const r = await armar(data);
    self.postMessage({ type: 'done', payload: r }, [r.datos]);
  } catch (e) {
    self.postMessage({ type: 'error', payload: { message: String(e?.message || e) } });
  }
};
