// PDF vectorial de un diagrama (CONTEXT §9.13): las mismas figuras que el SVG, con Helvetica estándar.
// «ajustada»: la página mide lo que el diagrama; «carta»/«a4»: el diagrama se centra y se escala para caber.
import { cargarPdfLib } from './motores.js';
import { enPdf, TEMAS } from '../diagramas/dibujo.js';

const PAPEL = { carta: [612, 792], a4: [595.28, 841.89] };

export async function crearDiagramaPdf(m, { tema = m.tema || 'claro', titulo = 'Diagrama', papel = 'ajustada' } = {}) {
  const L = await cargarPdfLib(); const doc = await L.PDFDocument.create();
  doc.setTitle(titulo); doc.setLanguage('es-DO'); doc.setProducer('Mi Uni'); doc.setCreator('Mi Uni');
  const fuentes = { reg: await doc.embedFont(L.StandardFonts.Helvetica), neg: await doc.embedFont(L.StandardFonts.HelveticaBold) };
  const fondo = (pag, w, h) => { const n = parseInt((TEMAS[tema] || TEMAS.claro).fondo.slice(1), 16); if (n !== 0xffffff) pag.drawRectangle({ x: 0, y: 0, width: w, height: h, color: L.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255) }); };
  if (!PAPEL[papel]) { const pag = doc.addPage([m.W, m.H]); fondo(pag, m.W, m.H); enPdf(L, pag, m, fuentes); return doc.save(); }
  // En papel: apaisado si el diagrama es más ancho que alto; márgenes de 36 pt; nunca se agranda.
  let [pw, ph] = PAPEL[papel]; if (m.W > m.H) [pw, ph] = [ph, pw];
  const k = Math.min(1, (pw - 72) / m.W, (ph - 72) / m.H);
  const pag = doc.addPage([pw, ph]); fondo(pag, pw, ph);
  // Se dibuja en una página del tamaño del diagrama y se incrusta escalada (un XObject vectorial).
  const molde = await L.PDFDocument.create(); const fm = { reg: await molde.embedFont(L.StandardFonts.Helvetica), neg: await molde.embedFont(L.StandardFonts.HelveticaBold) };
  enPdf(L, molde.addPage([m.W, m.H]), m, fm);
  const [xo] = await doc.embedPdf(await molde.save(), [0]);
  pag.drawPage(xo, { x: (pw - m.W * k) / 2, y: (ph - m.H * k) / 2, width: m.W * k, height: m.H * k });
  return doc.save();
}
