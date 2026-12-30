// Rasterizado de la escalera de emergencia del Compresor con pdf.js + @cantoo/pdf-lib (bloque 13).
// Sustituye a pdfimage24 de Ghostscript: con PDFs reales del dueño, TODOS los dispositivos de rasterizado del build
// WASM (pdfimage24, pdfimage8, png16m) revientan («memory access out of bounds», «table index is out of bounds»), con
// o sin -sPageList y a cualquier DPI (medido en Node con el mismo gs.wasm). pdfwrite no falla con esos PDFs.
// Cada página se dibuja con pdf.js a `dpi` (con el tope de lienzo de iOS de raster.js), se guarda como JPEG y se pone
// en una página del MISMO tamaño visual que la original. pdf.js dibuja en el hilo principal (aceptado por el dueño el
// 30-dic-2026 para «PDF a imágenes»); se cede el turno entre páginas para que «Cancelar» responda.
import { abortError } from '../../core/workers.js';
import { cargarPdfLib } from '../../engines/pdf/motores.js';
import { abrirRaster } from '../../engines/pdf/raster.js';

const pausa = () => new Promise((r) => setTimeout(r, 0));

/**
 * → { datos: Uint8Array, bytes, ms }. paginas: números 1… en el orden en que deben salir (por defecto, todas).
 * La página k del resultado es paginas[k] del original (como Ghostscript con -sPageList).
 */
export async function rasterizarPdf(original, { dpi, calidad, paginas, password, signal, alPagina = () => {} }) {
  const t0 = performance.now();
  const L = await cargarPdfLib();
  const r = await abrirRaster(original.slice(), { password });
  try {
    const lista = paginas?.length ? paginas : Array.from({ length: r.paginas }, (_, i) => i + 1);
    const out = await L.PDFDocument.create({ updateMetadata: false });
    for (let k = 0; k < lista.length; k++) {
      if (signal?.aborted) throw abortError();
      const im = await r.imagen(lista[k], { dpi, tipo: 'image/jpeg', calidad: calidad / 100 });
      const jpg = await out.embedJpg(new Uint8Array(await im.blob.arrayBuffer()));
      // Tamaño en puntos de la página tal como se ve (el giro ya va dibujado en la imagen).
      const w = (im.ancho * 72) / im.dpi, h = (im.alto * 72) / im.dpi;
      out.addPage([w, h]).drawImage(jpg, { x: 0, y: 0, width: w, height: h });
      alPagina({ pagina: k + 1, total: lista.length });
      await pausa();
    }
    out.setProducer('Mi Uni');
    const datos = await out.save({ useObjectStreams: true });
    return { datos, bytes: datos.length, ms: Math.round(performance.now() - t0) };
  } finally { await r.cerrar(); }
}
