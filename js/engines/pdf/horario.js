// PDF del horario (CONTEXT §9.10): una página apaisada (Carta o A4), vectorial, con Helvetica estándar (sin
// incrustar fuentes, pesa unos pocos KB). Mismas figuras que el PNG (engines/horario/maqueta.js).
import { cargarPdfLib } from './motores.js';
import { maqueta, figuras } from '../horario/maqueta.js';

const PAPEL = { carta: [792, 612], a4: [841.89, 595.28] }; // apaisado
const hex = (L, c) => { const n = parseInt(c.slice(1), 16); return L.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

/**
 * @param bloques bloquesDe(); o.papel 'carta' | 'a4'; o.titulo; o.pie
 * @returns Uint8Array
 */
export async function crearHorarioPdf(bloques, { papel = 'carta', titulo = 'Horario', pie = '' } = {}) {
  const L = await cargarPdfLib();
  const doc = await L.PDFDocument.create();
  doc.setTitle(titulo); doc.setLanguage('es-DO'); doc.setProducer('Mi Uni'); doc.setCreator('Mi Uni');
  const [reg, neg] = await Promise.all([doc.embedFont(L.StandardFonts.Helvetica), doc.embedFont(L.StandardFonts.HelveticaBold)]);
  const [W, H] = PAPEL[papel] || PAPEL.carta; const M = 36;
  const pag = doc.addPage([W, H]);
  const medir = (t, tam, negrita) => (negrita ? neg : reg).widthOfTextAtSize(t, tam);
  const F = figuras(maqueta(bloques), { ancho: W - 2 * M, alto: H - 2 * M, medir, titulo, pie });
  const Y = (y) => H - M - y; // de arriba-abajo a la base del PDF
  for (const f of F) {
    if (f.t === 'rect') pag.drawRectangle({ x: M + f.x, y: Y(f.y + f.h), width: f.w, height: f.h, color: hex(L, f.fondo), ...(f.borde ? { borderColor: hex(L, f.borde), borderWidth: 0.6 } : {}) });
    else if (f.t === 'linea') pag.drawLine({ start: { x: M + f.x1, y: Y(f.y1) }, end: { x: M + f.x2, y: Y(f.y2) }, thickness: f.grosor, color: hex(L, f.color) });
    else {
      const font = f.negrita ? neg : reg; const w = font.widthOfTextAtSize(f.texto, f.tam);
      const x = f.alinear === 'centro' ? f.x - w / 2 : f.alinear === 'derecha' ? f.x - w : f.x;
      pag.drawText(f.texto, { x: M + x, y: Y(f.y), size: f.tam, font, color: hex(L, f.color) });
    }
  }
  return doc.save();
}
