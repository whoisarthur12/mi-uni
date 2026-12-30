// «PDF a imágenes» (CONTEXT §9.3): cada página a PNG o JPG a un DPI elegido, con pdf.js. pdf.js lee el PDF en su
// worker; el dibujo de cada página va en el hilo principal (pdf.js no ofrece dibujar en un worker), una página a la vez
// y cediendo el turno entre páginas. Se respeta el tope de lienzo de iOS (S10): si una página no cabe al DPI pedido,
// se baja ese DPI solo en esa página y se avisa.
import { abrirPdfjs } from './motores.js';

export const DPIS = [72, 150, 300];
export const TOPE_PX = 16_000_000; // < 16,7 Mpx (iOS)

/** Medida en px de una página de `w`×`h` puntos a `dpi`, bajando el DPI si pasa del tope. → { ancho, alto, dpi, bajado } */
export function medidaPagina(w, h, dpi) {
  let d = dpi;
  const px = (x) => Math.round((x * d) / 72);
  if (px(w) * px(h) > TOPE_PX) d = Math.floor(dpi * Math.sqrt(TOPE_PX / (px(w) * px(h))));
  return { ancho: px(w), alto: px(h), dpi: d, bajado: d < dpi };
}

/** «Informe final - página 07.png»: ceros a la izquierda para que se ordenen bien en cualquier carpeta. */
export function nombreImagen(base, numero, total, ext) {
  const ancho = String(total).length;
  return `${base} - página ${String(numero).padStart(Math.max(2, ancho), '0')}.${ext}`;
}

/**
 * Abre el PDF y devuelve { paginas, medida(numero, dpi), imagen(numero, { dpi, tipo, calidad }) → { blob, ancho, alto, dpi, bajado }, cerrar() }.
 * tipo: 'image/png' | 'image/jpeg'.
 */
export async function abrirRaster(bytes, { password } = {}) {
  const task = await abrirPdfjs(bytes, password ? { password } : {});
  const doc = await task.promise;
  return {
    paginas: doc.numPages,
    async medida(numero, dpi) { const v = (await doc.getPage(numero)).getViewport({ scale: 1 }); return medidaPagina(v.width, v.height, dpi); },
    async imagen(numero, { dpi = 150, tipo = 'image/jpeg', calidad = 0.9 } = {}) {
      const p = await doc.getPage(numero);
      const base = p.getViewport({ scale: 1 });
      const m = medidaPagina(base.width, base.height, dpi);
      const vp = p.getViewport({ scale: m.dpi / 72 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
      try {
        // Fondo blanco: un JPG no tiene transparencia y un PNG transparente se ve negro en algunos visores.
        await p.render({ canvas, viewport: vp, background: '#ffffff' }).promise;
        const blob = await new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error('No se pudo crear la imagen (memoria).'))), tipo, calidad));
        return { blob, ancho: canvas.width, alto: canvas.height, dpi: m.dpi, bajado: m.bajado };
      } finally { canvas.width = canvas.height = 0; p.cleanup(); }
    },
    cerrar() { return task.destroy().catch(() => {}); },
  };
}
