// Diagramas (CONTEXT §9.13, ADR-020): figuras simples y sus dos salidas, SVG (texto) y PDF (pdf-lib, vectorial).
// Sin foreignObject: todo el texto es <text>, así el PNG (SVG dibujado en un canvas) sale igual en todos los motores.
//   { t: 'rect', x, y, w, h, r, fondo, borde, grosor }      { t: 'elipse', cx, cy, rx, ry, fondo, borde, grosor }
//   { t: 'ruta', d, fondo, borde, grosor, guiones }          { t: 'texto', x, y, texto, tam, negrita, color, ancla }
import { paraPdf } from '../comun/helvetica.js';

export const TEMAS = {
  claro: { nombre: 'Claro', fondo: '#ffffff', tinta: '#1d1d1b', suave: '#5f5e58', linea: '#8a8880', caja: '#f6f5f1', borde: '#5f5e58',
    ramas: ['#2f6db5', '#c8641e', '#2b8a57', '#a6407e', '#6b5fb5', '#b38a12', '#1f8a99', '#c0392b'],
    claros: ['#dbe8f7', '#fbe3cf', '#d6efdf', '#f4dcea', '#e3e0f6', '#f5eac6', '#d3eef1', '#f7d9d5'] },
  oscuro: { nombre: 'Oscuro', fondo: '#1f1f1d', tinta: '#f2f0ea', suave: '#c4c1b8', linea: '#9a988f', caja: '#2c2c29', borde: '#c4c1b8',
    ramas: ['#7fb0ec', '#f0a468', '#79cc9c', '#e294c2', '#ada3ef', '#e2c25a', '#6fcfdc', '#f08a7d'],
    claros: ['#223650', '#4a2f1c', '#1f3d2c', '#45263a', '#2f2b4d', '#433a1a', '#1c3e43', '#4a2622'] },
};
export const FAMILIA = 'Helvetica, Arial, sans-serif';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = (n) => Math.round(n * 100) / 100;

/** Rectángulo de esquinas redondeadas como ruta SVG (también la usa el PDF). */
export function rutaRect(x, y, w, h, r = 0) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (!r) return `M${r2(x)} ${r2(y)}H${r2(x + w)}V${r2(y + h)}H${r2(x)}Z`;
  const k = r * 0.5523; // aproximación de un cuarto de círculo con una Bézier cúbica
  return `M${r2(x + r)} ${r2(y)}H${r2(x + w - r)}C${r2(x + w - r + k)} ${r2(y)} ${r2(x + w)} ${r2(y + r - k)} ${r2(x + w)} ${r2(y + r)}`
    + `V${r2(y + h - r)}C${r2(x + w)} ${r2(y + h - r + k)} ${r2(x + w - r + k)} ${r2(y + h)} ${r2(x + w - r)} ${r2(y + h)}`
    + `H${r2(x + r)}C${r2(x + r - k)} ${r2(y + h)} ${r2(x)} ${r2(y + h - r + k)} ${r2(x)} ${r2(y + h - r)}`
    + `V${r2(y + r)}C${r2(x)} ${r2(y + r - k)} ${r2(x + r - k)} ${r2(y)} ${r2(x + r)} ${r2(y)}Z`;
}

/** Punta de flecha (triángulo relleno) que termina en (x, y) y apunta en la dirección (dx, dy). */
export function punta(x, y, dx, dy, tam = 9) {
  const l = Math.hypot(dx, dy) || 1; const ux = dx / l, uy = dy / l; const bx = x - ux * tam, by = y - uy * tam; const ax = -uy * tam * 0.5, ay = ux * tam * 0.5;
  return `M${r2(x)} ${r2(y)}L${r2(bx + ax)} ${r2(by + ay)}L${r2(bx - ax)} ${r2(by - ay)}Z`;
}

/** SVG autónomo (con <title> para lectores de pantalla). */
export function aSvg({ W, H, figs, tema: temaM }, { tema = temaM || 'claro', titulo = 'Diagrama', fondo = true } = {}) {
  const T = TEMAS[tema] || TEMAS.claro; const p = [];
  for (const f of figs) {
    if (f.t === 'rect') p.push(`<path d="${rutaRect(f.x, f.y, f.w, f.h, f.r)}" fill="${f.fondo || 'none'}"${f.borde ? ` stroke="${f.borde}" stroke-width="${f.grosor ?? 1.5}"` : ''}/>`);
    else if (f.t === 'elipse') p.push(`<ellipse cx="${r2(f.cx)}" cy="${r2(f.cy)}" rx="${r2(f.rx)}" ry="${r2(f.ry)}" fill="${f.fondo || 'none'}"${f.borde ? ` stroke="${f.borde}" stroke-width="${f.grosor ?? 1.5}"` : ''}/>`);
    else if (f.t === 'ruta') p.push(`<path d="${f.d}" fill="${f.fondo || 'none'}"${f.borde ? ` stroke="${f.borde}" stroke-width="${f.grosor ?? 1.5}" stroke-linecap="round" stroke-linejoin="round"` : ''}${f.guiones ? ` stroke-dasharray="${f.guiones.join(' ')}"` : ''}/>`);
    else if (f.t === 'texto') p.push(`<text x="${r2(f.x)}" y="${r2(f.y)}" font-size="${r2(f.tam)}"${f.negrita ? ' font-weight="700"' : ''} fill="${f.color}"${f.ancla && f.ancla !== 'start' ? ` text-anchor="${f.ancla}"` : ''}>${esc(f.texto)}</text>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(W)}" height="${Math.ceil(H)}" viewBox="0 0 ${Math.ceil(W)} ${Math.ceil(H)}" font-family="${FAMILIA}" role="img" aria-label="${esc(titulo)}">`
    + `<title>${esc(titulo)}</title>${fondo ? `<rect width="${Math.ceil(W)}" height="${Math.ceil(H)}" fill="${T.fondo}"/>` : ''}${p.join('')}</svg>`;
}

const rgb = (L, c) => { const n = parseInt(c.slice(1), 16); return L.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

/** Dibuja las figuras en una página de pdf-lib cuyo tamaño es W × H (puntos = px del SVG). */
export function enPdf(L, pag, { H, figs }, fuentes) {
  const op = (f) => ({ ...(f.fondo ? { color: rgb(L, f.fondo) } : {}), ...(f.borde ? { borderColor: rgb(L, f.borde), borderWidth: f.grosor ?? 1.5 } : {}) });
  for (const f of figs) {
    if (f.t === 'rect') pag.drawSvgPath(rutaRect(f.x, f.y, f.w, f.h, f.r), { x: 0, y: H, ...op(f) });
    else if (f.t === 'elipse') pag.drawEllipse({ x: f.cx, y: H - f.cy, xScale: f.rx, yScale: f.ry, ...op(f) });
    else if (f.t === 'ruta') pag.drawSvgPath(f.d, { x: 0, y: H, ...op(f), ...(f.guiones ? { borderDashArray: f.guiones } : {}), ...(f.borde ? { borderLineCap: L.LineCapStyle.Round } : {}) });
    else if (f.t === 'texto') {
      const font = f.negrita ? fuentes.neg : fuentes.reg; const t = paraPdf(f.texto); const w = font.widthOfTextAtSize(t, f.tam);
      const x = f.ancla === 'middle' ? f.x - w / 2 : f.ancla === 'end' ? f.x - w : f.x;
      pag.drawText(t, { x, y: H - f.y, size: f.tam, font, color: rgb(L, f.color) });
    }
  }
}
