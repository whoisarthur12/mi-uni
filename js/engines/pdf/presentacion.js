// PDF de una presentación (CONTEXT §9.14, ADR-022): una página por diapositiva, del tamaño exacto (16:9 = 960 × 540 pt,
// 4:3 = 960 × 720 pt), con texto vectorial (Helvetica y Courier estándar) y las mismas posiciones que el SVG.
// Sin imprimir desde el navegador: sale igual en Safari iOS, Chrome Android y escritorio.
// recursos: { imagenes: { src: { bytes, tipo } }, formulas: { tex: { png } } } (las fórmulas, PNG a 3× hechos en la página).
import { cargarPdfLib } from './motores.js';
import { rutaRect } from '../diagramas/dibujo.js';
import { paraPdf } from '../comun/helvetica.js';
import { TEMAS } from '../presentaciones/maquetar.js';

const rgb = (L, c) => { const n = parseInt(c.slice(1), 16); return L.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

export async function crearPresentacionPdf(diapositivas, recursos = {}, { tema = 'claro', titulo = 'Presentación', autor = '' } = {}) {
  const L = await cargarPdfLib(); const doc = await L.PDFDocument.create();
  doc.setTitle(titulo); if (autor) doc.setAuthor(autor); doc.setLanguage('es-DO'); doc.setProducer('Mi Uni'); doc.setCreator('Mi Uni');
  const S = L.StandardFonts;
  const F = { reg: await doc.embedFont(S.Helvetica), neg: await doc.embedFont(S.HelveticaBold), ita: await doc.embedFont(S.HelveticaOblique), negita: await doc.embedFont(S.HelveticaBoldOblique), mono: await doc.embedFont(S.Courier) };
  const T = TEMAS[tema] || TEMAS.claro; const cache = new Map(); const avisos = [];
  const imagen = async (clave, bytes, tipo) => {
    if (!cache.has(clave)) cache.set(clave, /png/.test(tipo) ? doc.embedPng(bytes) : doc.embedJpg(bytes));
    return cache.get(clave);
  };
  for (const [i, m] of diapositivas.entries()) {
    const pag = doc.addPage([m.W, m.H]); const H = m.H;
    pag.drawRectangle({ x: 0, y: 0, width: m.W, height: m.H, color: rgb(L, T.fondo) });
    for (const f of m.figs) {
      if (f.t === 'rect') pag.drawSvgPath(rutaRect(f.x, f.y, f.w, f.h, f.r), { x: 0, y: H, ...(f.fondo ? { color: rgb(L, f.fondo) } : {}), ...(f.borde ? { borderColor: rgb(L, f.borde), borderWidth: f.grosor ?? 1 } : {}) });
      else if (f.t === 'linea') {
        for (const r of f.runs) {
          const font = F[r.fuente] || F.reg; let t = paraPdf(r.texto);
          if (f.recorte) { // código: lo que pasa del recuadro se corta (el SVG lo recorta con clipPath)
            if (r.x >= f.recorte) continue;
            while (t && r.x + font.widthOfTextAtSize(t, f.tam) > f.recorte) t = t.slice(0, -1);
          }
          if (t) pag.drawText(t, { x: r.x, y: H - f.y, size: f.tam, font, color: rgb(L, r.color) });
        }
      } else if (f.t === 'imagen') {
        const im = recursos.imagenes?.[f.src];
        if (!im?.bytes) { avisos.push(`Diapositiva ${i + 1}: falta la imagen «${f.src}».`); continue; }
        try { pag.drawImage(await imagen(`i:${f.src}`, im.bytes, im.tipo), { x: f.x, y: H - f.y - f.h, width: f.w, height: f.h }); }
        catch { avisos.push(`Diapositiva ${i + 1}: la imagen «${f.src}» no se pudo poner en el PDF (formato no admitido).`); }
      } else if (f.t === 'formula') {
        const fm = recursos.formulas?.[f.tex];
        if (fm?.png) pag.drawImage(await imagen(`f:${f.tex}`, fm.png, 'image/png'), { x: f.x, y: H - f.y - f.h, width: f.w, height: f.h });
      }
    }
  }
  return { bytes: await doc.save(), avisos };
}
