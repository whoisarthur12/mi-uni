// PDF de las plantillas imprimibles (CONTEXT §9.11): vectorial, con Helvetica estándar (sin incrustar fuentes).
// La página se dibuja una vez y se reutiliza (embedPage → un solo XObject), así 50 páginas pesan casi lo que una.
import { cargarPdfLib } from './motores.js';
import { pagina, plantilla } from '../plantillas/catalogo.js';

const hex = (L, c) => { const n = parseInt(c.slice(1), 16); return L.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

/** Dibuja las figuras de pagina() en una página de pdf-lib. */
export function dibujarEnPdf(L, pag, { W, H, figs }, fuentes) {
  const Y = (y) => H - y;
  for (const f of figs) {
    if (f.t === 'linea') pag.drawLine({ start: { x: f.x1, y: Y(f.y1) }, end: { x: f.x2, y: Y(f.y2) }, thickness: f.grosor, color: hex(L, f.color), ...(f.guiones ? { dashArray: f.guiones } : {}) });
    else if (f.t === 'rect') pag.drawRectangle({ x: f.x, y: Y(f.y + f.h), width: f.w, height: f.h, borderColor: hex(L, f.borde), borderWidth: f.grosor, ...(f.fondo ? { color: hex(L, f.fondo) } : {}) });
    else if (f.t === 'punto') pag.drawCircle({ x: f.x, y: Y(f.y), size: f.r, color: hex(L, f.color) });
    else {
      const font = f.negrita ? fuentes.neg : fuentes.reg; const w = font.widthOfTextAtSize(f.texto, f.tam);
      const x = f.alinear === 'centro' ? f.x - w / 2 : f.alinear === 'derecha' ? f.x - w : f.x;
      pag.drawText(f.texto, { x, y: Y(f.y), size: f.tam, font, color: hex(L, f.color) });
    }
  }
}

/**
 * @param q normalizarParams(); o.horario: bloques del horario fijado (plantilla «horario»)
 * @returns Uint8Array
 */
export async function crearPlantillaPdf(q, { horario = null } = {}) {
  const L = await cargarPdfLib();
  const doc = await L.PDFDocument.create();
  doc.setTitle(plantilla(q.plantilla).nombre); doc.setLanguage('es-DO'); doc.setProducer('Mi Uni'); doc.setCreator('Mi Uni');
  // La página modelo vive en un documento aparte y se incrusta como XObject en cada página del resultado.
  const molde = await L.PDFDocument.create();
  const fuentes = { reg: await molde.embedFont(L.StandardFonts.Helvetica), neg: await molde.embedFont(L.StandardFonts.HelveticaBold) };
  const medir = (t, tam, negrita) => (negrita ? fuentes.neg : fuentes.reg).widthOfTextAtSize(t, tam);
  const p = pagina(q, { medir, horario });
  dibujarEnPdf(L, molde.addPage([p.W, p.H]), p, fuentes);
  const [xo] = await doc.embedPdf(await molde.save(), [0]);
  for (let i = 0; i < q.paginas; i++) doc.addPage([p.W, p.H]).drawPage(xo, { x: 0, y: 0, width: p.W, height: p.H });
  return doc.save();
}
